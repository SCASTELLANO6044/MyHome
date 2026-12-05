# MyHome

An iPhone home-control app with a Google TV / Android TV module for your realme 4K Google TV Stick. Built with React Native and Expo so you can develop and test from Windows. The stick stays connected to your existing non-smart television.

## Install on your iPhone for free — PC can be off

The separate **MyHome Controller** companion is installed and paired on the household's TV stick. It serves the phone interface and sends commands locally on the stick. The Windows bridge and Expo development server are not used by this Home Screen version.

1. On the TV, open **MyHome Controller**. Scan its private QR with the iPhone Camera app and open the link in Safari.
2. In Safari, tap **Share → Add to Home Screen**, enable **Open as Web App** when offered, then tap **Add**. [Apple's instructions](https://support.apple.com/en-az/guide/iphone/iphea86e5236/26/ios/26).
3. Open the **MyHome** icon on your iPhone. The TV companion is already paired. Keep the stick powered and both devices on home Wi-Fi; the PC can be off.

This is the free Home Screen web-app version. It retains the black/silver remote, app icons, navigation, app shortcuts, Settings and standby/wake. Safari does not provide the native iPhone haptic feedback or native Liquid Glass, and microphone recording is unavailable over this local HTTP connection. Browser controls use the frosted-glass fallback. It currently controls the stick hosting the companion; the PC-based version remains available for multi-stick development.

The TV's existing Wireless debugging must stay enabled. After a full restart, if that setting is off, enable it again on the TV; no PC is needed. If the TV forgets the companion's authorization, use **Pair controller again** in the offline remote. If its network address changes, rescan the TV's current QR and update the Home Screen shortcut. The home connection is saved on the iPhone for this TV-hosted mode; the private QR must stay within the household.

Companion source, build instructions and operational details are in [tv-companion/README.md](tv-companion/README.md). Actual iPhone Home Screen installation remains a user step; it cannot be performed from this Windows session.

## PC-based Expo Go preview — no Mac

1. Install [Expo Go](https://apps.apple.com/us/app/expo-go/id982107779) on your iPhone. The App Store app is free. Create a free Expo account if needed.
2. On Windows, open **File Explorer**, paste `C:\Coding\Git Repositories\MyHome` into its address bar, and press Enter. Double-click **Start MyHome.cmd**. A terminal window opens; leave it open while setup finishes.
3. If you are not already signed in, the terminal opens the **Expo sign-in website in your computer’s browser**. Sign in **on that website** with the same Expo account as your iPhone. This is your Expo account, not your Microsoft/Windows account. Return to the terminal and wait for the large QR code. The MyHome instruction page opens after sign-in. Scan its **first QR** with the iPhone camera to open MyHome in Expo Go. Allow local-network access. The phone and computer must use the same home network.
4. In MyHome choose **Connect your home → Scan home connection QR**, then scan the **second QR** on the computer’s page. Alternatively paste the connection code.
5. Open **Living room TV**, request a pairing code, and enter the six letters/numbers displayed on the television. Keep the television on for pairing.

The saved stick is prepared at `10.0.1.10`. If its address has changed, open its device details and update the address, then pair it again. New installations can add a stick using network discovery or manual address entry. Native iPhone testing is still required: an iOS JavaScript bundle is not a signed `.ipa` and is not proof of hardware behavior.

If Windows asks about network access, allow the app on your private home network. If the launcher chooses a VPN or virtual-network address, run `scripts/Start-MyHome.ps1 -AdvertiseHost YOUR_COMPUTER_LAN_IP` in PowerShell instead. Do not use the TV stick’s address for this option.

### Safari option

Scan the **second QR** with the iPhone camera to open the Safari version already connected. It is the same app’s web export, served by the local bridge at `http://YOUR_COMPUTER_LAN_IP:8787`. It needs no Expo account. You can also launch this mode with `Start MyHome.cmd -BrowserOnly`.

Keyboard, navigation, app shortcuts and other remote buttons work through the bridge in Safari. Microphone recording is disabled on this HTTP page because Safari requires a secure context. Use the iPhone app for voice. The browser keeps the home key in memory only, so scan the connection QR again after reloading the browser.

### Stop and restart

Close the Expo terminal to stop the phone development server. Double-click **Stop MyHome.cmd** to stop the bridge started by the launcher. Start it again with **Start MyHome.cmd**. The TV remains paired across restarts. The computer must remain powered on while using this version.

## TV functionality

| Function | Implementation and limits |
| --- | --- |
| Directional navigation, OK, Back, Home, Menu | Android TV Remote v2 buttons. Hold arrows, OK, Home or Menu for a held press. Holding OK supports the existing launcher’s move action. |
| Stick power | Power button at the top right of the remote switches between Turn off and Turn on. It puts the stick in standby and wakes it again without requiring HDMI-CEC. Uses explicit sleep/wake commands on the existing authorized connection and waits for the Remote Service to confirm the state. The stick must stay powered and connected. |
| Playback | Play/pause, play, pause, stop, rewind, fast forward, previous, next; the active app must handle the key. |
| iPhone keyboard | Send Unicode text, Delete and Enter after selecting a TV text field. Some TV apps/keyboard screens handle input differently. |
| Voice search | Native iPhone records up to 14 seconds of 8 kHz, 16-bit mono WAV and sends it to the stick’s assistant if the Remote Service negotiates voice support. Recording is canceled on leaving the screen or backgrounding. No speech is stored by MyHome after the request. The TV’s assistant may use its usual online services. |
| App shortcuts | SmartTube, Netflix, NordVPN, TDTChannels, RBTV+ (TV) and SportzX, with their original installed-app icons bundled for offline use. Add/remove shortcuts by package name or deep link. On the existing stick, package shortcuts use its already-authorized debugging connection because the disabled Google launcher cannot handle package links. Other devices use Remote v2 app links unless configured for direct launching. No app installation is performed. |
| Settings and search | Settings opens the stick's system Settings screen directly over its existing authorized connection. Search sends the standard remote search key. Navigate both interfaces with the remote. |
| Live TV and extra keys | Channel, guide, digits, information, captions, and color buttons; the active app must implement them. |
| TV power, volume, mute, input | Opt-in HDMI-CEC controls in Device details. Commands can affect only the stick’s internal volume/standby on some hardware. Must be verified with the actual television. |
| Infrared buttons | An iPhone has no IR transmitter. If the stock remote uses IR for the television, those buttons require an external IR device and its own adapter. |
| Multiple home devices | Multiple independent Google TV/Android TV sticks, named and grouped by room. Other device categories need additional modules. |

This controls the existing TV interface; it does not reproduce streaming apps inside the iPhone, mirror protected video, change firmware, or bypass a subscription. Full equivalence to the physical remote cannot be claimed until hardware-specific buttons have been tested.

## Architecture and local data

- `mobile/`: native React Native screens, iOS SF Symbols, secure home-key storage, a black-and-silver palette, discovery/pairing flows and explicit demo mode.
- `bridge/`: authenticated local HTTP API, persistent device registry, and an Android TV Remote v2 adapter. The protocol works without ADB or developer settings. The existing launcher and TV apps are untouched.
- `bridge/data/`: private home key, device metadata and TV pairing certificates; excluded from Git and never served with the public app files. The generated `connect.html` contains the home key; keep it private.
- `scripts/`: Windows launch/stop helpers. No scheduled tasks, automatic startup changes or router configuration.

Use the initial bridge only on trusted home Wi-Fi. The iPhone-to-computer connection uses an HTTP bearer key, so it is not encrypted within the LAN. The bridge-to-TV connection uses the paired protocol’s TLS. Do not expose port 8787 or Metro port 8081 to the internet. A production release should replace the test bridge’s HTTP transport with authenticated, trusted TLS.

New device types implement the adapter boundary in `bridge/adapters.py`, register their kind in the registry, and add an appropriate phone control surface. Unsupported device categories are not shown as working modules.

For sticks whose replacement launcher cannot handle `market://launch` links, the optional private `bridge/data/shortcuts.json` specifies `adb_path` (an existing Android Platform Tools executable) and `devices` (a mapping of each stick's private IP to its verified `ro.serialno`). The current household's stick is configured. The bridge selects an already-authorized attached device at that IP, including a changing wireless port discovered by mDNS, checks its serial, resolves the installed app's launch activity and starts that activity. It never pairs, enables debugging, changes ports, installs an app, or sends arbitrary shell input. If that existing debugging connection becomes unavailable, shortcuts show a recovery message; ordinary paired remote buttons continue using Remote v2.

## Development and validation

The interface uses near-black backgrounds, graphite glass surfaces, platinum text and silver actions. Native Apple Liquid Glass is enabled only when the iOS 26+ API and build support are available; other devices use dark frosted surfaces. Reduce Transparency replaces glass with opaque graphite. Button feedback stays visually steady with the existing haptics. See [Expo's versioned glass documentation](https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/). After updating, press **r** in the Windows Expo terminal to reload the iPhone app.

Requires Node.js supported by Expo SDK 58 and Python 3.11+. The included launcher installs into this project’s local virtual environment.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
cd mobile
npm run check
npm test
npx expo install --check
npm run export:web
npx expo export --platform ios --output-dir dist-ios
```

Validated locally: 45 bridge tests; 6 mobile tests covering the connection client and recording cleanup; strict TypeScript; Expo lint; Expo dependency alignment; web and iOS JavaScript exports; browser interactions at phone size. Automated unit tests use an injected transport. Separate actual-device checks opened all six shortcuts and system Settings and confirmed both standby and wake through the running bridge. Voice recording, device reconnection and HDMI-CEC responses still require the iPhone/TV test. Browser screenshots are not native iOS evidence.

The framework’s fingerprint tool uses a patched `minimatch` override. The final npm audit reported zero known vulnerabilities.

For a standalone signed iPhone app later, `mobile/eas.json` contains preview and production profiles. [EAS cloud builds](https://docs.expo.dev/build/introduction/) can build iOS from Windows, but device distribution requires your own Apple signing credentials and the applicable Apple Developer membership. No paid build or distribution has been started.
