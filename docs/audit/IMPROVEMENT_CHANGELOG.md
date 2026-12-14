# Money Tracker — Improvement Changelog

**Date:** 2026-12-14  
**Scope:** Direct implementation of P0 financial/security fixes, P1 core UX & Vietnamese localization improvements, P2 mobile polish & hardening, and automated regression tests.

---

## P0 — Critical Financial, Parsing, Data Integrity & Security Fixes

### 1. Fixed Bank Notification Amount Corruption on Hyphenated Dates & References (`FIN-01`)
- **File:** [vietnamBankParser.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/parsers/vietnamBankParser.ts)
- **Rationale:** `extractAmountAndDirection` previously matched `-12` inside `14-12-2026` or `-2634001` inside `FT-2634001` as a negative VND transaction amount before reaching verbal cues like `giam 215,000 VND`.
- **Changes:** Masks date patterns (`DD-MM-YYYY`, `YYYY-MM-DD`) before amount extraction; enforces delimiter boundaries and explicit currency (`VND`/`d`) for primary signed matches, checks verbal Vietnamese cues next, and restricts currency-less signed fallback to delimited amounts `>= 1,000 VND`.

### 2. Synchronized Transaction `direction` & Protected Linked Transfer Integrity on Edit (`FIN-02`)
- **Files:** [useMoneyTracker.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/store/useMoneyTracker.tsx), [TransactionDetailDrawer.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/TransactionDetailDrawer.tsx)
- **Rationale:** Editing a transaction's accounting `kind` (e.g., `expense` → `income`) previously left `direction` unchanged, causing phantom missing transactions in reports and inverted balance math; editing `kind` on one leg of a linked transfer broke double-entry pairing.
- **Changes:** `updateTransaction` now automatically synchronizes `direction` when `kind` changes (`income`/`refund` → `inflow`, `expense`/`external_transfer`/`credit_card_payment`/`cash_withdrawal` → `outflow`), recalculates transaction fingerprints on edits, and preserves `kind`/`accountId`/`direction` on linked `transferGroupId` pairs. `TransactionDetailDrawer` now disables `accountingKind` on linked transfers and previews the updated inflow/outflow sign live before saving.

### 3. Eliminated Archived Account Fallback Leaks & Enforced Strict Amount Validation (`FIN-03`)
- **File:** [useMoneyTracker.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/store/useMoneyTracker.tsx)
- **Rationale:** `addManualTransaction`, `importCsvTransactions`, `simulateBankNotification`, and Android `onDraft` fell back to `state.accounts[0]` or `accounts.find(bankCode)` without filtering `!a.isArchived`, routing new transactions into archived accounts invisible to Net Worth.
- **Changes:** Filtered `!a.isArchived` across all account lookups and added strict finite positive integer VND guards in `addManualTransaction` and `importCsvTransactions`.

### 4. Fixed Past-Month Report Budget Evaluation & Excluded-Account Net Worth Reconciliation (`FIN-04`)
- **Files:** [reports.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/reports.ts), [ledger.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/ledger.ts)
- **Rationale:** Historical monthly reports previously evaluated completed months using today's day-of-month, producing grossly inflated EOM projections; `computeNetWorthOverview` included `includeInNetWorth: false` accounts in asset category subtotals, breaking reconciliation with `totalNetWorth`.
- **Changes:** `generateMonthlyReport` now evaluates past months at `monthEnd`, future months at `monthStart`, and the current month at `new Date()`. `computeNetWorthOverview` now aggregates `liquidBankBalance`, `cashBalance`, `eWalletBalance`, `savingsBalance`, `creditCardDebt`, and sync totals strictly over accounts with `includeInNetWorth === true`.

### 5. Fixed CSV Direction Substring Bug, UTF-8 BOM, Round-Trip `Kind`/`Category`, & Formula Injection (`FIN-05`)
- **Files:** [csvImporter.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/parsers/csvImporter.ts), [reports.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/reports.ts), [useMoneyTracker.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/store/useMoneyTracker.tsx)
- **Rationale:** `typeCell.includes('in')` misclassified outflow types containing `"in"` (like `"Dining"` or `"Online"`) as income; Excel/Vietnamese bank UTF-8 BOM headers were unstripped; CSV exports lacked formula injection neutralization (`=`, `+`, `-`, `@`); `categoryHint` was dropped during import.
- **Changes:** Replaced substring checks with word-boundary outflow/inflow matching, stripped leading `\uFEFF` BOM, parsed optional `Kind` column, matched `categoryHint` against both English and Vietnamese category labels during `importCsvTransactions`, and neutralized formula prefixes on exported text columns (preserving numeric `Amount`).

---

## P1 — Core UX, Vietnamese Localization & Recovery Improvements

### 6. Added Per-Account Wallets Strip on Dashboard (`UX-01`, `UX-11`)
- **File:** [HomeScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/HomeScreen.tsx)
- **Changes:** Added a scrollable **Wallets & Accounts** strip right beneath the Hero Card so users immediately see individual balances (e.g., Vietcombank, MB Bank, Cash) with privacy blur support and a "+ Thêm ví" shortcut; kept the "Add Wallet" CTA visible in the empty state whenever there are zero transactions.

### 7. Full Vietnamese Localization for Insights, Anomalies, Charts, PDF & NLP (`UX-02`)
- **Files:** [reports.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/reports.ts), [anomalies.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/anomalies.ts), [quickInputParser.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/parsers/quickInputParser.ts), [useMoneyTracker.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/store/useMoneyTracker.tsx), [ReportsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/ReportsScreen.tsx)
- **Changes:** Added backwards-compatible `locale?: 'vi' | 'en'` and `categoryNameResolver` support across `generateMonthlyReport`, `buildPrintableMonthlyReportHtml`, and `detectSpendingAnomalies`; wired `lang` & `catLabel` from the store; improved Vietnamese merchant cleanup and food/transport keyword coverage in `parseQuickNaturalInput`.

### 8. Diacritic-Insensitive Vietnamese Search & Filtered Totals Strip (`UX-03`)
- **File:** [TransactionsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/TransactionsScreen.tsx)
- **Changes:** Switched search to `normalizeText()` across merchant, raw description, note, tags, and localized category names; added inline clear (`X`) button, a filtered summary bar (count, total income, total expense), and a one-tap "Reset filters" button.

### 9. Mobile-First Quick Add Reorder & Double-Submit Guard (`UX-04`, `UX-12`)
- **File:** [QuickAddModal.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/QuickAddModal.tsx)
- **Changes:** Elevated Expense/Income/Transfer tabs and Amount keypad to the top of the sheet with Vietnamese-friendly quick chips (`+10k`, `+25k`, `+50k`, `+100k`, `+200k`, `+500k`), compacted the NLP bar beneath, added a `submittingRef` double-tap guard, and added `Escape` / backdrop click-to-close.

### 10. Surfaced CSV Parse Errors, Sequential In-File Dedup & Local Date Preview (`UX-05`)
- **File:** [CsvImportModal.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/CsvImportModal.tsx)
- **Changes:** Added a visible row-level error warning card when `preview.errors.length > 0`, fixed preview duplicate detection to check both existing ledger and earlier rows in the same CSV file sequentially, and switched preview dates from UTC `.slice(0,10)` to local `toDayKey()`.

### 11. Added Delete Undo Recovery Toast & Mobile Quick-Lock Button (`UX-06`)
- **Files:** [useMoneyTracker.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/store/useMoneyTracker.tsx), [App.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/App.tsx)
- **Changes:** Implemented `restoreTransaction()` and a 6-second Undo recovery snackbar after deleting any transaction or linked transfer pair; added a `Lock` button to the mobile header when PIN lock is enabled.

---

## P2 — Mobile Responsiveness, Form Polish & Hardening

### 12. Mobile Safe-Area Insets & Modal Dismissal Consistency (`UX-07`, `UX-12`)
- **Files:** [index.css](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/index.css), [App.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/App.tsx), [BankSimulatorModal.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/BankSimulatorModal.tsx)
- **Changes:** Added `.safe-pt` and `.safe-pb` safe-area inset classes to the mobile header, bottom navigation bar, FAB, Undo toast, and bottom-sheet modals; standardized `Escape` key and backdrop click-to-close across all modals/drawers.

### 13. Formatted VND Inputs, Budget Validation & Status Urgency (`UX-08`)
- **Files:** [BudgetsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/BudgetsScreen.tsx), [SettingsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/SettingsScreen.tsx)
- **Changes:** Added live thousand-separator formatting to budget limit and account opening balance inputs, quick budget presets (`1M`, `3M`, `5M`, `10M`), explicit inline validation for invalid limits and reversed custom date ranges (`endDate < startDate`), rose/amber status pills & over-budget urgency coloring, and responsive flex-wrap on narrow `360px` bank allowlist rows.

### 14. Expanded Reports Month History, Mobile Chart Spacing & Export Feedback (`UX-09`)
- **File:** [ReportsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/ReportsScreen.tsx)
- **Changes:** Dynamic month selector spanning last 6 months + all historical ledger months; added `minTickGap={18}` and `interval="preserveStartEnd"` on daily chart `XAxis`; styled negative savings rate in rose; added confirmation banner after CSV/PDF export.

### 15. Hardened PIN Unlock Screen (`UX-10`)
- **File:** [VaultLockScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/components/VaultLockScreen.tsx)
- **Changes:** Enforced digits-only PIN entry, added verifying state during PBKDF2 derivation, and introduced a 30-second cooldown lockout after 5 consecutive failed attempts.

---

## Automated Regression Tests Added
- **File:** [ux_qa_regression.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/ux_qa_regression.test.ts)
- Covers `FIN-01`, `FIN-04`, `FIN-05`, full Vietnamese office worker persona Scenarios A–E, Vietnamese localization (`vi`) across reports/anomalies/PDF/NLP, and diacritic-insensitive search normalization.
