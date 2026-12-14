import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  isWithinQuietHours,
  type Budget,
  type BudgetPeriodType,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { AppSelect } from '../components/AppSelect.tsx';
import { AppDatePicker, AppTimePicker } from '../components/AppDateTimePicker.tsx';
import { AppDialog, type AppDialogConfig } from '../components/AppDialog.tsx';

export const BudgetsScreen: React.FC = () => {
  const {
    state,
    t,
    lang,
    catLabel,
    budgetEvaluations,
    anomalies,
    addBudget,
    updateBudget,
    toggleBudgetAlerts,
    deleteBudget,
    updateAnomalyConfig,
    dismissAnomaly,
    restoreDismissedAnomalies,
    isBalanceHidden,
    formatMoney,
  } = useMoneyTracker();

  const [showAddBudget, setShowAddBudget] = useState(false);
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [activeDialog, setActiveDialog] = useState<AppDialogConfig | null>(null);
  const [showAnomalySettings, setShowAnomalySettings] = useState(false);

  const [bName, setBName] = useState('');
  const [bPeriod, setBPeriod] = useState<BudgetPeriodType>('monthly');
  const [bCategoryId, setBCategoryId] = useState('');
  const [bLimit, setBLimit] = useState('3000000');
  const [bStart, setBStart] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [bEnd, setBEnd] = useState(() => {
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  });
  const [bThresholds, setBThresholds] = useState('50, 80, 100');
  const [formError, setFormError] = useState<string | null>(null);

  const parsedBudgetLimit = Number.parseInt(bLimit.replace(/[^0-9]/g, ''), 10) || 0;
  const BUDGET_PRESETS = [1_000_000, 3_000_000, 5_000_000, 10_000_000];

  const expenseCategories = state.categories.filter((c) => !c.parentId && c.appliesTo === 'expense');
  const quietNow = isWithinQuietHours(state.anomalyConfig);

  const periodLabels: Record<BudgetPeriodType, string> = {
    daily: t.periodDaily,
    weekly: t.periodWeekly,
    monthly: t.periodMonthly,
    custom: t.periodCustom,
  };

  const resetBudgetForm = () => {
    setEditingBudgetId(null);
    setBName('');
    setBPeriod('monthly');
    setBCategoryId('');
    setBLimit('3000000');
    setBThresholds('50, 80, 100');
    setFormError(null);
  };

  const startEditBudget = (budget: Budget) => {
    setEditingBudgetId(budget.id);
    setBName(budget.name);
    setBPeriod(budget.periodType);
    setBCategoryId(budget.categoryId ?? '');
    setBLimit(String(budget.amountLimit));
    if (budget.startDate) setBStart(budget.startDate.slice(0, 10));
    if (budget.endDate) setBEnd(budget.endDate.slice(0, 10));
    setBThresholds(budget.alertThresholds.join(', '));
    setShowAddBudget(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const limit = Number.parseInt(bLimit.replace(/[^0-9]/g, ''), 10);
    if (!limit || limit <= 0) {
      setFormError(
        lang === 'vi'
          ? 'Vui lòng nhập hạn mức lớn hơn 0 VND.'
          : 'Please enter a budget limit greater than 0 VND.'
      );
      return;
    }
    if (bPeriod === 'custom' && bStart && bEnd && bEnd < bStart) {
      setFormError(
        lang === 'vi'
          ? 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.'
          : 'End date must be on or after the start date.'
      );
      return;
    }

    const thresholds = bThresholds
      .split(',')
      .map((n) => Number.parseInt(n.trim(), 10))
      .filter((n) => Number.isFinite(n) && n > 0 && n <= 200);

    const catObj = expenseCategories.find((c) => c.id === bCategoryId);
    const fallbackName = catObj
      ? catLabel(catObj)
      : `${periodLabels[bPeriod]} — ${t.allSpending}`;

    const resolvedName = bName.trim() || fallbackName;
    const resolvedThresholds = thresholds.length > 0 ? thresholds : [50, 80, 100];

    if (editingBudgetId) {
      updateBudget(editingBudgetId, {
        name: resolvedName,
        periodType: bPeriod,
        categoryId: bCategoryId || undefined,
        amountLimit: limit,
        startDate: bPeriod === 'custom' ? bStart || undefined : undefined,
        endDate: bPeriod === 'custom' ? bEnd || undefined : undefined,
        alertThresholds: resolvedThresholds,
      });
    } else {
      addBudget({
        name: resolvedName,
        periodType: bPeriod,
        categoryId: bCategoryId || undefined,
        amountLimit: limit,
        currency: 'VND',
        startDate: bPeriod === 'custom' ? bStart || undefined : undefined,
        endDate: bPeriod === 'custom' ? bEnd || undefined : undefined,
        alertThresholds: resolvedThresholds,
        alertsEnabled: true,
      });
    }

    resetBudgetForm();
    setShowAddBudget(false);
  };

  const toggleExcludedCat = (catId: string) => {
    const exists = state.anomalyConfig.excludedCategoryIds.includes(catId);
    const next = exists
      ? state.anomalyConfig.excludedCategoryIds.filter((id) => id !== catId)
      : [...state.anomalyConfig.excludedCategoryIds, catId];
    updateAnomalyConfig({ excludedCategoryIds: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t.budgetsTitle}</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAnomalySettings((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold surface-card hover:border-emerald-500/40 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> {t.anomalyRules}
          </button>
          <button
            type="button"
            onClick={() => {
              if (showAddBudget && !editingBudgetId) {
                setShowAddBudget(false);
              } else {
                resetBudgetForm();
                setShowAddBudget(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-canvas)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {t.newBudget}
          </button>
        </div>
      </div>

      {/* Add / Edit Budget Form */}
      {showAddBudget && (
        <form onSubmit={handleSaveBudget} className="surface-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              {editingBudgetId
                ? lang === 'vi'
                  ? 'Chỉnh sửa ngân sách'
                  : 'Edit Budget'
                : t.createBudgetTitle}
            </h2>
            <button
              type="button"
              onClick={() => {
                resetBudgetForm();
                setShowAddBudget(false);
              }}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-xs text-[var(--text-secondary)]">{t.budgetName}</label>
              <input
                type="text"
                value={bName}
                onChange={(e) => setBName(e.target.value)}
                placeholder={t.budgetNamePlaceholder}
                className="mt-1 w-full rounded-xl px-3 py-2 text-xs surface-subtle focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-[var(--text-secondary)]">{t.period}</label>
              <AppSelect
                title={t.period}
                value={bPeriod}
                onChange={(val) => setBPeriod(val as BudgetPeriodType)}
                className="mt-1 text-xs"
                options={[
                  { value: 'daily', label: t.periodDaily },
                  { value: 'weekly', label: t.periodWeekly },
                  { value: 'monthly', label: t.periodMonthly },
                  { value: 'custom', label: t.periodCustom },
                ]}
              />
            </div>
            <div>
              <label className="text-xs text-[var(--text-secondary)]">{t.categoryOptional}</label>
              <AppSelect
                title={t.categoryOptional}
                value={bCategoryId}
                onChange={setBCategoryId}
                className="mt-1 text-xs"
                options={[
                  { value: '', label: t.allSpending },
                  ...expenseCategories.map((c) => ({
                    value: c.id,
                    label: catLabel(c),
                    dotColor: c.color,
                  })),
                ]}
              />
            </div>
            <div>
              <label className="text-xs text-[var(--text-secondary)]">{t.limitVnd}</label>
              <input
                type="text"
                inputMode="numeric"
                value={parsedBudgetLimit > 0 ? parsedBudgetLimit.toLocaleString('en-US') : ''}
                onChange={(e) => {
                  setBLimit(e.target.value.replace(/[^0-9]/g, '').slice(0, 15));
                  setFormError(null);
                }}
                placeholder="3,000,000"
                className="mt-1 w-full rounded-xl px-3 py-2 text-xs font-semibold tabular-nums surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {BUDGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setBLimit(String(preset));
                      setFormError(null);
                    }}
                    className="px-2 py-0.5 rounded-md text-[10px] font-semibold tabular-nums surface-subtle hover:border-emerald-500/40 cursor-pointer"
                  >
                    {preset / 1_000_000}M
                  </button>
                ))}
              </div>
            </div>
          </div>

          {bPeriod === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[var(--text-secondary)]">{t.startDate}</label>
                <AppDatePicker
                  title={t.startDate}
                  value={bStart}
                  onChange={setBStart}
                  className="mt-1 text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--text-secondary)]">{t.endDate}</label>
                <AppDatePicker
                  title={t.endDate}
                  value={bEnd}
                  onChange={setBEnd}
                  className="mt-1 text-xs"
                />
              </div>
            </div>
          )}

          {formError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-500 flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs text-[var(--text-secondary)]">{t.alertThresholds}:</label>
              <input
                type="text"
                value={bThresholds}
                onChange={(e) => setBThresholds(e.target.value)}
                className="w-36 rounded-xl px-3 py-1.5 text-xs tabular-nums surface-subtle"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 text-white hover:bg-emerald-600 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> {t.saveBudget}
            </button>
          </div>
        </form>
      )}

      {/* Anomaly Detection Settings */}
      {showAnomalySettings && (
        <div className="surface-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">{t.anomalySettingsTitle}</h2>
              <p className="text-xs text-[var(--text-tertiary)]">{t.anomalySettingsSub}</p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={state.anomalyConfig.enabled}
                onChange={(e) => updateAnomalyConfig({ enabled: e.target.checked })}
                className="accent-emerald-500"
              />
              {t.enabled}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-xs text-[var(--text-secondary)]">{t.singleTxAlert}</label>
              <input
                type="number"
                step={100000}
                value={state.anomalyConfig.singleTxThreshold}
                onChange={(e) =>
                  updateAnomalyConfig({ singleTxThreshold: Number(e.target.value) || 500_000 })
                }
                className="mt-1 w-full rounded-xl px-3 py-2 text-xs tabular-nums surface-subtle"
              />
            </div>
            <div>
              <label className="text-xs text-[var(--text-secondary)]">{t.dailySpikeMult}</label>
              <input
                type="number"
                step={0.5}
                min={1.2}
                max={10}
                value={state.anomalyConfig.dailySpikeMultiplier}
                onChange={(e) =>
                  updateAnomalyConfig({ dailySpikeMultiplier: Number(e.target.value) || 2.5 })
                }
                className="mt-1 w-full rounded-xl px-3 py-2 text-xs tabular-nums surface-subtle"
              />
            </div>
            <div>
              <label className="text-xs text-[var(--text-secondary)]">{t.quietStart}</label>
              <AppTimePicker
                title={t.quietStart}
                value={state.anomalyConfig.quietHoursStart}
                onChange={(val) => updateAnomalyConfig({ quietHoursStart: val })}
                className="mt-1 text-xs"
              />
            </div>
            <div>
              <label className="text-xs text-[var(--text-secondary)]">{t.quietEnd}</label>
              <AppTimePicker
                title={t.quietEnd}
                value={state.anomalyConfig.quietHoursEnd}
                onChange={(val) => updateAnomalyConfig({ quietHoursEnd: val })}
                className="mt-1 text-xs"
              />
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
              {t.excludedCategories}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {expenseCategories.map((cat) => {
                const excluded = state.anomalyConfig.excludedCategoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleExcludedCat(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                      excluded
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
                        : 'surface-subtle text-[var(--text-secondary)]'
                    }`}
                  >
                    {excluded ? `${t.excludedPrefix}: ${catLabel(cat)}` : catLabel(cat)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Active Anomaly Alerts */}
      <div className="surface-card rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <h2 className="text-sm font-semibold">
              {t.anomalyActiveTitle} ({anomalies.length} {t.activeCount})
            </h2>
            {quietNow && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-400">
                {t.quietHoursActive} ({state.anomalyConfig.quietHoursStart}–{state.anomalyConfig.quietHoursEnd})
              </span>
            )}
          </div>
          {state.dismissedAnomalyIds.length > 0 && (
            <button
              type="button"
              onClick={restoreDismissedAnomalies}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> {t.restoreIgnored} ({state.dismissedAnomalyIds.length})
            </button>
          )}
        </div>

        {anomalies.length === 0 ? (
          <div className="rounded-2xl surface-subtle p-4 text-xs text-[var(--text-secondary)]">
            {t.noAnomalies}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {anomalies.map((alert) => (
              <div
                key={alert.id}
                className="rounded-2xl border border-rose-500/25 bg-rose-500/5 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                      <span className="text-xs font-semibold text-rose-500">{alert.title}</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-500 tabular-nums">
                      {alert.comparisonRatio}×
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                    {alert.message}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                    <div className="rounded-xl bg-[var(--bg-surface)] px-2.5 py-1.5">
                      <span className="text-[var(--text-tertiary)] block">{t.observed}</span>
                      <strong>{formatMoney(alert.observedAmount)}</strong>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-surface)] px-2.5 py-1.5">
                      <span className="text-[var(--text-tertiary)] block">{t.baselineCap}</span>
                      <strong>{formatMoney(alert.baselineAmount)}</strong>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end pt-2 border-t border-rose-500/15">
                  <button
                    type="button"
                    onClick={() => dismissAnomaly(alert.id)}
                    className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {t.ignoreAlert}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Budgets List or Clean Empty State */}
      {budgetEvaluations.length === 0 ? (
        <div className="surface-card rounded-3xl p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center">
            <PieChartIcon className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h2 className="text-base font-semibold">{t.emptyBudgetTitle}</h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{t.emptyBudgetDesc}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddBudget(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {t.createFirstBudget.replace(/^\+\s*/, '')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgetEvaluations.map((ev) => {
            const pct = Math.min(100, ev.percentUsed);
            const color =
              ev.status === 'exceeded'
                ? 'bg-rose-500'
                : ev.status === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';

            return (
              <div key={ev.budget.id} className="surface-card rounded-3xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold">{ev.budget.name}</h3>
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md surface-subtle text-[var(--text-secondary)]">
                        {periodLabels[ev.budget.periodType]}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                          ev.status === 'exceeded'
                            ? 'bg-rose-500/15 text-rose-500'
                            : ev.status === 'warning'
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-emerald-500/15 text-emerald-500'
                        }`}
                      >
                        {ev.status === 'exceeded'
                          ? lang === 'vi'
                            ? 'Vượt mức'
                            : 'Exceeded'
                          : ev.status === 'warning'
                            ? lang === 'vi'
                              ? 'Sắp chạm ngưỡng'
                              : 'Near limit'
                            : lang === 'vi'
                              ? 'Ổn định'
                              : 'On track'}
                      </span>
                    </div>
                    <p
                      className={`text-xs mt-1 tabular-nums ${
                        ev.remaining < 0
                          ? 'text-rose-500 font-semibold'
                          : ev.status === 'warning'
                            ? 'text-amber-500 font-medium'
                            : 'text-[var(--text-tertiary)]'
                      }`}
                    >
                      {ev.remaining >= 0
                        ? `${formatMoney(ev.remaining)} ${t.remaining}`
                        : `${t.exceededBy} ${formatMoney(Math.abs(ev.remaining))}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditBudget(ev.budget)}
                      aria-label={lang === 'vi' ? 'Chỉnh sửa ngân sách' : 'Edit budget'}
                      className="p-1.5 rounded-lg text-[var(--text-tertiary)] hover:text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleBudgetAlerts(ev.budget.id)}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        ev.budget.alertsEnabled
                          ? 'text-emerald-500 hover:bg-emerald-500/10'
                          : 'text-[var(--text-tertiary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {ev.budget.alertsEnabled ? (
                        <Bell className="w-4 h-4" />
                      ) : (
                        <BellOff className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveDialog({
                          mode: 'confirm',
                          tone: 'danger',
                          title: lang === 'vi' ? 'Xóa ngân sách?' : 'Delete budget?',
                          description:
                            lang === 'vi'
                              ? `Xóa ngân sách "${ev.budget.name}"? Các giao dịch đã ghi nhận vẫn được giữ nguyên.`
                              : `Delete budget "${ev.budget.name}"? Your recorded transactions will not be affected.`,
                          confirmLabel: lang === 'vi' ? 'Xóa ngân sách' : 'Delete',
                          onConfirm: () => deleteBudget(ev.budget.id),
                        })
                      }
                      aria-label={lang === 'vi' ? 'Xóa ngân sách' : 'Delete budget'}
                      className="p-1.5 rounded-lg text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-1.5 tabular-nums">
                    <span className="text-lg font-bold">{formatMoney(ev.spent)}</span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {t.ofWord} {formatMoney(ev.budget.amountLimit)} (
                      {isBalanceHidden ? '***' : `${ev.percentUsed}%`})
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${color}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[var(--border-hairline)]">
                  <span className="text-[var(--text-secondary)] tabular-nums">
                    {t.estEndOfPeriod}: <strong>{formatMoney(ev.projectedEndOfPeriod)}</strong>
                  </span>
                  <div className="flex items-center gap-1">
                    {ev.budget.alertThresholds.map((th) => {
                      const hit = ev.triggeredThresholds.includes(th);
                      return (
                        <span
                          key={th}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                            hit
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'surface-subtle text-[var(--text-tertiary)]'
                          }`}
                        >
                          {th}%
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AppDialog dialog={activeDialog} onClose={() => setActiveDialog(null)} />
    </div>
  );
};
