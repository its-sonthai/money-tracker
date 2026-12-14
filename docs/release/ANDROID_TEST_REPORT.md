# Money Tracker — Android Native Testing Report

**Execution Timestamp:** 2026-12-14T12:38:08+07:00 – 12:39:37+07:00  
**Test Device:** Android Emulator `emulator-5554` (`Pixel_9`, `sdk_gphone16k_x86_64`, **Android 17 / API 37**, `x86_64` 16KB page size, `1080×2424`)  
**Artifacts Tested:**
- Debug APK: `apps/web/android/app/build/outputs/apk/debug/app-debug.apk` (**5,604,979 bytes / 5.35 MB**)
- Release AAB: `apps/web/android/app/build/outputs/bundle/release/app-release.aab` (**2,307,333 bytes / 2.20 MB**, R8 minified & shrunk, unsigned pending developer keystore)

---

## 1. Executed Android Build, Unit & Live Emulator Test Cases

| ID | Category | Test Case | Expected Result | Observed Result | Status |
|---|---|---|---|---|---|
| **AND-01** | Build & Sync | `npx cap sync android` + `gradlew testDebugUnitTest assembleDebug bundleRelease` | Syncs fresh `dist`, passes JUnit + `lintVitalRelease` + R8 minification | `BUILD SUCCESSFUL in 1m 15s`; 4/4 JUnit tests passed; APK `5.35 MB`; AAB `2.20 MB` | **PASS** |
| **AND-02** | Installation | `adb install -r app-debug.apk` on Pixel 9 API 37 | Streamed install succeeds cleanly | `Performing Streamed Install — Success` | **PASS** |
| **AND-03** | Cold Startup | `am force-stop` + `am start -W com.moneytracker.app/.MainActivity` | App launches cleanly with branded theme & zero crash | `LaunchState: COLD`, `TotalTime: 1840ms`, `WaitTime: 1844ms`, clean dark-mode launch ([15_android_emulator_launch.png](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/docs/release/screenshots/15_android_emulator_launch.png)) | **PASS** |
| **AND-04** | Lifecycle (Background & Resume) | Press `KEYCODE_HOME`, wait 2s, relaunch `MainActivity` | App resumes smoothly (`HOT`) without reloading or crashing | `LaunchState: HOT`, `TotalTime: 277ms`, `WaitTime: 295ms` | **PASS** |
| **AND-05** | Lifecycle (Rotation) | Rotate portrait → landscape (`user_rotation 1`) → portrait (`user_rotation 0`) | Process stays alive (`pidof` intact), zero crash | PID `20529` remained live, `0` crashes in logcat | **PASS** |
| **AND-06** | Memory Footprint | `dumpsys meminfo com.moneytracker.app` after launch + lifecycle | Reasonable WebView memory footprint | `TOTAL PSS: 119,935 KB (~117.1 MB)`, `Java Heap: 16,252 KB`, `Native Heap: 20,052 KB`, `TOTAL RSS: 280,344 KB` | **PASS** |
| **AND-07** | Logcat Crash & Privacy Check | Inspect last 200 logcat lines for FATAL/ANR or OTP/PIN leaks | `0` crash lines, `0` sensitive log lines | `CRASH_LINES: 0`, `SENSITIVE_LOG_LINES: 0` | **PASS** |
| **AND-08** | Manifest & Permissions | `dumpsys package com.moneytracker.app` + `AndroidManifest.xml` inspection | `minSdk=24`, `targetSdk=36`, `versionCode=1`, `allowBackup=false`, least-privilege permissions | Confirmed `versionCode=1 minSdk=24 targetSdk=36`; permissions: `INTERNET`, `POST_NOTIFICATIONS` (+ Android 17 auto-compat `ACCESS_LOCAL_NETWORK`); `allowBackup="false"`, `cleartextTrafficPermitted="false"`, `TransactionActionReceiver` `exported="false"` | **PASS** |
| **AND-09** | Native Notification Listener Unit Logic | JUnit `MoneyTrackerNotificationListenerTest` (accented VN OTP, promo filter, hyphenated date + 4 bank formats) | Blocks accented OTP (`Mã xác thực`), ignores promos, parses `215,000 VND` (not `12`) | **3/3 JUnit tests PASSED** (`0.035s`) | **PASS** |
| **AND-10** | Live NotificationListenerService & ActionReceiver on Device | Post real banking notifications from allowlisted bank packages (`com.VCB`, `com.mbmobile`), tap One-Tap action & `RemoteInput` when app is killed | Live OS notification interception & cold-process persistence | **BLOCKED** — Real Vietnamese banking apps are not installed on emulator and `MoneyTrackerEventBus` is in-memory only (process-death loss risk logged as `DEF-05`, P1) | **BLOCKED** |
| **AND-11** | Native Android Database / SQLCipher | Test SQLite/SQLCipher init, encryption, migration, corruption recovery | Encrypted native DB persistence | **NOT APPLICABLE / GAP** — Runtime persists in WebView `localStorage`, NOT SQLite/SQLCipher (`database/schema.sql` is unused at runtime; logged as `DEF-07`, P1) | **FAIL** |
| **AND-12** | Device Reboot & Upgrade Migration | Reboot emulator & upgrade install from previous release version | Data survives reboot & upgrade | **NOT TESTED** (not executed in automated emulator run) | **NOT TESTED** |
| **AND-13** | Google Sign-In & Drive AppData Sync on Android | Sign in via Credential Manager & sync `money-tracker-vault.json` | OAuth token + Drive sync | **BLOCKED** (no `google-services.json` or registered Play/Cloud Console SHA-1 OAuth client) | **BLOCKED** |

---

## 2. Exact Commands to Execute Blocked Android Live Notification Tests
```powershell
# 1. Enable Notification Listener access for Money Tracker on emulator/device:
adb shell cmd notification allow_listener com.moneytracker.app/com.moneytracker.app.MoneyTrackerNotificationListener
# 2. Verify active listener binding:
adb shell dumpsys notification --noredact | findstr MoneyTrackerNotificationListener
# 3. Monitor live logs for crashes or leaks during manual Bank Simulator & notification shade action tests:
adb logcat -s AndroidRuntime:E MoneyTrackerNative:V
```
