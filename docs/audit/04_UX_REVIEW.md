# 04 — UI/UX Review (Real-User Perspective)

**Reviewer Role:** Everyday personal finance user (Vietnam / Bilingual VI-EN)
**Evaluated Build:** Baseline APK (`6a5098a`) on Pixel 9 API 37 (`1080×2424`, 420dpi)

---

## 1. First Impressions

- **Strengths:**
  - Opening the app immediately feels clean, calm, and trustworthy — zero overwhelming demo clutter, crisp **System / Dark / Light** theme support, and instant Vietnamese/English switching on the Welcome screen.
  - The upgraded **Hero Balance Card** (emerald gradient with `******** ₫` banking-style privacy toggle and 4-category asset strip) looks modern and immediately answers *"How much money do I have?"*.
  - Custom Bottom Sheet pickers (`AppSelect`, `AppDateTimePicker`, `AppDialog`, `PremiumPlanModal`) feel native and eliminate every ugly Android WebView popup.
- **Weaknesses Spotted Immediately:**
  - The `+` Quick Add button in the bottom navigation bar is **visibly off-center to the left** (2 items on the left vs. 3 items on the right in a 6-column grid!).
  - Currency units mix `0 VND` and `0 ₫` right next to each other on the Hero Card (`Ngân hàng: 27.6M ₫`, `Tiền mặt: 0 VND`, `Thẻ tín dụng: 0 ₫`).
  - Even when the app language is **Tiếng Việt**, auto-generated **Insights** on Home/Reports and **Anomaly Alerts** on Budgets appear in **English** (e.g., `"Large Shopping transaction"`, `"Spending increased 15% vs Nov"`), breaking immersion.

---

## 2. User Journey Evaluation

### Journey A — Record a 35,000 VND Coffee
- **Steps required:** Tap `+` FAB (1) → Type `35000` (2) → Food & Drinks is already preselected → Tap Save Expense (3). **3 steps (~4 seconds)** — excellent speed!
- **Friction:** Typing `35000` manually works well, and NLP (`"35k ca phe"`) also works, though there is no 1-tap `10k` / `20k` chip (smallest chip is `+50k`, which is higher than a typical Vietnamese coffee of `25k–35k`!). Adding `+20k` or keeping `+20k, +50k, +100k, +200k, +500k` matches everyday VN street/coffee prices far better.

### Journey B — Check Daily Spending
- **Steps required:** Open app → Look right below the Hero Balance Card: **`Chi tiêu tháng này`** card explicitly shows **`Chi hôm nay: 435k ₫`**.
- **Friction:** If the user bought breakfast between `00:00` and `06:59` AM in Vietnam (UTC+7), **Bug FT-09** caused "Spent Today" to show `0 VND` because of UTC date slicing. Fixing timezone handling makes this 100% trustworthy.

### Journey C — Understand Spending Habits
- **Steps required:** Scroll Home (Donut chart + 4-month Income/Expense bars) or tap **Báo cáo** (Daily/Weekly trend charts + Category Breakdown with MoM `%` delta).
- **Friction:** In `TransactionsScreen`, users trying to inspect "what did I spend this week?" or "what were my biggest expenses?" cannot filter by **Date Range** or **Sort by Amount** yet!

### Journey D — Monthly Financial Review
- **Steps required:** Open **Báo cáo** → pick month via Bottom Sheet → review 6 KPIs, trends, highlights, recurring charges, and export CSV/PDF.
- **Friction:** Tapping **Xuất CSV** or **Xuất PDF** on Android APK silently does nothing because of the WebView `blob:` download bug (**FT-15**). Also, Financial Insights are written in English even in Vietnamese mode.

### Journey E — Correct a Mistake (Wrong Amount or Category)
- **Steps required:** Tap transaction → opens `TransactionDetailDrawer`.
- **Major Pain Point:** Changing the **category** takes 2 taps (great), **BUT changing a mistyped amount (e.g., typed `350,000` instead of `35,000`), date, or wallet is IMPOSSIBLE!** The user must delete the transaction and re-enter it from scratch — a major everyday frustration. Also, tapping **Xóa** (Delete) deletes immediately with no confirmation dialog!

---

## 3. UI & Accessibility Quality Audit

| Area | Assessment | Concrete Findings |
|---|---|---|
| **Visual Hierarchy** | Strong | Hero card → Spend/Income → Shortcuts → Activity → Charts flows logically. |
| **Bottom Navigation** | Needs Fix | 6-column grid puts `+` FAB off-center (`x=451px` vs center `540px`). Better: 5-column symmetric bar `[Home | Transactions | + FAB | Budgets | Reports]` with Settings accessible cleanly, OR symmetric 5 tabs + floating `+` FAB above bottom-right so all 5 tabs sit evenly spaced! |
| **Touch Targets** | Needs Fix | Eye privacy toggle on Hero card measured `35dp × 23dp` (`92×60px @ 420dpi`) — below Android's `48dp × 48dp` accessibility minimum. |
| **Currency Consistency** | Needs Fix | `formatVND(..., { compact: true })` outputs `0 VND` for `<1000` while outputting `27.6M ₫` / `435k ₫` for `>=1000`, clashing with `0 ₫` on the same card. |
| **Confirmation Dialogs** | Mostly Fixed | Settings uses custom `AppDialog`; **Transaction Delete** and **Budget Delete** still delete instantly without confirmation (risk of accidental tap on mobile!). |
| **Localization Consistency** | Partial | 95% of UI is cleanly translated VI/EN; `reports.ts` insights, `anomalies.ts` alerts, and `MoneyTrackerNotificationListener.java` push notifications remain English-only. |
| **Honesty / Trust Cues** | Needs Fix | `VaultLockScreen.tsx` displays `"FaceID / Android Biometrics Ready"` despite no biometric API implementation. |
| **Dark & Light Modes** | Strong | Crisp contrast, synced OS Day/Night switching, dark system bar icons in Light mode. |

---

## 4. Prioritized UX Improvements

| Priority | Improvement | Expected User Benefit |
|---|---|---|
| **P0** | Allow editing **Amount, Date/Time, and Account** in `TransactionDetailDrawer` (+ sync linked transfer legs) | Users can fix typos in 2 seconds without deleting & re-entering transactions |
| **P0** | Make CSV, AES-256 Backup & Printable PDF/HTML export work natively on Android via Share/Print sheet | Eliminates silent dead buttons on Android APK |
| **P1** | Add **Date Range filter** & **Sort** (Newest / Oldest / Highest / Lowest) in `TransactionsScreen` | Lets users instantly find largest expenses or filter "Today / 7 days / This month" |
| **P1** | Add **Edit & Archive Account**, **Edit Budget**, and **Edit/Delete Custom Category** | Complete CRUD lifecycle without forcing users to wipe/recreate data |
| **P1** | Add confirmation dialog (`AppDialog`) before deleting transactions or budgets | Prevents accidental data loss from stray thumb taps |
| **P1** | Fix **Bottom Navigation symmetry** (centered layout / balanced spacing) & enlarge Eye touch target to `≥44–48dp` | Immediately sharper visual balance and easier one-handed thumb tapping |
| **P1** | Unify compact VND formatting (`0 ₫` instead of mixing `0 VND` + `27.6M ₫`) & add `+20k` chip in QuickAdd | Cleaner financial scanning and faster everyday Vietnamese coffee/meal entry |
| **P1** | Remove misleading `"FaceID / Android Biometrics Ready"` label from `VaultLockScreen` | Preserves user trust until real `BiometricPrompt` is implemented |
| **P2** | Localize `reports.ts` insights & `anomalies.ts` alerts into Vietnamese when `lang === 'vi'` | Seamless 100% Vietnamese experience |
