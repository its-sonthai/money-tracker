# Money Tracker — Security & Privacy Assessment (OWASP MASVS / MASTG)

**Execution Timestamp:** 2026-12-14T12:39:37+07:00  
**Reference Standard:** OWASP MASVS v2.1 & MASTG  
**Overall Security Posture:** **Strong Crypto & Transport Controls; 1 Resolved P0 Native OTP Gap; 1 Open P1 Storage-at-Rest Gap**

---

## 1. OWASP MASVS Control Matrix

| MASVS Domain | Control / Check | Evidence & Execution Result | Status |
|---|---|---|---|
| **MASVS-CRYPTO** | PBKDF2-SHA256 (`120,000` iterations, 16-byte random salt, timing-safe compare) & AES-256-GCM (12-byte random IV) | Verified via `release_unit_comprehensive.test.ts` & `audit_edge_cases.test.ts`: unique random salt/IV per call, wrong passphrase/PIN rejected, flipped ciphertext bit & auth tag rejected, legacy v1 SHA-256 transparent upgrade | **PASS** |
| **MASVS-AUTH** | Local PIN lock, wrong-PIN rejection, brute-force cooldown, auto-lock on background | Verified via Web E2E `E2E-F`/`E2E-G`: wrong PIN rejected, reload re-locks vault; **fixed (`DEF-02`)**: added 30s `visibilitychange` background auto-lock + 30s cooldown after 5 wrong PIN attempts in `VaultLockScreen.tsx`. *(Caveat: client-side JS state can still be inspected on a rooted device because storage is unencrypted.)* | **PASS (Web) / PARTIAL (Rooted Android)** |
| **MASVS-STORAGE** | Sensitive financial data encrypted at rest on device | **OPEN GAP (`DEF-07`, P1):** Exported backups use AES-256-GCM, **but the active runtime ledger is stored in plaintext JSON inside `localStorage` (`money_tracker_vault_v2`)**, NOT SQLCipher! `AndroidManifest.xml` mitigates cloud backup leakage with `android:allowBackup="false"`, and `extractCloudSnapshot` strips `passcodeHash`/`idToken`/`googleWebClientId`. | **FAIL (Open P1)** |
| **MASVS-NETWORK** | Cleartext traffic disabled & HTTPS-only transport | `network_security_config.xml` sets `cleartextTrafficPermitted="false"`; `capacitor.config.ts` sets `allowMixedContent: false`, `androidScheme: 'https'`. Zero third-party analytics/ad SDKs. | **PASS** |
| **MASVS-PLATFORM** | Least-privilege Android permissions, exported components, WebView hardening | `AndroidManifest.xml`: only `INTERNET`, `POST_NOTIFICATIONS`; zero SMS/Contacts/Accessibility permissions; `TransactionActionReceiver` & `FileProvider` `exported="false"`; `printHtmlDocument` WebView disables JS (`setJavaScriptEnabled(false)`), file access, and content access. | **PASS** |
| **MASVS-PRIVACY (OTP)** | Native Android & TS OTP/PIN notification blocker | **FIXED P0 (`DEF-01`):** Native Java (`MoneyTrackerNotificationListener.java`) & Kotlin (`.kt`) previously failed to strip Vietnamese diacritics before matching `ma xac thuc` / `mat khau`, allowing accented OTPs to bypass the blocker, and defaulted to 3 enabled bank packages before opt-in. Now NFD-normalized, opt-in default empty, verified by `MoneyTrackerNotificationListenerTest` (3/3 PASS) + TS `parsers.test.ts`. | **PASS (Fixed & Verified)** |
| **MASVS-CODE** | Dependency vulnerability scanning, XSS & CSV Injection | `npm audit --omit=dev` → **`0` vulnerabilities**. Printable HTML escapes all user fields (`escapeHtml`, verified in `audit_edge_cases.test.ts`). CSV export neutralizes `=`, `+`, `-`, `@` formula prefixes (verified in `ux_qa_regression.test.ts`). | **PASS** |
| **MASVS-RESILIENCE** | Logcat sensitive data leakage check | Live Pixel 9 emulator `adb logcat -d` inspection: `0` OTP, `passcodeHash`, or PIN leak lines. | **PASS** |

## 2. Security Test Cases Executed

| # | Test Case | Status | Evidence |
|---|---|---|---|
| 1 | Incorrect PIN (`9999`) | **PASS** | Web E2E `E2E-F` + `release_unit_comprehensive.test.ts` |
| 2 | Repeated incorrect PIN (5× lockout cooldown) | **PASS (Code Verified)** | Implemented in `VaultLockScreen.tsx` (30s cooldown timer) |
| 3 | Tampered AES-256-GCM ciphertext / auth tag | **PASS** | `release_unit_comprehensive.test.ts` (bit-flip throws) |
| 4 | Invalid decryption key / passphrase | **PASS** | `release_unit_comprehensive.test.ts` (rejects cleanly) |
| 5 | App locked in background & resumed after timeout | **PASS (Code Verified)** | Implemented 30s `visibilitychange` auto-lock in `useMoneyTracker.tsx`; reload re-lock verified in `E2E-G` |
| 6 | Live Android logcat inspection for leaks | **PASS** | `SENSITIVE_LOG_LINES: 0` on `emulator-5554` |
| 7 | Dependency CVE scan (`npm audit --omit=dev`) | **PASS** | `found 0 vulnerabilities` |
| 8 | On-device `localStorage` / WebView DB file inspection | **FAIL (`DEF-07`)** | Runtime state stored as plaintext JSON in `localStorage` rather than SQLCipher |
