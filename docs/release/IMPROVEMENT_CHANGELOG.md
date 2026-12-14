# Money Tracker — Release QA Improvement Changelog

**Date:** 2026-12-14  
**Scope:** Test infrastructure built and safe P0/P1/P2 defects fixed during full release-readiness QA (Phases 1–14).

---

## 1. Security & Native Android Fixes
- **[MoneyTrackerNotificationListener.java](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/android/app/src/main/java/com/moneytracker/app/MoneyTrackerNotificationListener.java)** (`DEF-01`, P0): Added `Normalizer.Form.NFD` Vietnamese diacritic stripping (`stripVietnameseDiacritics`) before OTP/PIN/credential blocking so accented alerts (`Mã xác thực`, `Mật khẩu`, `Không chia sẻ`) are hard-blocked; added promo/login filter; masked hyphenated dates (`DD-MM-YYYY`, `YYYY-MM-DD`) and added Vietnamese verbal amount cues (`giam`, `tang`, `nhan`); changed default unconfigured allowlist to `Collections.emptySet()` (strict opt-in); extracted pure JVM-testable `parseTransactionCandidate()`.
- **[MoneyTrackerNotificationListener.kt](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/mobile-native/android/MoneyTrackerNotificationListener.kt)** (`DEF-01`, P0): Mirrored NFD diacritic normalization for OTP blocking and hyphenated-date masking in the Kotlin reference module.
- **[useMoneyTracker.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/store/useMoneyTracker.tsx)** (`DEF-02`, P1): Added OWASP MASVS-AUTH background auto-lock via `document.visibilitychange` (re-locks vault automatically when backgrounded `>= 30s` with PIN enabled).

## 2. Performance & UI Polish Fixes
- **[reports.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/engines/reports.ts)** (`DEF-03`, P1): Replaced nested 4× full-ledger loop for `monthlyComparisons` with a single `O(N)` pass — cut 50,000-transaction report latency from `1,736 ms` to `914.6 ms` (`-47%`) and 100-tx latency from `25.0 ms` to `6.83 ms`.
- **[TransactionsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/TransactionsScreen.tsx)** (`DEF-03`, P1): Added incremental DOM pagination (`visibleLimit = 100` with `+100` Load More button) to prevent WebView jank on large ledgers.
- **[ReportsScreen.tsx](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/src/screens/ReportsScreen.tsx)** (`DEF-04`, P2): Added `whitespace-nowrap shrink-0` to `Theo ngày` / `Theo tuần` toggle pills to prevent 2-line wrapping on `360px`/`390px` screens.

## 3. Automated QA & Test Infrastructure Added
- **[release_unit_comprehensive.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/release_unit_comprehensive.test.ts)**: Comprehensive Phase 2 unit suite covering Sections 5.1–5.9 (`12` tests).
- **[financial_integrity.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/financial_integrity.test.ts)**: Phase 3 independent-oracle mandatory VND scenario + 25 randomized property-based ledgers + boundary values (`3` tests).
- **[performance_benchmark.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/performance_benchmark.test.ts)**: Phase 8 synthetic benchmarks at `100`, `1,000`, `10,000`, and `50,000` transactions (`4` tests).
- **[MoneyTrackerNotificationListenerTest.java](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/android/app/src/test/java/com/moneytracker/app/MoneyTrackerNotificationListenerTest.java)**: Native Android JVM unit tests verifying accented OTP blocking, promo filtering, and hyphenated-date bank parsing (`3` tests).
- **[e2e-runner.mjs](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/scripts/e2e-runner.mjs)**: Zero-dependency headless Chrome CDP runner executing Journeys A–G, 5 responsive viewports, dark mode, live DOM accessibility audit, and 14 screenshot captures (`15` checks).
