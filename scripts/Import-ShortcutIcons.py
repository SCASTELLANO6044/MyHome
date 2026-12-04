"""Copy the installed apps' original launcher artwork; never redraw their marks."""
import argparse
import binascii
import hashlib
import json
from pathlib import Path
import struct
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument("--backup", type=Path, required=True)
parser.add_argument("--smarttube-apk", type=Path, required=True)
args = parser.parse_args()
destination = Path(__file__).resolve().parents[1] / "mobile/assets/shortcuts"
destination.mkdir(parents=True, exist_ok=True)
sources = [
    ("smarttube", "org.smarttube.stable", "res/3a.png"),
    ("netflix", "com.netflix.ninja", "res/mipmap-xxhdpi-v4/ic_launcher.png"),
    ("nordvpn", "com.nordvpn.android", "res/mipmap-xxxhdpi-v4/ic_launcher.png"),
    ("tdtchannels", "com.tdtchannels.player", "res/mipmap-xxxhdpi-v4/ic_launcher.png"),
    ("rbtv", "com.rblive.tv", "res/5p.png"),
    ("sportzx", "com.sportzx.live", "okhttp3/dw"),
]
provenance = {}
for name, package, resource in sources:
    apk = args.smarttube_apk if name == "smarttube" else args.backup / package / "base.apk"
    with zipfile.ZipFile(apk) as archive:
        original = archive.read(resource)
    origin = f"Original {package} launcher artwork copied from the household's installed APK export, entry {resource}."
    # Preserve encoded pixels and include source information in the image itself.
    if original.startswith(b"\x89PNG\r\n\x1a\n"):
        extension = "png"
        payload = b"Source\0" + origin.encode("latin-1")
        chunk = b"tEXt" + payload
        metadata = struct.pack(">I", len(payload)) + chunk + struct.pack(">I", binascii.crc32(chunk) & 0xffffffff)
        assert original[-8:-4] == b"IEND"
        output = original[:-12] + metadata + original[-12:]
    else:
        assert original[:4] == b"RIFF" and original[8:12] == b"WEBP"
        extension = "webp"
        payload = ('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" dc:source="' + origin + '"/></rdf:RDF></x:xmpmeta>').encode()
        # Set the XMP flag in an extended WebP header, leaving the VP8L pixels intact.
        bits = struct.unpack('<I', original[21:25])[0]
        width, height = (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1
        header = b'VP8X' + struct.pack('<I', 10) + b'\x14\0\0\0' + (width-1).to_bytes(3, 'little') + (height-1).to_bytes(3, 'little')
        metadata = b'XMP ' + struct.pack('<I', len(payload)) + payload + (b'\0' if len(payload) % 2 else b'')
        body = b'WEBP' + header + original[12:] + metadata
        output = b'RIFF' + struct.pack('<I', len(body)) + body
    (destination / f"{name}.{extension}").write_bytes(output)
    provenance[f"{name}.{extension}"] = {
        "origin": origin, "package": package, "archive_entry": resource,
        "original_sha256": hashlib.sha256(original).hexdigest(),
        "output_sha256": hashlib.sha256(output).hexdigest(),
        "pixel_changes": False,
    }
(destination / "provenance.json").write_text(json.dumps(provenance, indent=2) + "\n", encoding="utf-8")
print(f"Copied {len(sources)} original app icons with source metadata.")
