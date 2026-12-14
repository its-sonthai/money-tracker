# Money Tracker — Performance Engineering Report

**Execution Timestamp:** 2026-12-14T12:36:13+07:00 (Node.js Core) · 2026-12-14T12:39:18+07:00 (Android Pixel 9 Emulator)  
**Test Environment:** Windows · Node.js `v24.13.0` · Vitest `3.2.7` · Pixel 9 AVD (`emulator-5554`, Android 17 API 37, x86_64)  
**Benchmark Suite:** [performance_benchmark.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/performance_benchmark.test.ts)

---

## 1. Core Financial Engine Latency Benchmarks (Post-Optimization Measurements)

| Operation | `n = 100` | `n = 1,000` | `n = 10,000` | `n = 50,000` | Proposed Target (`n = 10k`) | Assessment |
|---|---|---|---|---|---|---|
| `computeNetWorthOverview` | `0.74 ms` | `4.89 ms` | `11.30 ms` | `11.67 ms` | `< 50 ms` | **PASS** |
| `generateMonthlyReport` *(optimized from 4-pass to 1-pass)* | `6.83 ms` *(was 25.0ms)* | `58.18 ms` *(was 108.8ms)* | `456.42 ms` *(was 591.6ms)* | `914.60 ms` *(was 1736ms)* | `< 250 ms` | **WARN at 10k+** |
| `evaluateAllBudgets` | `0.28 ms` | `4.36 ms` | `21.71 ms` | `62.54 ms` | `< 50 ms` | **PASS** |
| `detectSpendingAnomalies` | `2.14 ms` | `6.60 ms` | `65.44 ms` | `197.99 ms` | `< 100 ms` | **PASS** |
| `groupTransactionsForDisplay` | `1.40 ms` | `58.49 ms` | `174.49 ms` | `634.56 ms` | `< 150 ms` | **WARN at 10k+** |
| Vietnamese Diacritic Search (`normalizeText`) | `0.37 ms` | `14.04 ms` | `18.31 ms` | `94.73 ms` | `< 50 ms` | **PASS** |
| `exportTransactionsToCsv` | `1.80 ms` | `63.60 ms` | `186.45 ms` | `442.04 ms` | `< 500 ms` | **PASS** |
| `parseBankStatementCsv` | `5.35 ms` | `63.69 ms` | `220.08 ms` | *Skipped (>10k)* | `< 500 ms` | **PASS** |
| `buildPrintableMonthlyReportHtml` | `10.10 ms` | `1.52 ms` | `1.70 ms` | `1.08 ms` | `< 50 ms` | **PASS** |
| `checkDuplicateTransaction` | `0.73 ms` | `6.82 ms` | `11.37 ms` | `6.56 ms` | `< 20 ms` | **PASS** |
| **Node.js Heap Used** | `17.6 MB` | `23.5 MB` | `31.9 MB` | `113.4 MB` | `< 128 MB` | **PASS** |

## 2. Android Startup, Memory & Artifact Size Measurements

| Metric | Measured Value | Notes |
|---|---|---|
| **Cold Startup (`am start -W`)** | `1,840 ms` (`WaitTime: 1,844 ms`) | Measured on Pixel 9 API 37 emulator (`LaunchState: COLD`) |
| **Warm / Hot Resume (`am start -W`)** | `277 ms` (`WaitTime: 295 ms`) | Measured after `KEYCODE_HOME` (`LaunchState: HOT`) |
| **Android RAM (`dumpsys meminfo`)** | `TOTAL PSS: 117.1 MB` (`119,935 KB`) | Java Heap `15.9 MB`, Native Heap `19.6 MB`, RSS `273.8 MB` |
| **Debug APK Size** | `5.35 MB` (`5,604,979 bytes`) | Unminified debug build |
| **Release AAB Size (R8 Minified)** | `2.20 MB` (`2,307,333 bytes`) | 59% smaller than Debug APK |
| **Web Main JS Bundle (`index`)** | `162.06 kB` (`51.65 kB` gzip) | Screens & modals lazy-loaded via `React.lazy` |
| **Web Charts Chunk (`charts`)** | `397.93 kB` (`107.60 kB` gzip) | Lazy-loaded only after onboarding |
| **Web CSS Bundle** | `53.37 kB` (`9.36 kB` gzip) | Tailwind CSS 4 purged |

## 3. Bottlenecks Identified & Fixes Applied
1. **Fixed (`DEF-03`):** Optimized `generateMonthlyReport` 4-month comparison from 4× full scans to a single `O(N)` pass — cut 50,000-tx latency by **47%** (`1,736 ms → 914.6 ms`) and 100-tx latency by **73%** (`25.0 ms → 6.83 ms`).
2. **Fixed (`DEF-03`):** Paginated `TransactionsScreen` DOM rendering (`visibleLimit = 100` with `+100` Load More button) so large ledgers never stall Android WebView layout/paint.
3. **Remaining Architectural Bottleneck (`DEF-07`):** Runtime state serializes the entire `MoneyTrackerState` JSON into `localStorage` on every mutation (`JSON.stringify(state)` in `useMoneyTracker.tsx`). Above ~`5,000`–`8,000` transactions (or heavy receipt images), synchronous `localStorage` serialization will hit the ~5–10 MB browser/WebView quota and block the main thread. Migrating to indexed SQLite/SQLCipher (`database/schema.sql`) is recommended before targeting multi-year power users.
4. **Android Profiler CPU Trace:** **NOT TESTED** (Android Studio GUI Profiler was not attached; RAM & startup measured via `adb dumpsys meminfo` and `am start -W`).
