# Money Tracker — Environment & Repository Discovery Report

**Timestamp:** 2026-12-14T12:28:00+07:00  
**Repository:** `C:\Users\sondt\.gemini\antigravity\scratch\money-tracker`  
**Git Baseline Commit:** `a470525` (`main`, clean working tree at audit start)

---

## 1. Host & Toolchain Discovery

| Component | Detected Value / Path | Status |
|---|---|---|
| **OS** | Windows (PowerShell 5.1) | Available |
| **Node.js** | `v24.13.0` (requirement `>=20.0.0`) | Available |
| **npm** | `11.6.2` (npm workspaces) | Available |
| **JDK** | OpenJDK `21.0.10` (`C:\Program Files\Android\Android Studio\jbr\bin\java.exe`) | Available (not on default PATH; requires `JAVA_HOME`) |
| **Android SDK / ADB** | `C:\Users\sondt\AppData\Local\Android\Sdk\platform-tools\adb.exe` | Available |
| **Android Emulator** | `Pixel_9` AVD (`emulator-5554`, `sdk_gphone16k_x86_64`, **Android 17 / API 37**, `x86_64`, `1080×2424`, 16KB page size) | **LIVE & CONNECTED** |
| **Desktop Browsers** | Google Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`), Microsoft Edge | Installed (Chrome DevTools MCP not active; headless Chrome CLI available) |
| **Playwright** | Not installed globally or in workspace `package.json` | Not installed (check before installing) |
| **Physical Android / iOS Devices** | None attached; macOS/Xcode not present | Unavailable (`BLOCKED` for physical-device & iOS native execution) |
| **Firebase Test Lab / Play Console** | No CLI credentials or Play Console access in environment | Unavailable (`BLOCKED` / User Action) |

---

## 2. Workspace Architecture & Commands

| Workspace / Directory | Stack | Build / Test Commands |
|---|---|---|
| Root (`package.json`) | npm workspaces (`packages/core`, `apps/web`) | `npm install`, `npm test`, `npm run typecheck`, `npm run build`, `npm run dev` |
| `packages/core` | Pure TypeScript domain engine + Vitest `3.1.1` (`3.2.7` installed) | `npm run test --workspace=packages/core`, `npm run typecheck --workspace=packages/core` |
| `apps/web` | React `19.0.0`, Vite `6.4.6`, Tailwind CSS `4.0.14`, Recharts `2.15.1`, Capacitor `8.0.0` | `npm run build --workspace=apps/web`, `npx cap sync android` |
| `apps/web/android` | Capacitor 8 Android project (`minSdk 24`, `compileSdk 36`, `targetSdk 36`, AGP `8.13.0`, Gradle `8.14.3`) | `.\android\gradlew.bat -p .\android testDebugUnitTest assembleDebug bundleRelease` |
| `packages/mobile-native` | Reference Expo/RN Kotlin (`MoneyTrackerNotificationListener.kt`) & iOS Swift (`MoneyTrackerAppIntents.swift`) | Static reference modules (not compiled by Capacitor Gradle; Capacitor uses `apps/web/android/app/src/main/java/com/moneytracker/app/*.java`) |
| `database/schema.sql` | Canonical SQLite/SQLCipher & PostgreSQL DDL | Schema reference (web/Capacitor runtime persists via `localStorage`, NOT SQLite/SQLCipher!) |

---

## 3. Feature Implementation Honesty Matrix

| Feature | Implementation Status | Runtime Reality |
|---|---|---|
| Transaction CRUD, Multi-account, Double-entry Transfers, Budgets, Reports, Anomalies, Categorizer, Dedup | **Fully Implemented** | Runs in `@money-tracker/core` + React store (`useMoneyTracker.tsx`) |
| 8 Vietnamese Bank Notification Parser & OTP Blocker | **Implemented (with native gaps found)** | Full parser in TypeScript; Android native `MoneyTrackerNotificationListener.java` does lightweight pre-filter (had accented-OTP & hyphen-date gaps — fixed in Phase 14) |
| Quick Add & Natural-Language Parser | **Fully Implemented** | Local regex parser in `quickInputParser.ts` |
| CSV Import/Export & Printable PDF Export | **Fully Implemented** | RFC-4180 CSV + formula-injection neutralization + Android native `FileProvider` share & `PrintManager` PDF |
| PBKDF2-SHA256 PIN Lock & AES-256-GCM Encrypted Backup | **Implemented (Storage Caveat)** | PIN uses PBKDF2-SHA256 (120k iters, random salt); exported backup JSON uses AES-256-GCM; **however, active runtime vault is stored in plaintext `localStorage` (`money_tracker_vault_v2`)**, NOT SQLCipher! |
| SQLite / SQLCipher Database (`database/schema.sql`) | **Schema / Reference Only** | Not wired into `apps/web` or Capacitor Android runtime (`localStorage` is used) |
| Android `NotificationListenerService` & `TransactionActionReceiver` | **Implemented (Java in `apps/web/android`)** | Real Capacitor plugin + Service + BroadcastReceiver; `MoneyTrackerEventBus` is in-memory only (vulnerable to process death when app killed) |
| Google Sign-In & Google Drive AppData Sync | **Implemented (Unconfigured Locally)** | `apps/web/.env` and `google-services.json` absent; requires developer OAuth Client ID + SHA-1 registration in Google Cloud Console |
| Release Signing (`keystore.properties`) | **Configured, Keystore Absent** | `build.gradle` wired for `keystore.properties` / env vars; no production keystore present (produces unsigned `app-release.aab`) |
| Premium Plan / Billing (`PremiumPlanModal.tsx`) | **UI Preview Only** | Local toggle (`No charge`); Google Play Billing Library not integrated |
| iOS `AppIntents` / `UNNotificationCategory` | **Reference Swift Code Only** | No Xcode project (`apps/web/ios` does not exist); cannot compile/run on Windows |

---

## 4. Configuration & Asset Checks
- `apps/web/android/keystore.properties`: **Absent** (expected — never committed)
- `apps/web/android/app/google-services.json`: **Absent**
- `apps/web/.env`: **Absent**
- `apps/web/android/app/src/main/assets/public/`: **Stale vs `apps/web/dist`** at discovery start (requires `npx cap sync android` before Android build/testing)
- `apps/web/android/app/src/main/res/xml/network_security_config.xml`: Enforces `cleartextTrafficPermitted="false"`
- `apps/web/android/app/src/main/AndroidManifest.xml`: `allowBackup="false"`, least-privilege permissions (`INTERNET`, `POST_NOTIFICATIONS`), `BIND_NOTIFICATION_LISTENER_SERVICE`, `TransactionActionReceiver` (`exported="false"`), `FileProvider` (`exported="false"`).
