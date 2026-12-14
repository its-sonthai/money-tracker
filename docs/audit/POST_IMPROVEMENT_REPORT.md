# Money Tracker — Post-Improvement Validation Report

**Date:** 2026-12-14  
**Validation Scope:** Post-fix automated test suite, TypeScript strict typecheck, production bundle build, regression verification, and honest classification of remaining unverified/open items.

---

## 1. Executed Validation Commands & Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| Unit & Regression Tests | `npm test` (`vitest run` in `packages/core`) | `0` | **PASS — 6 test files, 41/41 tests passed** (`2.85s`) |
| TypeScript Typecheck | `npm run typecheck` (`packages/core` + `apps/web`) | `0` | **PASS — 0 errors** |
| Production Build | `npm run build` (`tsc --noEmit` + `vite build`) | `0` | **PASS — 2,059 modules transformed, built in `7.69s`** |

### Test Files Executed
1. `src/__tests__/cloud_sync.test.ts` — 3 passed
2. `src/__tests__/categorizer_dedup.test.ts` — 8 passed
3. `src/__tests__/parsers.test.ts` — 8 passed
4. `src/__tests__/ux_qa_regression.test.ts` — 5 passed *(new regression & persona suite)*
5. `src/__tests__/ledger_budget_anomaly.test.ts` — 8 passed
6. `src/__tests__/audit_edge_cases.test.ts` — 9 passed

---

## 2. Verification Status Matrix (Strict Classification)

### A. Verified Working (Executed via Automated Tests & Build)
- **Bank notification parsing across all 8 VN banks + hyphenated date/ref fix (`FIN-01`)**: Verified in `parsers.test.ts` and `ux_qa_regression.test.ts` (`14-12-2026` and `FT-2634001` no longer hijack amount extraction).
- **OTP/PIN local blocker & strict empty-allowlist rejection**: Verified in `parsers.test.ts` and `audit_edge_cases.test.ts`.
- **Vietnamese persona Scenarios A–E financial math**: Verified in `ux_qa_regression.test.ts` (opening net worth `7,500,000 VND`, daily expenses `35k/45k/25k/50k`, salary `20M` + freelance `2.5M`, internal transfer `2M` preserving Net Worth and excluded from reports, `3M` food budget exceeded by `3,105,000 VND` triggering `[50, 80, 100]` thresholds).
- **Excluded-account Net Worth reconciliation & completed past-month budget evaluation (`FIN-04`)**: Verified in `ux_qa_regression.test.ts`.
- **CSV UTF-8 BOM stripping, word-boundary direction parsing, `Kind` preservation, and CSV formula-injection neutralization (`FIN-05`)**: Verified in `ux_qa_regression.test.ts`.
- **Vietnamese localization (`vi`) of monthly reports, insights, weekly/monthly chart labels, printable PDF HTML, anomaly alerts, and Vietnamese NLP quick input (`UX-02`)**: Verified in `ux_qa_regression.test.ts`.
- **PBKDF2-SHA256 PIN hashing (v2 + v1 fallback), AES-256-GCM encryption, HTML XSS escaping, and UTC+7 month boundaries**: Verified in `audit_edge_cases.test.ts` and `ledger_budget_anomaly.test.ts`.
- **Zero TypeScript errors and clean Vite production bundle**: Verified via `npm run typecheck` and `npm run build`.

### B. Improved in Code, Compiled Cleanly, But Not Visually Verified in Live Browser
*(Reason: Chrome DevTools MCP could not connect because Chrome remote debugging was not active on host — `DevToolsActivePort` ENOENT.)*
- `HomeScreen`: Per-account Wallets strip, negative savings rate styling, persistent Add Wallet CTA in empty state.
- `TransactionsScreen`: Diacritic-insensitive search UI, inline search clear button, active filter summary strip, Reset Filters button.
- `QuickAddModal`: Reordered Type + Amount first layout, compact NLP bar, `+10k`/`+25k` quick chips, double-submit guard, Escape/backdrop dismissal.
- `TransactionDetailDrawer`: Linked transfer `kind` lock, live direction preview, synced `direction` & `fingerprint` updates in `useMoneyTracker.tsx`, Escape/backdrop dismissal.
- `CsvImportModal`: Visible row-level error banner, sequential in-file + existing duplicate preview, local `toDayKey()` preview dates, Escape/backdrop dismissal.
- `BudgetsScreen` & `SettingsScreen`: Live thousand-separator VND formatting, quick budget presets, inline validation for zero limit & reversed custom dates, exceeded status pills/urgency styling, responsive bank allowlist flex-wrap.
- `ReportsScreen`: Dynamic 6+ month selector, `minTickGap={18}` daily chart spacing, localized PDF export trigger, export confirmation banner.
- `App.tsx` & `VaultLockScreen`: Mobile header quick-Lock button, 6-second Undo Delete toast (`restoreTransaction`), safe-area insets (`.safe-pt` / `.safe-pb`), digits-only PIN & 30-second failed-attempt cooldown.

### C. Not Tested in This Environment
- **Live Browser Rendering & Viewport Inspection**: Visual checks at `360×800`, `390×844`, `430×932`, `768×1024`, and `1440×900` in Chrome/Safari/Firefox, virtual keyboard behavior, and Recharts pointer hover tooltips.
- **Native Android Capacitor APK & Kotlin Modules**: Live `NotificationListenerService`, Android 13+ notification permissions, One-Tap notification shade actions, `RemoteInput`, and `FileProvider` share/print sheets on a physical Android device.
- **Native iOS Swift Modules**: `AppIntents` / Apple Pay Shortcuts automation and `UNNotificationCategory` on an iOS device.
- **Live Google Sign-In & Google Drive AppData Sync**: End-to-end OAuth token exchange and cloud backup/restore against Google APIs.
- **SQLite / SQLCipher Database Execution**: `database/schema.sql` was reviewed statically; no live SQLite/PostgreSQL runtime migration test was executed.

### D. Still Needs Improvement (Remaining Issues & Recommendations)
1. **Browser & E2E Automated UI Testing (High Priority)**: Add Playwright or Vitest + React Testing Library UI tests for `apps/web` so React store mutations (`updateTransaction`, `restoreTransaction`, `addManualTransaction` archived-account guard) and responsive viewports are verified automatically without relying on manual Chrome DevTools attachment.
2. **Archived Account Transactions in Historical Monthly Reports (Medium)**: `reports.ts` currently computes `openingBalance`/`closingBalance` over `!isArchived && includeInNetWorth` accounts while counting historical `totalIncome`/`totalExpenses` across all transactions. If a user archives an account that had transactions in the current month, `openingBalance + netCashFlow` can diverge from `closingBalance`. Decide whether archived accounts should remain in historical balance snapshots until their archival date.
3. **Inline Wallet Creation from Quick Add Transfer Tab (P3)**: When a user opens the Transfer tab with `< 2` accounts, offer an inline "Create Wallet" button inside the modal rather than routing them to Settings.
4. **Capacitor APK Rebuild**: Because `apps/web` source files were updated, run `npx cap sync android` and rebuild the Android APK before testing on an Android phone (the existing root `money-tracker-debug.apk` predates these fixes).

---

## 3. Current Product Readiness Verdict

- **Core Financial Engine & Security (`packages/core`):** **Production-Ready** (`41/41` passing tests, exact integer VND math, all discovered P0 calculation, parsing, and CSV security bugs fixed and regression-tested).
- **Web App (`apps/web`):** **Release-Candidate (RC) — Ready for Live Browser & Mobile Smoke Testing.** All P0/P1/P2 findings from the audit have been resolved and compile cleanly; complete a 10-minute live Chrome responsive pass (`360px`–`1440px`) and rebuild the Capacitor Android bundle before shipping to end users.
