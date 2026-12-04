from __future__ import annotations

import asyncio
from contextlib import suppress
import hmac
import json
import logging
from pathlib import Path
import re

from aiohttp import web
from androidtvremote2 import CannotConnect, ConnectionClosed, InvalidAuth
from androidtvremote2.exceptions import VoiceSessionInProgress

from .adapters import AndroidTVAdapter, KEYS, TV_KEYS, transport_problem, voice_bytes
from .discovery import discover
from .models import Problem, Registry, short_text

STATE = web.AppKey("state", object)
LOG = logging.getLogger(__name__)


class Home:
    def __init__(self, directory: Path, token: str, factory=AndroidTVAdapter):
        self.registry = Registry(directory)
        self.token = token
        self.factory = factory
        self.adapters = {}
        self.last_pair = {}

    def adapter(self, device_id: str):
        device = self.registry.get(device_id)
        if device_id not in self.adapters:
            self.adapters[device_id] = self.factory(device, self.registry.directory / device_id)
        return self.adapters[device_id]

    def close_adapter(self, device_id):
        if adapter := self.adapters.pop(device_id, None):
            adapter.close()

    async def supervisor(self):
        async def connect(device):
            if device["paired"]:
                try:
                    await self.adapter(device["id"]).connect()
                except InvalidAuth:
                    device["paired"] = False
                    self.registry.save()
                except (CannotConnect, ConnectionClosed, OSError, TimeoutError):
                    pass
        while True:
            await asyncio.gather(*(connect(d) for d in list(self.registry.devices.values())))
            self.registry.save()
            await asyncio.sleep(5)


@web.middleware
async def boundary(request, handler):
    try:
        # Native requests have no Origin. The browser preview is same-origin via
        # the bridge's static build. Other websites get no CORS access at all.
        origin = request.headers.get("Origin")
        if origin and origin != f"{request.scheme}://{request.host}":
            raise Problem("Open MyHome from its own home-network address.", 403)
        if request.path.startswith("/api/"):
            expected = "Bearer " + request.app[STATE].token
            if not hmac.compare_digest(request.headers.get("Authorization", "").encode(), expected.encode()):
                raise Problem("The home key is incorrect. Reconnect your home in Settings.", 401)
        return await handler(request)
    except Problem as exc:
        return web.json_response({"error": str(exc)}, status=exc.status)
    except InvalidAuth as exc:
        device_id = request.match_info.get("device_id")
        if device_id in request.app[STATE].registry.devices and not request.path.endswith("/pair/finish"):
            request.app[STATE].registry.devices[device_id]["paired"] = False
            request.app[STATE].registry.save()
        error = transport_problem(exc)
        return web.json_response({"error": str(error)}, status=error.status)
    except (CannotConnect, ConnectionClosed, OSError, TimeoutError, VoiceSessionInProgress) as exc:
        error = transport_problem(exc)
        return web.json_response({"error": str(error)}, status=error.status)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return web.json_response({"error": "The request could not be read."}, status=400)
    except web.HTTPException:
        raise
    except Exception:
        LOG.exception("Device operation failed")
        return web.json_response({"error": "The home service could not complete that action."}, status=500)


async def body(request):
    result = await request.json()
    if not isinstance(result, dict):
        raise Problem("Send an object containing the action's details.")
    return result


async def health(request):
    return web.json_response({"service": "MyHome", "version": 1})


async def devices(request):
    home = request.app[STATE]
    if request.method == "POST":
        device = home.registry.add(await body(request))
        return web.json_response(home.adapter(device["id"]).snapshot(), status=201)
    return web.json_response([home.adapter(d).snapshot() for d in home.registry.devices])


async def device(request):
    home = request.app[STATE]
    device_id = request.match_info["device_id"]
    home.registry.get(device_id)
    if request.method == "DELETE":
        home.close_adapter(device_id)
        del home.registry.devices[device_id]
        home.registry.save()
        # Keep certificates locally for reversible removal; they are not served.
        return web.json_response({"ok": True})
    if request.method == "PATCH":
        data = await body(request)
        previous_host = home.registry.get(device_id)["host"]
        home.registry.update(device_id, data)
        if previous_host != home.registry.get(device_id)["host"]:
            home.close_adapter(device_id)
    return web.json_response(home.adapter(device_id).snapshot())


async def action(request):
    home = request.app[STATE]
    device_id = request.match_info["device_id"]
    adapter = home.adapter(device_id)
    device = home.registry.get(device_id)
    operation = request.match_info["operation"]
    data = await body(request)
    if operation == "connect":
        if not device["paired"]:
            raise Problem("Pair this stick first using the code on the TV.", 409)
        await adapter.connect()
        if not adapter.snapshot()["connected"]:
            raise Problem("The stick is reconnecting. Check its power and Wi-Fi, then wait a few seconds.", 503)
    elif operation == "pair/start":
        now = asyncio.get_running_loop().time()
        if now - home.last_pair.get(device_id, -100) < 3:
            raise Problem("Wait a few seconds before requesting another code.", 429)
        home.last_pair[device_id] = now
        await adapter.pair_start()
    elif operation == "pair/finish":
        code = data.get("code", "")
        if not isinstance(code, str) or not re.fullmatch(r"[0-9A-Fa-f]{6}", code):
            raise Problem("Enter all six letters and numbers shown on the TV.")
        await adapter.pair_finish(code.upper())
        device["paired"] = True
        home.registry.save()
    elif operation == "key":
        key = data.get("key")
        if not isinstance(key, str) or key not in KEYS:
            raise Problem("That remote button is not available.")
        hold_ms = data.get("hold_ms", 0)
        if type(hold_ms) is not int or not 0 <= hold_ms <= 1500:
            raise Problem("A held press must be between 0 and 1500 milliseconds.")
        if key in TV_KEYS and not device["cec"]:
            raise Problem("Enable HDMI-CEC controls in this device's details after checking your TV supports them.", 409)
        await adapter.key(key, hold_ms)
    elif operation == "text":
        text = data.get("text")
        if not isinstance(text, str) or not text or len(text) > 2000:
            raise Problem("Enter between 1 and 2000 characters.")
        await adapter.text(text)
    elif operation == "launch":
        app = next((app for app in device["apps"] if app["id"] == data.get("app_id")), None)
        if not app:
            raise Problem("That app shortcut has been removed.", 404)
        await adapter.launch(app["target"])
    elif operation == "voice":
        await adapter.voice(voice_bytes(data.get("wav")))
    else:
        raise Problem("That device action is not available.", 404)
    return web.json_response(adapter.snapshot())


async def apps(request):
    home = request.app[STATE]
    device_id = request.match_info["device_id"]
    if request.method == "POST":
        return web.json_response(home.registry.add_app(device_id, await body(request)), status=201)
    device = home.registry.get(device_id)
    app_id = request.match_info["app_id"]
    if not any(app["id"] == app_id for app in device["apps"]):
        raise Problem("That shortcut is already gone.", 404)
    device["apps"] = [app for app in device["apps"] if app["id"] != app_id]
    home.registry.save()
    return web.json_response({"ok": True})


async def discovery(request):
    return web.json_response(await discover())


def create_app(directory: Path, token: str, factory=AndroidTVAdapter, supervise=True, web_directory: Path | None = None):
    app = web.Application(middlewares=[boundary], client_max_size=400000)
    app[STATE] = Home(directory, token, factory)
    app.add_routes([
        web.get("/health", health), web.get("/api/discover", discovery),
        web.get("/api/devices", devices), web.post("/api/devices", devices),
        web.get("/api/devices/{device_id}", device), web.patch("/api/devices/{device_id}", device),
        web.delete("/api/devices/{device_id}", device),
        web.post("/api/devices/{device_id}/apps", apps),
        web.delete("/api/devices/{device_id}/apps/{app_id}", apps),
        web.post("/api/devices/{device_id}/{operation:pair/start|pair/finish|connect|key|text|launch|voice}", action),
    ])
    if web_directory and web_directory.is_dir():
        async def index(request):
            return web.FileResponse(web_directory / "index.html", headers={"Cache-Control": "no-store"})
        app.router.add_get("/", index)
        app.router.add_static("/", web_directory, show_index=False, append_version=True)

    async def lifetime(application):
        task = asyncio.create_task(application[STATE].supervisor()) if supervise else None
        yield
        if task:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
        for adapter in application[STATE].adapters.values():
            adapter.close()
    app.cleanup_ctx.append(lifetime)
    return app
