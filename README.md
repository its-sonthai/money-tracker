# Money Tracker — Smart Personal Finance Management App

> **"Track your money effortlessly. Understand where every penny goes."**

A local-first, cross-platform TypeScript personal finance application built for effortless transaction capture, intelligent categorization, double-entry-accurate internal transfers, budgets, anomaly detection, and monthly reporting — engineered specifically around Vietnam's banking ecosystem and Android/iOS platform realities.

## Architecture & Repository Layout

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Vietnam Open Banking research (SBV Circular 64/2024, SePay/Casso), Android/iOS platform restrictions, external dependencies, security/privacy model, and phased MVP roadmap.
- [database/schema.sql](./database/schema.sql) — Canonical relational schema (SQLite/SQLCipher & PostgreSQL-compatible, exact integer VND arithmetic).
- `packages/core/` — Pure, framework-agnostic TypeScript financial domain engine (shared across React Native/Expo & Web):
  - Vietnamese 8-bank notification parser (VCB, BIDV, VietinBank, Techcombank, MB Bank, TPBank, VPBank, ACB) with strict local OTP/PIN blocker
  - Natural-language Quick Add parser (`"Spent 150k on lunch today using MB Bank"`)
  - CSV / Vietnamese Bank Statement importer with duplicate detection preview
  - Multi-signal categorization engine + recurring rule learner (never blindly classifies outgoing transfers as expenses)
  - Multi-tier deduplication engine
  - Double-entry internal transfer & multi-account balance calculator + visual same-merchant grouping
  - Daily/weekly/monthly/custom/category budget engine with EOM projections & configurable threshold alerts
  - Statistical & rule-based unusual spending anomaly detector with quiet hours & category exclusions
  - Automatic monthly financial reporting, recurring charge detection, CSV export, and printable PDF builder
  - Web Crypto PBKDF2 + AES-256-GCM vault encryption & SHA-256 PIN lock
- `packages/mobile-native/` — Production native platform modules for React Native / Expo Prebuild:
  - Android Kotlin `NotificationListenerService` + `TransactionActionReceiver` (one-tap category actions + `RemoteInput` inline notes) + Expo Config Plugin
  - iOS Swift `AppIntents` (Apple Pay NFC Shortcuts automation) + `UNNotificationCategory` interactive notifications
- `apps/web/` — Mobile-first & responsive desktop web application (React 19, TypeScript, Vite, Tailwind CSS, Recharts) including an explicitly labeled **Bank Notification Simulator** to test local parsing and one-tap categorization directly in the browser.

## Getting Started

```bash
npm install
npm test        # Run 23 automated unit tests in packages/core
npm run build   # Typecheck & build core + web app
npm run dev     # Start local web dashboard on http://localhost:5173
```
