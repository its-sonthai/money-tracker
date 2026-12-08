# 03 — Functional Test Report (Baseline Pre-Fix Audit)

**Project:** Money Tracker (`com.moneytracker.app`)
**Baseline Commit:** `6a5098a`
**Test Environment:**
- OS: Windows 11 (PowerShell 5.1)
- Node.js `v24.13.0`, npm `11.6.2`, Vitest `3.2.7`
- JDK: OpenJDK `21.0.10` (Android Studio JBR)
- Android SDK: `platforms/android-36`, `platforms/android-36.1`, Gradle `8.14.3`, AGP `8.13.0`
- Emulator: `emulator-5554` (Pixel 9 AVD, Android API 37, 420dpi `1080×2424`)
- Baseline Automated Suite: 4 Vitest files, 27 tests (all passing prior to new audit edge-case tests)

---

## 1. Functional & Edge-Case Test Matrix (Baseline Execution)

| Test ID | Feature | Test Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| **FT-01** | App Launch & Stability | Install `money-tracker-debug.apk` on `emulator-5554` and cold launch `MainActivity` | Launches cleanly without ANR or crash | Cold launch succeeded (`TotalTime: 2355ms`, 0 crash logs in `logcat -b crash`) | **PASS** |
| **FT-02** | Persistence Across Restart | Force-stop `com.moneytracker.app`, relaunch cold, inspect Home UI tree | Balances (`27,565,000 VND`, `2 ví`, `435k ₫`, `28M ₫`) persist identically | Exact balances and transactions restored (`TotalTime: 1648ms`) | **PASS** |
| **FT-03** | Privacy Balance Masking | Tap Eye toggle on Home Hero card (`[895,583][987,643]`) | All balances mask to `******** ₫` / `****** ₫` / `***` | Verified via `uiautomator dump`: all figures masked to `******** ₫`, `****** ₫`, `***` | **PASS** |
| **FT-04** | Navigation & All 5 Tabs | Tap Home → Transactions → Budgets → Reports → Settings → Home on emulator | All lazy-loaded chunks render without crashes or blank screens | All 5 screens rendered cleanly; Settings showed `FREE` badge; 0 crashes | **PASS** |
| **FT-05** | Create Expense & Income | Record income/expense in ledger and recompute account balance & net worth | Balance increases on inflow, decreases on outflow, updates dashboard totals | Verified in Vitest (`ledger_budget_anomaly.test.ts`) + live emulator ledger (`28M - 185k - 250k = 27,565,000`) | **PASS** |
| **FT-06** | Edit Transaction Amount / Date / Account | Open `TransactionDetailDrawer` to correct an accidentally mistyped expense amount (`100k → 150k`), date, or account | User can edit amount, date/time, and account; balance recalculates cleanly | `TransactionDetailDrawer.tsx` has **no inputs for `amount`, `occurredAt`, or `accountId`** — cannot correct mistyped amount without deleting | **FAIL** |
| **FT-07** | Delete Transaction & Transfer Pair | Delete single transaction and linked internal transfer pair | Soft-deleted (`deletedAt`); both legs of internal transfer removed; balance restores | Verified in `useMoneyTracker.tsx:deleteTransaction` & `ledger.ts` | **PASS** |
| **FT-08** | Internal Transfer Invariants | Transfer 5,000,000 VND from MB Bank to Vietcombank | MB -5M, VCB +5M, Total Net Worth unchanged, Income=0, Expense=0 | Verified in Vitest (`ledger_budget_anomaly.test.ts:59-91`) | **PASS** |
| **FT-09** | Local Timezone Day/Month Boundary (UTC+7) | Record expense at `2026-12-01 05:00 +07:00` (`2026-11-30T22:00:00.000Z`) | Counted in `2026-12-01` ("Spent Today") and `2026-12` monthly report | `toDayKey()` returns `2026-11-30` and `toMonthKey()` returns `2026-11` due to `.slice(0, 10)` / `.slice(0, 7)` on UTC ISO strings! | **FAIL** |
| **FT-10** | Budget Progress & Thresholds (50/80/100%) | Monthly 4M Food budget with 3.4M spend + 5M internal transfer | `spent=3.4M`, `remaining=600k`, `85%`, `warning`, triggers `[50, 80]`, ignores transfer | Verified in Vitest (`ledger_budget_anomaly.test.ts:143-215`) | **PASS** |
| **FT-11** | Edit Existing Budget | Modify monthly budget limit or category after creation | User can edit existing budget | No Edit Budget button or handler exists in `BudgetsScreen.tsx` / `useMoneyTracker.tsx` | **FAIL** |
| **FT-12** | Edit & Delete/Archive Account | Rename an account, adjust opening balance, or archive unused wallet | User can edit or archive account without corrupting historical transactions | No Edit/Archive UI in `SettingsScreen.tsx` | **FAIL** |
| **FT-13** | Edit & Delete Custom Category | Rename or delete a custom category that has existing transactions | Transactions referencing deleted category gracefully fall back without breaking reports/UI | No Edit/Delete Category functionality exists | **FAIL** |
| **FT-14** | CSV Statement Import (Decimals `.00`) | Import bank CSV containing `"185,000.00"` or `"3,500,000.00"` | Parses as `185,000` VND and `3,500,000` VND | `csvImporter.ts:parseMoneyCell` strips `.` blindly → parses `"185,000.00"` as **`18,500,000` (100× inflation bug!)** | **FAIL** |
| **FT-15** | Android WebView Export (CSV / AES-256 / PDF) | Tap Export CSV, Encrypted Backup, or Export PDF inside Android APK | Opens Android Share / Save / Print sheet so user receives the file | `ReportsScreen` & `SettingsScreen` use `<a href="blob:..." download>` & `window.open()`, which **fail silently inside Capacitor Android WebView** | **FAIL** |
| **FT-16** | Printable Report HTML Escaping | Generate HTML/PDF report when a budget or custom category contains `<script>` or `&` | HTML entities properly escaped | Raw template interpolation in `reports.ts:506,518,527` allows HTML/script injection | **FAIL** |
| **FT-17** | Bank Parser Empty Allowlist Edge Case | Call `parseBankNotification(notif, [])` when user disabled ALL bank apps | Returns `ignored_not_allowlisted` | `vietnamBankParser.ts:196` checks `allowedPackageNames.length > 0`, so `[]` bypasses allowlist and **parses all banks!** | **FAIL** |
| **FT-18** | QuickAdd Invalid Date / Extreme Amount | Submit `QuickAddModal` with invalid date string or 18-digit amount | Validation error shown gracefully; no crash | `new Date(dateValue).toISOString()` throws `RangeError` if date invalid; no upper cap on huge amounts | **FAIL** |
| **FT-19** | Receipt Photo Upload Quota Risk | Attach high-res smartphone camera photo (4 MB) to a transaction | Image compressed safely; `localStorage` error surfaced if full | Raw uncompressed base64 stored in `localStorage`; `QuotaExceededError` silently swallowed in `useMoneyTracker.tsx:385` | **FAIL** |
| **FT-20** | Transactions Date Range Filter & Sort | Filter transactions by date window (Today / 7d / This Month) and sort by Amount | Filters and sorts accurately | Only Search, Account, Category, and Type tabs exist; no Date filter or Sort selector | **FAIL** |
| **FT-21** | Bank Notification Parser (8 VN Banks + OTP Block) | Parse all 8 bank formats + block SmartOTP / OTP / PIN / Promo alerts | 100% parsed accurately; 100% OTPs dropped | Verified in Vitest (`parsers.test.ts`, 8/8 passing) | **PASS** |
| **FT-22** | 3-Tier Deduplicator & Rule Learning | Replay identical bank ref / 2-min fingerprint / near-duplicate + learn merchant rule | Duplicates blocked; learned rule achieves 97% confidence | Verified in Vitest (`categorizer_dedup.test.ts`, 8/8 passing) | **PASS** |
| **FT-23** | Cloud Sync Merge & Restore | Empty device restores from cloud; conflicting edits merge deterministically by `updatedAt` | Soft deletes preserved; no data loss | Verified in Vitest (`cloud_sync.test.ts`, 3/3 passing) | **PASS** |
| **FT-24** | Live Google Drive AppData OAuth on Android | Tap "Kết nối Google Drive" on `emulator-5554` | Grants `drive.appdata` token and uploads `money-tracker-vault.json` | Google Play Services returned `status=UNREGISTERED_ON_API_CONSOLE` because `com.moneytracker.app` + debug SHA-1 (`48:E1:C1:...`) is not yet registered in developer's Google Cloud Console | **BLOCKED** |
| **FT-25** | Live Android NotificationListener with Real Bank App | Receive real push notification from Vietcombank / MB Bank APK | Parsed locally and triggers one-tap shade notification | Cannot install/authenticate real Vietnamese bank apps on AVD; verified via `BankSimulatorModal` and code review | **BLOCKED** |
| **FT-26** | Biometric Unlock | Enable/use Fingerprint / Face Unlock on `VaultLockScreen` | Native Android `BiometricPrompt` unlocks vault | Not implemented (only static label `"FaceID / Android Biometrics Ready"` exists) | **NOT TESTED** |

---

## 2. Detailed Failure Root Causes (Pre-Fix)

1. **FT-06 (`TransactionDetailDrawer.tsx`, `useMoneyTracker.tsx`):** Form state only binds `merchant`, `kind`, `categoryId`, `subcategoryId`, `note`, `tags`, `locationLabel`, `linkedContact`. Also `updateTransaction` does not synchronize linked internal transfer legs when `amount` or `occurredAt` changes. → **Scheduled for Phase 8 Fix (P0/P1).**
2. **FT-09 (`packages/core/src/utils/format.ts:63-69`):** `toMonthKey` / `toDayKey` perform string slicing on UTC ISO timestamps instead of parsing local year/month/day. → **Scheduled for Phase 8 Fix (P0).**
3. **FT-11, FT-12, FT-13 (`BudgetsScreen.tsx`, `SettingsScreen.tsx`, `useMoneyTracker.tsx`):** Missing CRUD edit/delete UI and store mutations for budgets, accounts, and custom categories (plus safe orphan-reference cleanup when deleting a custom category). → **Scheduled for Phase 8 Fix (P1).**
4. **FT-14 (`packages/core/src/parsers/csvImporter.ts:62-73`):** `parseMoneyCell` strips all punctuation without checking for decimal suffixes (`.00` / `,00`), multiplying VND amounts by 100×. → **Scheduled for Phase 8 Fix (P0).**
5. **FT-15 (`MoneyTrackerNativePlugin.java`, `androidBridge.ts`, `ReportsScreen.tsx`, `SettingsScreen.tsx`):** Browser `<a download>` with `blob:` URLs is unsupported inside Android WebView. Fix via native `FileProvider` share/export & `PrintManager` HTML-to-PDF printing in `MoneyTrackerNativePlugin.java`. → **Scheduled for Phase 8 Fix (P0).**
6. **FT-16 (`packages/core/src/engines/reports.ts:501-577`):** Missing HTML entity escaping in `buildPrintableMonthlyReportHtml`. → **Scheduled for Phase 8 Fix (P0).**
7. **FT-17 (`packages/core/src/parsers/vietnamBankParser.ts:196`):** `if (allowedPackageNames && allowedPackageNames.length > 0)` treats empty array `[]` as "allow everything". Must check `if (allowedPackageNames !== undefined)`. → **Scheduled for Phase 8 Fix (P0).**
8. **FT-18 (`QuickAddModal.tsx:92-98`):** Missing `Number.isNaN(parsedDate.getTime())` guard and max-amount guard (`<= 999_999_999_999_999`). → **Scheduled for Phase 8 Fix (P1).**
9. **FT-19 (`TransactionDetailDrawer.tsx:108-123`, `useMoneyTracker.tsx:380-386`):** Missing image resize/compression before saving Data URL and missing visible warning when `localStorage.setItem` throws `QuotaExceededError`. → **Scheduled for Phase 8 Fix (P1).**
10. **FT-20 (`TransactionsScreen.tsx`):** Missing Date Range filter and Sort dropdown. → **Scheduled for Phase 8 Fix (P1).**
