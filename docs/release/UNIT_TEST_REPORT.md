# Money Tracker — Unit Test Report

**Execution Timestamp:** 2026-12-14T12:36:13+07:00 (Core) · 2026-12-14T12:38:08+07:00 (Android JVM)  
**Test Frameworks:** Vitest `3.2.7` (`packages/core`) · JUnit `4.13.2` (`apps/web/android`)  
**Summary:** **64 / 64 Executed Tests PASSED (100% Pass Rate)** (`60` Core Vitest + `4` Android JUnit; `0` failed, `0` skipped)

---

## 1. Core TypeScript Unit Suite (`packages/core`)

Command executed: `npm test` (`vitest run`) — Duration `7.48s`, Exit Code `0`.

| Test File | Domain Covered | Executed | PASS | FAIL | Status |
|---|---|---|---|---|---|
| [parsers.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/parsers.test.ts) | 8 VN bank notification parsers, OTP blocker, allowlist, promo filter, NLP Quick Add, CSV debit/credit | 8 | 8 | 0 | **PASS** |
| [categorizer_dedup.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/categorizer_dedup.test.ts) | Rule-based & signal categorization, P2P transfer safety, multi-tier deduplication | 8 | 8 | 0 | **PASS** |
| [ledger_budget_anomaly.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/ledger_budget_anomaly.test.ts) | Multi-account balances, internal transfers, budgets, anomalies, reports, AES-256-GCM vault | 8 | 8 | 0 | **PASS** |
| [cloud_sync.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/cloud_sync.test.ts) | Cloud snapshot sanitization, restore to empty vault, conflict merge by `updatedAt` | 3 | 3 | 0 | **PASS** |
| [audit_edge_cases.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/audit_edge_cases.test.ts) | UTC+7 timezone boundaries, VND formatting, PBKDF2-v2 + legacy v1 PIN, HTML XSS escaping, CSV `.00` decimals | 9 | 9 | 0 | **PASS** |
| [ux_qa_regression.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/ux_qa_regression.test.ts) | Hyphenated date/ref bank parser fix, excluded-account net worth, past-month budget ref date, CSV BOM/formula-injection, full Vietnamese localization & persona | 5 | 5 | 0 | **PASS** |
| [release_unit_comprehensive.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/release_unit_comprehensive.test.ts) | Sections 5.1–5.9 exhaustive unit tests: Vietnamese special chars, credit cards, monthly budget rollover, zero-limit budgets, rule conflicts/broken regex, false-positive dedup, leap year `2024-02`, recurring detection, malformed/partial/2k-row CSV, AES-256-GCM tamper/wrong-key/random-IV/500KB payload | 12 | 12 | 0 | **PASS** |
| [financial_integrity.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/financial_integrity.test.ts) | Phase 3 independent-oracle VND scenario, 25 randomized property-based ledgers, boundary values | 3 | 3 | 0 | **PASS** |
| [performance_benchmark.test.ts](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/packages/core/src/__tests__/performance_benchmark.test.ts) | Phase 8 synthetic benchmarks at `100`, `1,000`, `10,000`, `50,000` transactions | 4 | 4 | 0 | **PASS** |
| **Core Subtotal** | | **60** | **60** | **0** | **PASS** |

## 2. Android Native JVM Unit Suite (`apps/web/android`)

Command executed: `gradlew.bat -p apps/web/android --no-daemon testDebugUnitTest` — Exit Code `0`.

| Test Class | Cases Covered | Executed | PASS | FAIL | Status |
|---|---|---|---|---|---|
| [MoneyTrackerNotificationListenerTest.java](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/android/app/src/test/java/com/moneytracker/app/MoneyTrackerNotificationListenerTest.java) | Accented/unaccented VN OTP & credential blocking, promo/login filtering, VCB/TPB/VPB/ACB parsing + hyphenated date regression | 3 | 3 | 0 | **PASS** |
| `com.getcapacitor.myapp.ExampleUnitTest` | Baseline Gradle test runner check | 1 | 1 | 0 | **PASS** |
| **Android JVM Subtotal** | | **4** | **4** | **0** | **PASS** |

## 3. Untested / Out-of-Scope Unit Areas
- `packages/mobile-native/ios/MoneyTrackerAppIntents.swift`: **NOT TESTED** (Windows host; no macOS/Xcode toolchain).
- React component-level unit tests (React Testing Library): **NOT TESTED** as standalone unit tests; covered end-to-end via live headless Chrome CDP E2E tests (`WEB_E2E_REPORT.md`).
