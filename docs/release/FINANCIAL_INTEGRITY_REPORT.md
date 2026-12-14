# Money Tracker — Financial Integrity Report

**Execution Timestamp:** 2026-12-14T12:36:13+07:00  
**Test Suite:** [financial_integrity.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/financial_integrity.test.ts)  
**Overall Result:** **PASS (3/3 test suites, 100% exact integer VND reconciliation)**

---

## 1. Mandatory Synthetic Scenario (Section 6.1 — Independent Hand-Computed Oracle)

### Input Dataset
- **Initial Accounts:** Account A = `5,000,000 VND`, Account B = `2,000,000 VND`
- **Transactions (all on Account A unless noted):**
  - Salary: `+20,000,000 VND` (Account A)
  - Breakfast: `-35,000 VND`
  - Lunch: `-45,000 VND`
  - Coffee: `-25,000 VND`
  - Transportation: `-50,000 VND`
  - Shopping: `-2,000,000 VND`
  - Internal Transfer: `3,000,000 VND` (Account A → Account B)

### Independent Oracle vs. Observed Application Output

| Metric | Independent Oracle (Exact VND) | Application Output | Variance | Status |
|---|---|---|---|---|
| **Account A Balance** | `19,845,000 VND` | `19,845,000 VND` | `0 VND` | **PASS** |
| **Account B Balance** | `5,000,000 VND` | `5,000,000 VND` | `0 VND` | **PASS** |
| **Total Assets (Net Worth)** | `24,845,000 VND` | `24,845,000 VND` | `0 VND` | **PASS** |
| **Total Income** | `20,000,000 VND` | `20,000,000 VND` | `0 VND` | **PASS** |
| **Total Expenses** | `2,155,000 VND` | `2,155,000 VND` | `0 VND` | **PASS** |
| **Net Cash Flow** | `17,845,000 VND` | `17,845,000 VND` | `0 VND` | **PASS** |
| **Opening + Net Cash Flow = Closing** | `7,000,000 + 17,845,000 = 24,845,000` | `24,845,000 VND` | `0 VND` | **PASS** |
| **Category Breakdown Sum** | `2,155,000 VND` | `2,155,000 VND` | `0 VND` | **PASS** |
| **Internal Transfer Exclusion** | `0` impact on Income/Expenses/Net Worth | Excluded cleanly | `0 VND` | **PASS** |

---

## 2. Financial Invariants Verification (Section 6.2)

| # | Invariant | Verification Method | Status |
|---|---|---|---|
| 1 | Total assets = exact sum of active `includeInNetWorth` account balances | 25 randomized trials + `ux_qa_regression.test.ts` | **PASS** |
| 2 | Internal transfers conserve total assets (delta = 0) | Oracle scenario + 25 randomized trials + Web E2E `E2E-D` | **PASS** |
| 3 | Editing a transaction updates all dependent balances & syncs `direction` | `audit_edge_cases.test.ts` + `useMoneyTracker.tsx` + Web E2E `E2E-B` | **PASS** |
| 4 | Deleting a transaction reverses its financial impact (and both legs of transfers) | 25 randomized trials + Web E2E `E2E-B` (with Undo recovery) | **PASS** |
| 5 | Monthly income & expenses reconcile strictly with active ledger records | 25 randomized trials (1,000+ generated operations) | **PASS** |
| 6 | Category totals reconcile strictly to total expenses | Oracle + 25 randomized trials | **PASS** |
| 7 | Zero floating-point rounding drift (`Number.isInteger` enforced) | All 25 randomized trials + `1 VND` / `999,999,999,999,999 VND` bounds | **PASS** |
| 8 | Negative balances follow documented credit-card / overdraft rules | `release_unit_comprehensive.test.ts` (credit card negative opening balance -> positive `creditCardDebt`) | **PASS** |
| 9 | Repeated processing does not duplicate financial effects | Multi-tier dedup tests + Web E2E `E2E-E` (6/6 duplicate CSV rows skipped) + QuickAdd double-submit guard | **PASS** |
| 10 | Consistent local-calendar date boundaries (including UTC+7 early morning & leap years) | `audit_edge_cases.test.ts` (`02:30 AM` Dec 1 local) + `2024-02-29` leap year test | **PASS** |

---

## 3. Discovered Domain Limits & Notes
- **Max Safe UI VND Amount:** Explicitly capped at `999,999,999,999,999 VND` (~1 quadrillion VND, well within IEEE-754 `Number.MAX_SAFE_INTEGER = 9,007,199,254,740,991`), preserving exact integer arithmetic with zero precision loss.
- **Archived Accounts in Historical Reports (Known Limitation):** `generateMonthlyReport` computes `openingBalance`/`closingBalance` over `!isArchived && includeInNetWorth` accounts while summing historical `totalIncome`/`totalExpenses` across all transactions. Archiving an account with transactions in the active report month can cause `opening + netCashFlow != closingBalance` for that specific edge case (documented in `DEFECT_LOG.md` as `DEF-06`, P2).
