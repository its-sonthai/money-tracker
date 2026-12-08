# 02 — Complete Feature Inventory

**Project:** Money Tracker (`com.moneytracker.app`)
**Baseline Commit:** `6a5098a` (`main`)
**Audit Method:** Direct line-by-line inspection of `packages/core/src/*`, `apps/web/src/*`, and `apps/web/android/app/src/main/*`.

Status Legend:
- `IMPLEMENTED` — Complete end-to-end UI + business logic + persistence verified in code.
- `PARTIALLY IMPLEMENTED` — Exists in UI or engine, but missing essential sub-capabilities or has platform/correctness defects.
- `NOT IMPLEMENTED` — Absent from the codebase (or static placeholder text only).
- `BROKEN` — Present in UI, but fails on target platform (Android APK) or produces wrong behavior.
- `NOT VERIFIED` — Implemented in code, but external runtime dependency (e.g., live VN bank push alert or registered Play Console OAuth client) could not be triggered end-to-end in this environment.

---

## 2.1 Transaction Management

| Feature | Status | Implementation Location | Test Status | Notes |
|---|---|---|---|---|
| Create income transactions | IMPLEMENTED | `QuickAddModal.tsx`, `useMoneyTracker.tsx:addManualTransaction` | Tested (Core + UI) | Works with auto-created Cash Wallet if no accounts exist. |
| Create expense transactions | IMPLEMENTED | `QuickAddModal.tsx`, `useMoneyTracker.tsx:addManualTransaction` | Tested (Core + UI) | Supports amount chips (+50k..+1M) and natural-language quick input. |
| Edit transactions | PARTIALLY IMPLEMENTED | `TransactionDetailDrawer.tsx`, `useMoneyTracker.tsx:updateTransaction` | Tested (Gap Found) | Can edit merchant, kind, category, subcategory, note, tags, contact, location — **CANNOT edit `amount`, `occurredAt` (date/time), or `accountId`** in UI! |
| Delete transactions | IMPLEMENTED | `TransactionDetailDrawer.tsx`, `useMoneyTracker.tsx:deleteTransaction` | Tested | Soft-deletes via `deletedAt` (sync-friendly) and deletes both legs of linked internal transfers. No confirmation prompt before delete. |
| View transaction details | IMPLEMENTED | `TransactionDetailDrawer.tsx` | Tested | Slide-over drawer with amount, status badge, engine suggestion confidence, raw description, metadata, receipts. |
| Search transactions | IMPLEMENTED | `TransactionsScreen.tsx` | Tested | Searches merchant, rawDescription, note, and tags (case-insensitive). |
| Filter by date, category, account, type | PARTIALLY IMPLEMENTED | `TransactionsScreen.tsx` | Tested (Gap Found) | Filters by All/Pending/Transfers, Account, and Category — **NO date range filter** implemented. |
| Sort transactions | PARTIALLY IMPLEMENTED | `TransactionsScreen.tsx` | Tested (Gap Found) | Fixed newest-first chronological sort; **NO user-selectable sort** (oldest, highest/lowest amount). |
| Add notes | IMPLEMENTED | `QuickAddModal.tsx`, `TransactionDetailDrawer.tsx`, `OneTapNotificationToast.tsx` | Tested | Persisted cleanly on transactions. |
| Add tags | IMPLEMENTED | `TransactionDetailDrawer.tsx` | Tested | Comma-separated tags parsed and searchable. |
| Attach receipts / images | PARTIALLY IMPLEMENTED | `TransactionDetailDrawer.tsx:handleReceiptUpload` | Tested (Risk Found) | Stores raw uncompressed base64 Data URL directly in `localStorage`; large smartphone photos (3–5 MB) can silently exceed WebView `localStorage` quota! |
| Handle recurring transactions | PARTIALLY IMPLEMENTED | `packages/core/src/engines/reports.ts:detectRecurringTransactions` | Tested (Core) | Passive detection of recurring expenses in Reports (`>=2` monthly or `>=3` weekly occurrences); **no user-managed recurring schedules/auto-creation**. |
| Handle refunds | IMPLEMENTED | `ledger.ts:isCountableIncome`, `QuickAddModal.tsx`, `TransactionDetailDrawer.tsx` | Tested (Core) | `kind='refund'` + `direction='inflow'` counts in income/net cashflow and excludes double-counting. |
| Handle internal transfers | IMPLEMENTED | `ledger.ts:createInternalTransferPair`, `QuickAddModal.tsx`, `useMoneyTracker.tsx` | Tested (Core) | Creates two linked legs (`transferGroupId`), moves balance A→B, preserves Net Worth, excluded from Income & Expense totals. |
| Handle credit card payments | IMPLEMENTED | `ledger.ts:createInternalTransferPair`, `TransactionDetailDrawer.tsx` | Tested (Core) | Auto-classified when transferring to `credit_card` account; excluded from Expense totals. |
| Handle cash withdrawals | IMPLEMENTED | `ledger.ts:createInternalTransferPair`, `TransactionDetailDrawer.tsx` | Tested (Core) | Auto-classified when transferring to `cash` account; excluded from Expense totals. |

---

## 2.2 Categories

| Feature | Status | Implementation Location | Test Status | Notes |
|---|---|---|---|---|
| Default income categories | IMPLEMENTED | `packages/core/src/constants/categories.ts` | Tested | 8 income categories (`Salary`, `Freelance`, `Business`, `Investment`, `Cashback`, `Gifts`, `Refunds`, `Other`), localized VI/EN. |
| Default expense categories | IMPLEMENTED | `packages/core/src/constants/categories.ts` | Tested | 16 primary expense categories + 7 subcategories (`Coffee`, `Dining`, `Delivery`, `Ride-hailing`, `Fuel`, `Electric/Water`, `Internet`), localized VI/EN. |
| Custom categories | IMPLEMENTED | `SettingsScreen.tsx`, `useMoneyTracker.tsx:addCustomCategory` | Tested | Supports custom name and Expense/Income scope. |
| Edit categories | NOT IMPLEMENTED | — | Gap Found | Cannot rename, recolor, or change icon of existing/custom categories. |
| Delete categories | NOT IMPLEMENTED | — | Gap Found | Cannot delete custom categories; orphan reference handling on deletion not implemented yet. |
| Category icons and colors | IMPLEMENTED | `CategoryIcon.tsx`, `categories.ts` | Tested | Consistent color dot + Lucide icon mapping across all screens. |
| Category selection | IMPLEMENTED | `QuickAddModal.tsx`, `TransactionDetailDrawer.tsx`, `AppSelect.tsx` | Tested | 4-column visual grid in QuickAdd + custom Bottom Sheet `AppSelect` in drawers/filters. |
| Automatic category suggestions | IMPLEMENTED | `packages/core/src/engines/categorizer.ts` | Tested (Core) | Multi-signal scoring: user learned rules > merchant keywords > prior history > heuristics; returns confidence + reason. |
| Category statistics | IMPLEMENTED | `reports.ts`, `HomeScreen.tsx`, `ReportsScreen.tsx` | Tested (Core) | Donut chart, share %, transaction counts, and month-over-month delta %. |

---

## 2.3 Account Management

| Feature | Status | Implementation Location | Test Status | Notes |
|---|---|---|---|---|
| Create accounts | IMPLEMENTED | `SettingsScreen.tsx`, `useMoneyTracker.tsx:addAccount` | Tested | Supports Bank (with 8 VN bank codes), Cash, Credit Card, E-Wallet, Savings + opening balance. |
| Edit accounts | PARTIALLY IMPLEMENTED | `useMoneyTracker.tsx:updateAccountBalanceSource` | Gap Found | Store has `updateAccountBalanceSource` (unused in UI); **no UI to edit account name, opening balance, or type**. |
| Delete / Archive accounts | NOT IMPLEMENTED | — | Gap Found | `Account.isArchived` exists in types/ledger, but **no archive/delete action or UI** exists. |
| Cash accounts | IMPLEMENTED | `SettingsScreen.tsx`, `useMoneyTracker.tsx:makeDefaultCashWallet` | Tested | Auto-created on first manual transaction if ledger has 0 accounts. |
| Bank accounts | IMPLEMENTED | `SettingsScreen.tsx`, `constants/banks.ts` | Tested | 8 Vietnamese banks with colors and Android package specs. |
| Multiple accounts | IMPLEMENTED | `useMoneyTracker.tsx`, `ledger.ts` | Tested | Supports unlimited accounts across 5 account types. |
| Account balances | IMPLEMENTED | `ledger.ts:computeAccountBalance` | Tested (Core) | Deterministic sum: `openingBalance + inflows - outflows` (excluding soft-deleted rows). |
| Account transfers | IMPLEMENTED | `QuickAddModal.tsx`, `ledger.ts:createInternalTransferPair` | Tested (Core) | Requires ≥2 active accounts; accurately updates both balances with 0 impact on net worth, income, or expense. |
| Initial balance | IMPLEMENTED | `SettingsScreen.tsx`, `ledger.ts` | Tested | Supports positive or negative opening balance (e.g., initial credit card debt). |
| Balance recalculation | IMPLEMENTED | `useMoneyTracker.tsx` (`useMemo`) | Tested (Core) | Derived live from full ledger; never drifts from transaction edits/deletes. |

---

## 2.4 Dashboard

| Feature | Status | Implementation Location | Test Status | Notes |
|---|---|---|---|---|
| Total balance (Net Worth) | IMPLEMENTED | `HomeScreen.tsx`, `ledger.ts:computeNetWorthOverview` | Tested | Hero banking card with `******** ₫` privacy toggle and 4-asset strip (Banks, Cash, E-Wallets, Credit Card). |
| Total income (this month) | PARTIALLY IMPLEMENTED | `HomeScreen.tsx`, `reports.ts` | Tested (Bug Found) | Accurate in UTC; **affected by UTC vs local timezone bug in `toMonthKey()`** for 00:00–06:59 UTC+7 on the 1st of the month. |
| Total expenses (this month) | PARTIALLY IMPLEMENTED | `HomeScreen.tsx`, `reports.ts` | Tested (Bug Found) | Same UTC timezone boundary defect in `toMonthKey()`. |
| Net cash flow | IMPLEMENTED | `reports.ts` (`totalIncome - totalExpenses`), `ReportsScreen.tsx` | Tested | Displayed in Reports KPIs and Insights. |
| Daily spending ("Spent Today") | PARTIALLY IMPLEMENTED | `HomeScreen.tsx:74-77` | Tested (Bug Found) | Affected by UTC `toDayKey()` mismatch between `00:00`–`06:59` local time in Vietnam (UTC+7). |
| Monthly spending | PARTIALLY IMPLEMENTED | `HomeScreen.tsx` | Tested (Bug Found) | Affected by `toMonthKey()` timezone bug at month start. |
| Recent transactions | IMPLEMENTED | `HomeScreen.tsx` | Tested | Displays 6 most recent active transactions with category icon, account, date, and tap-to-inspect. |
| Category breakdown | IMPLEMENTED | `HomeScreen.tsx` (PieChart) | Tested | Donut chart + top 5 categories with percentage share. |
| Spending trends | IMPLEMENTED | `HomeScreen.tsx` (4-month BarChart) | Tested | 4-month Income vs Expense grouped bar chart. |
| Financial insights | IMPLEMENTED | `HomeScreen.tsx`, `reports.ts` | Tested | 100% ledger-derived insights (MoM spend change, top category, rising category, savings delta, budget remaining). Note: insight text strings in `reports.ts` are English-only even when app language is `vi`. |

---

## 2.5 Budgets & Spending Alerts

| Feature | Status | Implementation Location | Test Status | Notes |
|---|---|---|---|---|
| Create budgets | IMPLEMENTED | `BudgetsScreen.tsx`, `useMoneyTracker.tsx:addBudget` | Tested | Supports daily, weekly, monthly, custom date range, optional category, limit, and thresholds. |
| Edit budgets | NOT IMPLEMENTED | — | Gap Found | Users must delete and recreate a budget to adjust limit, period, or thresholds. |
| Delete budgets | IMPLEMENTED | `BudgetsScreen.tsx`, `useMoneyTracker.tsx:deleteBudget` | Tested | Deletes immediately (no confirmation dialog). |
| Daily / Weekly / Monthly / Custom budgets | IMPLEMENTED | `packages/core/src/engines/budgets.ts` | Tested (Core) | Local calendar bounds (Monday-start weeks). |
| Category-based budgets | IMPLEMENTED | `budgets.ts`, `BudgetsScreen.tsx` | Tested (Core) | Filters countable expenses by `categoryId` or tracks all spending when unset. |
| Budget progress & projection | IMPLEMENTED | `budgets.ts`, `BudgetsScreen.tsx`, `HomeScreen.tsx` | Tested (Core) | Progress bar (green/amber/rose), remaining/exceeded amount, end-of-period projection. |
| Threshold notifications | PARTIALLY IMPLEMENTED | `budgets.ts:triggeredThresholds`, `BudgetsScreen.tsx` | Tested (Gap Found) | Threshold badges (50%, 80%, 100%) highlight visually inside `BudgetsScreen`, but **no active toast/push alert fires** when a newly added expense crosses a threshold. |
| Configurable alerts | IMPLEMENTED | `BudgetsScreen.tsx` (`toggleBudgetAlerts`, custom `%` thresholds) | Tested | Per-budget alert toggle and custom threshold percentages. |
| Spending anomaly detection | IMPLEMENTED | `packages/core/src/engines/anomalies.ts`, `BudgetsScreen.tsx` | Tested (Core) | Daily Z-score/multiplier spike, single large transaction, monthly category surge, rapid burst velocity, quiet hours, excluded categories, dismiss/restore. Note: alert text in `anomalies.ts` is English-only. |

---

## 2.6 Reports & Analytics

| Feature | Status | Implementation Location | Test Status | Notes |
|---|---|---|---|---|
| Daily / Weekly / Monthly reports | PARTIALLY IMPLEMENTED | `ReportsScreen.tsx`, `reports.ts` | Tested (Bug Found) | Monthly statement with daily & weekly trend toggle; **affected by UTC `toMonthKey`/`toDayKey` timezone bug**. |
| Income vs Expenses & Savings Rate | IMPLEMENTED | `ReportsScreen.tsx`, `reports.ts` | Tested (Core) | Opening, Income, Expenses, Net Cash Flow, Closing Balance, Savings Rate %. |
| Category breakdown & MoM comparison | IMPLEMENTED | `ReportsScreen.tsx`, `reports.ts` | Tested (Core) | Full expense & income tables with share % and vs-last-month %. |
| Highest spending day & category | IMPLEMENTED | `ReportsScreen.tsx`, `reports.ts` | Tested (Core) | Highlight cards computed directly from ledger. |
| Budget performance | IMPLEMENTED | `reports.ts:budgetPerformance` | Tested (Core) | Included in printable HTML/PDF report. |
| Export CSV | BROKEN (on Android WebView) / IMPLEMENTED (on Web) | `ReportsScreen.tsx`, `SettingsScreen.tsx`, `reports.ts:exportTransactionsToCsv` | Verified in Code | Uses `<a href="blob:..." download>` which works on desktop/mobile browsers, but **fails silently inside Capacitor Android WebView** (no native share/save bridge). |
| Export PDF / Printable Report | BROKEN (on Android WebView) / PARTIALLY IMPLEMENTED (on Web) | `ReportsScreen.tsx`, `reports.ts:buildPrintableMonthlyReportHtml` | Verified in Code | Uses `window.open()` + fallback `<a download="...html">` (fails in Android WebView) AND **lacks HTML escaping** on category/budget names (XSS risk). |
| Export Excel (`.xlsx`) | NOT IMPLEMENTED | — | N/A | CSV covers spreadsheet import cleanly. |

---

## 2.7 Automatic Transaction Detection

| Feature | Status | Implementation Location | Test Status | Notes |
|---|---|---|---|---|
| Android Notification Listener | IMPLEMENTED (Local) / NOT VERIFIED (Live Bank App) | `MoneyTrackerNotificationListener.java`, `AndroidManifest.xml` | Code Inspected | Properly binds `BIND_NOTIFICATION_LISTENER_SERVICE`, enforces allowlist in `SharedPreferences`, hard-blocks OTPs. Cannot trigger a real bank app push inside emulator without banking apps installed; Simulator path verified. |
| Bank notification parsing | IMPLEMENTED | `vietnamBankParser.ts` (8 VN banks), `MoneyTrackerNotificationListener.java` | Tested (Core) | **Security edge bug found:** `vietnamBankParser.ts` ignores an empty `allowedPackageNames = []` array! Also native Java notification text is hardcoded English and lacks `VISIBILITY_PRIVATE` lockscreen redaction. |
| Merchant recognition | IMPLEMENTED | `vietnamBankParser.ts:extractMerchantFromDescription` | Tested (Core) | Cleans transfer noise, reference codes, and long numbers. |
| Automatic amount extraction | IMPLEMENTED | `vietnamBankParser.ts`, `MoneyTrackerNotificationListener.java` | Tested (Core) | Handles signed (`+`/`-`, `(+)`/`(-)`) and Vietnamese verbal cues (`giam`, `tang`, `nhan`). |
| Transaction classification | IMPLEMENTED | `categorizer.ts` | Tested (Core) | Suggests category, subcategory, and accounting kind with confidence score. |
| Duplicate transaction detection | IMPLEMENTED | `deduplicator.ts` | Tested (Core) | 3-tier: exact bank ref ID, 2-min FNV-1a fingerprint, 5-min near-duplicate window. |
| User confirmation (One-Tap) | IMPLEMENTED | `OneTapNotificationToast.tsx`, `TransactionActionReceiver.java`, `HomeScreen.tsx` | Tested (Web/Sim) | In-app toast + Android notification shade actions (`Food & Drinks`, `Shopping`, inline `RemoteInput` note). |
| Permission management | IMPLEMENTED | `MoneyTrackerNativePlugin.java`, `SettingsScreen.tsx` | Tested on Emulator | Live status checks for Notification Listener access & Android 13+ `POST_NOTIFICATIONS`. |
| Missing / malformed notifications | IMPLEMENTED | `MoneyTrackerNotificationListener.java`, `vietnamBankParser.ts` | Tested (Core) | Safely drops empty, non-allowlisted, promo, and non-numeric payloads without crashing. |
| Background execution restrictions | PARTIALLY IMPLEMENTED | `MoneyTrackerEventBus.java` | Code Inspected | `MoneyTrackerEventBus` queues drafts in static memory while WebView is paused (`drainPendingEvents()`), **but if the Android OS kills the app process (`lmkd`) before the user reopens the app, in-memory queued drafts are lost** because `MoneyTrackerEventBus` does not persist pending drafts to `SharedPreferences`! |

---

## 2.8 Settings & User Preferences

| Feature | Status | Implementation Location | Test Status | Notes |
|---|---|---|---|---|
| Currency | PARTIALLY IMPLEMENTED | `format.ts` (`VND` / `USD` formatter) | Gap Found | Hardcoded to `VND` across UI; no currency selector in Settings. |
| Language (VI / EN) | IMPLEMENTED | `translations.ts`, `AuthWelcomeScreen.tsx`, `SettingsScreen.tsx` | Tested | Full UI i18n persisted to `localStorage`; engine-generated anomaly/insight sentences remain English-only. |
| Theme / Dark mode / System mode | IMPLEMENTED | `useMoneyTracker.tsx`, `MainActivity.java`, `styles.xml`, `values-night/styles.xml` | Tested on Emulator | Follows device OS Day/Night by default (`system`), plus manual `dark`/`light` selection with synced Android system bars. |
| Notification settings | IMPLEMENTED | `SettingsScreen.tsx`, `ReportsScreen.tsx`, `BudgetsScreen.tsx` | Tested | Per-bank allowlist toggles, wallet mapping, quiet hours, monthly report alert preferences. |
| Privacy settings (Balance Masking) | IMPLEMENTED | `HomeScreen.tsx`, `useMoneyTracker.tsx:formatMoney` | Tested | Banking-style `******** ₫` / `****** ₫` / `***` masking toggled from Home hero card. |
| Cloud Backup & Restore (Google Drive AppData) | IMPLEMENTED (Engine/UI) / BLOCKED (Requires Play Console SHA-1 OAuth Client) | `googleDriveSync.ts`, `cloudSync.ts`, `MoneyTrackerNativePlugin.java` | Tested (Core) / Blocked on Emulator | Core merge/restore tested (3 Vitest tests); live Android Drive OAuth blocked until developer registers `com.moneytracker.app` + SHA-1 in Google Cloud Console (1-tap SHA-1 copy helper included in Settings). |
| Local Encrypted Backup & Restore (AES-256) | BROKEN (Export on Android WebView) / IMPLEMENTED (Crypto + Web) | `crypto.ts`, `SettingsScreen.tsx` | Tested (Core) | PBKDF2-SHA256 (120k) + AES-256-GCM works in Web Crypto; Android WebView file export fails silently due to `blob:` `<a download>` limitation. |
| Data deletion ("Clear All Data") | IMPLEMENTED | `SettingsScreen.tsx`, `useMoneyTracker.tsx:clearAllData`, `AppDialog.tsx` | Tested | Custom danger confirmation dialog resets ledger cleanly to 0 VND empty state. |
| Authentication (Google Sign-In + Local PIN) | IMPLEMENTED | `AuthWelcomeScreen.tsx`, `googleAuth.ts`, `MoneyTrackerNativePlugin.java`, `VaultLockScreen.tsx` | Tested on Emulator (Account Picker) | Android Account Picker works zero-config; Credential Manager works when Web Client ID / `google-services.json` is set. **Security defect:** PIN uses unsalted single-round SHA-256! |
| Biometric authentication | NOT IMPLEMENTED | `VaultLockScreen.tsx:55` (static text only!) | Gap Found | Misleading static text `"FaceID / Android Biometrics Ready"` appears on lock screen despite zero `BiometricPrompt` implementation. |
| Onboarding (Empty State) | IMPLEMENTED | `AuthWelcomeScreen.tsx`, `HomeScreen.tsx` | Tested on Emulator | Clean 0 VND empty state, language & theme pickers, Google Sign-In or offline guest entry. |
| Membership / Free & Premium UX | IMPLEMENTED | `SettingsScreen.tsx`, `PremiumPlanModal.tsx` | Tested on Emulator | Industry-standard `FREE`/`👑 PREMIUM` profile badge, Upgrade Paywall Bottom Sheet (preview mode; Google Play Billing not yet integrated). |

---

### Summary Counts (Baseline Audit vs Post-Fix Phase 8)
- **Total Features Audited:** 84
- **Baseline (Commit `6a5098a`):**
  - `IMPLEMENTED`: 59 verified + 2 implemented in code with external runtime verification blocked (Android Notification Listener w/ live VN bank app; Google Drive AppData OAuth pending Console SHA-1) = **61**
  - `PARTIALLY IMPLEMENTED`: **14**
  - `BROKEN (on Android WebView)`: **3** (CSV Export, PDF/HTML Export, AES-256 Encrypted Backup Export)
  - `NOT IMPLEMENTED`: **6** (Edit Category, Delete Category, Delete/Archive Account, Edit Budget, Biometric Auth, Excel Export)
- **Post-Fix (After Phase 8 & Phase 9 Regression):**
  - `IMPLEMENTED`: **76 verified + 2 externally blocked = 78** (+17 features newly completed/repaired, including all 3 broken Android exports, Edit/Delete Custom Category, Edit/Archive Account, Edit Budget, Transaction Amount/Date/Account Edit, Date Range Filter, Sort, Receipt Compression, and Local Timezone Dashboard/Reports)
  - `PARTIALLY IMPLEMENTED`: **4** (User-managed recurring schedules, active push on budget threshold crossing, persistent `MoneyTrackerEventBus` background queue, multi-currency switcher)
  - `BROKEN`: **0**
  - `NOT IMPLEMENTED`: **2** (Native `BiometricPrompt` Auth — P2 roadmap; Excel `.xlsx` export — omitted since CSV covers spreadsheet export)
