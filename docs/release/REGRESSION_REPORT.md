# Money Tracker — Full Regression Test Report

**Execution Timestamp:** 2026-12-14T12:36:13+07:00 – 12:40:58+07:00  
**Scope:** Complete post-fix regression across Core TypeScript, Web TypeScript + Vite Build, Capacitor Android Sync, Android JVM JUnit, Android Release AAB/Lint/R8, Live Android Emulator, and Live Web E2E.

---

## 1. Post-Fix Regression Execution Summary

| Regression Suite | Command Executed | Passed | Failed | Exit Code | Status |
|---|---|---|---|---|---|
| Core Unit, Financial Integrity & Perf Benchmarks | `npm test` (`vitest run` — 9 test files) | `60` | `0` | `0` | **PASS** |
| TypeScript Strict Validation (Core + Web) | `npm run typecheck` (`tsc --noEmit`) | `2` workspaces | `0` | `0` | **PASS** |
| Production Web Build (Vite 6) | `npm run build` (`2,059` modules) | `1` build | `0` | `0` | **PASS** |
| Capacitor Android Web Asset Sync | `npx cap sync android` | `1` sync | `0` | `0` | **PASS** |
| Android Native JVM Unit Tests | `gradlew testDebugUnitTest` (incl. `MoneyTrackerNotificationListenerTest`) | `4` | `0` | `0` | **PASS** |
| Android Debug APK + Release AAB + R8 + LintVital | `gradlew assembleDebug bundleRelease` | `1` build | `0` | `0` | **PASS** |
| Live Android Emulator Smoke (Install, Cold/Hot Start, Rotation, RAM, Logcat) | `adb -s emulator-5554 ...` (Pixel 9 API 37) | `8` checks | `0` | `0` | **PASS** |
| Live Web E2E Journeys A–G + Responsive + Dark + A11y + Console | `node apps/web/scripts/e2e-runner.mjs` | `15` checks | `0` | `0` | **PASS** |
| Dependency Vulnerability Scan (Production) | `npm audit --omit=dev` | `0` CVEs | `0` | `0` | **PASS** |

## 2. Previously Failing / Newly Fixed Scenarios Verified Passing
- **DEF-01 (P0):** Native Android accented Vietnamese OTP blocker (`Mã xác thực`, `Mật khẩu`, `Không chia sẻ`) & hyphenated date (`14-12-2026` → `215,000 VND`, not `12 VND`) → **PASS** (`MoneyTrackerNotificationListenerTest`, 3/3).
- **DEF-02 (P1):** OWASP MASVS-AUTH 30s background auto-lock in `useMoneyTracker.tsx` → Compiled cleanly + reload re-lock verified in `E2E-G`.
- **DEF-03 (P1):** `generateMonthlyReport` single-pass optimization (`50k` txns cut `1,736ms → 914.6ms`) + `TransactionsScreen` 100-item pagination → **PASS**.
- **DEF-04 (P2):** Reports `Theo ngày`/`Theo tuần` mobile wrap fix (`whitespace-nowrap`) + clean `e2e-runner.mjs` Windows exit (`48s`, exit `0`) → **PASS**.
- **Financial Invariants (Phase 3):** Mandatory VND scenario (`19,845,000` / `5,000,000` / `24,845,000` / `20,000,000` / `2,155,000` / `17,845,000`) + 25 randomized ledgers → **PASS (0 VND drift)**.
