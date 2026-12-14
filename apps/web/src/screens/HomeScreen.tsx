import React from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Inbox,
  ListOrdered,
  PieChart as PieChartIcon,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  isCountableExpense,
  ONE_TAP_QUICK_CATEGORY_IDS,
  toDayKey,
  type Transaction,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { CategoryIcon } from '../components/CategoryIcon.tsx';
import { formatLocalizedDate, formatLocalizedMonth } from '../i18n/translations.ts';

interface HomeScreenProps {
  onNavigate: (tab: 'home' | 'transactions' | 'budgets' | 'reports' | 'settings') => void;
  onSelectTransaction: (tx: Transaction) => void;
  onOpenSimulator: () => void;
  onOpenQuickAdd: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigate,
  onSelectTransaction,
  onOpenQuickAdd,
}) => {
  const {
    state,
    t,
    lang,
    catLabel,
    netWorth,
    pendingTransactions,
    budgetEvaluations,
    anomalies,
    currentMonthReport,
    confirmTransactionCategory,
    isBalanceHidden,
    formatMoney,
    togglePrivacyBlur,
  } = useMoneyTracker();

  const activeTransactions = state.transactions.filter((tx) => !tx.deletedAt);

  const todayKey = toDayKey(new Date().toISOString());
  const spentToday = activeTransactions
    .filter((tx) => isCountableExpense(tx) && toDayKey(tx.occurredAt) === todayKey)
    .reduce((sum, tx) => sum + tx.amount, 0);

  const recentTransactions = [...activeTransactions]
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
    .slice(0, 6);

  const topCategories = currentMonthReport.expenseBreakdown.slice(0, 6).map((item) => {
    const cat = state.categories.find((c) => c.id === item.categoryId);
    return {
      ...item,
      localizedName: cat ? catLabel(cat) : item.categoryName,
    };
  });

  const quickCategoryObjects = ONE_TAP_QUICK_CATEGORY_IDS.map((id) =>
    state.categories.find((c) => c.id === id)
  ).filter((c): c is NonNullable<typeof c> => Boolean(c));

  const monthHeading = formatLocalizedMonth(currentMonthReport.monthKey, lang);

  return (
    <div className="space-y-5">
      {/* Minimal Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t.financialSnapshot}</h1>
          <p className="text-xs text-[var(--text-tertiary)] capitalize mt-0.5">{monthHeading}</p>
        </div>
        <button
          type="button"
          onClick={onOpenQuickAdd}
          className="hidden lg:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 text-white hover:bg-emerald-600 transition-colors cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4" /> {t.quickAdd}
        </button>
      </div>

      {/* HERO BANKING BALANCE CARD + CASHFLOW SUMMARY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Flagship Banking Card */}
        <div className="lg:col-span-7 hero-bank-card rounded-[28px] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-white/80">{t.totalNetWorth}</span>
                {netWorth.accounts.length > 0 && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/15 text-white/90 tabular-nums">
                    {netWorth.accounts.length} {t.accountsCount}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={togglePrivacyBlur}
                aria-label={t.privacyBlur}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                {isBalanceHidden ? (
                  <>
                    <EyeOff className="w-4 h-4" />
                    <span>***</span>
                  </>
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <div
              className={`text-3xl sm:text-4xl font-bold tabular-nums mt-2.5 text-white ${
                isBalanceHidden ? 'tracking-[0.14em]' : 'tracking-tight'
              }`}
            >
              {formatMoney(netWorth.totalNetWorth, { maskStyle: 'hero' })}
            </div>
          </div>

          {/* 4-Category Compact Asset Strip */}
          <div className="rounded-2xl bg-black/15 dark:bg-white/[0.04] backdrop-blur-xs px-3.5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 border border-white/10">
            <div>
              <div className="text-[10px] text-white/65">{t.banks}</div>
              <div className="text-xs sm:text-sm font-semibold tabular-nums text-white mt-0.5 truncate">
                {formatMoney(netWorth.liquidBankBalance, { compact: true, maskStyle: 'short' })}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-white/65">{t.cash}</div>
              <div className="text-xs sm:text-sm font-semibold tabular-nums text-white mt-0.5 truncate">
                {formatMoney(netWorth.cashBalance, { compact: true, maskStyle: 'short' })}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-white/65">{t.eWallets}</div>
              <div className="text-xs sm:text-sm font-semibold tabular-nums text-white mt-0.5 truncate">
                {formatMoney(netWorth.eWalletBalance, { compact: true, maskStyle: 'short' })}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-white/65">{t.creditCard}</div>
              <div
                className={`text-xs sm:text-sm font-semibold tabular-nums mt-0.5 truncate ${
                  !isBalanceHidden && netWorth.creditCardDebt > 0 ? 'text-rose-200' : 'text-white'
                }`}
              >
                {isBalanceHidden
                  ? '***'
                  : netWorth.creditCardDebt > 0
                    ? `-${formatMoney(netWorth.creditCardDebt, { compact: true })}`
                    : '0 ₫'}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Compact Income / Expense Cards + Quick Shortcuts */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3.5">
          <div className="grid grid-cols-2 gap-3 flex-1">
            {/* Monthly Spending */}
            <div className="surface-card rounded-3xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.monthExpensesVsNet}
                </span>
                <span className="w-7 h-7 rounded-xl bg-rose-500/12 text-rose-500 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-3">
                <div className="text-lg sm:text-xl font-bold tabular-nums text-[var(--text-primary)] truncate">
                  {formatMoney(currentMonthReport.totalExpenses, { compact: true })}
                </div>
                <p className="text-[11px] text-[var(--text-tertiary)] mt-1 tabular-nums truncate">
                  {t.spentToday}: {formatMoney(spentToday, { compact: true, maskStyle: 'short' })}
                </p>
              </div>
            </div>

            {/* Monthly Income */}
            <div className="surface-card rounded-3xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.earnedThisMonth}
                </span>
                <span className="w-7 h-7 rounded-xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-3">
                <div className="text-lg sm:text-xl font-bold tabular-nums text-emerald-500 truncate">
                  {formatMoney(currentMonthReport.totalIncome, { compact: true })}
                </div>
                <p className="text-[11px] text-[var(--text-tertiary)] mt-1 tabular-nums truncate">
                  {t.savingsRate}:{' '}
                  <strong
                    className={
                      !isBalanceHidden && currentMonthReport.savingsRate < 0
                        ? 'text-rose-500'
                        : 'text-[var(--text-primary)]'
                    }
                  >
                    {isBalanceHidden ? '***' : `${currentMonthReport.savingsRate}%`}
                  </strong>
                </p>
              </div>
            </div>
          </div>

          {/* 4-Icon Quick Shortcuts Row */}
          <div className="grid grid-cols-4 gap-2">
            {[
              {
                label: t.quickAdd,
                icon: Plus,
                tint: 'bg-emerald-500/12 text-emerald-500',
                onClick: onOpenQuickAdd,
              },
              {
                label: t.navTransactions,
                icon: ListOrdered,
                tint: 'bg-blue-500/12 text-blue-500',
                onClick: () => onNavigate('transactions'),
              },
              {
                label: t.navBudgets,
                icon: PieChartIcon,
                tint: 'bg-amber-500/12 text-amber-500',
                onClick: () => onNavigate('budgets'),
              },
              {
                label: t.navReports,
                icon: BarChart3,
                tint: 'bg-violet-500/12 text-violet-500',
                onClick: () => onNavigate('reports'),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className="surface-card rounded-2xl py-2.5 px-1.5 flex flex-col items-center justify-center gap-1.5 hover:border-emerald-500/35 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${item.tint}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-semibold text-[var(--text-secondary)] truncate max-w-full">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* PER-ACCOUNT WALLETS STRIP (Instant individual balance visibility on Dashboard) */}
      {netWorth.accounts.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
              {t.accountsSection} ({netWorth.accounts.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-medium text-emerald-500 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              {t.manage} <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-1 px-1">
            {netWorth.accounts.map(({ account, computedBalance }) => (
              <button
                key={account.id}
                type="button"
                onClick={() => onNavigate('transactions')}
                className="surface-card rounded-2xl px-3.5 py-3 min-w-[152px] sm:min-w-[172px] shrink-0 text-left hover:border-emerald-500/35 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: account.color || '#10B981' }}
                  />
                  <span className="text-xs font-semibold truncate">{account.name}</span>
                </div>
                <div
                  className={`text-sm font-bold tabular-nums mt-1.5 truncate ${
                    !isBalanceHidden && computedBalance < 0
                      ? 'text-rose-500'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {formatMoney(computedBalance, { compact: false, maskStyle: 'standard' })}
                </div>
              </button>
            ))}
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="rounded-2xl border border-dashed border-[var(--border-hairline)] hover:border-emerald-500/40 px-4 py-3 min-w-[120px] shrink-0 flex flex-col items-center justify-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-emerald-500 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addAccount}</span>
            </button>
          </div>
        </div>
      )}

      {/* CLEAN EMPTY STATE WHEN USER HAS ZERO TRANSACTIONS */}
      {activeTransactions.length === 0 ? (
        <div className="surface-card rounded-3xl p-7 sm:p-9 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
          <div className="max-w-xs mx-auto space-y-1">
            <h2 className="text-base font-bold tracking-tight">{t.emptyHomeTitle}</h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{t.emptyHomeDesc}</p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-emerald-500 text-white text-xs font-semibold hover:bg-emerald-600 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {t.addFirstTransaction.replace(/^\+\s*/, '')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-full sm:w-auto px-5 py-2.5 rounded-2xl surface-subtle text-xs font-semibold hover:border-emerald-500/40 transition-colors cursor-pointer"
            >
              {t.addFirstAccount}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* PENDING INBOX & ANOMALIES */}
          {(pendingTransactions.length > 0 || anomalies.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {pendingTransactions.length > 0 && (
                <div
                  className={`${
                    anomalies.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
                  } surface-card rounded-3xl p-5 border border-amber-500/25`}
                >
                  <div className="flex items-center justify-between mb-3.5">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                        <Inbox className="w-4 h-4" />
                      </span>
                      <h2 className="text-sm font-semibold">
                        {t.needsAttention} ({pendingTransactions.length})
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('transactions')}
                      className="text-xs font-medium text-emerald-500 hover:underline cursor-pointer"
                    >
                      {t.openInbox}
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {pendingTransactions.slice(0, 3).map((tx) => {
                      const suggestedCat = state.categories.find(
                        (c) => c.id === (tx.suggestion?.categoryId ?? tx.categoryId)
                      );
                      const acc = state.accounts.find((a) => a.id === tx.accountId);
                      return (
                        <div key={tx.id} className="rounded-2xl surface-subtle p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-sm font-semibold truncate block">{tx.merchant}</span>
                              <p className="text-[11px] text-[var(--text-tertiary)] truncate mt-0.5">
                                {acc?.name} • {formatLocalizedDate(tx.occurredAt, lang)}
                              </p>
                            </div>
                            <div className="text-sm font-bold tabular-nums shrink-0">
                              {isBalanceHidden
                                ? formatMoney(tx.amount)
                                : `${tx.direction === 'inflow' ? '+' : '-'}${formatMoney(tx.amount)}`}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {suggestedCat && (
                              <button
                                type="button"
                                onClick={() =>
                                  confirmTransactionCategory({
                                    transactionId: tx.id,
                                    categoryId: suggestedCat.id,
                                    subcategoryId: tx.suggestion?.subcategoryId,
                                    kind: tx.suggestion?.suggestedKind,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[11px] font-semibold hover:bg-emerald-600 cursor-pointer"
                              >
                                <Check className="w-3 h-3" /> {catLabel(suggestedCat)}
                              </button>
                            )}
                            {tx.direction === 'outflow' &&
                              quickCategoryObjects
                                .filter((c) => c.id !== suggestedCat?.id)
                                .slice(0, 3)
                                .map((cat) => (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() =>
                                      confirmTransactionCategory({
                                        transactionId: tx.id,
                                        categoryId: cat.id,
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] font-medium hover:border-emerald-500/40 cursor-pointer"
                                  >
                                    {catLabel(cat)}
                                  </button>
                                ))}
                            <button
                              type="button"
                              onClick={() => onSelectTransaction(tx)}
                              className="px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              {t.editNote}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {anomalies.length > 0 && (
                <div
                  className={`${
                    pendingTransactions.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'
                  } surface-card rounded-3xl p-5 border border-rose-500/25 flex flex-col justify-between`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
                          <AlertTriangle className="w-4 h-4" />
                        </span>
                        <h2 className="text-sm font-semibold">
                          {t.unusualSpending} ({anomalies.length})
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('budgets')}
                        className="text-xs font-medium text-rose-500 hover:underline cursor-pointer"
                      >
                        {t.configure}
                      </button>
                    </div>
                    <div className="space-y-2">
                      {anomalies.slice(0, 2).map((alert) => (
                        <div
                          key={alert.id}
                          className="rounded-2xl bg-rose-500/5 border border-rose-500/15 p-3"
                        >
                          <div className="text-xs font-semibold text-rose-500">{alert.title}</div>
                          <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                            {alert.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('budgets')}
                    className="mt-3 w-full py-2 rounded-xl surface-subtle text-xs font-semibold hover:border-rose-500/30 cursor-pointer"
                  >
                    {t.inspectAnomalies}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* RECENT TRANSACTIONS (Elevated above charts for quick banking access!) */}
          <div className="surface-card rounded-3xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold">{t.recentTransactions}</h2>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="text-xs font-medium text-emerald-500 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                {t.viewAll} <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {recentTransactions.map((tx) => {
                const cat = state.categories.find((c) => c.id === tx.categoryId);
                const acc = state.accounts.find((a) => a.id === tx.accountId);
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onSelectTransaction(tx)}
                    className="w-full py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/50 -mx-2 px-2 rounded-xl transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: cat?.color ?? '#64748B' }}
                      >
                        <CategoryIcon name={cat?.icon} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium truncate">{tx.merchant}</span>
                          {tx.categoryStatus === 'pending' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-tertiary)] truncate">
                          {catLabel(cat)}
                          {acc ? ` • ${acc.name}` : ''} • {formatLocalizedDate(tx.occurredAt, lang)}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`text-sm font-semibold tabular-nums shrink-0 ${
                        tx.kind === 'internal_transfer'
                          ? 'text-blue-400'
                          : tx.direction === 'inflow'
                            ? 'text-emerald-500'
                            : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {isBalanceHidden
                        ? formatMoney(tx.amount)
                        : `${tx.direction === 'inflow' ? '+' : '-'}${formatMoney(tx.amount)}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CHARTS ROW */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 surface-card rounded-3xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold">{t.incomeVsExpense}</h2>
                  <p className="text-[11px] text-[var(--text-tertiary)]">{t.last4Months}</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" /> {t.income}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-400" /> {t.expense}
                  </span>
                </div>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={currentMonthReport.monthlyComparisons}
                    margin={{ top: 8, right: 4, left: -12, bottom: 0 }}
                    barGap={6}
                  >
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--text-tertiary)', fontSize: 12 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        isBalanceHidden
                          ? '***'
                          : v >= 1_000_000
                            ? `${Math.round(v / 1_000_000)}M`
                            : `${Math.round(v / 1_000)}k`
                      }
                      tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                      formatter={(value: number) => formatMoney(value)}
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="income" name={t.income} fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="expense" name={t.expense} fill="#94A3B8" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 surface-card rounded-3xl p-5">
              <div className="mb-3">
                <h2 className="text-sm font-semibold">{t.whereMoneyGoes}</h2>
                <p className="text-[11px] text-[var(--text-tertiary)]">{t.spendingBreakdownMonth}</p>
              </div>
              {topCategories.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-[var(--text-tertiary)] text-center px-4">
                  {t.emptyChartHint}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={topCategories}
                          dataKey="amount"
                          nameKey="localizedName"
                          innerRadius={48}
                          outerRadius={72}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {topCategories.map((entry) => (
                            <Cell key={entry.categoryId} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: number) => formatMoney(val)}
                          contentStyle={{
                            backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border-hairline)',
                            borderRadius: '12px',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2">
                    {topCategories.slice(0, 5).map((item) => (
                      <div key={item.categoryId} className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate text-[var(--text-secondary)]">
                            {item.localizedName}
                          </span>
                        </div>
                        <span className="font-semibold tabular-nums shrink-0">
                          {isBalanceHidden ? '***' : `${item.percentage}%`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* BUDGET PROGRESS + INSIGHTS */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 surface-card rounded-3xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold">{t.budgetProgress}</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('budgets')}
                  className="text-xs font-medium text-emerald-500 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  {t.manage} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {budgetEvaluations.length === 0 ? (
                <div className="py-5 text-center space-y-2">
                  <p className="text-xs text-[var(--text-tertiary)]">{t.emptyBudgetTitle}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('budgets')}
                    className="text-xs font-semibold text-emerald-500 hover:underline cursor-pointer"
                  >
                    {t.createFirstBudget}
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {budgetEvaluations.slice(0, 4).map((ev) => {
                    const barWidth = Math.min(100, ev.percentUsed);
                    const barColor =
                      ev.status === 'exceeded'
                        ? 'bg-rose-500'
                        : ev.status === 'warning'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500';
                    return (
                      <div key={ev.budget.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-medium truncate">{ev.budget.name}</span>
                          <span className="tabular-nums text-[var(--text-secondary)] shrink-0">
                            <strong className="text-[var(--text-primary)]">
                              {formatMoney(ev.spent, { compact: true, maskStyle: 'short' })}
                            </strong>
                            {' / '}
                            {formatMoney(ev.budget.amountLimit, { compact: true, maskStyle: 'short' })}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {currentMonthReport.insights.length > 0 && (
              <div className="lg:col-span-6 surface-card rounded-3xl p-5">
                <div className="flex items-center gap-2 mb-3.5">
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                  <h2 className="text-sm font-semibold">{t.calculatedInsights}</h2>
                </div>
                <div className="space-y-2.5">
                  {currentMonthReport.insights.slice(0, 3).map((ins) => (
                    <div key={ins.id} className="rounded-2xl surface-subtle p-3 flex items-start gap-3">
                      <span
                        className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          ins.tone === 'positive'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : ins.tone === 'attention'
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-blue-500/15 text-blue-500'
                        }`}
                      >
                        {ins.tone === 'positive' ? (
                          <TrendingDown className="w-3.5 h-3.5" />
                        ) : (
                          <TrendingUp className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{ins.title}</div>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{ins.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
