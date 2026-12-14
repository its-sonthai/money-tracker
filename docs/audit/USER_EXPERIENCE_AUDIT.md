# Money Tracker — User Experience & Product Audit

**Date:** 2026-12-14  
**Auditor Role:** Senior Product QA Engineer · Real-World Vietnamese User Simulator · Senior UX/UI Designer · Full-Stack Developer  
**Target:** `money-tracker` (`packages/core`, `apps/web`, `database/schema.sql`)  
**Test Environment & Limitations:**  
- Automated core engine & build checks executed directly via Vitest (`36/36` baseline tests passing) and Vite production build.
- **Testing Limitation (Explicitly Recorded):** Live interactive Chrome browser testing via Chrome DevTools MCP could not connect (`DevToolsActivePort` ENOENT — Chrome remote debugging was not active on host), and physical Android/iOS devices were not attached. All UI/UX, responsive (`360×800`, `390×844`, `430×932`, `768×1024`, `1440×900`), and interaction findings below are grounded in exhaustive line-by-line inspection of every React screen, component, CSS stylesheet, translation dictionary, store mutation, and core TypeScript engine, plus programmatic end-to-end scenario verification.

---

## 1. Executive Summary

### Overall Product Quality & Maturity
**Money Tracker** has a notably strong engineering foundation for a local-first personal finance app: integer-VND ledger arithmetic, double-entry internal transfers, PBKDF2-SHA256 PIN hashing, AES-256-GCM encrypted backup/restore, multi-tier deduplication, and custom mobile-friendly bottom-sheet pickers (`AppSelect`, `AppDateTimePicker`, `AppDialog`).

However, from the perspective of an **ordinary Vietnamese office worker (20M VND/month, 2 bank accounts + cash, smartphone-first)**, the product is **NOT yet ready for daily real-world release** due to **5 critical (P0) financial/parsing/data-integrity bugs** and **7 high-impact (P1) UX and localization gaps** that erode user trust and slow down daily expense tracking.

### Biggest Strengths
1. **Clean, honest local-first architecture**: Starts strictly clean at `0 VND` (no fake balances), enforces integer VND arithmetic, never stores bank passwords, and strictly blocks OTP/PIN keywords locally before extraction.
2. **Strong double-entry transfer model**: `createInternalTransferPair` keeps Net Worth invariant and excludes transfers from Income/Expense totals; soft-delete removes both linked legs atomically.
3. **Thoughtful mobile picker components**: Custom high-contrast bottom-sheet `AppSelect`, `AppDateTimePicker`, and `AppDialog` avoid inconsistent native Android WebView `<select>`/`<input type="date">` rendering.
4. **Solid cryptography**: PBKDF2-SHA256 (120,000 iterations, random 16-byte salt, constant-time compare) for PINs and AES-256-GCM for encrypted backups; HTML escaping in printable reports prevents XSS.

### Biggest Weaknesses
1. **Critical notification amount bug (P0)**: Any bank notification containing a hyphenated date (`14-12-2026`) or hyphenated reference (`FT-2634001`) before a verbal amount is misparsed as `-12 VND` instead of the real transaction amount.
2. **Silent ledger corruption on transaction edit (P0)**: Editing a transaction's accounting `kind` (e.g., `expense` → `income`) never updates `direction`, causing the transaction to vanish from reports while subtracting from balances; linked transfer legs can also be broken by editing `kind`.
3. **Missing per-account visibility on Dashboard (P1)**: Users with 2 bank accounts (Vietcombank + MB Bank) cannot see individual wallet balances on the Home screen and must dig into Settings.
4. **Half-Vietnamese, half-English experience (P1)**: Selecting Tiếng Việt leaves Monthly Insights, Anomaly Alerts, chart month/week labels, and PDF exports hardcoded in English.
5. **Diacritic-sensitive search & silent CSV errors (P1)**: Searching `"pho"` or `"ca phe"` fails to match `"Phở sáng"` / `"Cà phê sữa đá"`; invalid CSV rows produce zero error feedback in the UI.
6. **No Undo recovery & missing mobile quick-lock (P1)**: Deleting a transaction offers no Undo toast; mobile users with PIN enabled have no quick-lock button in the top bar.

### Readiness Verdict
**Status (Pre-Fix):** **Beta / Not Ready for Everyday Consumers.** Fixing the P0 financial/parsing bugs and P1 Vietnamese UX gaps will bring the web/mobile shell to strong daily-driver readiness (subject to live device & browser smoke testing).

---

## 2. UX/UI Findings

| ID | Screen | Problem | User Impact | Severity | Recommendation | Evidence |
|---|---|---|---|---|---|---|
| **UX-01** | Home (`HomeScreen.tsx`) | Individual account balances (e.g., Vietcombank vs MB Bank) are completely hidden from the Dashboard — only aggregated category totals (`Ngân hàng`, `Tiền mặt`) appear in the Hero Card. | A Vietnamese worker with 2 bank accounts cannot verify "How much is in VCB vs MB right now?" without navigating to Settings and scrolling down. Erodes trust in the displayed Total Balance. | **High (P1)** | Add a compact, horizontally scrollable **My Wallets / Ví của tôi** strip directly under the Hero Card showing each active account's color, name, and live balance (with privacy mask support) + a quick "+ Thêm ví" button. | [HomeScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/HomeScreen.tsx#L112-L188) |
| **UX-02** | Home, Budgets, Reports | All generated Monthly Insights, Anomaly Alert titles/messages, chart month/week labels (`Oct`, `Week 1`), and PDF report exports are hardcoded in English even when app language is `Tiếng Việt`. | Breaks trust and comprehension for Vietnamese users; app feels unfinished and developer-built. | **High (P1)** | Localize `generateMonthlyReport`, `buildPrintableMonthlyReportHtml`, and `detectSpendingAnomalies` via an optional `locale: 'vi' \| 'en'` parameter, and localize category names inside insights & alerts. | [reports.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/reports.ts#L95-L103), [anomalies.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/anomalies.ts#L109-L235) |
| **UX-03** | Transactions (`TransactionsScreen.tsx`) | Search filter uses raw `.toLowerCase().includes(q)` without stripping Vietnamese diacritics. | Typing `"pho"`, `"ca phe"`, or `"com trua"` returns 0 matches for `"Phở sáng"`, `"Cà phê sữa đá"`, `"Cơm trưa"`. Everyday Vietnamese mobile typing often omits tones. | **High (P1)** | Use `normalizeText()` (diacritic-insensitive) across merchant, raw description, note, tags, and localized category name. Add an inline clear (`X`) button and a filtered summary strip (count + inflow/outflow totals) with a "Reset filters" button. | [TransactionsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/TransactionsScreen.tsx#L63-L102) |
| **UX-04** | Quick Add (`QuickAddModal.tsx`) | Natural-language box sits ABOVE the Expense/Income/Transfer tabs and Amount entry; rapid double-tap on Submit can create duplicate manual entries; modal lacks Escape/backdrop dismissal. | Adds visual clutter and scroll distance on `360×800` / `390×844` phones before reaching the primary Amount keypad. Benchmark apps (Monefy, Money Manager) prioritize Type + Amount first. | **High (P1)** | Place Type Switcher + Amount Entry at the top, keep NLP as a sleek compact quick-bar directly below or toggleable, add double-submit guard, and support Escape + backdrop click-to-close. | [QuickAddModal.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/QuickAddModal.tsx#L172-L260) |
| **UX-05** | CSV Import (`CsvImportModal.tsx`) | `preview.errors` (missing columns, malformed dates, zero amounts) is NEVER displayed in the UI; in-file duplicate rows show as "New" in preview; dates use UTC `.slice(0,10)`. | Users pasting invalid bank CSVs see a disabled Import button with zero explanation. Preview count disagrees with actual imported rows when file has internal duplicates. | **High (P1)** | Render a visible error summary block listing row-level parse errors, compute sequential in-file + existing duplicate detection in preview, and format dates with `toDayKey()`. | [CsvImportModal.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/CsvImportModal.tsx#L33-L196) |
| **UX-06** | Global Shell (`App.tsx`) | Deleting a transaction (or transfer pair) has no Undo recovery mechanism; Mobile header omits the quick `Lock` button when PIN lock is enabled (present on Desktop sidebar only). | Accidental deletion forces manual re-entry; mobile users must dig into Settings to lock their vault in public. | **High (P1)** | Add `restoreTransaction` + a 6-second Undo snackbar after delete, and expose the `Lock` button in the mobile top header when PIN is active. | [App.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/App.tsx#L269-L330), [useMoneyTracker.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/store/useMoneyTracker.tsx#L1145-L1167) |
| **UX-07** | Mobile Shell (`App.tsx`, `index.css`) | Bottom navigation bar (`h-16`) and mobile FAB (`bottom-20`) do not account for `env(safe-area-inset-bottom)` even though `index.html` declares `viewport-fit=cover`. | On iOS / Android gesture-navigation phones, bottom nav labels collide with the system home bar. | **Medium (P2)** | Add `safe-area-inset-bottom` padding to bottom nav and offset the FAB accordingly; apply `safe-area-inset-top` to sticky mobile header. | [App.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/App.tsx#L285-L430), [index.html](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/index.html#L5) |
| **UX-08** | Budgets (`BudgetsScreen.tsx`) & Settings (`SettingsScreen.tsx`) | Budget limit and account opening balance inputs show raw unformatted digits (`3000000`); invalid/zero limit or reversed custom date range (`end < start`) fails silently with no error message; exceeded budget text uses muted grey instead of red. | Vietnamese millions (`3000000` vs `30000000`) are error-prone without thousand separators; silent form failures confuse users; over-budget state lacks visual urgency. | **Medium (P2)** | Format numeric inputs with live thousand separators, display inline validation errors for `limit <= 0` and `endDate < startDate`, add quick budget limit chips (`1M`, `3M`, `5M`, `10M`), and style exceeded budget status in rose/red with clear status pills. | [BudgetsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/BudgetsScreen.tsx#L97-L297), [SettingsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/SettingsScreen.tsx#L847-L894) |
| **UX-09** | Reports (`ReportsScreen.tsx`) | Month dropdown hardcoded to last 4 months only; Daily AreaChart has 31 ticks with no `minTickGap` (crowds at `360px`); CSV/PDF export provides no visual confirmation toast; negative savings rate has no rose color cue. | Users importing 6+ months of statements cannot inspect older monthly reports; narrow phone charts look cluttered; users unsure whether export succeeded. | **Medium (P2)** | Build month selector dynamically from recent 6 months + all months present in ledger; set `minTickGap={18}` on daily chart `XAxis`; show brief export success feedback; style negative savings rate in rose. | [ReportsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/ReportsScreen.tsx#L31-L55, #L160-L236) |
| **UX-10** | Vault Lock (`VaultLockScreen.tsx`) | Accepts non-numeric characters in PIN field; no verifying/disabled state during 120k PBKDF2 derivation; no rate-limit cooldown after repeated failed PIN attempts. | Rapid clicks queue redundant PBKDF2 work; lacks expected mobile banking PIN lockout feedback. | **Medium (P2)** | Strip non-digits, show verifying state, and add a 30-second lockout cooldown after 5 consecutive wrong PIN attempts. | [VaultLockScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/VaultLockScreen.tsx#L1-L64) |
| **UX-11** | Home Empty State (`HomeScreen.tsx`) | Once user adds 1 account (with 0 transactions), `isCompletelyEmpty` becomes `false` and the "Add Wallet" button vanishes from the empty state. | A user setting up 2 bank accounts + Cash loses the convenient wallet setup shortcut after adding their first account. | **Low (P2)** | Keep a secondary "Manage / Add Wallets" CTA visible whenever `activeTransactions.length === 0`, and also surface the Wallets strip directly on Home. | [HomeScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/HomeScreen.tsx#L70, #L303-L311) |
| **UX-12** | All Modals & Drawers | `QuickAddModal`, `BankSimulatorModal`, `CsvImportModal`, and `TransactionDetailDrawer` do not close on `Escape` key or backdrop click (unlike `AppDialog`, `AppSelect`, `PremiumPlanModal`). | Inconsistent keyboard and pointer interaction across the app. | **Low (P2)** | Add consistent `Escape` key listener and backdrop click-to-close across all modals and drawers. | [QuickAddModal.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/QuickAddModal.tsx#L173), [TransactionDetailDrawer.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/TransactionDetailDrawer.tsx#L192) |

---

## 3. Financial Logic & Data Integrity Findings

### FIN-01 (P0): Hyphenated Date/Ref Corrupts Bank Notification Amount
- **Example with VND values:** Input notification:  
  `"VPBank: Ngay 14-12-2026 TK *9021 giam 215,000 VND. ND: THANH TOAN PHARMACITY Q1."`
- **Actual behavior:** `extractAmountAndDirection` matches `-12` inside `14-12-2026` because `signedMatch` does not require a leading boundary or currency unit. It extracts **`amount = 12 VND` (`outflow`)** instead of **`215,000 VND`** — a **214,988 VND error**. Similarly, `"Ref FT-2634001 giam 85,000 VND"` extracts **`2,634,001 VND`** instead of **`85,000 VND`**.
- **Root cause:** [vietnamBankParser.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/parsers/vietnamBankParser.ts#L133-L148).

### FIN-02 (P0): Editing Transaction `kind` Leaves Stale `direction`, Breaking Ledger & Reports
- **Example with VND values:** User accidentally enters a `2,500,000 VND` freelance payment as an Expense (`kind: 'expense'`, `direction: 'outflow'`). Account balance drops by `2,500,000 VND`. User opens Transaction Details and changes Accounting Classification to `Income` (`kind: 'income'`) and saves.
- **Actual behavior:** `direction` remains `'outflow'`. Account balance STILL deducts `2,500,000 VND` (a **5,000,000 VND** balance swing error!). Because `isCountableIncome` requires `direction === 'inflow'` and `isCountableExpense` requires `kind === 'expense'`, the `2,500,000 VND` disappears completely from BOTH Income and Expense reports!
- **Linked Transfer variant:** Editing `kind` on one leg of a `2,000,000 VND` internal transfer changes only that leg to `expense`, while the opposite leg remains `internal_transfer`, inflating monthly expenses by `2,000,000 VND` while Net Worth stays unchanged.
- **Root cause:** [useMoneyTracker.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/store/useMoneyTracker.tsx#L1061-L1123), [TransactionDetailDrawer.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/TransactionDetailDrawer.tsx#L319-L330).

### FIN-03 (P0): Archived Account Fallback Leakage
- **Example with VND values:** User has Account A (`VCB Old`, archived) and Account B (`MB Bank`, active, `2,000,000 VND`). User adds a `100,000 VND` transaction or imports CSV without explicit account, or receives a VCB notification.
- **Actual behavior:** `state.accounts[0]` or `state.accounts.find((a) => a.bankCode === ...)` resolves to archived `VCB Old`. The transaction is written to an archived account and excluded from active Net Worth.
- **Root cause:** [useMoneyTracker.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/store/useMoneyTracker.tsx#L896-L898, #L1188-L1190, #L1348-L1350, #L1480-L1482).

### FIN-04 (P0): Past-Month Report Budget Projection & Excluded-Account Accounting Drift
- **Example with VND values:** On Dec 2, user views November's Monthly Financial Report where they spent `2,400,000 VND` against a `3,000,000 VND` Food budget.
- **Actual behavior:** `generateMonthlyReport` sets `budgetRefDate` to Nov 2 instead of Nov 30 (`monthEnd`), causing `evaluateBudget` to project 2 days of spending over 30 days → `projectedEndOfPeriod = 36,000,000 VND` for a month that already ended!
- Additionally, in `computeNetWorthOverview` ([ledger.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/ledger.ts#L85-L111)), asset subtotals (`liquidBankBalance`, `cashBalance`, etc.) include accounts where `includeInNetWorth === false`, so the sum of the asset strip does not equal `totalNetWorth`.
- **Root cause:** [reports.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/reports.ts#L350-L352), [ledger.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/ledger.ts#L85-L111).

### FIN-05 (P0): CSV Import Type Substring Bug, Missing BOM Strip & CSV Formula Injection
- **Example with VND values:** A CSV row with `Date=2026-12-10, Type=Dining, Amount=150000` is parsed by `parseBankStatementCsv`. Because `"dining".includes("in")` is `true` and checked before outflow cues, a `150,000 VND` expense is imported as **`+150,000 VND` income** (a **300,000 VND** cash-flow swing)!
- In `exportTransactionsToCsv`, a merchant or note beginning with `=CMD(...)` or `+1+1` is exported unescaped, posing a spreadsheet CSV formula injection risk.
- **Root cause:** [csvImporter.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/parsers/csvImporter.ts#L188-L195), [reports.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/reports.ts#L449-L452).

---

## 4. Prioritized Improvement Roadmap

### P0 — Critical Bugs, Financial Accuracy & Security (Fix Immediately)
1. **FIN-01**: Fix `vietnamBankParser.ts` amount extraction so hyphenated dates/references never hijack signed amount matching.
2. **FIN-02**: Fix `updateTransaction` to synchronize `direction` with `kind`, recalculate `fingerprint`, and protect linked `transferGroupId` legs from broken `kind` edits.
3. **FIN-03**: Filter `!a.isArchived` on all account fallback/bank lookups and enforce positive finite integer VND validation in `addManualTransaction` and `importCsvTransactions`.
4. **FIN-04**: Fix `generateMonthlyReport` `budgetRefDate` for completed past months (`monthEnd`), align `includeInNetWorth` across `computeNetWorthOverview` asset subtotals, and ensure report cash-flow consistency.
5. **FIN-05**: Fix `csvImporter.ts` direction token matching & UTF-8 BOM stripping, honor `categoryHint` on import, and protect string columns in `exportTransactionsToCsv` against CSV formula injection.

### P1 — Core UX Problems & Broken Functionality (Fix Next)
6. **UX-01**: Add live per-account Wallets strip directly on `HomeScreen` with privacy blur support and quick "+ Thêm ví" navigation.
7. **UX-02**: Localize Monthly Insights, Anomaly Alerts, chart month/week labels, and printable PDF reports for both `vi` and `en`, and improve Vietnamese NLP parsing in `quickInputParser.ts`.
8. **UX-03**: Make `TransactionsScreen` search diacritic-insensitive (`normalizeText`) with clear input button, active-filter summary bar (count + inflow/outflow), and one-tap Reset Filters.
9. **UX-04**: Reorder `QuickAddModal` for mobile speed (Type Tabs + Amount Entry first, compact NLP bar below), add double-submit protection, and add Escape/backdrop close.
10. **UX-05**: Surface `preview.errors` in `CsvImportModal`, fix sequential in-file duplicate detection in preview, and fix UTC date slice bug with `toDayKey`.
11. **UX-06**: Add `restoreTransaction` + 6-second Undo banner after deleting transactions, and add mobile header quick-Lock button when PIN is enabled.

### P2 — Visual Polish, Mobile Ergonomics & Hardening (Implement Where Practical)
12. **UX-07**: Add `env(safe-area-inset-bottom)` / `env(safe-area-inset-top)` support to mobile header, bottom nav, and FAB.
13. **UX-08**: Add live thousand-separator formatting + inline validation for Budget limits, custom date ranges, and Account opening balances + visual urgency for exceeded budgets.
14. **UX-09**: Dynamic month list (6+ months + all ledger months), cleaner mobile daily chart ticks (`minTickGap`), negative savings rate color cue, and export confirmation feedback on `ReportsScreen`.
15. **UX-10**: Harden `VaultLockScreen` with digits-only input, verifying state, and progressive cooldown after 5 wrong PIN attempts.
16. **UX-12**: Add consistent Escape + backdrop dismissal to all remaining modals/drawers.

### P3 — Nice-to-Have Future Enhancements (Defer Until P0–P2 Complete)
- Inline account creation modal directly inside `QuickAddModal` Transfer tab.
- Recurring transaction auto-scheduling & bill reminders.
- Multi-currency FX conversion (USD ↔ VND) ledger support.
- Biometric WebAuthn / Android BiometricPrompt unlock integration.
