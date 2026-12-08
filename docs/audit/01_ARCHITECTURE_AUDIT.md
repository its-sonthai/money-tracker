# 01 — Architecture Audit Report

**Project:** Money Tracker (`com.moneytracker.app`)
**Audit Date:** 2026-12-08
**Baseline Git Commit:** `6a5098a` (`main`)

---

## 1. Current Technology Stack

| Layer | Technology / Version | Notes |
|---|---|---|
| **Monorepo / Build** | npm Workspaces (`packages/core`, `apps/web`), Node `v24.13.0`, npm `11.6.2` | Clean workspace separation between pure domain logic and UI/native shell |
| **Domain / Financial Engine** | TypeScript `5.8.2` (`@money-tracker/core`, zero runtime deps) | Pure functions for ledger math, parsers, categorizer, deduplicator, budgets, anomalies, reports, Web Crypto, cloud sync merge |
| **Web UI Shell** | React `19.0.0`, Vite `6.2.2`, Tailwind CSS `4.0.14`, Recharts `2.15.1`, Lucide React `0.487.0` | Mobile-first responsive SPA with lazy-loaded screen/modal chunks |
| **Android Container** | Capacitor `8.0.0` (`@capacitor/core`, `@capacitor/android`) | HTTPS WebView (`https://localhost`) + custom native Java bridge plugin |
| **Android Native Code** | Java (OpenJDK `21.0.10`), Gradle `8.14.3`, AGP `8.13.0` | `compileSdk 36`, `targetSdk 36`, `minSdk 24` |
| **Android Auth & Cloud** | Jetpack Credential Manager `1.5.0`, Google ID `1.1.1`, Play Services Auth `21.3.0`, Google Drive REST API v3 (`appDataFolder`) | Zero backend server required; client-side sync directly to user's private Google Drive AppData |
| **Testing** | Vitest `3.1.1` (resolved `3.2.7`) in `packages/core`; JUnit `4.13.2` / Espresso `3.7.0` declared in Android `build.gradle` | 27 core unit tests passing; 0 web UI/store tests and 0 Android instrumented tests at baseline |

---

## 2. Current Directory Structure

```text
money-tracker/
├── package.json                          # npm workspace root
├── database/
│   └── schema.sql                        # Canonical SQLite reference schema (NOT executed by app yet)
├── docs/
│   ├── ARCHITECTURE.md                   # High-level architecture & Vietnam Open Banking research
│   ├── GOOGLE_SIGNIN_SETUP.md            # OAuth 2.0 & Drive AppData configuration guide
│   └── audit/                            # Audit deliverables (this directory)
├── packages/
│   ├── core/                             # Framework-agnostic TS financial engine (zero deps)
│   │   └── src/
│   │       ├── constants/                # Vietnam banks (8 specs) & default categories/subcategories
│   │       ├── engines/                  # ledger, budgets, anomalies, categorizer, deduplicator, reports, openBankingAdapter
│   │       ├── parsers/                  # vietnamBankParser, quickInputParser, csvImporter
│   │       ├── storage/                  # crypto (AES-256-GCM + PIN hash), cloudSync, seed (empty state)
│   │       ├── types/                    # Canonical domain interfaces
│   │       ├── utils/                    # VND formatting, diacritic stripping, date keys
│   │       └── __tests__/                # 4 Vitest test files (27 unit tests)
│   └── mobile-native/                    # LEGACY / UNUSED Expo/RN Kotlin & Swift reference templates
└── apps/
    └── web/                              # React 19 + Capacitor 8 Android application
        ├── capacitor.config.ts
        ├── vite.config.ts                # Manual chunk splitting (charts, icons, react-vendor)
        ├── src/
        │   ├── auth/googleAuth.ts        # Web GIS OAuth + Native Android bridge orchestration
        │   ├── sync/googleDriveSync.ts   # Google Drive v3 appDataFolder REST client
        │   ├── native/androidBridge.ts   # Typed Capacitor plugin wrapper
        │   ├── i18n/translations.ts      # Complete VI / EN dictionary
        │   ├── store/useMoneyTracker.tsx # Monolithic React Context + localStorage + Drive auto-sync (1,956 lines)
        │   ├── screens/                  # Home, Transactions, Budgets, Reports, Settings
        │   └── components/               # QuickAddModal, TransactionDetailDrawer, CsvImportModal, BankSimulatorModal,
        │                                 # AuthWelcomeScreen, VaultLockScreen, OneTapNotificationToast,
        │                                 # AppSelect, AppDateTimePicker, AppDialog, PremiumPlanModal, CategoryIcon
        └── android/                      # Active Capacitor 8 Android Gradle project
            ├── build.gradle              # AGP 8.13.0, google-services 4.4.4
            ├── variables.gradle          # minSdk 24, compileSdk 36, targetSdk 36
            └── app/
                ├── build.gradle          # Release minifyEnabled=false (needs hardening)
                ├── proguard-rules.pro    # Empty template (needs Capacitor/Play Services rules)
                └── src/main/
                    ├── AndroidManifest.xml
                    ├── res/              # Day/Night styles, default Capacitor launcher icons & splash PNGs
                    └── java/com/moneytracker/app/
                        ├── MainActivity.java
                        ├── MoneyTrackerNativePlugin.java
                        ├── MoneyTrackerNotificationListener.java
                        ├── TransactionActionReceiver.java
                        └── MoneyTrackerEventBus.java
```

---

## 3. System Architecture Diagram

```mermaid
flowchart TD
    subgraph Android["Android Native Layer (Java / Capacitor 8)"]
        MA["MainActivity\n(Edge-to-Edge Insets + System Day/Night)"]
        NLS["MoneyTrackerNotificationListener\n(Allowlist + Hard OTP Blocker + One-Tap Shade)"]
        TAR["TransactionActionReceiver\n(Quick Categorize + Inline RemoteInput Note)"]
        BUS["MoneyTrackerEventBus\n(Thread-Safe Queue & Live Dispatcher)"]
        PLG["MoneyTrackerNativePlugin\n(Google Sign-In, Drive OAuth, Signing Info, System Bars)"]
        NLS --> BUS
        TAR --> BUS
        BUS --> PLG
        MA --> PLG
    end

    subgraph Web["React 19 SPA inside HTTPS WebView"]
        UI["Screens & Custom Bottom-Sheet Modals\n(Home, Transactions, Budgets, Reports, Settings)"]
        STORE["useMoneyTracker Context Store\n(State, Derived KPIs, localStorage Persistence)"]
        AUTH["googleAuth.ts & googleDriveSync.ts"]
        BRIDGE["androidBridge.ts"]
        UI --> STORE
        STORE --> AUTH
        AUTH --> BRIDGE
        STORE --> BRIDGE
    end

    subgraph Core["@money-tracker/core (Pure TypeScript, Zero Deps)"]
        LEDGER["Ledger & Transfer Engine"]
        PARSERS["VN Bank, NLP & CSV Parsers"]
        INTEL["Categorizer, Deduplicator, Budgets, Anomalies, Reports"]
        CRYPTO["Web Crypto (AES-256-GCM / PIN Hash) & Cloud Merge"]
    end

    subgraph Storage["Persistence & Cloud"]
        LS["WebView localStorage\n(money_tracker_vault_v2)"]
        GDRIVE["Google Drive REST v3\n(Private appDataFolder)"]
    end

    BRIDGE <--> PLG
    STORE --> LEDGER
    STORE --> PARSERS
    STORE --> INTEL
    STORE --> CRYPTO
    STORE <--> LS
    AUTH <--> GDRIVE
```

---

## 4. Important Modules & Responsibilities

- **`packages/core/src/engines/ledger.ts`**: Pure double-entry internal transfer pairing, account balance calculation, net worth aggregation, visual same-merchant grouping.
- **`packages/core/src/engines/{budgets,anomalies,categorizer,deduplicator,reports}.ts`**: Stateless financial intelligence calculators (period budget tracking, Z-score/velocity/threshold anomaly detection, multi-signal categorization + rule learning, 3-tier deduplication, monthly reports, CSV & HTML print export).
- **`packages/core/src/parsers/{vietnamBankParser,quickInputParser,csvImporter}.ts`**: Local-only parsers for 8 major Vietnamese banks, natural language quick capture, and bank CSV statements.
- **`packages/core/src/storage/{crypto,cloudSync,seed}.ts`**: AES-256-GCM vault backup encryption, PIN hashing, deterministic `updatedAt`-based cloud merge, clean 0 VND empty state factory.
- **`apps/web/src/store/useMoneyTracker.tsx`**: Single React Context coordinating state, local persistence, Android native event subscription, debounced Google Drive sync, and all UI mutations.
- **`apps/web/android/.../MoneyTrackerNativePlugin.java`**: Native bridge for Credential Manager / AccountManager Google Sign-In, Play Services `AuthorizationClient` Drive OAuth, NotificationListener permission helpers, live signing SHA-1 inspection, and system bar theming.

---

## 5. Architectural Problems Identified

| # | Severity | Problem | Impact |
|---|---|---|---|
| **A1** | **HIGH** | **Monolithic Context Store (`useMoneyTracker.tsx` is 1,956 lines)** | Single state object re-renders every subscribed component on any edit; mixes persistence, Drive sync, native listeners, and all CRUD mutations. Still manageable for v1, but should be split into slices/hooks as features grow. |
| **A2** | **HIGH** | **WebView `localStorage` is the sole on-device store (`database/schema.sql` is unused)** | `localStorage` has a ~5–10 MB quota, stores JSON unencrypted in WebView LevelDB, and `catch {}` silently swallows `QuotaExceededError` (especially risky when users attach uncompressed base64 receipt photos). |
| **A3** | **HIGH** | **Android WebView `blob:` download / `window.open()` failure** | `ReportsScreen` (`CSV`, `PDF`) and `SettingsScreen` (`CSV`, `AES-256 Backup`) rely on `<a download="..."><blob:>` and `window.open()`, which silently fail inside Android WebView without a native `FileProvider` share/export bridge. |
| **A4** | **HIGH** | **Timezone bug in `toDayKey()` / `toMonthKey()` (`packages/core/src/utils/format.ts`)** | Slices UTC ISO strings (`.slice(0, 10)` / `.slice(0, 7)`) instead of local calendar date. For Vietnam (UTC+7), transactions between `00:00`–`06:59` local time fall into the previous day/month, causing Dashboard "Spent Today" and Monthly Reports to disagree with local dates and ledger opening/closing balances. |
| **A5** | **MEDIUM** | **Android release configuration unhardened** | `apps/web/android/app/build.gradle` has `minifyEnabled false`, no `shrinkResources`, empty `proguard-rules.pro`, no `network_security_config.xml`, no release signing config, and identical debug/release feature flags (Bank Simulator visible in release). |
| **A6** | **MEDIUM** | **Duplicate / unused `packages/mobile-native/` directory** | Contains Expo config plugin & Kotlin/Swift templates that are NOT compiled by Capacitor Android (`apps/web/android`). Risk of engineers editing dead native files. |
| **A7** | **MEDIUM** | **Zero automated UI/store tests and zero Android unit/instrumented tests** | Only `packages/core` has unit tests (27 tests). Store mutations, migrations, and Android native Java parsers/receivers lack test coverage. |
| **A8** | **LOW** | **Default Capacitor launcher icons & splash PNGs remain in `res/`** | Placeholder Capacitor logo assets are still packaged in `mipmap-*` and `drawable-*` directories; must be replaced with branded Money Tracker adaptive icons before Play Store release. |

---

## 6. Recommended Improvements (Measured, Non-Disruptive)

1. **Do NOT rewrite the framework.** Capacitor 8 + React 19 + `@money-tracker/core` is well-suited for a local-first cross-platform personal finance app and builds cleanly to API 36 APK & AAB.
2. **Fix core correctness & Android export bridges first (P0/P1):**
   - Fix local-timezone `toDayKey` / `toMonthKey`.
   - Add native Android `shareTextFile` (using existing `FileProvider`) + WebView print/share so CSV, AES-256 backup, and PDF/HTML reports work reliably on Android devices.
   - Compress receipt images on upload (`Canvas` JPEG resize) and surface `localStorage` write errors instead of silently ignoring them.
   - Upgrade PIN hashing from single unsalted SHA-256 to salted PBKDF2-HMAC-SHA256 (120,000 iterations) with backwards compatibility.
3. **Harden Android release build (`build.gradle`, `proguard-rules.pro`, `network_security_config.xml`)** so signed/unsigned `.aab` bundles shrink cleanly with R8 without stripping Capacitor annotations.
4. **Mark `packages/mobile-native/` clearly** as reference templates for future iOS/Expo builds (or isolate under `docs/native-templates/` in a later refactor) rather than deleting iOS Swift `AppIntents` reference code.
5. **Plan SQLite migration (`@capacitor-community/sqlite`) for v1.1** once transaction volume or receipt storage grows beyond `localStorage` limits, reusing `database/schema.sql`.

---

## 7. Google Play Compatibility Considerations

- **Target SDK:** Currently `targetSdkVersion = 36` (`Android 16`), which **satisfies Google Play's August 31, 2026 mandate** (API 36+ for all new apps and updates on phones/tablets).
- **App Bundle (`.aab`):** Supported natively via `./gradlew bundleRelease`; requires R8 ProGuard keep rules and a secure release keystore (never committed to Git).
- **Sensitive Permissions:** Zero SMS permissions (`READ_SMS`/`RECEIVE_SMS` absent), zero `GET_ACCOUNTS`. Declares `BIND_NOTIFICATION_LISTENER_SERVICE` — Google Play requires strict core-feature justification, prominent in-app disclosure, and zero harvesting of non-allowlisted notifications.
- **Branded Assets & Legal Disclosures:** Default Capacitor icons must be replaced; Privacy Policy URL, Data Safety form, Account/Data Deletion link, and Financial Features Declaration are mandatory in Play Console prior to publication.
