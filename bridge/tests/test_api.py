import base64
import io
import json
from pathlib import Path
import wave

from aiohttp.test_utils import TestClient, TestServer
from androidtvremote2 import ConnectionClosed, InvalidAuth
from androidtvremote2.remotemessage_pb2 import RemoteKeyCode
import pytest
import pytest_asyncio

from bridge.adapters import AndroidTVAdapter, KEYS, decode_wav
from bridge.models import Problem, Registry
from bridge.server import create_app, STATE


class FakeAdapter:
    def __init__(self, device, directory):
        self.device = device
        self.connected = False
        self.events = []
        self.pairing = False
        self.fail = None

    def snapshot(self):
        return {**self.device, "connected": self.connected, "is_on": None, "current_app": None,
                "volume": None, "info": None, "voice_supported": self.connected}

    async def connect(self):
        if self.fail:
            raise self.fail
        self.connected = True

    async def pair_start(self):
        self.pairing = True

    async def pair_finish(self, code):
        if not self.pairing:
            raise Problem("Request a code first", 409)
        if code != "A1B2C3":
            raise InvalidAuth()
        self.connected = True

    def guard(self):
        if not self.connected:
            raise ConnectionClosed()

    async def key(self, key, hold_ms):
        self.guard()
        self.events.append(("key", key, hold_ms))

    async def text(self, text):
        self.guard()
        self.events.append(("text", text))

    async def launch(self, target):
        self.guard()
        self.events.append(("launch", target))

    async def voice(self, wav):
        self.guard()
        self.events.append(("voice", decode_wav(wav)))

    def close(self):
        self.connected = False


TOKEN = "a" * 43
AUTH = {"Authorization": f"Bearer {TOKEN}"}


@pytest_asyncio.fixture
async def client(tmp_path):
    app = create_app(tmp_path, TOKEN, factory=FakeAdapter, supervise=False)
    async with TestClient(TestServer(app)) as client:
        yield client


async def add(client, host="10.0.1.10"):
    response = await client.post('/api/devices', headers=AUTH, json={"name": "Living room TV", "room": "Living room", "host": host})
    assert response.status == 201
    return await response.json()


async def paired(client):
    device = await add(client)
    prefix = f"/api/devices/{device['id']}"
    response = await client.post(prefix + '/pair/start', headers=AUTH, json={})
    assert response.status == 200
    response = await client.post(prefix + '/pair/finish', headers=AUTH, json={"code": "a1b2c3"})
    assert response.status == 200
    return await response.json(), prefix


async def test_auth_and_no_cross_origin_access(client):
    assert (await client.get('/health')).status == 200
    assert (await client.get('/api/devices')).status == 401
    assert (await client.get('/api/devices', headers={"Authorization": "Bearer wrong"})).status == 401
    assert (await client.get('/api/devices', headers={**AUTH, "Origin": "https://unrelated.example"})).status == 403
    assert (await client.get('/api/devices', headers=AUTH)).status == 200


async def test_add_pair_persist_and_remove(client, tmp_path):
    device, prefix = await paired(client)
    assert device["paired"] and device["connected"]
    persisted = Registry(tmp_path).get(device["id"])
    assert persisted["paired"]
    response = await client.patch(prefix, headers=AUTH, json={"name": "My TV", "room": "Lounge"})
    assert (await response.json())["name"] == "My TV"
    assert (await client.delete(prefix, headers=AUTH)).status == 200
    assert (await client.get(prefix, headers=AUTH)).status == 404


async def test_multiple_devices_have_independent_state(client):
    first, _ = await paired(client)
    second = await add(client, "10.0.1.11")
    devices = await (await client.get('/api/devices', headers=AUTH)).json()
    assert len(devices) == 2
    assert devices[0]["connected"] and not devices[1]["connected"]
    assert first["id"] != second["id"]


@pytest.mark.parametrize("host", ["8.8.8.8", "127.0.0.1", "169.254.1.1", "host;echo", "http://10.0.1.10", "10.0.1.999", ""])
async def test_refuse_non_lan_tv_addresses(client, host):
    response = await client.post('/api/devices', headers=AUTH, json={"name": "TV", "room": "Room", "host": host})
    assert response.status == 400


async def test_duplicates_and_unsupported_modules(client):
    await add(client)
    assert (await client.post('/api/devices', headers=AUTH, json={"name": "TV", "room": "Room", "host": "10.0.1.10"})).status == 409
    assert (await client.post('/api/devices', headers=AUTH, json={"name": "Light", "room": "Room", "host": "10.0.1.11", "kind": "light"})).status == 400


async def test_pairing_errors_do_not_mark_device_paired(client):
    device = await add(client)
    prefix = f"/api/devices/{device['id']}"
    assert (await client.post(prefix + '/pair/finish', headers=AUTH, json={"code": "A1"})).status == 400
    await client.post(prefix + '/pair/start', headers=AUTH, json={})
    assert (await client.post(prefix + '/pair/finish', headers=AUTH, json={"code": "000000"})).status == 409
    assert not (await (await client.get(prefix, headers=AUTH)).json())["paired"]


async def test_keys_text_and_launch_route_to_correct_adapter(client):
    device, prefix = await paired(client)
    for data in ({"key": "up"}, {"key": "select", "hold_ms": 900}):
        assert (await client.post(prefix + '/key', headers=AUTH, json=data)).status == 200
    assert (await client.post(prefix + '/text', headers=AUTH, json={"text": "  Hello Budapest! á  "})).status == 200
    app = device["apps"][0]
    assert (await client.post(prefix + '/launch', headers=AUTH, json={"app_id": app["id"]})).status == 200
    adapter = client.app[STATE].adapter(device["id"])
    assert adapter.events == [("key", "up", 0), ("key", "select", 900), ("text", "  Hello Budapest! á  "), ("launch", app["target"])]


async def test_guard_cec_invalid_buttons_and_hold_duration(client):
    device, prefix = await paired(client)
    assert (await client.post(prefix + '/key', headers=AUTH, json={"key": "power"})).status == 409
    for data in ({"key": "unknown"}, {"key": "up", "hold_ms": 9000}, {"key": "up", "hold_ms": True}, {"key": []}):
        assert (await client.post(prefix + '/key', headers=AUTH, json=data)).status == 400
    assert client.app[STATE].adapter(device["id"]).events == []
    assert (await client.patch(prefix, headers=AUTH, json={"cec": True})).status == 200
    assert (await client.post(prefix + '/key', headers=AUTH, json={"key": "power"})).status == 200


async def test_stick_standby_and_wake_do_not_require_tv_cec(client):
    device, prefix = await paired(client)
    assert not device['cec']
    for key in ('sleep', 'wake'):
        assert (await client.post(prefix + '/key', headers=AUTH, json={'key': key})).status == 200
    assert client.app[STATE].adapter(device['id']).events == [('key', 'sleep', 0), ('key', 'wake', 0)]


async def test_stick_volume_does_not_require_tv_cec(client):
    device, prefix = await paired(client)
    assert not device['cec']
    for key in ('volume_down', 'volume_up', 'mute'):
        assert (await client.post(prefix + '/key', headers=AUTH, json={'key': key})).status == 200
    assert client.app[STATE].adapter(device['id']).events == [
        ('key', 'volume_down', 0), ('key', 'volume_up', 0), ('key', 'mute', 0)]


async def test_address_change_requires_pairing_and_drops_old_connection(client):
    device, prefix = await paired(client)
    old = client.app[STATE].adapter(device["id"])
    result = await (await client.patch(prefix, headers=AUTH, json={"host": "10.0.1.12"})).json()
    assert not old.connected
    assert not result["paired"] and not result["connected"]


async def test_offline_action_is_not_replayed(client):
    device, prefix = await paired(client)
    adapter = client.app[STATE].adapter(device["id"])
    adapter.connected = False
    assert (await client.post(prefix + '/key', headers=AUTH, json={"key": "home"})).status == 503
    adapter.connected = True
    assert adapter.events == []


async def test_shortcut_add_remove_and_missing_launch(client):
    _, prefix = await paired(client)
    response = await client.post(prefix + '/apps', headers=AUTH, json={"name": "TV app", "target": "com.example.tv"})
    assert response.status == 201
    app = await response.json()
    assert (await client.delete(prefix + '/apps/' + app['id'], headers=AUTH)).status == 200
    assert (await client.post(prefix + '/launch', headers=AUTH, json={"app_id": app["id"]})).status == 404


def wav(rate=8000, duration=0.2):
    result = io.BytesIO()
    with wave.open(result, 'wb') as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(rate)
        audio.writeframes(b'\x00\x00' * int(rate * duration))
    return result.getvalue()


async def test_voice_validation_and_forwarding(client):
    device, prefix = await paired(client)
    valid = wav()
    response = await client.post(prefix + '/voice', headers=AUTH, json={"wav": base64.b64encode(valid).decode()})
    assert response.status == 200
    assert client.app[STATE].adapter(device["id"]).events[0] == ('voice', decode_wav(valid))
    for invalid in (b'garbage', wav(rate=44100), wav(duration=16)):
        assert (await client.post(prefix + '/voice', headers=AUTH, json={"wav": base64.b64encode(invalid).decode()})).status == 400
    assert (await client.post(prefix + '/voice', headers=AUTH, json={"wav": "not base64!"})).status == 400


def test_every_button_exists_in_real_protocol():
    for key in KEYS.values():
        assert RemoteKeyCode.Value('KEYCODE_' + key) >= 0


async def test_real_adapter_releases_held_key_even_when_cancelled(tmp_path):
    adapter = AndroidTVAdapter({"host": "10.0.1.10"}, tmp_path)
    events = []
    class Remote:
        def send_key_command(self, *args):
            events.append(args)
    adapter.remote = Remote()
    adapter.connected = True
    import asyncio
    task = asyncio.create_task(adapter.key('select', 1500))
    await asyncio.sleep(0.01)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert events == [('DPAD_CENTER', 'START_LONG'), ('DPAD_CENTER', 'END_LONG')]


async def test_supervisor_does_not_compete_with_library_reconnection(tmp_path):
    adapter = AndroidTVAdapter({"host": "10.0.1.10", "paired": True}, tmp_path)
    class Remote:
        connects = 0
        async def async_generate_cert_if_missing(self): pass
        async def async_connect(self): self.connects += 1
        def keep_reconnecting(self, callback): self.callback = callback
    adapter.remote = Remote()
    await adapter.connect()
    adapter.availability(False)
    await adapter.connect()
    await adapter.connect()
    assert adapter.remote.connects == 1
    assert not adapter.connected and adapter.managed
    adapter.availability(True)
    assert adapter.connected
    adapter.remote.callback()
    assert not adapter.device['paired'] and not adapter.managed


async def test_invalid_json_and_unknown_routes(client):
    assert (await client.post('/api/devices', headers=AUTH, data='invalid')).status == 400
    assert (await client.post('/api/devices', headers=AUTH, json=[])).status == 400
    assert (await client.get('/api/not-a-route', headers=AUTH)).status == 404


async def test_export_is_public_but_secrets_are_not(tmp_path):
    exported = tmp_path / 'web'
    exported.mkdir()
    (exported / 'index.html').write_text('<html>MyHome</html>')
    private = tmp_path / 'private'
    private.mkdir()
    (private / 'home.key').write_text(TOKEN)
    app = create_app(private, TOKEN, factory=FakeAdapter, supervise=False, web_directory=exported)
    async with TestClient(TestServer(app)) as client:
        assert (await client.get('/')).status == 200
        assert TOKEN not in await (await client.get('/')).text()
        assert (await client.get('/data/home.key')).status == 404
        assert (await client.get('/api/devices')).status == 401
