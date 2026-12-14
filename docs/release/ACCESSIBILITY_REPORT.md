# Money Tracker — Accessibility Assessment Report

**Execution Timestamp:** 2026-12-14T12:40:58+07:00  
**Scope:** Automated live DOM audit at `390×844` (`e2e-runner.mjs`), component ARIA/keyboard review, and visual inspection across Light & Dark themes.

---

## 1. Automated Live DOM & Component Audit Results

| Area | Check | Observed Result | Status |
|---|---|---|---|
| **Document Language** | `<html lang>` dynamically updated with `vi`/`en` | `htmlLang = "vi"` verified live in DOM | **PASS** |
| **Heading Hierarchy** | Single primary `<h1>` per screen | `h1Count = 1` on Home (`Tổng quan`) | **PASS** |
| **Navigation Landmarks** | `<nav aria-label="Primary Navigation">` present | `navWithLabel = 1` verified live | **PASS** |
| **Button Accessible Names** | Zero visible icon-only buttons lacking `aria-label` or `title` | `unlabeledButtons = 0` out of `34` visible buttons on Home | **PASS** |
| **Modal & Dialog Semantics** | `role="dialog"`, `aria-modal="true"`, `Escape` key & backdrop dismissal | Implemented consistently across `QuickAddModal`, `TransactionDetailDrawer`, `CsvImportModal`, `BankSimulatorModal`, `AppSelect`, `AppDialog`, `AppDateTimePicker`, `PremiumPlanModal` | **PASS** |
| **Status Announcements** | `role="status"` + `aria-live="polite"` on toasts | Applied on `OneTapNotificationToast` and Undo Delete snackbar | **PASS** |
| **Touch Target Sizes (WCAG 2.5.8 / Material 48dp)** | Primary bottom nav buttons (`min-h-[48px]`), privacy eye (`min-h-[44px] min-w-[44px]`), FAB (`56×56px`) | **PARTIAL (`DEF-08`, P2):** Live `390×844` DOM audit detected **11 secondary inline buttons/chips `< 32px` height** (e.g., `VI` language pill, `Quản lý`, `Xem hết`, inline one-tap category chips `Ăn uống`, `Chuyển khoản`). | **FAIL (P2)** |
| **Charts Text Alternatives** | Accessible summaries alongside Recharts SVG charts | Pie & Bar charts pair with legend/breakdown tables, though Recharts `<ResponsiveContainer>` wrappers lack explicit `aria-label` / `role="img"` descriptions. | **PARTIAL (P3)** |
| **TalkBack Screen Reader & Dynamic Font Scaling (200%)** | Live Android TalkBack focus traversal & OS font scaling | **NOT TESTED** (automated TalkBack gesture sweep not executed on emulator) | **NOT TESTED** |
| **Color Contrast (Light & Dark)** | Visual check of emerald/slate/rose on `#FFFFFF` and `#12161E` | Primary & secondary text legible in both modes; muted `--text-tertiary` (`#8794A8` light / `#66748A` dark) on subtle surfaces is borderline for small `10px`–`11px` badges (`~3.5:1` vs WCAG AA `4.5:1`). | **PARTIAL (P3)** |
