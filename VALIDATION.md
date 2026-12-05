# Validation — 4 December 2026

- 23 bridge tests passed, including authentication, private-address validation, independent devices, pairing failures, CEC gating, held-key release on cancellation, voice WAV validation and the reconnect-owner regression.
- 6 mobile tests passed, including released-recorder cleanup, synchronous stop, and cleanup error handling. Strict TypeScript, Expo lint and Expo SDK dependency alignment passed.
- Web and iOS JavaScript exports succeeded. This does not constitute a native signed build or iPhone execution.
- npm audit reported zero known vulnerabilities after patching the fingerprint tool's minimatch dependency.
- Windows launcher start/stop/restart was exercised successfully. The bridge records its actual worker PID and a unique instance marker so the stop helper targets only its own service.
- The saved TV stick's remote service was reachable at 10.0.1.10:6466.
- Browser checks covered demo navigation, held OK, Unicode text entry flow, app switching, extra controls, device settings, authenticated loading from the real bridge, and the real unpaired-device screen. No browser console errors appeared in the final connection check.
- An independent code review found reconnect ownership and voice lifecycle issues; both original findings and the reported spinner regression were scored resolved after fixes.

## Still to validate on the iPhone and TV

Expo Go sign-in, camera scanning, iPhone permissions, native navigation/gestures, light/dark appearance and Dynamic Type, actual on-screen TV pairing, voice recording and assistant response, Wi-Fi reconnect behavior, app-specific key handling, and HDMI-CEC power/volume/input behavior. No complete physical-remote-equivalence claim is made.

The saved screenshots under `.impeccable/review/` are browser captures, not iOS simulator or device captures. The design review's native visual verdict remains pending device testing.

## iPhone recorder error follow-up

The user confirmed that Expo Go opens the app and the phone connects, then reported unhandled native shared-object errors. Recorder cleanup previously read `recorder.uri` after an asynchronous stop/reset, allowing Expo's automatic release to occur first. Cleanup now uses a cached file path, skips native access after unmount, invokes stop before yielding while mounted, and handles disposal failures without rejecting. Unsupported/demo/web controls no longer create an unused recorder. Lint, TypeScript, all 6 mobile tests, and both platform exports passed. The error fix still requires the user's iPhone retest.

## iPhone device-details button follow-up

After confirming the recorder errors stopped, the user reported that the remote’s three-dot header button did not respond on iPhone. The iOS header now uses the installed native stack navigator’s native bar-button API with an SF Symbol and direct DeviceDetails navigation, replacing the embedded React Native Pressable. Web/Android retain their existing button. Lint, TypeScript, and both platform exports passed; the native interaction still needs the user’s iPhone retest.

The user subsequently reported that the native header button still did not respond. That approach is superseded: both header-item options are explicitly cleared, including during Fast Refresh, and a labelled Device details button is placed directly below the remote's connection status. The button is available for paired, unpaired and offline devices and uses the ordinary screen-content button path. Lint, TypeScript and both exports passed. In the browser demo, the replacement button opened the correct form, saved an edited device name, returned to the remote, and reopened the form with the saved name. No browser console errors appeared. A valid 390 × 844 browser capture is saved as `web-phone-details-button.jpg`. Native confirmation remains pending the user's next test.

## Remote press feedback follow-up

The user confirmed Device details works and asked to keep the slight vibration while removing the UI blink. Quick key/text/launch actions no longer toggle the shared loading state, and momentary pressed opacity/color changes were removed from buttons, rows, number keys and the OK pad. Existing short/held haptic feedback remains, and ordinary buttons/rows now provide the same light selection feedback. The in-flight request guard and setup/voice loading states remain.

Lint, TypeScript, all 6 mobile tests and both exports passed. A separate local simulated TV delayed commands for four seconds. Browser inspection confirmed identical control opacity, colors and relative positions before, during and after a short command and during a held OK press. The simulated transport received Home, OK and held OK exactly once, with no extra short press after the hold. No browser errors appeared. No real TV was contacted by this check. Actual iPhone feel and haptics remain subject to the user's retest.

## Black, silver and Liquid Glass restyle

Replaced the blue/light palette with a fixed black, graphite and silver system, including the original app icon. Added SDK-compatible Expo glass, blur and gradient packages. Native glass is guarded by both availability checks; unsupported devices use dark blur, and iOS Reduce Transparency uses an opaque surface. Decorative material layers do not receive taps; quick controls retain static press styling and haptics. Device details remains a labelled button below remote status.

Final lint, TypeScript, all 6 mobile tests, and web/iOS JavaScript exports passed. Valid 390 × 844 web captures of home, remote and details are saved under `.impeccable/review/black-silver-*-web.jpg`. Demo OK, Apps and Device details interactions worked, with no browser error logs. The finish reviewer found the web fallback competent and confirmed the background seam was resolved. The formal native disposition is `recapture`: actual iPhone material appearance, large text, Reduce Transparency, haptics and held commands still require the user's device test. Browser screenshots and an exported iOS bundle do not establish native approval.

The optional asset-provenance scan could not run because its engine cache is unavailable in this environment. The original app icon has its source recorded in both PNG metadata and `mobile/assets/provenance.json`; no external artwork was added.

## App shortcut repair

The production error log showed rejected `market://launch?id=...` requests. The existing TV project's records confirm the Google launcher that normally handles those links is disabled for its replacement home screen. A read-only installed-package check also found SmartTube is `org.smarttube.stable`, rather than the old configured package. Updated the default, demo and existing household shortcut without overwriting other shortcuts.

Added optional direct package launching through the stick's existing authorized debugging connection. Private configuration pins its serial to the registered IP. The launcher selects an attached device at that address (or a matching attached mDNS service), verifies the hardware serial, resolves LEANBACK/ordinary launcher activity, and uses an explicit component. Target and component validation prevent arbitrary shell input. Missing apps, identity changes, disconnected debugging and Android launch errors are reported. No TV settings, launcher files, apps or pairing permissions were changed.

All 33 bridge tests, 6 mobile tests, lint, typecheck and both exports passed. Restarted only the recorded MyHome bridge process and preserved the home key and Remote v2 pairing. Actual production API checks opened SmartTube, Disney+, Movistar Plus+, DAZN, TDTChannels and MX Player and independently confirmed each Android `topResumedActivity`; returned the stick to SmartTube. The final launch uses the existing TV home's NEW_TASK/RESET_TASK_IF_NEEDED behavior and allows brief package-manager delays during cold starts, with a 12-second operation bound and an explicit timeout message. Remote Service's IME-based current-app report can lag for apps without keyboard focus, so that report was not used as the acceptance criterion. Result recorded in `.runtime/shortcut-verification.json`.

## Requested shortcut list and original icons

Updated the household's saved shortcuts, new-device defaults and demo to SmartTube, Netflix, NordVPN, TDTChannels, RBTV+ (TV) and SportzX, in that order. The existing TV apps were not installed, removed or reconfigured. Copied each app's original launcher artwork from its APK export, preserving image pixels. Source records, image metadata and SHA-256 values are under `mobile/assets/shortcuts`; `scripts/Import-ShortcutIcons.py` reproduces the copies from the saved exports. Images are bundled rather than fetched online. Unknown custom shortcuts keep a generic icon.

Added 36 pt artwork to the existing glass rows with decorative images hidden from accessibility. Labels, separate remove actions, haptics and static press appearance remain. Lint, typecheck, all 6 mobile tests, 33 bridge tests and both exports passed. All six requested apps opened through the authenticated production bridge and their foreground activities were verified on the stick; returned the TV to SmartTube. Valid 390 × 844 web captures of the shortcut list are `shortcut-icons-top-web.jpg` and `shortcut-icons-bottom-web.jpg` under `.impeccable/review`. All icon images decoded, the demo SportzX action worked and browser error logs were empty. This covers browser fallback rendering and TV launches; native iPhone icon appearance awaits reload and user inspection.

## More / Settings button repair — December 5, 2026

The button sent the standard Settings key, which this stick did not open. For the already-configured household TV, it now resolves the fixed `android.settings.SETTINGS` action and opens that Settings activity using the existing authorized connection. Configuration, device selection, serial verification and bounded subprocess behavior are shared with app shortcuts. Unconfigured TVs retain the standard key path. Missing activities, Android launch errors and timeouts are reported without silently retrying an ignored key; ordinary remote buttons retain their existing transport and haptics.

All 38 bridge tests passed, including Settings dispatch, standard-key fallback, explicit failures and the existing app-shortcut regressions. Reloaded the recorded MyHome bridge and preserved pairing. The authenticated production `key/settings` request opened `com.android.tv.settings/.MainSettings` on the actual stick, confirmed by its foreground activity and recorded in `.runtime/settings-verification.json`. The idle debugging service needed its existing connection restored during verification; no other attached sessions were present. No TV settings values, app installs, launcher files or pairing permissions were changed. No mobile code or visual behavior changed in this repair.

## Original running state at handoff

The final local bridge is running on port 8787 with the known stick registered but unpaired. The temporary Expo development server was stopped so the Windows launcher can start it after the user's own Expo sign-in. No paid build, cloud distribution, firmware change, app installation on the TV, or new TV pairing was performed.
