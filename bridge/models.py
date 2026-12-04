from __future__ import annotations

import ipaddress
import json
import os
from pathlib import Path
import uuid


class Problem(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def local_ip(value: str) -> str:
    try:
        address = ipaddress.IPv4Address(value.strip())
    except (ValueError, AttributeError) as exc:
        raise Problem("Enter the stick's private IPv4 address, for example 10.0.1.10.") from exc
    # Explicit RFC1918 ranges; ipaddress.is_private also includes non-LAN ranges.
    if not any(address in ipaddress.ip_network(net) for net in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
        raise Problem("Use a private home-network address for the stick.")
    return str(address)


def short_text(value: object, field: str, maximum: int = 80) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > maximum:
        raise Problem(f"{field} must contain 1–{maximum} characters.")
    return value.strip()


# These were in the user's saved installed-package inventory. Launching may
# still depend on the app's handling of Android TV deep links.
DEFAULT_APPS = [
    {"id": "smarttube", "name": "SmartTube", "target": "org.smarttube.stable"},
    {"id": "netflix", "name": "Netflix", "target": "com.netflix.ninja"},
    {"id": "nordvpn", "name": "NordVPN", "target": "com.nordvpn.android"},
    {"id": "tdt", "name": "TDTChannels", "target": "com.tdtchannels.player"},
    {"id": "rbtv", "name": "RBTV+ (TV)", "target": "com.rblive.tv"},
    {"id": "sportzx", "name": "SportzX", "target": "com.sportzx.live"},
]


class Registry:
    """Persistent device metadata; transport secrets stay in a separate directory."""

    def __init__(self, directory: Path):
        self.directory = directory
        directory.mkdir(parents=True, exist_ok=True)
        self.path = directory / "devices.json"
        self._last_save = None
        self.devices: dict[str, dict] = {}
        if self.path.exists():
            self._last_save = self.path.read_text("utf-8")
            self.devices = {d["id"]: d for d in json.loads(self._last_save)}

    def save(self):
        encoded = json.dumps(list(self.devices.values()), indent=2)
        if encoded == self._last_save:
            return
        temporary = self.path.with_suffix(".tmp")
        temporary.write_text(encoded, "utf-8")
        os.replace(temporary, self.path)
        self._last_save = encoded

    def add(self, data: dict) -> dict:
        kind = data.get("kind", "android_tv")
        if kind != "android_tv":
            raise Problem("Only Google TV / Android TV is supported by this version.")
        host = local_ip(data.get("host", ""))
        if any(device["host"] == host for device in self.devices.values()):
            raise Problem("That stick is already in your home.", 409)
        device = {
            "id": str(uuid.uuid4()), "kind": kind, "host": host,
            "name": short_text(data.get("name"), "Device name"),
            "room": short_text(data.get("room"), "Room"),
            "paired": False, "cec": False,
            "apps": [dict(app) for app in DEFAULT_APPS],
        }
        self.devices[device["id"]] = device
        self.save()
        return device

    def get(self, device_id: str) -> dict:
        if device_id not in self.devices:
            raise Problem("This device has been removed. Return to your home.", 404)
        return self.devices[device_id]

    def update(self, device_id: str, data: dict) -> dict:
        device = self.get(device_id)
        patch = {}
        for field in ("name", "room"):
            if field in data:
                patch[field] = short_text(data[field], field.capitalize())
        if "host" in data:
            host = local_ip(data["host"])
            if any(d["host"] == host and d["id"] != device_id for d in self.devices.values()):
                raise Problem("That address belongs to another device.", 409)
            patch["host"] = host
            if host != device["host"]:
                patch["paired"] = False
        if "cec" in data:
            if not isinstance(data["cec"], bool):
                raise Problem("CEC confirmation must be true or false.")
            patch["cec"] = data["cec"]
        device.update(patch)
        self.save()
        return device

    def add_app(self, device_id: str, data: dict) -> dict:
        device = self.get(device_id)
        if len(device["apps"]) >= 60:
            raise Problem("Remove a shortcut before adding another.")
        target = short_text(data.get("target"), "App package or deep link", 500)
        app = {"id": str(uuid.uuid4()), "name": short_text(data.get("name"), "App name"), "target": target}
        device["apps"].append(app)
        self.save()
        return app
