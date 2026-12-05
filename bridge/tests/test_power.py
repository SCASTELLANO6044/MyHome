import asyncio

import pytest

from bridge.adapters import AndroidTVAdapter
from bridge.models import Problem


class PowerRemote:
    def __init__(self, is_on, acknowledge=True):
        self.is_on = is_on
        self.acknowledge = acknowledge
        self.callbacks = []
        self.sent = []

    def add_is_on_updated_callback(self, callback):
        self.callbacks.append(callback)

    def remove_is_on_updated_callback(self, callback):
        self.callbacks.remove(callback)

    def send_key_command(self, command):
        self.sent.append(command)
        if self.acknowledge:
            def acknowledge():
                self.is_on = command == 'WAKEUP'
                for callback in list(self.callbacks):
                    callback(self.is_on)
            asyncio.get_running_loop().call_soon(acknowledge)


@pytest.mark.parametrize(('initial', 'key', 'command'), [(True, 'sleep', 'SLEEP'), (False, 'wake', 'WAKEUP')])
async def test_explicit_power_command_waits_for_confirmed_state_and_cleans_up(tmp_path, initial, key, command):
    adapter = AndroidTVAdapter({'host': '10.0.1.10'}, tmp_path / 'tv')
    adapter.connected = True
    adapter.remote = PowerRemote(initial)
    await adapter.key(key, 0)
    assert adapter.remote.is_on is not initial
    assert adapter.remote.sent == [command]
    assert adapter.remote.callbacks == []


async def test_unconfirmed_power_is_reported_without_repeating_command(tmp_path):
    adapter = AndroidTVAdapter({'host': '10.0.1.10'}, tmp_path / 'tv')
    adapter.connected = True
    adapter.remote = PowerRemote(True, acknowledge=False)
    with pytest.raises(Problem, match='did not confirm') as error:
        await adapter.key('sleep', 0)
    assert error.value.status == 503
    assert adapter.remote.sent == ['SLEEP']
    assert adapter.remote.callbacks == []


async def test_cancelled_power_request_removes_state_listener(tmp_path):
    adapter = AndroidTVAdapter({'host': '10.0.1.10'}, tmp_path / 'tv')
    adapter.connected = True
    adapter.remote = PowerRemote(True, acknowledge=False)
    pending = asyncio.create_task(adapter.key('sleep', 0))
    await asyncio.sleep(0)
    pending.cancel()
    with pytest.raises(asyncio.CancelledError):
        await pending
    assert adapter.remote.sent == ['SLEEP']
    assert adapter.remote.callbacks == []
    assert not adapter.lock.locked()
