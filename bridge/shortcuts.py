"""Optional apps and Settings through a TV's already-authorized ADB connection.

No pairing, port changes, installations, or arbitrary shell commands are exposed.
Configuration is local to the computer, outside the public web export.
"""
from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path
import re

from .models import Problem

PACKAGE = re.compile(r"[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+")
COMPONENT = re.compile(r"[A-Za-z][A-Za-z0-9_.]*/[A-Za-z0-9_.$]+")


async def _run(adb: str, *args: str) -> str:
    process = await asyncio.create_subprocess_exec(
        adb, *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        creationflags=0x08000000 if os.name == "nt" else 0,
    )
    try:
        async with asyncio.timeout(8):
            stdout, stderr = await process.communicate()
    except BaseException:
        if process.returncode is None:
            process.kill()
        await process.communicate()
        raise
    output = (stdout + stderr).decode("utf-8", errors="replace").strip()
    if process.returncode:
        raise Problem("The stick's direct connection is unavailable. Reconnect wireless debugging on the TV, then try again.", 503)
    return output


def attached_serial(host: str, devices: str, services: str = "") -> str | None:
    attached = {parts[0] for line in devices.splitlines()
                if len(parts := line.split()) >= 2 and parts[1] == "device"}
    for serial in sorted(attached):
        if re.fullmatch(re.escape(host) + r":[0-9]{1,5}", serial):
            return serial
    # ADB can expose the same authorized TV by its discovered service name.
    for line in services.splitlines():
        parts = line.split()
        if len(parts) != 3 or parts[1] != "_adb-tls-connect._tcp":
            continue
        name, service, address = parts
        if not re.fullmatch(re.escape(host) + r":[0-9]{1,5}", address):
            continue
        for serial in (name, f"{name}.{service}"):
            if serial in attached:
                return serial
    return None


async def launch_package(directory: Path, host: str, target: str) -> bool:
    # Cold-starting several TV apps can briefly delay the Android package manager.
    # Bound the whole operation below the phone's 15-second request timeout.
    try:
        async with asyncio.timeout(12):
            return await _launch_package(directory, host, target)
    except TimeoutError:
        raise Problem("The stick took too long to open that app. Wait a moment, then try the shortcut again.", 503) from None


async def _launch_package(directory: Path, host: str, target: str) -> bool:
    """Return False for nonconfigured devices/links; configured failures are explicit."""
    if not PACKAGE.fullmatch(target):
        return False
    connection = await _connection(directory, host)
    if not connection:
        return False
    adb, serial = connection

    component = None
    for category in ("LEANBACK_LAUNCHER", "LAUNCHER"):
        resolved = await _run(adb, "-s", serial, "shell", "cmd", "package", "resolve-activity",
                              "--brief", "--user", "0", "-a", "android.intent.action.MAIN",
                              "-c", f"android.intent.category.{category}", "-p", target)
        component = next((line.strip() for line in resolved.splitlines()
                          if COMPONENT.fullmatch(line.strip()) and line.split("/", 1)[0] == target), None)
        if component:
            break
    if not component:
        raise Problem("That app is not installed or has no launchable screen. Update its shortcut in Apps.", 404)
    output = await _run(adb, "-s", serial, "shell", "am", "start", "--user", "0",
                        "-a", "android.intent.action.MAIN", "-f", "0x10200000", "-n", component)
    if launch_failed(output):
        raise Problem("The stick could not open that app. Open it once from the TV home screen, then try again.", 409)
    return True


def launch_failed(output: str) -> bool:
    return bool(re.search(r"(?im)^\s*(error\b|exception\b|.*Exception:)", output)) or "Starting: Intent" not in output


async def open_settings(directory: Path, host: str) -> bool:
    """Open the system Settings screen, without changing any settings."""
    try:
        async with asyncio.timeout(12):
            connection = await _connection(directory, host)
            if not connection:
                return False
            adb, serial = connection
            action = "android.settings.SETTINGS"
            resolved = await _run(adb, "-s", serial, "shell", "cmd", "package", "resolve-activity",
                                  "--brief", "--user", "0", "-a", action)
            component = next((line.strip() for line in resolved.splitlines()
                              if COMPONENT.fullmatch(line.strip())), None)
            if not component:
                raise Problem("The stick's Settings screen is unavailable. Try opening Settings from the TV home screen.", 409)
            output = await _run(adb, "-s", serial, "shell", "am", "start", "--user", "0",
                                "-a", action, "-f", "0x10000000", "-n", component)
            if launch_failed(output):
                raise Problem("The stick could not open Settings. Try opening Settings from the TV home screen.", 409)
            return True
    except TimeoutError:
        raise Problem("The stick took too long to open Settings. Wait a moment, then try again.", 503) from None


async def set_standby(directory: Path, host: str, on: bool) -> bool:
    """Use explicit, idempotent wake/sleep keys on the configured stick."""
    connection = await _connection(directory, host)
    if not connection:
        return False
    adb, serial = connection
    output = await _run(adb, '-s', serial, 'shell', 'input', 'keyevent', 'WAKEUP' if on else 'SLEEP')
    if re.search(r'(?im)\b(error|exception|denied)\b', output):
        raise Problem("The stick could not change its power state. Check its connection, then try again.", 503)
    return True


async def _connection(directory: Path, host: str) -> tuple[str, str] | None:
    config_path = directory / "shortcuts.json"
    if not config_path.exists():
        return None
    try:
        config = json.loads(config_path.read_text("utf-8"))
        devices = config["devices"]
        if not isinstance(devices, dict):
            raise ValueError("Invalid device configuration")
        expected_serial = devices.get(host)
        if not expected_serial:
            return None
        adb = config["adb_path"]
        if not isinstance(expected_serial, str) or not isinstance(adb, str) or not Path(adb).is_file():
            raise ValueError("Invalid shortcut configuration")
    except (KeyError, TypeError, ValueError):
        raise Problem("The computer's direct-control setup needs repair. Restart MyHome on Windows.", 503) from None

    devices = await _run(adb, "devices")
    serial = attached_serial(host, devices)
    if not serial:
        serial = attached_serial(host, devices, await _run(adb, "mdns", "services"))
    if not serial:
        raise Problem("Settings and app shortcuts need the stick's existing wireless debugging connection. Reconnect it on the TV, then try again.", 503)
    if await _run(adb, "-s", serial, "shell", "getprop", "ro.serialno") != expected_serial:
        raise Problem("A different TV is using this address. Check the stick's address in Device details.", 409)

    return adb, serial
