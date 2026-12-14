# Money Tracker — Google Play Release Readiness Assessment

**Assessment Date:** 2026-12-14  
**Package:** `com.moneytracker.app` · `versionCode 1` · `versionName 1.0.0`

---

## 1. Technical Requirements Verification

| Requirement | Current Implementation | Status |
|---|---|---|
| **Android App Bundle (`.aab`)** | `apps/web/android/app/build/outputs/bundle/release/app-release.aab` (**2.20 MB**) built via `:app:bundleRelease` | **PASS (Build Verified)** |
| **Release Signing Configuration** | Wired in `build.gradle` via gitignored `keystore.properties` or CI env vars (`RELEASE_STORE_FILE`, etc.); currently **unsigned** (no developer keystore present) | **BLOCKED (User Keystore Needed)** |
| **Application ID Uniqueness** | `com.moneytracker.app` — generic ID; verify Play Console availability or migrate to owned reverse-DNS domain before first upload | **ACTION REQUIRED** |
| **Version Code / Name** | `versionCode 1`, `versionName "1.0.0"` | **PASS** |
| **Target API Level** | `compileSdk 36`, `targetSdk 36` (Android 16) — meets Google Play's August 2026+ API 36 mandate | **PASS** |
| **Minimum SDK** | `minSdk 24` (Android 7.0) | **PASS** |
| **64-bit & 16KB Page Size Compatibility** | Pure Java/WebView Capacitor app with zero custom `.so` native C/C++ libraries; verified running cleanly on 16KB-page `sdk_gphone16k_x86_64` Pixel 9 emulator | **PASS** |
| **R8 Minification & Resource Shrinking** | `minifyEnabled true`, `shrinkResources true`, `proguard-rules.pro` validated; `:app:lintVitalRelease` passed | **PASS** |
| **Debug Code & Simulator Gating** | `BuildConfig.DEBUG` exposed via `getPermissionStatus()`; Bank Simulator UI hidden on native Android release builds; `0` sensitive logcat entries | **PASS** |
| **Network Security** | `network_security_config.xml` (`cleartextTrafficPermitted="false"`), `allowMixedContent: false`, `androidScheme: 'https'` | **PASS** |

---

## 2. Store Listing, Privacy, Permissions & Policy Requirements

| Requirement | Current State | Status |
|---|---|---|
| **App Name & Adaptive Icon** | `Money Tracker` + custom emerald `#059669` adaptive vector wallet icon + splash screen | **PASS** |
| **Least-Privilege Permissions** | Only `INTERNET` & `POST_NOTIFICATIONS`; zero SMS, Contacts, Call Log, or Accessibility permissions | **PASS** |
| **`BIND_NOTIFICATION_LISTENER_SERVICE` Prominent Disclosure** | High-scrutiny Play policy: requires an explicit in-app prominent disclosure modal explaining what is read (allowlisted bank alerts only, processed locally, OTPs blocked) **before** launching `Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS` | **ACTION REQUIRED** |
| **Privacy Policy URL (Public HTTPS)** | Not yet published / supplied | **USER ACTION** |
| **Data Safety Declaration** | Must declare: Name/Email (Google Sign-In auth), Financial data stored on device & optionally synced to user's private Google Drive `appDataFolder`, HTTPS in transit, zero ad/analytics sharing | **USER ACTION** |
| **Web Account & Data Deletion URL** | In-app Sign Out + Clear All Data exist; public web deletion guide URL required by Play Console | **USER ACTION** |
| **Financial Features Declaration** | Required Play Console form; declare personal expense/budget tracking only (no lending, payment processing, custody, or crypto) | **USER ACTION** |
| **Google Play Billing vs Premium Preview** | `PremiumPlanModal.tsx` currently activates Premium locally (`No charge`). Google Play policy prohibits non-Play payment/fake purchase flows in production — integrate Play Billing (`com.android.billingclient`) OR hide upgrade UI for a free-only v1.0 launch | **ACTION REQUIRED BEFORE PRODUCTION** |
| **Store Listing Graphic Assets & IARC** | Short/full descriptions, 1024×500 feature graphic, phone screenshots (starter screenshots captured in `docs/release/screenshots/`), Content Rating & Ads declaration | **USER ACTION** |
| **Closed Testing Track (Personal Accounts)** | Personal Google Play developer accounts created after Nov 2023 require 12+ opted-in closed testers for 14 continuous days before Production access | **USER ACTION** |
