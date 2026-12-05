from __future__ import annotations

import asyncio
import base64
import binascii
import io
import time
import wave
from pathlib import Path
from typing import Protocol

from androidtvremote2 import AndroidTVRemote, CannotConnect, ConnectionClosed, InvalidAuth
from androidtvremote2.exceptions import VoiceSessionInProgress

from .models import Problem
from .shortcuts import launch_package, open_settings, set_standby


KEYS = {
    "up": "DPAD_UP", "down": "DPAD_DOWN", "left": "DPAD_LEFT", "right": "DPAD_RIGHT",
    "select": "DPAD_CENTER", "home": "HOME", "back": "BACK", "menu": "MENU",
    "settings": "SETTINGS", "search": "SEARCH", "play_pause": "MEDIA_PLAY_PAUSE",
    "play": "MEDIA_PLAY", "pause": "MEDIA_PAUSE", "stop": "MEDIA_STOP",
    "rewind": "MEDIA_REWIND", "fast_forward": "MEDIA_FAST_FORWARD",
    "previous": "MEDIA_PREVIOUS", "next": "MEDIA_NEXT", "delete": "DEL", "enter": "ENTER",
    "power": "POWER", "sleep": "SLEEP", "wake": "WAKEUP", "volume_up": "VOLUME_UP", "volume_down": "VOLUME_DOWN",
    "mute": "VOLUME_MUTE", "input": "TV_INPUT", "channel_up": "CHANNEL_UP",
    "channel_down": "CHANNEL_DOWN", "guide": "GUIDE", "info": "INFO",
    "captions": "CAPTIONS", "red": "PROG_RED", "green": "PROG_GREEN",
    "yellow": "PROG_YELLOW", "blue": "PROG_BLUE",
    **{str(i): str(i) for i in range(10)},
}
TV_KEYS = {"power", "volume_up", "volume_down", "mute", "input"}


class DeviceAdapter(Protocol):
    """Each future device module implements its transport behind this boundary."""
    async def connect(self): ...
    async def pair_start(self): ...
    async def pair_finish(self, code: str): ...
    async def key(self, key: str, hold_ms: int): ...
    async def text(self, text: str): ...
    async def launch(self, target: str): ...
    async def voice(self, wav: bytes): ...
    def snapshot(self) -> dict: ...
    def close(self): ...


class AndroidTVAdapter:
    def __init__(self, device: dict, directory: Path):
        self.device = device
        self.directory = directory.parent
        directory.mkdir(parents=True, exist_ok=True)
        self.remote = AndroidTVRemote("MyHome", str(directory / "cert.pem"), str(directory / "key.pem"), device["host"], enable_voice=True)
        self.connected = False
        self.managed = False
        self.pair_until = 0.0
        self.lock = asyncio.Lock()
        self.remote.add_is_available_updated_callback(self.availability)

    def availability(self, available: bool):
        self.connected = available

    def auth_lost(self):
        self.connected = False
        self.managed = False
        self.device["paired"] = False

    async def connect(self):
        async with self.lock:
            # Once established, the library owns reconnection. The supervisor
            # only establishes sessions that have never been started.
            if self.connected or self.managed:
                return
            await self.remote.async_generate_cert_if_missing()
            try:
                async with asyncio.timeout(7):
                    await self.remote.async_connect()
            except BaseException:
                self.remote.disconnect()
                self.connected = False
                raise
            self.connected = True
            self.managed = True
            self.remote.keep_reconnecting(self.auth_lost)

    async def pair_start(self):
        async with self.lock:
            self.connected = False
            self.managed = False
            self.pair_until = 0
            await self.remote.async_generate_cert_if_missing()
            try:
                async with asyncio.timeout(10):
                    await self.remote.async_start_pairing()
            except BaseException:
                self.remote.disconnect()
                raise
            self.pair_until = time.monotonic() + 120

    async def pair_finish(self, code: str):
        async with self.lock:
            if self.pair_until < time.monotonic():
                raise Problem("The pairing request expired. Request a new code.", 409)
            async with asyncio.timeout(10):
                await self.remote.async_finish_pairing(code)
            self.pair_until = 0
        await self.connect()

    def require_connection(self):
        if not self.connected:
            raise Problem("The stick is offline. Reconnect before sending controls.", 409)

    async def key(self, key: str, hold_ms: int):
        async with self.lock:
            self.require_connection()
            if key == 'settings' and await open_settings(self.directory, self.device['host']):
                return
            if key in {'sleep', 'wake'}:
                await self.set_power(key == 'wake')
                return
            if hold_ms:
                self.remote.send_key_command(KEYS[key], "START_LONG")
                try:
                    await asyncio.sleep(hold_ms / 1000)
                finally:
                    self.remote.send_key_command(KEYS[key], "END_LONG")
            else:
                self.remote.send_key_command(KEYS[key])

    async def set_power(self, on: bool):
        confirmed = asyncio.Event()
        def changed(is_on: bool):
            if is_on == on:
                confirmed.set()
        self.remote.add_is_on_updated_callback(changed)
        try:
            try:
                async with asyncio.timeout(12):
                    if not await set_standby(self.directory, self.device['host'], on):
                        self.remote.send_key_command(KEYS['wake' if on else 'sleep'])
                    if self.remote.is_on == on:
                        return
                    async with asyncio.timeout(3):
                        await confirmed.wait()
            except TimeoutError:
                raise Problem("The stick did not confirm its power state. Check the TV, then try again.", 503) from None
        finally:
            self.remote.remove_is_on_updated_callback(changed)

    async def text(self, text: str):
        async with self.lock:
            self.require_connection()
            self.remote.send_text(text)

    async def launch(self, target: str):
        async with self.lock:
            self.require_connection()
            if not await launch_package(self.directory, self.device['host'], target):
                self.remote.send_launch_app_command(target)

    async def voice(self, wav: bytes):
        pcm = decode_wav(wav)
        async with self.lock:
            self.require_connection()
            if not self.remote.is_voice_enabled:
                raise Problem("Voice is not available on this stick's Remote Service.", 409)
            async with asyncio.timeout(23):
                async with await self.remote.start_voice() as session:
                    # Send in real time so the assistant doesn't receive one huge burst.
                    for offset in range(0, len(pcm), 8192):
                        session.send_chunk(pcm[offset:offset + 8192])
                        await asyncio.sleep(min(8192, len(pcm) - offset) / 16000)

    def snapshot(self) -> dict:
        return {
            **self.device, "connected": self.connected,
            "is_on": self.remote.is_on if self.connected else None,
            "current_app": self.remote.current_app if self.connected else None,
            "volume": self.remote.volume_info if self.connected else None,
            "info": self.remote.device_info if self.connected else None,
            "voice_supported": bool(self.connected and self.remote.is_voice_enabled),
        }

    def close(self):
        self.connected = False
        self.managed = False
        self.pair_until = 0
        self.remote.disconnect()


def decode_wav(data: bytes) -> bytes:
    try:
        with wave.open(io.BytesIO(data), "rb") as audio:
            if (audio.getnchannels(), audio.getsampwidth(), audio.getframerate(), audio.getcomptype()) != (1, 2, 8000, "NONE"):
                raise Problem("Voice must be 8 kHz, 16-bit mono PCM WAV.")
            if not 800 <= audio.getnframes() <= 120000:
                raise Problem("Record between 0.1 and 15 seconds of speech.")
            frames = audio.readframes(audio.getnframes())
            if len(frames) != audio.getnframes() * 2:
                raise Problem("The voice recording is incomplete. Please record it again.")
            return frames
    except (wave.Error, EOFError) as exc:
        raise Problem("The voice recording is not a valid WAV file.") from exc


def voice_bytes(encoded: object) -> bytes:
    if not isinstance(encoded, str) or len(encoded) > 330000:
        raise Problem("Record a voice command of up to 15 seconds.")
    try:
        return base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise Problem("The voice recording could not be read.") from exc


def transport_problem(exc: Exception) -> Problem:
    if isinstance(exc, InvalidAuth):
        return Problem("Pairing was not accepted. Check the six-character code or request a new one.", 409)
    if isinstance(exc, VoiceSessionInProgress):
        return Problem("The stick is already listening. Finish that voice session and try again.", 409)
    if isinstance(exc, (CannotConnect, ConnectionClosed, OSError, TimeoutError)):
        return Problem("The stick did not respond. Check its power and Wi-Fi, then reconnect.", 503)
    return Problem("The stick could not complete that action. Try reconnecting.", 503)
