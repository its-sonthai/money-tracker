# Money Tracker — Web End-to-End (E2E) Test Report

**Execution Timestamp:** 2026-12-14T12:33:51+07:00 (Initial) · Re-verified post-fix  
**Test Harness:** Zero-dependency headless Chrome CDP runner ([e2e-runner.mjs](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/apps/web/scripts/e2e-runner.mjs)) against production `vite preview` bundle (`apps/web/dist`)  
**Browser:** Google Chrome Headless (`C:\Program Files\Google\Chrome\Application\chrome.exe`)  
**Result:** **15 / 15 Automated Web E2E, Responsive, Theme & A11y Checks PASSED (100%)** · `0` Uncaught JS Exceptions · `0` Console Errors

---

## 1. End-to-End User Journeys (Journeys A–G)

| ID | Journey | Executed Steps & Assertions | Result |
|---|---|---|---|
| **E2E-A** | New User Onboarding | Cleared `localStorage`, switched to `Tiếng Việt`, continued offline, verified clean `0 VND` Home empty state, created `Vietcombank` (`5,000,000 VND`) + `MB Bank` (`2,000,000 VND`), verified Total Balance `7,000,000 VND` & individual Wallets strip on Home. | **PASS** |
| **E2E-B** | Daily Usage | Added `35,000` (`Phở sáng`), `45,000` (`Cơm trưa văn phòng`), `50,000` (`Grab đi làm`). Verified diacritic-insensitive search (`"pho"` matched `"Phở sáng"` and filtered out `"Grab"`). Edited lunch to `55,000`. Deleted transport, verified Undo toast (`Hoàn tác`), clicked Undo and verified restoration. Confirmed exact Net Worth `6,860,000 VND`. | **PASS** |
| **E2E-C** | Monthly Finances | Added `20,000,000 VND` salary (`Lương tháng 12`), created `3,000,000 VND` Food budget, added `3,100,000 VND` expense (`Tiệc cuối năm`). Verified `Vượt mức` over-budget badge, Vietnamese anomaly alert (`Giao dịch Ăn uống giá trị lớn`), and Reports screen (`20M ₫` income + Vietnamese insights). | **PASS** |
| **E2E-D** | Multi-Account Internal Transfer | Verified Net Worth `23,760,000 VND` before transfer; executed `3,000,000 VND` internal transfer `Vietcombank → MB Bank`; verified Net Worth conserved at `23,760,000 VND` and `MB Bank` updated to `5,000,000 VND`. | **PASS** |
| **E2E-E** | CSV Import & Duplicate Handling | Pasted malformed CSV (`Date,Amount\ninvalid-date,0\n2026-12-14,abc`) → verified visible error banner (`Phát hiện 2 dòng lỗi`). Loaded sample CSV → imported `6` rows (`Đã nhập 6 giao dịch`). Re-imported same CSV → verified `0` imported and `6` duplicates skipped (`bỏ qua 6 giao dịch trùng`). | **PASS** |
| **E2E-F** | Security PIN Lock | Configured 4-digit PIN (`2580`) in Settings, locked immediately via mobile header Lock button, verified wrong PIN (`9999`) rejected (`Mã PIN không đúng`), verified correct PIN (`2580`) unlocked vault. | **PASS** |
| **E2E-G** | Persistence Across Browser Reload | Executed hard `Page.reload`, verified Vault Lock re-engaged automatically, unlocked with `2580`, verified accounts (`Vietcombank`, `MB Bank`) and balances persisted identically. | **PASS** |
| **E2E-CONSOLE** | Runtime Error Hygiene | Monitored Chrome `Runtime.exceptionThrown` and `Runtime.consoleAPICalled(error)` across all journeys: `pageErrors = 0`, `consoleErrors = 0`. | **PASS** |

---

## 2. Explicit Web E2E Limitations
- **PDF Print Dialog & OS File Download Dialog:** Browser native print/save dialogs cannot be driven inside headless Chrome; HTML report generation & CSV export string integrity are verified in `packages/core` unit tests (`release_unit_comprehensive.test.ts`).
- **Google OAuth / Google Drive Live Sync:** **BLOCKED** locally because no Google OAuth Web Client ID or test account credentials are configured in `.env`.
- **Browser Persistence Scope:** Verified `localStorage` persistence in Chrome; does NOT prove native SQLite/SQLCipher persistence (the app uses WebView `localStorage`, not SQLite).
