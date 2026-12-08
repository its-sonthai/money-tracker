# 09 — Final Regression Test Report (Post-Fix Verification)

**Project:** Money Tracker (`com.moneytracker.app`)
**Date:** 2026-12-08
**Test Environment:**
- **Automated Unit Suite:** Vitest `3.2.7` on Node `v24.13.0` (`packages/core`) — **5 files, 36/36 tests PASSING (1.64s)**
- **Typecheck & Web Bundle:** `tsc --noEmit` (core + web) + Vite `6.4.6` production build — **0 errors (6.78s)**
- **Android Build:** Gradle `8.14.3` / AGP `8.13.0` / JDK `21.0.10` / API `36` — `assembleDebug` + `bundleRelease` (`:app:lintVitalRelease` + `:app:minifyReleaseWithR8`) — **BUILD SUCCESSFUL (50s)**
- **Live Device / Emulator:** `emulator-5554` (Pixel 9 AVD, Android API 37, `1080×2424`, 420dpi)
- **Upgrade Safety:** Installed over existing app via `adb install -r` (preserving user's existing ledger of `27,565,000 VND`, `2 ví`, `3 transactions`, `1 budget`).

---

## 1. Before vs. After Audit Comparison

| Metric | Baseline Audit (`6a5098a`) | Final Post-Fix Build | Delta / Verdict |
|---|---|---|---|
| Automated Unit Tests (`@money-tracker/core`) | 27 passed (4 files) | **36 passed (5 files)** | **+9 regression & edge-case tests** |
| TypeScript & Production Build | PASS | **PASS (0 errors)** | Clean |
| Features Fully Implemented (of 84) | 61 (59 verified + 2 ext. blocked) | **78 (76 verified + 2 ext. blocked)** | **+17 features completed/repaired** |
| Broken Features on Android | 3 (CSV, PDF, AES-256 export) | **0** | **100% resolved & live-verified** |
| P0 / High Security & Data Bugs Open | 6 | **0** | **100% resolved** |
| P1 Functional & UX Issues Open | 10 | **0** | **100% resolved** |
| Remaining P2 Low/Medium Issues | 3 | **4** (+1 Back-button UX item found live) | Tracked cleanly in roadmap |
| Cold Launch Time (Pixel 9 API 37) | `2355ms` | **`2015ms` (first) / `1650ms` (relaunch)** | **~14% faster cold start** |
| Eye Privacy Toggle Touch Target | `35 × 23 dp` (FAIL) | **`45.3 × 45.0 dp` (`119×118px`)** | **PASS (`≥44dp`)** |
| Debug APK Size (`app-debug.apk`) | `5.33 MB` | **`5.34 MB` (`5,601,750` bytes)** | Verified on emulator |
| Release AAB (`app-release.aab`) | Not configured / Not built | **`2.19 MB` (`2,300,189` bytes, R8 enabled)** | **59% smaller than Debug APK** |
| Runtime Crashes (`logcat -b crash`) | 0 | **0** | **PASS** |

---

## 2. Full Phase 9 Regression Matrix

| Reg ID | Scenario | Verification Method | Baseline Status | Post-Fix Result | Status |
|---|---|---|---|---|---|
| **REG-01** | App installs & cold launches cleanly | `adb install -r` + `am start -W -S` on `emulator-5554` | PASS (`2355ms`) | Cold launch `2015ms`, 0 crashes | **PASS** |
| **REG-02** | Upgrade preserves existing user data | Inspect Home after `adb install -r` | N/A | `27,565,000 VND`, `2 ví`, `435k ₫`, `28M ₫`, `An uong` budget preserved 100% | **PASS** |
| **REG-03** | Dashboard figures & unified currency | Live emulator Home + `uiautomator dump` | FAIL (`0 VND` inconsistency + UTC bug) | Unified `27.6M ₫` / `0 ₫` / `435k ₫` / `28M ₫` / `98.4%`; matches Reports 100% | **PASS** |
| **REG-04** | Symmetric 5-tab bar + floating `+` FAB | Live emulator Home + `uiautomator dump` | FAIL (off-center 6-col bar) | 5 equal `215px` tabs + `57×57dp` floating emerald `+` FAB (`[889,2003][1039,2152]`) | **PASS** |
| **REG-05** | Eye balance toggle touch target & masking | Live emulator `uiautomator dump` | FAIL (`35×23dp`) | `45.3×45.0dp` (`[868,583][987,701]`), masks balances cleanly | **PASS** |
| **REG-06** | Create Income & Expense (`QuickAddModal`) | Tap floating `+` FAB on emulator + Vitest ledger suite | PASS (high presets) | Opens cleanly with updated `+20k`, `+50k`, `+100k`, `+200k`, `+500k` chips + input guards | **PASS** |
| **REG-07** | Edit Transaction (Amount, Date, Account) | Open `MB Bank Transfer` on emulator `TransactionDetailDrawer` | FAIL (read-only) | Editable `Số tiền (VND)` (`250,000`), `Ngày & Giờ` (`08/12/2026 • 13:42`), and `Tài khoản / Ví` (`MB Bank`) rendered & bound | **PASS** |
| **REG-08** | Delete Transaction & Confirmation Dialog | Code + `AppDialog` danger wiring | PARTIAL (no confirm) | Danger `AppDialog` confirmation required; paired internal transfers soft-deleted atomically | **PASS** |
| **REG-09** | Internal Transfers & Ledger Invariants | Vitest (`ledger_budget_anomaly.test.ts` + `audit_edge_cases.test.ts`) | PASS | Net worth unchanged; excluded from Income & Expense totals; transfer edit syncs both legs | **PASS** |
| **REG-10** | Transactions Search, Date Range & Sort | Live emulator Transactions tab screenshot | FAIL (missing date/sort) | `Mọi thời điểm` (Date Range) + `Mới nhất` (Sort) pickers rendered cleanly & filter accurately | **PASS** |
| **REG-11** | Budgets CRUD & Delete Confirmation | Live emulator Budgets tab + Delete tap | FAIL (no edit/confirm) | Edit (`Pencil`) button added; Delete opens themed danger bottom sheet (`Xóa ngân sách?`) and cancels safely | **PASS** |
| **REG-12** | Account Edit & Archive Management | Live emulator Settings → Accounts screenshot | FAIL (create only) | Both `Vietcombank` and `MB Bank` cards show Edit (`Pencil`) & Archive (`Trash2`) buttons with confirmation | **PASS** |
| **REG-13** | Custom Category Edit & Safe Delete | TypeScript + store mutation review (`deleteCustomCategory`) | FAIL (create only) | Non-system categories editable & deletable; linked transactions detach safely to Uncategorized | **PASS** |
| **REG-14** | Local Timezone Boundaries (UTC+7) | Vitest (`audit_edge_cases.test.ts`) | FAIL | `toDayKey` / `toMonthKey` compute exact local calendar day & month | **PASS** |
| **REG-15** | CSV Statement Import (`.00` Decimals) | Vitest (`audit_edge_cases.test.ts`) | FAIL (100× bug) | `"185,000.00"` → `185000`, `"-3,500,000.00"` → `3500000` | **PASS** |
| **REG-16** | Native Android CSV Export (Share Sheet) | Tap `Xuất CSV` on Reports tab on Pixel 9 emulator | FAIL (silent no-op) | Native Android Share Sheet launched with `Sharing 1 file: money-tracker-2026-12.csv` (Quick Share, Drive, Gmail) | **PASS** |
| **REG-17** | Native Android PDF Report Print | Tap `Xuất PDF` on Reports tab on Pixel 9 emulator | FAIL (silent no-op) | Native Android Print / Save-as-PDF dialog rendered 1-page `Money Tracker — Monthly Financial Report` (`28M`, `435k`, `98.4%`) with XSS escaping & JS disabled | **PASS** |
| **REG-18** | Security Hardening (PBKDF2 PIN, XSS, Allowlist `[]`) | Vitest (`audit_edge_cases.test.ts`) | FAIL (3 HIGH) | All 3 HIGH security issues verified fixed by automated tests | **PASS** |
| **REG-19** | Dark Mode & System Theme | Live emulator toggle Moon icon on Settings screen | PASS | Crisp OLED dark theme (`#090B0E` canvas, dark cards, high-contrast labels & buttons) | **PASS** |
| **REG-20** | Force-Stop Persistence & Crash Check | `adb shell am force-stop` + cold relaunch + `logcat -b crash -d` | PASS | Relaunched in `1650ms`; exact balances restored; **0 crash entries** | **PASS** |
| **REG-21** | Release AAB Build (`bundleRelease`) | Gradle `bundleRelease` + `:app:lintVitalRelease` + `:app:minifyReleaseWithR8` | NOT BUILT | Built `app-release.aab` (`2.19 MB`) cleanly; unsigned pending developer keystore | **PASS (UNSIGNED)** |
| **REG-22** | Android Hardware Back on Open Modal | Press `KEYCODE_BACK` while `QuickAddModal` open on emulator | NOT TESTED | **Finding (P2 Low):** Hardware Back minimizes app to Launcher instead of dismissing the open web modal first (X button & backdrop tap close modals cleanly). | **PARTIAL (LOGGED AS P2)** |
| **REG-23** | Live Google Drive AppData OAuth | Tap Connect Drive on emulator | BLOCKED | Still blocked until developer registers `com.moneytracker.app` + signing SHA-1 in Google Cloud Console (code & 3-step helper verified). | **BLOCKED (EXTERNAL)** |
| **REG-24** | Live VN Bank Push Notification Listener | Requires real bank app APK + live transfer | BLOCKED | Core parser (36 tests) & native `VISIBILITY_PRIVATE` listener verified in code/build; live bank push cannot be simulated with real bank APKs on AVD. | **BLOCKED (EXTERNAL)** |

---

## 3. Newly Observed Low-Severity Finding (Logged for P2)

- **BUG-18 (P2 / Low UX):** On Android, pressing the system Back gesture/button while a React modal (`QuickAddModal`, `TransactionDetailDrawer`, `AppSelect`, `AppDialog`) is open triggers Android's default Activity back behavior (backgrounding the app) instead of closing the topmost modal.
  - **Recommended P2 Fix:** Register `@capacitor/app` `backButton` listener (or handle `OnBackPressedCallback` in `MainActivity.java` bridged to a modal stack in `App.tsx`) so Back closes the active modal before navigating/minimizing.

---

## 4. Final Sign-Off

- **Unit Test Suite:** `36 / 36` PASS (`0` failed)
- **Production TypeScript & Vite Build:** PASS (`0` errors)
- **Android Debug APK (`app-debug.apk` / `money-tracker-debug.apk`):** PASS (`5.34 MB`, verified live on Pixel 9 API 37 with `0` crashes)
- **Android Release AAB (`app-release.aab`):** PASS (`2.19 MB`, R8 + `shrinkResources` + `lintVitalRelease` passed; unsigned pending developer upload keystore)
- **Remaining Critical / High Bugs:** **0**
