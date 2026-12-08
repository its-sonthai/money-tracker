# 07 — Product Gap Analysis & Feature Roadmap

**Product Manager Perspective:** Money Tracker (`com.moneytracker.app`)

---

## 1. Current Product Strengths

1. **Zero-friction Vietnam-focused capture:** 8 major Vietnamese bank parsers, VND shorthand NLP (`"150k an trua"`, `"2.5tr"`), and Vietnamese Debit/Credit bank statement CSV import.
2. **Trustworthy accounting foundation:** Double-entry internal transfers never inflate Income/Expense totals; 3-tier deduplicator prevents double logging between bank alerts and CSV imports.
3. **Privacy-first architecture:** Zero SMS permissions, hard OTP blocker, local-only parsing, banking-style `******** ₫` masking, AES-256-GCM backups, and zero-server Google Drive `appDataFolder` sync.
4. **Modern mobile polish:** System Day/Night theme following, clean bilingual VI/EN support, custom Bottom Sheet pickers (`AppSelect`, `AppDateTimePicker`, `AppDialog`).

---

## 2. Core Product Gaps

- **Incomplete CRUD loops:** Users could add transactions/accounts/budgets/categories, but could NOT edit transaction amount/date/account, edit budgets, edit/archive accounts, or edit/delete custom categories.
- **Broken Android file export:** CSV, AES-256 Backup, and PDF Report downloads failed silently inside Android WebView.
- **Data accuracy edge cases:** Local-timezone boundary bug (`00:00–06:59` UTC+7), CSV `.00` 100× inflation bug, empty allowlist bug.
- **Missing everyday power-user controls:** Date-range filtering & sorting in Transactions, budget threshold toast notifications, real biometric unlock (`BiometricPrompt`), recurring transaction templates/reminders, and localized Vietnamese financial insights/anomalies.
- **Store launch prerequisites:** Custom Money Tracker launcher icon, Google Play Billing integration (currently preview-only for Premium), and hosted Privacy Policy / Data Safety pages.

---

## 3. Free vs. Premium Strategy

- **Always Free (User Trust Foundation):** Quick Add, core budgets, monthly reports, PIN/Biometric lock, AES-256 encrypted backup/restore, CSV export, single-device offline ledger, and zero ads.
- **Genuine Premium Differentiation (Future Play Billing):** Unlimited wallets & custom categories, automatic multi-device Google Drive sync, smart recurring rules & anomaly alerts, custom date-range PDF statements, and scheduled monthly summaries.
- **Not Worth Building Yet:** Bank screen-scraping (unsafe & policy-violating), crypto/stock portfolio tracking (scope creep), social leaderboards.

---

## 4. Prioritized Roadmap

| Priority | Improvement | User Problem | Expected Benefit | Complexity | Status |
|---|---|---|---|---|---|
| **P0** | Fix `toDayKey` / `toMonthKey` local timezone bug | Morning (00:00–06:59 UTC+7) spending shows in wrong day & month | 100% accurate "Spent Today" and Monthly Reports in Vietnam | Low | **Fix in Phase 8** |
| **P0** | Fix CSV `.00` decimal parsing (100× inflation) | Importing VN bank CSV statements like `185,000.00` records `18,500,000` | Eliminates catastrophic balance corruption on bank imports | Low | **Fix in Phase 8** |
| **P0** | Native Android file share/export & HTML-to-PDF Print (`FileProvider` + `PrintManager`) | Tapping Export CSV / Backup / PDF does nothing on Android APK | Working native export & PDF printing on all Android phones | Medium | **Fix in Phase 8** |
| **P0** | Upgrade PIN hashing to salted PBKDF2-SHA256 (120k) + escape HTML report XSS + fix empty allowlist bug | Weak unsalted PIN hash; HTML injection in report; empty allowlist bypass | Strong local auth, XSS-proof exports, strict allowlist enforcement | Low | **Fix in Phase 8** |
| **P0** | Allow editing transaction **Amount, Date/Time, Account** (with transfer-pair sync) | Users cannot fix a mistyped amount without deleting & re-entering | Smooth 2-second error correction with preserved ledger integrity | Medium | **Fix in Phase 8** |
| **P1** | Complete CRUD: Edit/Archive Account, Edit Budget, Edit/Delete Custom Category (with safe orphan handling) | Users are stuck with typos in wallet names, limits, or custom categories | Complete, frustration-free management lifecycle | Medium | **Fix in Phase 8** |
| **P1** | Add Date Range Filter & Sort selector in `TransactionsScreen` + Delete confirmations | Hard to answer "what were my biggest expenses this week?" + accidental taps | Faster financial review and safer destructive actions | Low | **Fix in Phase 8** |
| **P1** | Fix bottom nav FAB symmetry, Eye button `>=48dp` touch target, `0 ₫` consistency, `+20k` chip, remove fake biometric text, compress receipts & surface storage errors | Off-center FAB, cramped eye button, mixed `0 VND`/`0 ₫`, silent quota risk | Sharper banking polish, better accessibility, zero silent data loss | Low | **Fix in Phase 8** |
| **P1** | Harden Android Release build (R8, `proguard-rules.pro`, `network_security_config.xml`, lockscreen `VISIBILITY_PRIVATE`, build `.aab`) | Release APK/AAB unoptimized & unhardened for Google Play | Play-ready `.aab` build pipeline and private lockscreen notifications | Medium | **Fix in Phase 8** |
| **P1** | Replace default Capacitor launcher icon with custom Money Tracker adaptive icon | App shows generic Capacitor logo on home screen & Play Store | Recognizable brand identity required for Play submission | Low | **Fix in Phase 8** |
| **P2** | Localize generated Insights (`reports.ts`), Anomalies (`anomalies.ts`), and native Java notifications into Vietnamese | English insights inside Vietnamese UI feel inconsistent | 100% native bilingual experience | Low | **Next Sprint** |
| **P2** | Real Android `BiometricPrompt` fingerprint/face unlock | Users prefer 1-tap biometric unlock over typing PIN | Faster daily lock-screen UX | Medium | **Next Sprint** |
| **P2** | Persistent Android SQLite (`@capacitor-community/sqlite`) + durable `SharedPreferences` notification queue | `localStorage` 5–10 MB cap & volatile in-memory EventBus | Scales cleanly to 50,000+ transactions & survives OS background kills | High | **v1.1** |
| **P2** | Recurring transaction templates & bill due-date reminders | Users re-enter rent, internet, and salary every month | Saves repetitive manual entry and predicts cashflow | Medium | **v1.1** |
| **P3** | Google Play Billing integration + multi-currency (`VND`, `USD`, `EUR`, `JPY`) + SePay/Casso Open Banking OAuth | Preview-only Premium tier; VND-only UI; manual bank entry on iOS | Live monetization, traveler support, automated VN bank sync | High | **v1.2+** |
