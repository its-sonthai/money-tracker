# 05 — Security, Privacy & Data Integrity Audit

**Project:** Money Tracker (`com.moneytracker.app`)
**Baseline Commit:** `6a5098a`
**Audit Scope:** Static inspection of all TypeScript/Java/XML/Gradle files + dynamic verification (`npm audit`, `adb logcat`, emulator inspection).
*Disclaimer: Security findings reflect static code inspection and local emulator tests; this does not constitute an external penetration test or formal compliance certification.*

---

## 1. Security & Privacy Findings Summary

| ID | Severity | Area | Finding | Location |
|---|---|---|---|---|
| **SEC-01** | **HIGH** | Local PIN Authentication | `hashPasscode()` uses a **single unsalted SHA-256 hash** (`money-tracker-v1:<pin>`) rather than PBKDF2. A 4–6 digit PIN can be brute-forced offline in milliseconds if WebView storage is extracted. | `packages/core/src/storage/crypto.ts:23-32` |
| **SEC-02** | **HIGH** | Report Export / XSS | `buildPrintableMonthlyReportHtml()` interpolates `categoryName`, `budget.name`, `insight.title/detail` directly into raw HTML without entity escaping, permitting HTML/JS injection in exported/printed reports. | `packages/core/src/engines/reports.ts:501-577` |
| **SEC-03** | **HIGH** | Notification Allowlist Bypass | `parseBankNotification()` checks `if (allowedPackageNames && allowedPackageNames.length > 0)`, so passing an **empty array `[]`** (when user disables all bank apps) bypasses the allowlist check completely! | `packages/core/src/parsers/vietnamBankParser.ts:196` |
| **SEC-04** | **MEDIUM** | Lock-Screen Financial Privacy | `MoneyTrackerNotificationListener.postOneTapCategorizeNotification()` does not set `NotificationCompat.VISIBILITY_PRIVATE`, exposing spent amounts and merchant names on locked Android screens. | `apps/web/android/.../MoneyTrackerNotificationListener.java:183-194` |
| **SEC-05** | **MEDIUM** | Network Transport Hardening | No `res/xml/network_security_config.xml` explicitly enforcing `cleartextTrafficPermitted="false"` at the Android OS layer (relies solely on Capacitor HTTPS scheme and HTTPS endpoint URLs). | `apps/web/android/app/src/main/AndroidManifest.xml` |
| **SEC-06** | **MEDIUM** | Release Hardening & Obfuscation | `build.gradle` sets `minifyEnabled false` for `release`, has empty `proguard-rules.pro`, and exposes developer Bank Simulator in release builds. | `apps/web/android/app/build.gradle:19-24` |
| **SEC-07** | **MEDIUM** | Unencrypted On-Device Ledger & Silent Quota Failure | `money_tracker_vault_v2` is stored as plaintext JSON in WebView `localStorage` (accessible on rooted devices / `adb backup` if enabled — mitigated partially by `android:allowBackup="false"`). Uncompressed base64 receipts risk silent `QuotaExceededError` data loss. | `apps/web/src/store/useMoneyTracker.tsx:380-386` |
| **SEC-08** | **MEDIUM** | Data Integrity — Timezone & CSV Inflation | `toDayKey()` / `toMonthKey()` slice UTC strings instead of local calendar date (breaking UTC+7 midnight–06:59 totals); `csvImporter.ts` multiplies `.00` amounts by 100×. | `packages/core/src/utils/format.ts:63-69`, `csvImporter.ts:68` |
| **SEC-09** | **LOW** | Background Notification Draft Durability | `MoneyTrackerEventBus` stores pending drafts/actions in volatile static JVM `ArrayList`s. If Android terminates the app process before the user opens the UI, captured background notifications are lost. | `apps/web/android/.../MoneyTrackerEventBus.java:19-20` |
| **SEC-10** | **LOW** | Dev Dependency Advisories (`npm audit`) | `npm audit` reports 4 advisories (`vitest`, `@vitest/mocker`, `tinypool`, `tar`). **0 runtime/production APK dependencies are affected**; all 4 are dev/test CLI packages only. | `package-lock.json` |
| **SEC-11** | **INFORMATIONAL** | Google Drive Access Token Lifetime | Drive OAuth `access_token` is held in `sessionStorage` + React `useRef` and excluded from `localStorage` & `CloudVaultSnapshot` (good practice). However, `MoneyTrackerNativePlugin` / Capacitor debug logs print plugin response payloads in debug builds. | `apps/web/src/store/useMoneyTracker.tsx:78,312` |

---

## 2. Positive Security Controls Already Verified

- **Zero SMS Permissions & Zero Accessibility Abuse:** `AndroidManifest.xml` declares ONLY `INTERNET` and `POST_NOTIFICATIONS` (no `READ_SMS`, `RECEIVE_SMS`, `GET_ACCOUNTS`, or `BIND_ACCESSIBILITY_SERVICE`).
- **Auto-Backup Disabled:** `android:allowBackup="false"` prevents Android from backing up raw WebView `localStorage` or `SharedPreferences` to unencrypted device backups.
- **Hard OTP / Credential Blocker:** Both `MoneyTrackerNotificationListener.java` (native) and `vietnamBankParser.ts` (core) reject OTP, SmartOTP, mOTP, PIN, CVV, and password messages locally before any extraction or persistence.
- **Zero Banking Passwords & Zero AI Raw-SMS Leakage:** App never requests banking credentials and never sends raw bank notifications to external AI endpoints.
- **Sanitized Cloud Vault (`cloudSync.ts`):** `extractCloudSnapshot()` explicitly strips `passcodeHash`, `idToken`, `googleWebClientId`, and Android package lists before uploading to private Google Drive `appDataFolder`.
- **Strong Backup Encryption (`crypto.ts`):** Exported encrypted backups genuinely use random 16-byte salt + PBKDF2-SHA256 (120,000 iterations) + 12-byte IV + AES-256-GCM.
- **Exported Component Hygiene:** `TransactionActionReceiver` and `FileProvider` are `android:exported="false"`. Only `MainActivity` (launcher) and `MoneyTrackerNotificationListener` (protected by `android.permission.BIND_NOTIFICATION_LISTENER_SERVICE`) are exported.

---

## 3. Data Integrity Verification

- **Double-entry Internal Transfers:** `createInternalTransferPair()` links both legs via `transferGroupId`, `deleteTransaction()` deletes both legs atomically, and `isCountableExpense()` / `isCountableIncome()` strictly exclude `internal_transfer`, `credit_card_payment`, and `cash_withdrawal`.
- **Gap to Fix in Phase 8:** `updateTransaction()` must also keep linked transfer legs' `amount` and `occurredAt` synchronized when edited, and deleting a custom category must cleanly detach `categoryId`/`subcategoryId` from existing transactions so reports never display broken references.
