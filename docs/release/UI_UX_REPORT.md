# Money Tracker — UI/UX & Responsive Visual Audit Report

**Execution Timestamp:** 2026-12-14T12:33:51+07:00  
**Evidence:** 14 automated headless Chrome PNG screenshots + 1 live Pixel 9 Android emulator screenshot saved in [docs/release/screenshots/](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/docs/release/screenshots)

---

## 1. Responsive Viewport Matrix (Verified in Headless Chrome)

| Viewport | Device Class | `scrollWidth` | `innerWidth` | Horizontal Overflow | Screenshot | Status |
|---|---|---|---|---|---|---|
| **360 × 800** | Compact Android Phone | `360` | `360` | None (`0px`) | [09_home_360x800.png](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/docs/release/screenshots/09_home_360x800.png) | **PASS** |
| **390 × 844** | Standard Smartphone | `390` | `390` | None (`0px`) | [10_home_390x844.png](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/docs/release/screenshots/10_home_390x844.png) | **PASS** |
| **430 × 932** | Large Smartphone | `430` | `430` | None (`0px`) | [11_home_430x932.png](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/docs/release/screenshots/11_home_430x932.png) | **PASS** |
| **768 × 1024** | Tablet Portrait | `762` | `768` | None (`0px`) | [12_home_768x1024.png](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/docs/release/screenshots/12_home_768x1024.png) | **PASS** |
| **1440 × 900** | Desktop | `1434` | `1440` | None (`0px`) | [13_home_1440x900.png](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/docs/release/screenshots/13_home_1440x900.png) | **PASS** |
| **390 × 844 (Dark)** | Dark Theme Verification | `390` | `390` | None (`0px`) | [14_home_dark_390x844.png](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/docs/release/screenshots/14_home_dark_390x844.png) | **PASS** |
| **1080 × 2424** | Pixel 9 Android 17 Emulator | Native WebView | Native | None | [15_android_emulator_launch.png](file:///C:/Users/sondt/.gemini/antigravity/scratch/money-tracker/docs/release/screenshots/15_android_emulator_launch.png) | **PASS** |

---

## 2. Screen-by-Screen Visual Inspection Findings

| Screen | Screenshot | Visual Evaluation | Findings |
|---|---|---|---|
| **Welcome / Auth** | `01_welcome_390x844.png` | Clean branding, crisp language & theme segmented controls, balanced spacing. | Pass |
| **Empty Dashboard** | `02_empty_home_390x844.png` | Clear `0 VND` hero card, clean empty CTA with both "+ Thêm giao dịch đầu tiên" and "Tạo ví mới". | Pass |
| **Populated Dashboard (Light & Dark)** | `10_home_390x844.png`, `14_home_dark_390x844.png`, `13_home_1440x900.png` | Strong visual hierarchy, crisp tabular numbers, individual VCB & MB wallet cards visible right below hero card, clear mobile Lock button & bottom nav badges. | Minor P3: internal transfer default titles (`Transfer to MB Bank`) still English in `vi` mode; thin horizontal scrollbar visible below Wallets strip on desktop Chrome. |
| **Quick Add Sheet** | `03_quick_add_390x844.png` | Type tabs & large `35,000` amount immediately visible at top with `+10k/+25k/+50k/+100k/+200k/+500k` chips, compact NLP bar below, vibrant 3-column category grid. | Pass |
| **Transactions** | `04_transactions_390x844.png` | Clean filters, diacritic-insensitive search, clear color coding (emerald inflow, blue transfer, primary outflow). | Pass |
| **Budgets & Anomalies** | `05_budgets_390x844.png` | Vietnamese anomaly cards (`2.07×`, `3.24×`) and `Vượt mức` pill on exceeded Food budget render with crisp hierarchy. | Pass |
| **Monthly Reports** | `06_reports_390x844.png` | Clean 6-KPI grid and Recharts area chart. | **Found & Fixed (DEF-04):** `Theo ngày` / `Theo tuần` toggle buttons wrapped onto 2 lines at `390px`; fixed by adding `whitespace-nowrap shrink-0`. |
| **Settings & Vault Lock** | `07_settings_390x844.png`, `08_vault_lock_390x844.png` | Clean card hierarchy, high-contrast PIN input, clear PBKDF2-SHA256 indicator. | Pass |
