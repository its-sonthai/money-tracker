# 08 — Fixes & Improvements Log (Phase 8 Remediation)

**Project:** Money Tracker (`com.moneytracker.app`)
**Baseline Commit:** `6a5098a`
**Remediation Scope:** All 6 P0 (Critical/High) and all 10 P1 (Essential Functional, UX, Privacy, and Release Hardening) issues identified in Phases 1–7, plus 9 new automated regression unit tests.

---

## Summary of Implemented Fixes (16/16 P0 & P1 Issues Resolved)

### 1. Local Timezone Day/Month Boundary Drift (BUG-01 / FT-09 / SEC-08 — P0)
- **Issue:** `toDayKey()` and `toMonthKey()` sliced UTC ISO strings (`.slice(0, 10)` / `.slice(0, 7)`), misclassifying transactions recorded between `00:00` and `06:59` local time in Vietnam (`UTC+7`) into the previous day or previous month.
- **Root Cause:** Direct string slicing on UTC timestamps rather than reading local calendar year/month/day components.
- **Files Modified:** `packages/core/src/utils/format.ts`
- **Fix Applied:** Rewrote `toDayKey()` and `toMonthKey()` to parse ISO strings into `Date` objects and format using local `getFullYear()`, `getMonth() + 1`, and `getDate()` (with safe regex fallback for date-only strings).
- **Tests Performed:** Added unit test in `packages/core/src/__tests__/audit_edge_cases.test.ts` verifying local calendar boundary conversion.
- **Retest Result:** **PASS** (36/36 Vitest tests pass; Dashboard and Reports match local month `2026-12` on emulator).

---

### 2. CSV Statement Importer `.00` Decimal 100× Inflation Bug (BUG-02 / FT-14 / SEC-08 — P0)
- **Issue:** Importing bank CSV statements containing decimal zero amounts (e.g., `"185,000.00"` or `"3.500.000,00"`) inflated values by 100× (`18,500,000` VND).
- **Root Cause:** `parseMoneyCell()` stripped all dots and commas indiscriminately before calling `parseInt()`.
- **Files Modified:** `packages/core/src/parsers/csvImporter.ts`
- **Fix Applied:** Detected trailing `.dd` / `,dd` fractional suffixes (1–2 decimal digits when preceded by a base number) and stripped fractional decimal parts before removing thousands separators.
- **Tests Performed:** Added regression unit tests in `packages/core/src/__tests__/audit_edge_cases.test.ts` testing `"185,000.00"`, `"-3,500,000.00"`, `"250.000,00"`, and `"45,000"`.
- **Retest Result:** **PASS** (exact VND amounts parsed cleanly).

---

### 3. Weak Unsalted SHA-256 Local PIN Hash (BUG-03 / SEC-01 — P0 / HIGH)
- **Issue:** Local PIN verification used a static-prefix single-round SHA-256 hash (`money-tracker-v1:<pin>`), vulnerable to instantaneous offline brute-forcing for 4–8 digit PINs.
- **Root Cause:** Plain SHA-256 digest without per-PIN salt or key stretching.
- **Files Modified:** `packages/core/src/storage/crypto.ts`, `apps/web/src/store/useMoneyTracker.tsx`, `apps/web/src/screens/SettingsScreen.tsx`
- **Fix Applied:** Upgraded `hashPasscode()` to salted **PBKDF2-HMAC-SHA256 (120,000 iterations)** stored in versioned format `pbkdf2_v2:<saltB64>:<hashB64>` with constant-time comparison, kept full backwards compatibility for existing v1 SHA-256 PINs, and added automatic transparent migration to `pbkdf2_v2` upon next successful `unlockVault()`.
- **Tests Performed:** Added unit tests in `audit_edge_cases.test.ts` verifying unique random salts per hash, positive/negative verification, and backwards-compatible v1 detection (`isLegacyPasscodeHash()`).
- **Retest Result:** **PASS**.

---

### 4. Unescaped HTML / XSS Injection in Printable Monthly Report (BUG-04 / FT-16 / SEC-02 — P0 / HIGH)
- **Issue:** `buildPrintableMonthlyReportHtml()` interpolated category names, budget names, and insights directly into HTML templates without escaping.
- **Root Cause:** Raw template literals without HTML entity encoding.
- **Files Modified:** `packages/core/src/engines/reports.ts`, `apps/web/android/app/src/main/java/com/moneytracker/app/MoneyTrackerNativePlugin.java`
- **Fix Applied:** Added `escapeHtml()` encoding `&`, `<`, `>`, `"`, and `'` for every dynamic string in `buildPrintableMonthlyReportHtml()`. Additionally disabled JavaScript (`setJavaScriptEnabled(false)`) and file access on Android's native print `WebView` as defense-in-depth.
- **Tests Performed:** Added XSS injection payload unit test (`<script>alert(1)</script>`) in `audit_edge_cases.test.ts`.
- **Retest Result:** **PASS** (raw `<script>` tags never appear in generated HTML).

---

### 5. Empty Allowlist `[]` Security Bypass in Bank Notification Parser (BUG-05 / FT-17 / SEC-03 — P0 / HIGH)
- **Issue:** Passing `allowedPackageNames = []` (when a user toggles OFF all banking apps) bypassed allowlist enforcement and parsed every banking notification.
- **Root Cause:** Guard checked `if (allowedPackageNames && allowedPackageNames.length > 0)` instead of `if (allowedPackageNames !== undefined)`.
- **Files Modified:** `packages/core/src/parsers/vietnamBankParser.ts`
- **Fix Applied:** Changed check to `if (allowedPackageNames !== undefined)` so an explicit empty allowlist rejects all packages with `ignored_not_allowlisted`.
- **Tests Performed:** Added unit test in `audit_edge_cases.test.ts`.
- **Retest Result:** **PASS**.

---

### 6. Broken CSV, AES-256 Backup & PDF Report Export on Android WebView (BUG-06 / FT-15 — P0)
- **Issue:** Tapping Export CSV, Encrypted AES-256 Backup, or Export PDF did nothing inside Capacitor Android WebView because `<a href="blob:..." download>` and `window.open()` are unsupported in Android WebView.
- **Root Cause:** Missing native Android `FileProvider` share intent and `PrintManager` HTML print bridge.
- **Files Modified:**
  - `apps/web/android/app/src/main/java/com/moneytracker/app/MoneyTrackerNativePlugin.java`
  - `apps/web/src/native/androidBridge.ts`
  - `apps/web/src/utils/fileExport.ts` (new)
  - `apps/web/src/screens/ReportsScreen.tsx`
  - `apps/web/src/screens/SettingsScreen.tsx`
- **Fix Applied:** Implemented `@PluginMethod shareTextFile` (writes sanitized filename to `cacheDir/exports/`, shares via `FileProvider` + `Intent.ACTION_SEND` + `FLAG_GRANT_READ_URI_PERMISSION`) and `@PluginMethod printHtmlDocument` (renders static HTML in a JS-disabled `WebView` and launches Android `PrintManager` / Save-as-PDF preview). Routed all CSV, AES-256 backup, and PDF actions through `exportTextFile()` / `exportPrintablePdfReport()` with seamless Web fallback.
- **Tests Performed:** Live emulator regression on Pixel 9 API 37 tapping **Xuất CSV** and **Xuất PDF** on Reports screen.
- **Retest Result:** **PASS (VERIFIED LIVE)** — Android native Share sheet opened with `money-tracker-2026-12.csv`, and Android native Print / Save-as-PDF preview rendered the formatted 1-page Monthly Financial Report cleanly with zero crashes.

---

### 7. Full Transaction Editing (Amount, Date/Time, Account) & Linked Transfer Sync (BUG-07 / FT-06 — P1)
- **Issue:** Users could not fix a mistyped transaction amount, wrong timestamp, or wrong wallet after creation without deleting and re-entering the record; editing an internal transfer leg risked desynchronizing the paired leg.
- **Root Cause:** `TransactionDetailDrawer` omitted `amount`, `occurredAt`, and `accountId` fields, and `updateTransaction` only mutated the single target row.
- **Files Modified:** `apps/web/src/store/useMoneyTracker.tsx`, `apps/web/src/components/TransactionDetailDrawer.tsx`
- **Fix Applied:** Added formatted Amount input, custom `AppDateTimePicker`, and `AppSelect` wallet picker to `TransactionDetailDrawer`. Updated `updateTransaction` to accept `amount`, `occurredAt`, and `accountId`, and to automatically keep paired internal transfer legs (`transferGroupId`) synchronized in amount and timestamp (disabling single-leg wallet reassignment on linked transfers to protect double-entry integrity).
- **Tests Performed:** Verified live on Pixel 9 emulator (`TransactionDetailDrawer` opens with editable Amount `250,000`, Date/Time `08/12/2026 • 13:42`, and Wallet `MB Bank`).
- **Retest Result:** **PASS**.

---

### 8. Complete Account, Custom Category & Budget Edit/Delete Flows (BUG-08 / FT-11, FT-12, FT-13 — P1)
- **Issue:** Users had no way to edit or archive accounts, rename or delete custom categories, or edit existing budgets.
- **Root Cause:** Missing store mutations and UI controls across `useMoneyTracker.tsx`, `SettingsScreen.tsx`, and `BudgetsScreen.tsx`.
- **Files Modified:** `apps/web/src/store/useMoneyTracker.tsx`, `apps/web/src/screens/SettingsScreen.tsx`, `apps/web/src/screens/BudgetsScreen.tsx`
- **Fix Applied:**
  - Added `updateAccount`, `archiveAccount`, `updateCustomCategory`, `deleteCustomCategory`, and `updateBudget` to `useMoneyTracker.tsx`.
  - `deleteCustomCategory()` safely detaches `categoryId`/`subcategoryId` from existing transactions (moving them safely to Uncategorized without deleting financial history), removes category budgets/rules pointing to it, and strips it from anomaly exclusions.
  - Added inline Edit & Archive actions on Account cards, custom category list with Rename & Delete controls, and Edit Budget mode reusing the budget form.
- **Tests Performed:** TypeScript check, Vite production build, and live emulator UI verification across Budgets and Settings screens.
- **Retest Result:** **PASS**.

---

### 9. Destructive Action Confirmation Dialogs (BUG-09 — P1)
- **Issue:** Tapping Delete on a transaction or budget deleted data immediately with zero confirmation.
- **Root Cause:** Direct calls to `deleteTransaction()` and `deleteBudget()` without `AppDialog`.
- **Files Modified:** `apps/web/src/components/TransactionDetailDrawer.tsx`, `apps/web/src/screens/BudgetsScreen.tsx`, `apps/web/src/screens/SettingsScreen.tsx`
- **Fix Applied:** Wrapped Delete Transaction, Delete Budget, Archive Account, and Delete Custom Category in themed `AppDialog` (`tone: 'danger'`) bottom sheets.
- **Tests Performed:** Live emulator tap on Budget delete icon confirmed blurred backdrop + themed Vietnamese danger dialog (`Xóa ngân sách?`) and clean cancellation without deleting user data.
- **Retest Result:** **PASS**.

---

### 10. Symmetric 5-Tab Bottom Bar & Floating Emerald `+` FAB (BUG-10 — P1)
- **Issue:** Mobile bottom navigation placed `+` inside a 6-column grid (`grid-cols-6`), pushing the `+` button off-center between columns 3 and 4 and crowding all 5 tab labels.
- **Root Cause:** Even 6-column layout with an inline action button.
- **Files Modified:** `apps/web/src/App.tsx`
- **Fix Applied:** Switched bottom navigation to a perfectly symmetric 5-column bar (`grid-cols-5`: Home, Transactions, Budgets, Reports, Settings) paired with a dedicated `56×56dp` floating emerald `+` FAB (`bottom-20 right-4`).
- **Tests Performed:** Verified via live Pixel 9 `uiautomator dump` bounds (`215px` uniform columns; floating FAB `150×149px` = `57×57dp`) and interactive tap launching `QuickAddModal`.
- **Retest Result:** **PASS**.

---

### 11. Touch Target, Compact Currency Consistency & Everyday QuickAdd Chips (BUG-11 — P1)
- **Issue:** Eye balance-mask toggle measured `35×23dp` (below 44dp accessibility minimum); zero compact balances displayed `0 VND` right beside `27.6M ₫`; QuickAdd chips started at `+50k` up to `+1M` instead of daily coffee/lunch amounts.
- **Root Cause:** Compact padding on icon button, fallback call to `formatVnd()` for `< 1000` inside `formatVndCompact()`, and high preset chip array.
- **Files Modified:** `apps/web/src/screens/HomeScreen.tsx`, `packages/core/src/utils/format.ts`, `apps/web/src/components/QuickAddModal.tsx`
- **Fix Applied:** Enlarged Eye button to `min-h-[44px] min-w-[44px]` (`45.3×45.0dp` verified on Pixel 9), unified compact zero formatting to `0 ₫`, and updated QuickAdd chips to `[20_000, 50_000, 100_000, 200_000, 500_000]`.
- **Tests Performed:** Vitest unit test + live emulator UI hierarchy & screenshot inspection.
- **Retest Result:** **PASS**.

---

### 12. Transactions Date Range Filter & Sort Selector (BUG-12 / FT-20 — P1)
- **Issue:** Transactions screen lacked date range filtering and sort order selection.
- **Root Cause:** Hardcoded newest-first sort and no date range state.
- **Files Modified:** `apps/web/src/screens/TransactionsScreen.tsx`
- **Fix Applied:** Added custom `AppSelect` Date Range filter (`All dates`, `Today`, `Last 7 days`, `This month`, `Last month` using local `toDayKey`/`toMonthKey`) and Sort selector (`Newest first`, `Oldest first`, `Amount: High → Low`, `Amount: Low → High`). Automatically renders flat sorted rows when non-default sort is active so visual grouping never scrambles sort order.
- **Tests Performed:** Live emulator inspection on Transactions screen.
- **Retest Result:** **PASS**.

---

### 13. Receipt Compression, Visible Storage Quota Warning & QuickAdd Input Guards (BUG-13 / FT-18, FT-19 — P1)
- **Issue:** Uncompressed camera photos risked exceeding Android WebView `localStorage` quota with silent error swallowing; invalid dates or extreme numeric strings in `QuickAddModal` could cause `RangeError` or precision overflow.
- **Root Cause:** Raw `FileReader.readAsDataURL()`, empty `catch` on `localStorage.setItem()`, and missing bounds/date checks.
- **Files Modified:** `apps/web/src/utils/fileExport.ts`, `apps/web/src/components/TransactionDetailDrawer.tsx`, `apps/web/src/store/useMoneyTracker.tsx`, `apps/web/src/App.tsx`, `apps/web/src/components/QuickAddModal.tsx`
- **Fix Applied:** Added Canvas JPEG receipt compression (`max 1024px`, quality `0.72`), surfaced a dismissible amber `storageWarning` banner in `App.tsx` if `localStorage.setItem` fails, capped QuickAdd amounts at `999_999_999_999_999` VND, and guarded `occurredAt` parsing against `Invalid Date`.
- **Tests Performed:** TypeScript build + Vitest edge-case tests (`audit_edge_cases.test.ts`).
- **Retest Result:** **PASS**.

---

### 14. Honest Biometric Labeling on Vault Lock Screen (BUG-14 — P1)
- **Issue:** `VaultLockScreen` displayed `"FaceID / Android Biometrics Ready"` despite no native `BiometricPrompt` implementation.
- **Root Cause:** Aspirational placeholder UI copy.
- **Files Modified:** `apps/web/src/components/VaultLockScreen.tsx`
- **Fix Applied:** Replaced misleading biometric copy with accurate `"Bảo vệ bằng mã PIN cục bộ (PBKDF2-SHA256)"` / `"Protected by local PIN (PBKDF2-SHA256)"`.
- **Tests Performed:** Code inspection & TypeScript build.
- **Retest Result:** **PASS**.

---

### 15. Android Privacy, Network Security, Branded Adaptive Icon, Release Feature Gating & R8/AAB Setup (BUG-15 / SEC-04, SEC-05, SEC-06 — P1)
- **Issue:** One-tap notifications exposed spending amounts on locked screens; `network_security_config.xml` was absent; launcher icon used the default Capacitor template; R8 minification was disabled (`minifyEnabled false`); Bank Simulator was exposed in Release builds; no `.aab` release pipeline existed.
- **Root Cause:** Initial Capacitor template defaults not yet hardened for Play Store distribution.
- **Files Modified:**
  - `apps/web/android/app/src/main/java/com/moneytracker/app/MoneyTrackerNotificationListener.java`
  - `apps/web/android/app/src/main/java/com/moneytracker/app/MoneyTrackerNativePlugin.java`
  - `apps/web/android/app/src/main/res/xml/network_security_config.xml` (new)
  - `apps/web/android/app/src/main/AndroidManifest.xml`
  - `apps/web/android/app/src/main/res/values/ic_launcher_background.xml`
  - `apps/web/android/app/src/main/res/drawable/ic_launcher_foreground.xml` (new)
  - `apps/web/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml` & `ic_launcher_round.xml`
  - `apps/web/android/app/build.gradle`, `apps/web/android/app/proguard-rules.pro`, `apps/web/android/.gitignore`
  - `apps/web/src/native/androidBridge.ts`, `apps/web/src/screens/SettingsScreen.tsx`
- **Fix Applied:**
  - Added `NotificationCompat.VISIBILITY_PRIVATE` + redacted `publicVersion` (`"New bank transaction detected — unlock to view"`) and `channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE)`.
  - Added `network_security_config.xml` with `<base-config cleartextTrafficPermitted="false" />`.
  - Designed custom emerald (`#059669`) + white vector wallet adaptive launcher icon.
  - Exposed `BuildConfig.DEBUG` to hide Bank Notification Simulator on native Android Release builds.
  - Enabled R8 (`minifyEnabled true`, `shrinkResources true`) with Capacitor/Credentials ProGuard rules, bumped `versionName` to `1.0.0`, and wired optional gitignored `keystore.properties` / env-var signing into `bundleRelease`.
- **Tests Performed:** Full `gradlew assembleDebug bundleRelease` including `:app:lintVitalRelease` and `:app:minifyReleaseWithR8`.
- **Retest Result:** **PASS** — Debug APK (`5.34 MB`) and Release AAB (`2.19 MB`, 59% smaller!) built cleanly with zero errors.

---

### 16. Single Startup Storage Hydration (BUG-16 — P1 Performance)
- **Issue:** `useMoneyTracker.tsx` invoked `loadState()` twice on initial mount (once for `state` and once for `isLocked`), parsing the entire ledger JSON twice synchronously on cold startup.
- **Root Cause:** Independent lazy initializers calling `loadState()` separately.
- **Files Modified:** `apps/web/src/store/useMoneyTracker.tsx`
- **Fix Applied:** Computed `initialState` once via a `useRef` initializer and shared it between `state` and `isLocked`.
- **Tests Performed:** Measured cold launch before (`2355ms`) vs after (`2015ms`) on Pixel 9 API 37 emulator.
- **Retest Result:** **PASS** (~340ms faster cold startup).
