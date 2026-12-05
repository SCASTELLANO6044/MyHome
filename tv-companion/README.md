# MyHome TV controller

Separate Android companion for the household's confirmed realme / SkyworthDigital Android 14 stick (armeabi-v7a). It is installed alongside the existing TV home screen and apps. No Apple account, signing subscription, hosted cloud service or PC relay is required by the phone's Home Screen client.

The installed app is `local.myhome.companion`. Open **MyHome Controller** on the TV, scan its private QR with the iPhone Camera, open Safari, then choose Share → Add to Home Screen → Open as Web App → Add. Pairing has already been completed for this household.

The foreground service serves the bundled production web export on the TV's private Wi-Fi address, port 8787. A partial wake lock keeps the controller reachable while the display is in standby. A boot receiver requests service startup, but full cold-boot recovery was not tested. Wireless debugging must remain enabled; this firmware may require enabling it again after a restart. Home Screen installation/reopening on the user's actual iPhone is the remaining manual acceptance check.

## Local access

- The companion generates its own Android debugging key in app-private storage and pairs it to this same stick using a one-time TV code. No Windows debugging key or existing Remote v2 certificate is copied.
- The local debugging client uses an app-private filesystem socket, not an unauthenticated localhost TCP control port. It only connects to this stick's loopback endpoint and verifies its build fingerprint.
- Phone API calls require the separate random home key displayed in the TV QR. The server checks browser origin, accepts only private/loopback clients and exposes fixed actions. It has no arbitrary shell-command endpoint.
- App package/component inputs are constrained. User text is quoted before passing to Android input. Static paths are canonically decoded and checked; Expo's scoped font directories are supported without allowing traversal.
- The controller uses authenticated HTTP on trusted home Wi-Fi. Do not expose it through router port forwarding. The QR and saved phone connection grant household control; keep them private.
- Foreground/network/wake-lock permissions support the local controller. No accessibility service, device administrator, overlay, root, PC credential import or secure-settings grant is requested.

The bundled native debugging client comes from a pinned LADB repository revision. Its upstream source, hash and Apache license are in `vendor/`; ZXing supplies QR generation. License files are also bundled in the APK. The application does not include ads, telemetry or external runtime network services.

## Build

Export the current phone UI from `mobile` with `npm run export:web`. From the repository root, run:

```powershell
.\.venv\Scripts\python.exe tv-companion/build.py --toolchain "C:\Users\scast\OneDrive\Documentos\ChatGPT\Smart TV\tools"
```

The existing Android tools and JDK are reused. Output is `build/myhome-tv-controller.apk`, signed by the local key in the ignored root `.runtime` directory. The script verifies the signature and never installs or pairs automatically. Native source and build settings are separate from the existing TV launcher.

The build copies the complete production phone bundle, a Home Screen manifest, app icon and Apple web-app metadata into APK assets. The manifest intentionally falls back to the installation document's URL, preserving the private setup fragment. TV-mode phone connections also persist in browser storage, restore before network I/O and retry after Wi-Fi interruptions. Ordinary PC browser previews remain memory-only.

## Validation and limits

The current companion is installed and paired with its own local key. Real TV tests passed with both the Windows MyHome bridge and the PC debugging server stopped: six requested app launches, Settings, standby/wake, navigation and held OK. Unauthorized and cross-origin API calls were rejected. Native default and 1.3× text setup captures were inspected; D-pad focus was verified and the original TV text size restored. The browser connection survived a full reload, and real browser power actions controlled the stick.

A regression caught blocked `@expo` font paths; canonical asset-path tests and a live byte-for-byte font response check now pass, and recaptured web screenshots show the icon glyphs. The reviewer scored that fix resolved. These are native TV and desktop WebKit checks, not proof of actual iPhone Home Screen acceptance.

The free Safari client uses frosted browser surfaces, has no native iPhone haptics, and cannot record microphone audio on local HTTP. The companion's keyboard follows Android's `input text` character support rather than promising every Unicode input method. It currently hosts its own stick; adding other devices needs further adapters. Cold boot and a changed router address need separate device checks. Standby/wake does not cut physical power, and external television power/volume depend on HDMI-CEC or a separate IR accessory.
