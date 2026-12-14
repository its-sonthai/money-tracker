# Money Tracker — Functional & Technical QA Report (Pre-Fix Baseline)

**Date:** 2026-12-14  
**Scope:** End-to-end verification of Scenarios A–H, Financial Calculations, Data Integrity, Security/Privacy, and Build/Test Health.  
**Execution Method:**  
- Automated baseline suite: `npm test` (`packages/core` via Vitest) + `npm run build` (`tsc --noEmit` + Vite production bundle).
- Deep code-path & business-logic verification across all 19 core engine modules and 24 web UI/store modules.
- **Recorded Limitation:** Live Chrome interactive DOM automation was unavailable (`DevToolsActivePort` ENOENT on host), and physical Android/iOS devices were not connected. All UI test cases marked **FAIL** or **PARTIAL** below are backed by deterministic code-path reproduction and exact file/line evidence.

---

## 1. Baseline Automated Suite Results

| Check | Command | Result | Details |
|---|---|---|---|
| Core Unit Tests | `npm test` | **PASS** | 5 test files, 36/36 tests passed (`2.45s`) |
| Core Typecheck | `npm run build --workspace=packages/core` | **PASS** | `tsc --noEmit` — 0 errors |
| Web Typecheck & Build | `npm run build --workspace=apps/web` | **PASS** | `tsc --noEmit && vite build` — 2059 modules built in `8.82s` |

---

## 2. Scenario Test Matrix (Scenarios A–H)

| ID | Feature / Scenario | Test Case | Expected Result | Actual Result (Pre-Fix) | Status | Severity |
|---|---|---|---|---|---|---|
| **QA-A1** | First-time user / Onboarding | Fresh start with empty storage (`createEmptyInitialState`) | 0 VND balance, 0 accounts, 0 transactions, clean Welcome screen | Verified in `useMoneyTracker.tsx` & `seed.ts` — clean 0 VND empty state, legacy v1 seed auto-cleared | **PASS** | — |
| **QA-A2** | First-time user / Dashboard balance trust | Create 2 bank accounts (VCB `5,000,000`, MB `2,000,000`) + Cash (`500,000`); inspect Home | Total Net Worth = `7,500,000 VND`; user can inspect VCB vs MB balances directly on Dashboard | Total = `7,500,000 VND`, Banks = `7M ₫`, Cash = `500k ₫`, **but individual VCB & MB balances are hidden from Home** (buried in Settings) | **PARTIAL** | High (P1) |
| **QA-B1** | Daily expenses | Add breakfast `35,000`, lunch `45,000`, coffee `25,000`, transport `50,000` | Total expenses = `155,000 VND`; balances update accurately | Integer VND math exact; however, **rapid double-tap on Save** in `QuickAddModal` has no submit lock and can insert duplicate manual entries | **PARTIAL** | High (P1) |
| **QA-B2** | Edit transaction (amount/category) | Edit coffee from `25,000` to `30,000` VND | Balance recalculates by `-5,000 VND`, budget updates | Exact recalculation confirmed (`updateTransaction` + `computeAccountBalance`) | **PASS** | — |
| **QA-B3** | Edit transaction (`kind` change) | Change an `expense` (`2,500,000`) to `income` in `TransactionDetailDrawer` | `direction` flips to `inflow`, balance increases by `+5,000,000`, reports show `+2,500,000` income | **`direction` stays `'outflow'`!** Transaction disappears from BOTH Income & Expense reports while subtracting from balance | **FAIL** | Critical (P0) |
| **QA-B4** | Delete transaction & recovery | Delete a transaction via confirmation dialog | Soft-deleted cleanly, balance recalculates, Undo option offered | Confirmation dialog & soft-delete balance recalc work, **but zero Undo/restore UI exists** | **PARTIAL** | High (P1) |
| **QA-B5** | Search & filter (Vietnamese) | Search `"pho"` or `"ca phe"` when ledger contains `"Phở sáng"` and `"Cà phê sữa đá"` | Diacritic-insensitive search matches both items | **Returns 0 results** because `TransactionsScreen` uses raw `.toLowerCase().includes(q)` instead of `normalizeText` | **FAIL** | High (P1) |
| **QA-C1** | Income tracking | Add salary `20,000,000` (VCB) + freelance `2,500,000` (MB) | Total Income = `22,500,000 VND`, VCB +20M, MB +2.5M, Reports & Savings Rate update | Exact integer VND calculation verified in `ledger.ts` and `reports.ts` | **PASS** | — |
| **QA-D1** | Internal transfers | Transfer `2,000,000 VND` from VCB to MB | VCB `-2,000,000`, MB `+2,000,000`, Net Worth delta = `0`, excluded from Income & Expense | Core `createInternalTransferPair` and `isCountableExpense`/`isCountableIncome` satisfy all invariants | **PASS** | — |
| **QA-D2** | Internal transfer editing integrity | Open one leg of linked transfer in `TransactionDetailDrawer` and change `kind` to `expense` | Linked transfer `kind` should be protected (or both legs handled atomically) | `TransactionDetailDrawer` allows changing `kind` on one leg only, breaking double-entry pairing and inflating Expenses by `2,000,000` | **FAIL** | Critical (P0) |
| **QA-E1** | Monthly budget & alerts | Create `3,000,000 VND` Food budget; spend `3,100,000 VND` | Progress 103.3% (capped bar 100%), status `exceeded`, thresholds `[50,80,100]` triggered, remaining `-100,000` | Core `evaluateBudget` math is exact; however, **zero/invalid budget limit & reversed custom dates fail silently** without form errors, and exceeded label is muted grey | **PARTIAL** | Medium (P2) |
| **QA-E2** | Past-month budget projection in Reports | View previous completed month on day 2 of current month | Budget evaluated as of end of that completed month | `reports.ts` uses `new Date().getDate()` (day 2) for past month, distorting EOM projections by ~15× | **FAIL** | Critical (P0) |
| **QA-F1** | Bank notification parsing (8 VN banks) | Parse official templates for VCB, BIDV, VTB, TCB, MB, TPB, VPB, ACB | All 8 banks parsed with accurate VND amount, direction, merchant | Verified via `parsers.test.ts` (all 8 bank templates pass) | **PASS** | — |
| **QA-F2** | Bank notification hyphenated date edge case | Parse `"VPBank: Ngay 14-12-2026 TK *9021 giam 215,000 VND ND: CAFE"` | Parses `215,000 VND` outflow | **`signedMatch` matches `-12` in `14-12-2026` and parses `12 VND` outflow!** | **FAIL** | Critical (P0) |
| **QA-F3** | OTP / PIN sensitive blocking | Fire SmartOTP, PIN, password notifications | `blocked_sensitive`, never persisted, never logged with OTP body | Verified in `vietnamBankParser.ts` and `parsers.test.ts` | **PASS** | — |
| **QA-F4** | Duplicate notification protection | Fire identical bank notification twice | Second rejected as `duplicate` (`exact_reference` / `exact_fingerprint` / `near_duplicate`) | Verified in `deduplicator.ts` and `useMoneyTracker.tsx` | **PASS** | — |
| **QA-G1** | CSV import valid + duplicates | Import `SAMPLE_VN_BANK_CSV`, then import again | 6 rows imported first time; 6 skipped as duplicates second time | Works for valid files; **however, in-file duplicate rows show as "New" in preview** and preview dates use UTC `.slice(0,10)` | **PARTIAL** | High (P1) |
| **QA-G2** | CSV import invalid data & missing fields | Paste invalid dates (`invalid-date`), zero amounts (`0`), missing headers | Clear row-level error messages displayed in `CsvImportModal` | **`preview.errors` is computed but NEVER rendered in UI!** Import button disables silently with no feedback | **FAIL** | High (P1) |
| **QA-G3** | CSV import type column misclassification | Import CSV with `Type = "Dining"` or `"Online"` and `Amount = 150000` | Parsed as outflow (`150,000 VND`) | `typeCell.includes('in')` matches `"dining"` / `"online"` and **imports expense as `+150,000 VND` inflow!** | **FAIL** | Critical (P0) |
| **QA-G4** | CSV export integrity & safety | Export transactions to CSV; inspect special characters / formula prefixes | RFC-4180 compliant, exact values, safe in Excel/Sheets | Exact totals, **but text cells starting with `=`, `+`, `-`, `@` are not neutralized against CSV formula injection**, and `\r` is unescaped | **FAIL** | Critical (P0) |
| **QA-H1** | Archived account fallback | Archive first account (`accounts[0]`), then add manual tx or bank alert | Must route to first active (`!isArchived`) account or create a new wallet | `useMoneyTracker.tsx` selects `accounts[0]` / archived bank account without checking `!a.isArchived`, hiding new tx from Net Worth | **FAIL** | Critical (P0) |
| **QA-H2** | Localization consistency (`vi`) | Switch language to Tiếng Việt and inspect Home, Budgets, Reports, PDF | All headings, insights, anomaly alerts, chart labels, and PDF in Vietnamese | Insights, anomaly alerts, chart months/weeks, and printable PDF remain hardcoded in English | **FAIL** | High (P1) |
| **QA-H3** | PIN lock, encryption & persistence | Enable 4–8 digit PIN, lock vault, test wrong PIN, unlock, verify storage | PBKDF2-SHA256 hash, locks cleanly, persists via `localStorage` | Crypto is strong (`pbkdf2_v2` + AES-256-GCM); **mobile header lacks quick-Lock button** and `VaultLockScreen` lacks digit-only enforcement & brute-force cooldown | **PARTIAL** | Medium (P2) |
| **QA-H4** | Month-boundary UTC+7 timezone accuracy | Add tx at `01:30 AM` on 1st of month in UTC+7 (`previous day 18:30Z`) | Assigned to new month in `toDayKey`, `toMonthKey`, budgets, and reports | Verified in `audit_edge_cases.test.ts` (`toDayKey`/`toMonthKey` use local calendar time); **exception:** `CsvImportModal` preview used UTC `.slice(0,10)` | **PARTIAL** | Medium (P2) |

---

## 3. Security & Privacy Review Summary

| Area | Assessment | Status |
|---|---|---|
| **PIN Hashing** | Salted PBKDF2-SHA256 (`120,000` iterations, 16-byte random salt, timing-safe comparison), automatic upgrade from legacy v1 SHA-256. | **Strong** (add UI lockout cooldown) |
| **Vault Backup Encryption** | PBKDF2-SHA256 + AES-256-GCM (12-byte random IV per export). | **Strong** |
| **OTP/PIN Filtering** | Strict regex blocker runs before any extraction or storage; raw OTPs never logged. | **Strong** |
| **Cloud Snapshot Sanitization** | `extractCloudSnapshot` explicitly omits `passcodeHash`, `idToken`, `googleWebClientId`. | **Strong** |
| **HTML/PDF Export XSS** | `escapeHtml` applied to all user-supplied strings in `buildPrintableMonthlyReportHtml`. | **Strong** |
| **CSV Export Formula Injection** | **Gap (P0)**: String cells (`merchant`, `note`, `tags`, `account`, `category`, `referenceId`) lack formula-prefix neutralization (`=`, `+`, `-`, `@`). | **Needs Fix** |
| **Local Storage Persistence** | Quota exhaustion surfaces a user-visible warning banner instead of failing silently; receipts compressed via Canvas to JPEG (`max 1024px`). | **Good** |
