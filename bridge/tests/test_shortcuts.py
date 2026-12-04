import json

import pytest

from bridge import shortcuts
from bridge.adapters import AndroidTVAdapter
from bridge.models import Problem

HOST = "10.0.1.10"
TARGET = "org.smarttube.stable"
SERIAL = "10.0.1.10:41523"


@pytest.fixture
def configured(tmp_path, monkeypatch):
    adb = tmp_path / "adb.exe"
    adb.touch()
    (tmp_path / "shortcuts.json").write_text(json.dumps({
        "adb_path": str(adb), "devices": {HOST: "known-tv"},
    }))
    calls = []
    async def run(_adb, *args):
        calls.append(args)
        if args == ("devices",):
            return f"List of devices attached\n{SERIAL}\tdevice\n10.0.1.11:12345\tdevice"
        if args[-1] == "ro.serialno":
            return "known-tv"
        if "resolve-activity" in args:
            return f"priority=0\n{TARGET}/.MainActivity"
        return "Starting: Intent { cmp=org.smarttube.stable/.MainActivity }"
    monkeypatch.setattr(shortcuts, "_run", run)
    return tmp_path, calls, run


async def test_launches_only_resolved_component_of_matching_authorized_tv(configured):
    directory, calls, _ = configured
    assert await shortcuts.launch_package(directory, HOST, TARGET)
    launches = [args for args in calls if "start" in args]
    assert len(launches) == 1
    assert launches[0][:3] == ("-s", SERIAL, "shell")
    assert launches[0][-2:] == ("-n", TARGET + "/.MainActivity")


async def test_unconfigured_hosts_and_links_never_use_debug_connection(configured):
    directory, calls, _ = configured
    for host, target in [("10.0.1.11", TARGET), (HOST, "https://example.com"),
                         (HOST, "com.example;reboot"), (HOST, "com.example app")]:
        assert not await shortcuts.launch_package(directory, host, target)
    assert calls == []


def test_selects_current_port_and_matches_mdns_to_host_not_first_tv():
    devices = "other:5555 device\nadb-tv._adb-tls-connect._tcp device\n10.0.1.10:1 unauthorized"
    assert shortcuts.attached_serial(HOST, devices) is None
    assert shortcuts.attached_serial(HOST, devices, "adb-tv _adb-tls-connect._tcp 10.0.1.10:41523") == "adb-tv._adb-tls-connect._tcp"
    assert shortcuts.attached_serial(HOST, devices, "adb-tv _adb-tls-connect._tcp 10.0.1.11:41523") is None


async def test_missing_app_is_reported_without_launching_another_package(configured, monkeypatch):
    directory, calls, original = configured
    async def run(adb, *args):
        if "resolve-activity" in args:
            calls.append(args)
            return "unrelated.app/.Activity\nNo activity found"
        return await original(adb, *args)
    monkeypatch.setattr(shortcuts, "_run", run)
    with pytest.raises(Problem, match="not installed"):
        await shortcuts.launch_package(directory, HOST, TARGET)
    assert len([args for args in calls if "resolve-activity" in args]) == 2
    assert not any("start" in args for args in calls)


async def test_ordinary_launcher_fallback_for_non_tv_app(configured, monkeypatch):
    directory, calls, original = configured
    async def run(adb, *args):
        if "android.intent.category.LEANBACK_LAUNCHER" in args:
            calls.append(args)
            return "No activity found"
        return await original(adb, *args)
    monkeypatch.setattr(shortcuts, "_run", run)
    assert await shortcuts.launch_package(directory, HOST, TARGET)
    assert any("android.intent.category.LAUNCHER" in args for args in calls)


async def test_identity_change_stops_before_resolve_or_launch(configured, monkeypatch):
    directory, calls, original = configured
    async def run(adb, *args):
        if args[-1] == "ro.serialno":
            return "different-tv"
        return await original(adb, *args)
    monkeypatch.setattr(shortcuts, "_run", run)
    with pytest.raises(Problem, match="different TV"):
        await shortcuts.launch_package(directory, HOST, TARGET)
    assert not any("resolve-activity" in args or "start" in args for args in calls)


async def test_disconnected_device_is_reported_without_connect_or_launch(configured, monkeypatch):
    directory, calls, _ = configured
    async def run(_adb, *args):
        calls.append(args)
        return "List of devices attached" if args == ("devices",) else ""
    monkeypatch.setattr(shortcuts, "_run", run)
    with pytest.raises(Problem, match="wireless debugging"):
        await shortcuts.launch_package(directory, HOST, TARGET)
    assert calls == [("devices",), ("mdns", "services")]


async def test_android_error_with_zero_exit_is_not_success(configured, monkeypatch):
    directory, calls, original = configured
    async def run(adb, *args):
        if "start" in args:
            return "Starting: Intent { }\nError: Activity class does not exist."
        return await original(adb, *args)
    monkeypatch.setattr(shortcuts, "_run", run)
    with pytest.raises(Problem, match="could not open"):
        await shortcuts.launch_package(directory, HOST, TARGET)


async def test_adapter_uses_direct_launch_and_propagates_failure_without_market_retry(configured):
    directory, calls, _ = configured
    device_dir = directory / "tv"
    adapter = AndroidTVAdapter({"host": HOST}, device_dir)
    adapter.connected = True
    class Remote:
        def send_launch_app_command(self, target):
            pytest.fail("Configured package must not use a market link")
    adapter.remote = Remote()
    await adapter.launch(TARGET)
    (directory / "shortcuts.json").write_text('{"devices": []}')
    with pytest.raises(Problem, match="setup needs repair"):
        await adapter.launch(TARGET)


async def test_slow_launch_reports_app_specific_timeout_without_retry(monkeypatch, tmp_path):
    calls = []
    async def slow(*args):
        calls.append(args)
        raise TimeoutError
    monkeypatch.setattr(shortcuts, "_launch_package", slow)
    with pytest.raises(Problem, match="took too long to open") as error:
        await shortcuts.launch_package(tmp_path, HOST, TARGET)
    assert error.value.status == 503
    assert len(calls) == 1
