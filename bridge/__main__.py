import argparse
import base64
import json
from pathlib import Path
import secrets
import socket
import os
import sys
import qrcode
from qrcode.image.svg import SvgPathImage

from aiohttp import web
from .server import create_app


def lan_address():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("192.0.2.1", 80))
            return sock.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def main():
    parser = argparse.ArgumentParser(description="MyHome local TV connection service")
    parser.add_argument("--bind", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8787)
    parser.add_argument("--advertise-host", default=None, help="This computer's private IPv4 address, if auto-detection picks the wrong adapter")
    parser.add_argument("--data", type=Path, default=Path(__file__).parent / "data")
    parser.add_argument("--instance-id", default=None, help=argparse.SUPPRESS)
    args = parser.parse_args()
    args.data.mkdir(parents=True, exist_ok=True)
    token_file = args.data / "home.key"
    if not token_file.exists():
        token_file.write_text(secrets.token_urlsafe(32), "utf-8")
    token = token_file.read_text("utf-8").strip()
    host = args.advertise_host or lan_address()
    address = f"http://{host}:{args.port}"
    code = base64.urlsafe_b64encode(json.dumps({"url": address, "token": token}).encode()).decode().rstrip("=")
    setup_url = f"{address}/#setup={code}"
    qr = qrcode.make(setup_url, image_factory=SvgPathImage).to_string(encoding='unicode')
    expo_qr = qrcode.make(f"exp://{host}:8081", image_factory=SvgPathImage).to_string(encoding='unicode')
    # Local setup page is deliberately not served over the network: it contains
    # the home key. It is generated outside the publicly served web export.
    setup = args.data / "connect.html"
    setup.write_text(f'''<!doctype html><meta charset="utf-8"><title>Connect MyHome</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{{font:18px system-ui;max-width:640px;margin:64px auto;padding:24px;color:#17233a;background:#f3f5f8}}
textarea{{width:100%;height:160px;font:16px monospace;box-sizing:border-box;padding:16px}}
button{{font:inherit;padding:14px 22px;background:#234db5;color:white;border:0;border-radius:12px;cursor:pointer}}
</style><h1>MyHome on your iPhone</h1><h2>1. Sign in on your Windows computer</h2>
<ol><li>Open <strong>File Explorer</strong>. Paste <code>{Path(__file__).resolve().parents[1]}</code> into its address bar and press Enter.</li>
<li>Double-click <strong>Start MyHome.cmd</strong>. It opens a terminal window. Leave that window open.</li>
<li>The terminal opens an <strong>Expo sign-in page in your computer’s web browser</strong>. Sign in on that web page with the same Expo account you use on your iPhone.</li>
<li>Return to the terminal. Wait until it displays a large QR code. If it shows your Expo username without asking you to sign in, you are already signed in.</li></ol>
<p>There is no sign-in form on this MyHome instruction page. You do not need your Microsoft or Windows password.</p>
<h2>2. Open MyHome on your iPhone</h2><p>Open Expo Go and sign in with that same Expo account. Then open the iPhone Camera app, point it at the QR below, and tap the banner to open MyHome in Expo Go. Keep the Windows terminal open.</p><div style="max-width:320px;background:white">{expo_qr}</div>
<h2>3. Connect your home</h2><p>In MyHome, choose Connect your home → Scan home connection QR, then scan this second code.</p>
<div style="max-width:320px;background:white">{qr}</div><p>For Safari testing without Expo, scan this second code directly with your iPhone camera. It opens the browser version already connected.</p>
<textarea id="code" readonly>{code}</textarea><p><button onclick="navigator.clipboard.writeText(document.getElementById('code').value)">Copy connection code</button></p>
<p>Home address: {address}<br>Keep this code private. Your computer must stay on while you use the remote.</p>
<p>For Safari testing, open <a href="{setup_url}">{address}</a> on your iPhone. Microphone recording requires the native app or trusted HTTPS.</p>''', "utf-8")
    print(f"MyHome is listening at {address}")
    print(f"Open {setup.resolve()} locally to copy your private connection code.")
    print("Use only on your trusted home Wi-Fi. Do not forward this port on your router.")
    if args.instance_id:
        runtime = Path(__file__).parents[1] / ".runtime"
        runtime.mkdir(exist_ok=True)
        (runtime / "bridge-process.json").write_text(json.dumps({"id": os.getpid(), "instance": args.instance_id, "path": sys.executable}), "utf-8")
    web.run_app(create_app(args.data, token, web_directory=Path(__file__).parents[1] / "mobile" / "dist"), host=args.bind, port=args.port, access_log=None, print=None)


if __name__ == "__main__":
    main()
