# 06 — Android Project Structure & Google Play Release Readiness

**Project:** Money Tracker (`com.moneytracker.app`)
**Assessment Date:** 2026-12-08 (Updated after Phase 8 Hardening & Phase 9 Build Verification)
**Official References Checked:**
- [Android Publish Overview](https://developer.android.com/studio/publish)
- [Android App Bundle Guide](https://developer.android.com/guide/app-bundle)
- [Configure Build Variants](https://developer.android.com/build/build-variants)
- [Google Play Console Help — Target API, Data Safety, Financial Features](https://support.google.com/googleplay/android-developer/)

---

## 1. Android Project Structure Evaluation

Money Tracker uses **Capacitor 8 + React 19 + TypeScript (`@money-tracker/core`)**. For a Capacitor hybrid-native app, `apps/web/android/` follows the recommended Capacitor Android project organization:
- `app/src/main/java/com/moneytracker/app/`: Focused native Android classes (`MainActivity`, `MoneyTrackerNativePlugin`, `MoneyTrackerNotificationListener`, `TransactionActionReceiver`, `MoneyTrackerEventBus`).
- `app/src/main/res/`: Day/Night theme resources (`values/`, `values-night/`), `xml/file_paths.xml`, `xml/network_security_config.xml`, branded adaptive vector launcher icon (`drawable/ic_launcher_foreground.xml` + `#059669` emerald background), and splash screen styling.
- **Architectural Recommendation:** Do **NOT** force a native multi-module Gradle hierarchy (`:core`, `:feature:*`) onto a Capacitor project. Business logic and feature modularity already live cleanly in `packages/core` and `apps/web/src/`. Keeping the Android shell lean minimizes build complexity and upgrade friction.

---

## 2. Build Configuration & Official Google Play Requirement Verification

| Setting | Post-Fix Configuration | Google Play Requirement (Dec 2026) | Status |
|---|---|---|---|
| `applicationId` / `namespace` | `com.moneytracker.app` | Must be globally unique on Google Play (verify availability or migrate to a developer-owned reverse-DNS domain such as `vn.sonthai.moneytracker` before first upload) | **ACTION NEEDED BEFORE FIRST UPLOAD** |
| `minSdkVersion` | `24` (Android 7.0) | Broad coverage (98%+ active Android devices) | **PASS** |
| `compileSdkVersion` / `targetSdkVersion` | `36` / `36` (Android 16) | **Android 16 (API 36) or higher** mandatory for all new apps & updates on phones/tablets effective **August 31, 2026** | **PASS** |
| `versionCode` / `versionName` | `1` / `1.0.0` | Monotonically increasing `versionCode` per Play upload | **PASS** |
| Android Gradle Plugin / Gradle / JDK | AGP `8.13.0`, Gradle `8.14.3`, JDK `21.0.10` | Current and API 36 compliant | **PASS** |
| Debug APK (`assembleDebug`) | `apps/web/android/app/build/outputs/apk/debug/app-debug.apk` (**5.34 MB** / `5,601,750` bytes), copied to `money-tracker-debug.apk` | Local installable test artifact | **PASS (VERIFIED ON EMULATOR)** |
| Release AAB (`bundleRelease`) | `apps/web/android/app/build/outputs/bundle/release/app-release.aab` (**2.19 MB** / `2,300,189` bytes — **59% smaller than Debug APK**) | **Signed Android App Bundle (`.aab`)** mandatory for Google Play | **BUILD PASS (UNSIGNED — AWAITING DEVELOPER KEYSTORE)** |
| R8 Code & Resource Shrinking | `minifyEnabled true`, `shrinkResources true`, custom `proguard-rules.pro` keeping Capacitor annotations, `com.moneytracker.app.**`, Jetpack Credentials & Play Auth | Recommended for release security & size | **PASS (`:app:minifyReleaseWithR8` + `:app:lintVitalRelease` PASSED)** |
| Network Security Config | `res/xml/network_security_config.xml` enforcing `cleartextTrafficPermitted="false"`, linked in `AndroidManifest.xml` | HTTPS-only transport hardening | **PASS** |
| Branded Adaptive Launcher Icon | Emerald `#059669` background + vector white/emerald wallet `drawable/ic_launcher_foreground.xml` | Custom branded adaptive icon (no placeholder template icons) | **PASS** |
| Debug vs Release Feature Separation | `BuildConfig.DEBUG` exposed via `getPermissionStatus()`; Bank Simulator UI hidden on native Android Release builds | Release must not expose developer-only test simulators | **PASS** |
| Release Signing Keystore | Wired cleanly in `build.gradle` via gitignored `keystore.properties` or env vars (`RELEASE_STORE_FILE`, etc.); falls back to unsigned build cleanly when absent | Never commit keys/passwords to Git; use Play App Signing + upload keystore | **READY FOR DEVELOPER KEYSTORE** |

---

## 3. Google Play Readiness Checklist

| Category | Item | Current Status | Notes / Required Action |
|---|---|---|---|
| **Identity & Branding** | Application ID (`com.moneytracker.app`) | **WARN** | Confirm availability in Google Play Console before first upload (change to an owned domain if already taken). |
| **Identity & Branding** | App Name (`Money Tracker`) | **PASS** | Clear and descriptive. |
| **Identity & Branding** | Launcher & Adaptive Icons | **PASS (FIXED)** | Replaced Capacitor placeholder icon with custom emerald `#059669` vector wallet adaptive icon (`ic_launcher.xml` / `ic_launcher_round.xml`). |
| **Identity & Branding** | Splash Screen | **PASS** | Uses `Theme.SplashScreen` (`windowSplashScreenBackground` + `postSplashScreenTheme` + branded `@mipmap/ic_launcher`). |
| **Build & Packaging** | Debug APK (`assembleDebug`) | **PASS** | `5.34 MB` APK verified via cold launch, live UI walkthrough, native exports, and restart persistence on Pixel 9 API 37. |
| **Build & Packaging** | Release AAB (`bundleRelease`) | **PASS (UNSIGNED)** | `2.19 MB` R8-minified `.aab` built cleanly with `:app:lintVitalRelease` passing. Must be signed with developer upload keystore before Play upload. |
| **Build & Packaging** | Release Keystore & Play App Signing | **USER ACTION** | No production keystore supplied (never auto-generated or committed). Follow Section 5 below to sign. |
| **Permissions & Policy** | Runtime Permissions (`INTERNET`, `POST_NOTIFICATIONS`) | **PASS** | Least privilege; zero SMS/Call/Contacts/Accessibility permissions. |
| **Permissions & Policy** | `BIND_NOTIFICATION_LISTENER_SERVICE` | **HIGH SCRUTINY** | Permitted only for core user-facing tracking; add an explicit pre-permission prominent disclosure modal before redirecting to Android Notification Access Settings and document clearly in Privacy Policy. |
| **Play Console Forms** | Privacy Policy URL | **USER ACTION** | Publish a public HTTPS privacy policy covering Google Sign-In, optional Google Drive AppData sync, and local-only Notification Listener processing. |
| **Play Console Forms** | Data Safety Form | **USER ACTION** | Declare: Name/Email (authentication), Financial transaction data stored on-device and optionally synced to user's private Google Drive AppData, encrypted in transit (HTTPS), zero third-party ad/analytics sharing. |
| **Play Console Forms** | Web Account / Data Deletion Link | **USER ACTION** | In-app Sign Out + Clear All Data exist; Play Console requires a public web page explaining how users delete their account link and `money-tracker-vault.json` cloud backup. |
| **Play Console Forms** | Financial Features Declaration | **USER ACTION** | Mandatory Play Console declaration; classify as personal expense/budgeting tool (no lending, payment processing, banking custody, or crypto). |
| **Play Console Forms** | OAuth Verification & SHA-1 | **USER ACTION** | Register both **Upload Key SHA-1** and **Play App Signing SHA-1** in Google Cloud Console for Android OAuth Client, and complete OAuth consent verification for `drive.appdata` before public rollout. |
| **Play Console Billing** | Google Play Billing (In-App Subscriptions) | **USER ACTION BEFORE MONETIZING** | `PremiumPlanModal` currently operates in local preview mode (`No charge`). Before charging real users for Premium on Play Store, integrate Google Play Billing Library (`com.android.billingclient:billing`) or remove pricing/upgrade surfaces for an initial free-only v1.0 launch. |
| **Store Listing** | Feature Graphic, Screenshots, Descriptions, Content Rating, Closed Test | **USER ACTION** | Prepare Play Store graphic assets (1024×500 feature graphic, phone screenshots, descriptions, IARC rating) and complete required closed testing track (new personal Play developer accounts require 12+ opted-in testers for 14 days). |

---

## 4. Honest Readiness Classification

| Stage | Verdict | Explanation |
|---|---|---|
| **1. Build-Ready** | **YES** | Verified: Debug APK (`5.34 MB`) and R8-minified Release AAB (`2.19 MB`) compile cleanly against API 36 with `:app:lintVitalRelease` passing. |
| **2. Technically Release-Ready** | **YES (Pending Developer Signing Key)** | All P0/P1 bugs, security controls (PBKDF2 PIN, XSS escaping, `VISIBILITY_PRIVATE`, `network_security_config.xml`, R8), branded adaptive icon, and native Android CSV/PDF exports are implemented and verified. Only the developer's private upload keystore is needed to sign the `.aab`. |
| **3. Policy-Compliant (Current Assessment)** | **NEEDS PRE-SUBMISSION CONSOLE ASSETS** | Architecture follows least-privilege permissions (no SMS/Accessibility), local-only OTP blocking, and `allowBackup="false"`. Before Play submission, you must supply a public Privacy Policy URL, Data Safety form, Account Deletion web URL, Financial Features declaration, prominent pre-permission disclosure for Notification Listener, Google Cloud OAuth verification, and either real Play Billing or free-only launch copy for Premium. |
| **4. Actually Submitted & Approved** | **NO** | Not yet signed with a production upload key, uploaded to Play Console, or reviewed by Google Play. |

---

## 5. Secure Release Keystore Setup & Rebuild Commands

### 5.1 One-Time Upload Keystore Generation (Keep Outside Git!)
```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\keystores" | Out-Null
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkey -v `
  -keystore "$env:USERPROFILE\keystores\money-tracker-upload.jks" `
  -alias moneytracker-upload -keyalg RSA -keysize 2048 -validity 10000
```

### 5.2 Configure Local Signing (`apps/web/android/keystore.properties` — Gitignored)
```properties
storeFile=C:/Users/sondt/keystores/money-tracker-upload.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=moneytracker-upload
keyPassword=YOUR_KEY_PASSWORD
```
*(Alternatively pass `RELEASE_STORE_FILE`, `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`, and `RELEASE_KEY_PASSWORD` as CI environment variables.)*

### 5.3 Rebuild Debug APK & Release AAB Anytime
```powershell
cd c:\Users\sondt\.gemini\antigravity\scratch\money-tracker
npm test
npm run build
cd apps\web
npx cap sync android
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "C:\Users\sondt\AppData\Local\Android\Sdk"
& ".\android\gradlew.bat" -p ".\android" assembleDebug bundleRelease
```
- **Debug APK Output:** `apps/web/android/app/build/outputs/apk/debug/app-debug.apk`
- **Release AAB Output:** `apps/web/android/app/build/outputs/bundle/release/app-release.aab`
