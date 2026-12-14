# Money Tracker — Compatibility Testing Report

**Execution Timestamp:** 2026-12-14T12:39:37+07:00

---

## 1. Android OS Compatibility Matrix

Configured SDK bounds: `minSdkVersion = 24` (Android 7.0), `compileSdkVersion = 36` (Android 16), `targetSdkVersion = 36` (Android 16).

| Android Version | API Level | Environment Available | Test Status | Evidence / Notes |
|---|---|---|---|---|
| **Android 10** | API 29 | None (AVD not installed) | **BLOCKED** | Requires Android 10 AVD or Firebase Test Lab |
| **Android 11** | API 30 | None (AVD not installed) | **BLOCKED** | Requires Android 11 AVD or Firebase Test Lab |
| **Android 12** | API 31 | None (`PendingIntent` mutability boundary) | **BLOCKED** | Code verified (`FLAG_IMMUTABLE` / `FLAG_MUTABLE` guarded by `SDK_INT >= S`), runtime not executed |
| **Android 13** | API 33 | None (`POST_NOTIFICATIONS` runtime permission boundary) | **BLOCKED** | Code verified (`SDK_INT >= TIRAMISU` guard in `MoneyTrackerNativePlugin`), runtime not executed |
| **Android 14** | API 34 | None (AVD not installed) | **BLOCKED** | Requires Android 14 AVD or Firebase Test Lab |
| **Android 15** | API 35 | None (Edge-to-edge enforcement boundary) | **BLOCKED** | Edge-to-edge insets handled in `MainActivity.java`; runtime verified on API 37 only |
| **Android 16** | API 36 | None (Target SDK) | **BLOCKED** | Compiled & lint-checked against `compileSdk 36`; runtime AVD not installed |
| **Android 17** | API 37 | **Pixel 9 AVD (`emulator-5554`, 16KB page size x86_64)** | **PASS** | Cold start `1.84s`, hot resume `277ms`, rotation OK, `0` crashes, `117 MB` PSS RAM, edge-to-edge & dark mode verified |

## 2. Web Browser & Viewport Compatibility Matrix

| Platform / Viewport | Environment | Status | Evidence |
|---|---|---|---|
| Desktop Chrome (`1440×900`) | Headless Chrome | **PASS** | `scrollWidth=1434 <= 1440`, `0` console errors |
| Tablet Chrome (`768×1024`) | Headless Chrome | **PASS** | `scrollWidth=762 <= 768`, `0` console errors |
| Mobile Chrome (`360×800`, `390×844`, `430×932`) | Headless Chrome | **PASS** | `0px` horizontal overflow on all 3 mobile widths |
| Safari / iOS WebKit / Native iOS Swift | Unavailable on Windows | **NOT TESTED** | Requires macOS + Xcode + iOS Simulator/Device |

## 3. Recommended Multi-API Matrix Setup (Before Production Rollout)
```powershell
# Install minimum-critical AVDs (API 29, API 33, API 36) via Android sdkmanager:
sdkmanager "system-images;android-29;google_apis;x86_64" "system-images;android-33;google_apis;x86_64" "system-images;android-36;google_apis;x86_64"
# Or upload signed app-debug.apk / app-release.aab to Firebase Test Lab Robo test across physical devices.
```
