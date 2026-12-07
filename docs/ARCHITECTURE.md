# Money Tracker — Engineering Research, Architecture & Specification

> **"Track your money effortlessly. Understand where every penny goes."**
>
> Pre-coding engineering specification covering Vietnam Open Banking research, Android/iOS platform restrictions, feasible transaction ingestion methods, external dependencies, database schema, data models, privacy/security architecture, and realistic MVP roadmap.

---

## 1. Vietnam Banking Integration Research (2025–2026)

### 1.1 Regulatory Landscape
- **SBV Circular No. 64/2024/TT-NHNN** (issued Dec 31, 2024; effective **March 1, 2025**): Establishes Vietnam's standardized Open API framework allowing licensed Third-Party Providers (TPPs) to read account information and initiate payments with explicit customer consent.
  - **July 1, 2025**: Banks submitted Open API lists and deployment roadmaps to SBV.
  - **March 1, 2027**: Full compliance deadline for commercial banks, cooperative banks, and foreign bank branches.
- **Circular No. 50/2024/TT-NHNN**: Enforces strict multi-factor authentication, biometric verification, and risk-based controls for digital banking.
- **Decree 13/2023/ND-CP** (Personal Data Protection): Mandates explicit, granular, revocable consumer consent before third-party financial data processing.

### 1.2 Target Vietnamese Banks — Integration Reality Check

| Bank | Mobile App (Android Package) | Public Retail Open API for Indie Apps? | Official / Licensed Path | Realistic Ingestion for MVP |
| :--- | :--- | :--- | :--- | :--- |
| **Vietcombank (VCB)** | VCB Digibank (`com.VCB`) | No (enterprise/partner onboarding only) | Circular 64 TPP license / Bank Hub aggregators (SePay, Casso) | Android Notification Listener + CSV/Statement Import + Simulated Sync |
| **BIDV** | BIDV SmartBanking (`com.vnpay.bidv`) | No (partner/corporate portal) | Circular 64 TPP / SePay / Casso | Android Notification Listener + CSV Import + Simulated Sync |
| **VietinBank** | VietinBank iPay (`com.vietinbank.ipay`) | No (enterprise Open API portal) | Circular 64 TPP / Aggregator | Android Notification Listener + CSV Import + Simulated Sync |
| **Techcombank** | Techcombank Mobile (`vn.com.techcombank.mobile`) | No (B2B Open API gateway) | Circular 64 TPP / Aggregator | Android Notification Listener + CSV Import + Simulated Sync |
| **MB Bank** | MB Bank (`com.mbmobile`) | BaaS partner program only | Official BaaS partnership / SePay / Casso | Android Notification Listener + CSV Import + Simulated Sync |
| **TPBank** | TPBank Mobile (`com.tpb.mb.gprsandroid`) | No public indie access | SePay / Casso Bank Hub | Android Notification Listener + CSV Import + Simulated Sync |
| **VPBank** | VPBank NEO (`com.vnpay.vpbankonline`) | Partner API only | SePay / Casso Bank Hub | Android Notification Listener + CSV Import + Simulated Sync |
| **ACB** | ACB ONE (`com.acb.mobile`) | Partner API only | SePay / Casso Bank Hub | Android Notification Listener + CSV Import + Simulated Sync |

### 1.3 Licensed Aggregator Options in Vietnam
- **SePay (Bank Hub)** and **Casso (Flow / Open Banking)**: Provide consent-based OAuth 2.0 linking and real-time webhook transaction streaming for major Vietnamese banks (primarily targeted at SMEs/merchants, with expanding personal-finance Bank Hub support).
- **Architectural Stance**:
  - **NEVER** scrape bank websites, request Internet Banking passwords, or capture/store OTP codes.
  - Define an explicit `BankSyncProvider` adapter interface (`OpenBankingAggregatorAdapter`) ready for OAuth 2.0 + incremental cursor sync + webhook ingestion once TPP/aggregator commercial credentials are provisioned.
  - Until live commercial aggregator credentials are configured, any automated bank-sync demo is **explicitly labeled `SIMULATED (DEV DEMO)`** and clearly separated from manual and CSV-imported data.

---

## 2. Android & iOS Platform Restrictions

### 2.1 Android (`NotificationListenerService` & Google Play Policy)
- **SMS Permissions Blocked**: Google Play restricts `READ_SMS` and `RECEIVE_SMS` almost exclusively to default SMS handler apps. Money Tracker **does not request SMS permissions**.
- **Notification Listener Access (`BIND_NOTIFICATION_LISTENER_SERVICE`)**:
  - Technically supported on Android and allows reading OTT balance-fluctuation notifications posted by banking apps (`com.VCB`, `com.mbmobile`, `vn.com.techcombank.mobile`, etc.).
  - **Google Play Compliance Requirements**:
    1. **Prominent In-App Disclosure** before directing users to Android System Notification Access settings.
    2. **Local-First Filtering**: Immediately drop every notification whose `packageName` is not in the user's explicitly selected banking allowlist inside native Kotlin code before allocating/persisting anything.
    3. **Zero OTP / Credential Capture**: Hard-block notifications containing OTP, SmartOTP, PIN, password, or verification patterns before parsing.
    4. **Organization Play Console Account**: Required by Google Play for Financial Services apps.
    5. **OEM Background Survival**: Do not abuse `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (restricted by Play); instead guide users on Xiaomi/Samsung/Oppo to keep notifications enabled and gracefully catch up via inbox/CSV if missed.
- **One-Tap Notification Actions**: Android supports `NotificationCompat.Action` buttons (up to 3 primary quick-category buttons + `RemoteInput` inline "Add Note" reply + expanded action sheet) handled directly by a `BroadcastReceiver` without launching the UI.

### 2.2 iOS Restrictions & Supported Mechanisms
- **No Notification Listener on iOS**: Apple strictly sandboxes apps; third-party iOS apps **cannot** read notifications posted by other banking apps. Money Tracker will **never** promise Android-style notification listening on iOS.
- **Supported iOS Mechanisms**:
  1. **iOS Shortcuts + Apple Pay Transaction Automation (`AppIntents`)**: Users create a 1-time Shortcuts Automation (`Transaction` trigger -> `Run Immediately`) invoking Money Tracker's `LogTransactionIntent` (captures NFC Apple Pay amount, merchant, card, timestamp). *Limitation*: Fires primarily on NFC Apple Pay taps, not plastic cards or domestic bank transfers.
  2. **Interactive Push / Local Notifications (`UNNotificationCategory` + `UNTextInputNotificationAction`)**: When transactions arrive via Open Banking webhook, Shortcuts, or sync, iOS supports one-tap quick category actions and inline note replies from the lock screen/notification banner.
  3. **Apple FinanceKit**: Currently restricted to US (Apple Card/Cash/Savings) and UK (Open Banking) and requires an Apple-approved Organization managed entitlement; not yet available for Vietnamese domestic banks.
  4. **CSV / Bank Statement Share-Sheet Import**: iOS Share Extension allows sharing exported bank statements directly from banking apps into Money Tracker.

### 2.3 Email Ingestion (Optional, Narrowest Scope)
- Avoid requesting full `gmail.readonly` unless strictly opted-in and Google CASA security assessment is funded.
- Prefer **user-configured selective forwarding** (forwarding only bank alert emails to a dedicated user-scoped intake address) or **client-side local `.eml` / CSV import**.

---

## 3. Feasible Transaction Detection Matrix

| Ingestion Method | Android | iOS | Web | Real-time? | Trust / Privacy Level | Implementation Status |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Manual Quick Add + Natural Language** | Yes | Yes | Yes | Immediate | 100% Local / Explicit | Implemented (`@money-tracker/core` + Web UI) |
| **Android Notification Listener** | Yes | No | Simulated Demo | Real-time | 100% On-device parsing, allowlist + OTP guard | Native Kotlin module + Expo plugin + Local parser + Web Dev Simulator |
| **iOS Shortcuts / Apple Pay AppIntents** | No | Yes (NFC) | N/A | Real-time | On-device OS handoff | Native Swift `AppIntents` module + Setup guide |
| **CSV / Bank Statement Import** | Yes | Yes | Yes | Batch | Local file parsing | Implemented (VCB/MB/TCB/Generic CSV + dedup preview) |
| **Official Open Banking (Circular 64 / SePay / Casso)** | Via Backend | Via Backend | Via Backend | Webhook / Polling | OAuth 2.0 consent, read-only | Adapter interface + Sync state model + Clearly labeled Dev Simulation |

---

## 4. Chosen Architecture & External Dependencies

### 4.1 Cross-Platform Architecture
A **TypeScript Monorepo** separating pure financial domain logic from platform shells:

```text
money-tracker/
├── docs/ARCHITECTURE.md              # This specification & roadmap
├── database/schema.sql               # Canonical SQLite / PostgreSQL relational schema
├── packages/
│   ├── core/                         # 100% framework-agnostic TS domain, parsers, ML/rule engines
│   │   └── src/
│   │       ├── types/                # Strict domain models & accounting invariants
│   │       ├── parsers/              # VN Bank notification parser, NLP Quick Add, CSV importer
│   │       ├── engines/              # Categorizer, Deduplicator, Ledger, Budgets, Anomalies, Reports
│   │       ├── storage/              # AES-GCM local vault encryption, audit logger, sample seed
│   │       └── __tests__/            # Comprehensive Vitest automated test suite
│   └── mobile-native/                # Native platform bridges (Expo / React Native)
│       ├── android/                  # Kotlin NotificationListenerService, ActionReceiver, NativeModule
│       ├── ios/                      # Swift AppIntents (Apple Pay Shortcuts) & UNNotificationCategory
│       └── plugins/                  # Expo Config Plugin for AndroidManifest & service registration
└── apps/
    └── web/                          # Mobile-first & responsive Desktop Web App (React + Vite + Tailwind)
```

- **Mobile Framework Target**: **React Native + Expo (Development Builds / Prebuild)** sharing 100% of `@money-tracker/core`. Expo Prebuild enables custom Kotlin (`NotificationListenerService`) and Swift (`AppIntents` / `FinanceKit` future-ready) native modules without forfeiting TypeScript code sharing with the Web Dashboard.
- **Web App**: React 19 + TypeScript + Vite + Tailwind CSS + Lucide Icons + Recharts — responsive mobile-first bottom-navigation shell (Home, Transactions, Budgets, Reports, Settings + Quick Add FAB) that gracefully expands into a refined desktop sidebar/grid layout.

### 4.2 External Dependencies
- **Core (`packages/core`)**: Zero runtime third-party dependencies (pure standard TypeScript + Web Crypto API for optional AES-GCM encryption). Dev dependencies: `typescript`, `vitest`.
- **Web (`apps/web`)**: `react`, `react-dom`, `lucide-react`, `recharts`, `tailwindcss`, `vite`, `@vitejs/plugin-react`.
- **Mobile (Production Expo target)**: `expo`, `react-native`, `expo-sqlite` (SQLCipher encrypted local DB), `expo-local-authentication` (FaceID / Biometrics), `expo-secure-store` (Keychain/Keystore keys), `expo-notifications`, `@money-tracker/mobile-native`.

---

## 5. Transaction Data Model & Accounting Invariants

### 5.1 Core Transaction Kinds
To avoid distorting income and expenses, every transaction has an explicit `kind` separate from `direction` (`inflow | outflow`):
1. `expense` — Outflow that reduces net worth and counts toward spending & budgets.
2. `income` — Inflow that increases net worth and counts toward monthly income.
3. `internal_transfer` — Linked pair of two rows (`transferGroupId`, `counterpartyAccountId`): one `outflow` on Source Account and one `inflow` on Destination Account. **Excluded from income and expense totals**; net worth delta = 0.
4. `external_transfer` — Outflow/inflow to/from another person (defaults to pending/unclassified until user confirms whether it is an expense, gift, shared-bill loan, or transfer).
5. `credit_card_payment` — Linked transfer from a bank account to a credit card liability account (reduces cash, reduces credit card debt; excluded from double-counted expenses).
6. `refund` — Inflow tied to a prior expense category (offsets spending or tracked under Refunds income depending on report view; clearly tagged).
7. `cash_withdrawal` — Internal transfer from Bank Account -> Cash Wallet (not an expense!).

### 5.2 Key Transaction Fields
- `id`, `accountId`, `kind`, `direction`, `amount` (integer minor units / VND integer — never floating point!), `currency` (`VND`), `occurredAt`, `createdAt`, `updatedAt`
- `merchant`, `rawDescription`, `referenceId`
- `categoryId`, `subcategoryId`, `categoryStatus` (`pending | confirmed | auto_confirmed`), `suggestion` (`{ categoryId, confidence, confidenceLevel, reason }`)
- `note`, `tags[]`, `receipts[]`, `location?`, `linkedContact?`
- `transferGroupId?`, `counterpartyAccountId?`
- `source` (`manual | android_notification | ios_shortcut | csv_import | open_banking | simulated_notification`)
- `fingerprint` (deterministic deduplication hash)
- `isReconciled`, `deletedAt?`

### 5.3 Visual Grouping Without Accounting Merging
Transactions at the same merchant within a configurable short window (e.g., 2 hours) can be **visually grouped** in the UI feed with an expandable disclosure row, while preserving every individual accounting ledger record intact.

---

## 6. Database Schema

See canonical SQL schema in [schema.sql](../database/schema.sql), designed for SQLite (Expo SQLite + SQLCipher) on mobile and PostgreSQL for optional encrypted cloud sync. Key tables:
- `accounts` (distinguishes `balance_source`: `manual | synced | simulated`, `opening_balance`, `sync_provider`, `last_synced_at`)
- `categories` (hierarchical parent/subcategory, default + custom, icon, color, `applies_to`)
- `transactions` (integer amounts, `kind`, `transfer_group_id`, `fingerprint`, `category_status`, confidence metadata)
- `transaction_attachments` (receipts metadata & local encrypted URI)
- `categorization_rules` (learned merchant/pattern -> category + kind mappings with hit counts)
- `budgets` (`period_type`: daily/weekly/monthly/custom, optional `category_id`, thresholds JSON)
- `anomaly_settings` & `anomaly_alerts` (rolling thresholds, quiet hours, excluded categories, dismissed state)
- `ingestion_sources` (allowed Android packages, bank sync cursors, status)
- `audit_logs` (tamper-evident local log of account edits, imports, exports, vault unlocks, deletions)

---

## 7. Security & Privacy Model

1. **Encryption at Rest**: Mobile uses SQLCipher + Keychain/Keystore master key; Web vault supports optional PIN-derived **PBKDF2 + AES-256-GCM** encryption via Web Crypto API for persisted state and exported backups.
2. **Encryption in Transit**: All future Open Banking / optional cloud sync traffic enforces TLS 1.3 + certificate pinning on mobile.
3. **Local-First Notification Processing**: Raw bank notifications are filtered by package allowlist and OTP-rejected in native code, parsed locally on-device, and **never sent to third-party AI or telemetry servers** by default.
4. **Least Privilege**: Zero SMS permissions, zero accessibility-service abuse, zero banking credentials/OTPs stored, optional camera/photo permission only when attaching receipts, optional location only on explicit user opt-in.
5. **User Sovereignty**: Full CSV export, encrypted JSON backup, and one-click local data deletion are **always free** and never locked behind Premium.
6. **Auditability**: Account creations/deletions, CSV imports, sync changes, vault lock changes, and exports are logged in `audit_logs`.

---

## 8. Realistic Phased MVP Roadmap

- **Phase 1 — Product Foundation**: Monorepo setup, `@money-tracker/core` domain types & accounting engine, design system (Light/Dark Revolut/Copilot aesthetic), vault lock/privacy controls, multi-account management, Home Dashboard, Manual Quick Add.
- **Phase 2 — Transaction Experience**: Search & filterable history, 24 default categories + custom categories/subcategories, notes/tags/receipts/contacts, internal transfers (paired double-entry), visual same-merchant grouping, CSV bank statement importer with deduplication preview, natural-language Quick Capture.
- **Phase 3 — Automation & Smart Detection**: Production Kotlin `NotificationListenerService` + `BroadcastReceiver` one-tap actions + Expo plugin, Swift `AppIntents` for iOS Apple Pay Shortcuts, 8-bank Vietnamese notification parser with OTP blocker, multi-signal intelligent categorizer + rule learner, duplicate detector, Pending Inbox, and clearly-labeled Interactive Dev Simulator.
- **Phase 4 — Financial Intelligence**: Daily/weekly/monthly/category/custom budgets with 50%/80%/100%/custom threshold alerts + EOM projections, statistical & rule-based anomaly detection with quiet hours & exclusions, recurring transaction detection, 100% data-derived insights.
- **Phase 5 — Monthly Reports & Export**: Automated monthly financial report, income/expense MoM comparisons, daily/weekly/monthly charts, budget performance, printable PDF export, CSV export, scheduled report notification preferences.
- **Phase 6 — Monetization (Freemium)**: Transparent Free vs Premium gating (never gating safety, local privacy, or data export), plan preview & entitlements abstraction ready for RevenueCat / App Store / Play Billing.
