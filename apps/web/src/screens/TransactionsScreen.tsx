import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Inbox,
  Layers,
  List,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  groupTransactionsForDisplay,
  isCountableExpense,
  isCountableIncome,
  normalizeText,
  ONE_TAP_QUICK_CATEGORY_IDS,
  toDayKey,
  toMonthKey,
  type Transaction,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { AppSelect } from '../components/AppSelect.tsx';
import { CategoryIcon } from '../components/CategoryIcon.tsx';
import { formatLocalizedDate } from '../i18n/translations.ts';

interface TransactionsScreenProps {
  onSelectTransaction: (tx: Transaction) => void;
  onOpenCsvImport: () => void;
  onOpenQuickAdd: () => void;
}

export const TransactionsScreen: React.FC<TransactionsScreenProps> = ({
  onSelectTransaction,
  onOpenCsvImport,
  onOpenQuickAdd,
}) => {
  const {
    state,
    t,
    lang,
    catLabel,
    pendingTransactions,
    confirmTransactionCategory,
    isBalanceHidden,
    formatMoney,
  } = useMoneyTracker();
  const [subTab, setSubTab] = useState<'all' | 'pending' | 'transfers'>('all');
  const [groupedMode, setGroupedMode] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [accountFilter, setAccountFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dateRange, setDateRange] = useState<'all' | 'today' | '7d' | 'this_month' | 'last_month'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'amount_desc' | 'amount_asc'>('newest');
  const [visibleLimit, setVisibleLimit] = useState(100);

  const allActive = useMemo(
    () => state.transactions.filter((tx) => !tx.deletedAt),
    [state.transactions]
  );

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of state.categories) {
      map.set(c.id, normalizeText(`${c.name} ${catLabel(c)}`));
    }
    return map;
  }, [state.categories, catLabel]);

  const filtered = useMemo(() => {
    const qNorm = normalizeText(search);
    const now = new Date();
    const todayKey = toDayKey(now.toISOString());
    const thisMonthKey = toMonthKey(now.toISOString());
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthKey = toMonthKey(lastMonthDate.toISOString());
    const sevenDaysAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;

    return allActive
      .filter((tx) => {
        if (subTab === 'pending') return tx.categoryStatus === 'pending';
        if (subTab === 'transfers') {
          return (
            tx.kind === 'internal_transfer' ||
            tx.kind === 'external_transfer' ||
            tx.kind === 'credit_card_payment' ||
            tx.kind === 'cash_withdrawal'
          );
        }
        return true;
      })
      .filter((tx) => (accountFilter === 'all' ? true : tx.accountId === accountFilter))
      .filter((tx) => (categoryFilter === 'all' ? true : tx.categoryId === categoryFilter))
      .filter((tx) => {
        if (dateRange === 'all') return true;
        if (dateRange === 'today') return toDayKey(tx.occurredAt) === todayKey;
        if (dateRange === '7d') return new Date(tx.occurredAt).getTime() >= sevenDaysAgoMs;
        if (dateRange === 'this_month') return toMonthKey(tx.occurredAt) === thisMonthKey;
        if (dateRange === 'last_month') return toMonthKey(tx.occurredAt) === lastMonthKey;
        return true;
      })
      .filter((tx) => {
        if (!qNorm) return true;
        const catText = tx.categoryId ? categoryNameMap.get(tx.categoryId) ?? '' : '';
        return (
          normalizeText(tx.merchant).includes(qNorm) ||
          normalizeText(tx.rawDescription).includes(qNorm) ||
          normalizeText(tx.note).includes(qNorm) ||
          catText.includes(qNorm) ||
          tx.tags.some((tag) => normalizeText(tag).includes(qNorm))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'oldest') {
          return new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
        }
        if (sortBy === 'amount_desc') {
          return b.amount - a.amount || new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
        }
        if (sortBy === 'amount_asc') {
          return a.amount - b.amount || new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
        }
        return new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
      });
  }, [allActive, subTab, accountFilter, categoryFilter, dateRange, sortBy, search, categoryNameMap]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    accountFilter !== 'all' ||
    categoryFilter !== 'all' ||
    dateRange !== 'all' ||
    subTab !== 'all';

  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (isCountableIncome(tx)) income += tx.amount;
      else if (isCountableExpense(tx)) expense += tx.amount;
    }
    return { income, expense, count: filtered.length };
  }, [filtered]);

  const resetFilters = () => {
    setSearch('');
    setAccountFilter('all');
    setCategoryFilter('all');
    setDateRange('all');
    setSubTab('all');
  };

  const displayItems = useMemo(() => {
    if (!groupedMode || sortBy !== 'newest') {
      return filtered.map((tx) => ({
        type: 'single' as const,
        id: tx.id,
        merchant: tx.merchant,
        occurredAt: tx.occurredAt,
        totalAmount: tx.amount,
        direction: tx.direction,
        transactions: [tx],
      }));
    }
    return groupTransactionsForDisplay(filtered);
  }, [filtered, groupedMode, sortBy]);

  const quickCategoryObjects = ONE_TAP_QUICK_CATEGORY_IDS.map((id) =>
    state.categories.find((c) => c.id === id)
  ).filter((c): c is NonNullable<typeof c> => Boolean(c));

  const renderSingleRow = (tx: Transaction, indented = false) => {
    const cat = state.categories.find((c) => c.id === tx.categoryId);
    const acc = state.accounts.find((a) => a.id === tx.accountId);
    return (
      <div
        key={tx.id}
        className={`py-3 px-3 rounded-2xl transition-colors hover:bg-[var(--bg-subtle)]/60 ${
          indented ? 'ml-6 border-l-2 border-[var(--border-hairline)] pl-4 rounded-l-none' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectTransaction(tx)}
            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
          >
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: cat?.color ?? '#64748B' }}
            >
              <CategoryIcon name={cat?.icon} className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold truncate">{tx.merchant}</span>
                {tx.categoryStatus === 'pending' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">
                    {t.pending}
                  </span>
                )}
                {tx.kind !== 'expense' && tx.kind !== 'income' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400">
                    {t.transfer}
                  </span>
                )}
                {tx.attachments.length > 0 && (
                  <Paperclip className="w-3 h-3 text-[var(--text-tertiary)]" />
                )}
              </div>
              <div className="text-xs text-[var(--text-tertiary)] truncate mt-0.5">
                {catLabel(cat)} • {acc?.name} • {formatLocalizedDate(tx.occurredAt, lang, true)}
                {tx.note ? ` • “${tx.note}”` : ''}
              </div>
            </div>
          </button>

          <div
            className={`text-sm font-bold tabular-nums shrink-0 ${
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
        </div>

        {tx.categoryStatus === 'pending' && (
          <div className="mt-2.5 ml-12 flex flex-wrap items-center gap-1.5">
            {tx.suggestion && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-tertiary)] mr-1">
                <Sparkles className="w-3 h-3 text-emerald-500" />
                {Math.round(tx.suggestion.confidence * 100)}%
              </span>
            )}
            {tx.categoryId && (
              <button
                type="button"
                onClick={() =>
                  confirmTransactionCategory({
                    transactionId: tx.id,
                    categoryId: tx.categoryId!,
                    subcategoryId: tx.subcategoryId,
                    kind: tx.suggestion?.suggestedKind,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
              >
                <Check className="w-3 h-3" /> {t.confirm} {catLabel(cat)}
              </button>
            )}
            {tx.direction === 'outflow' &&
              quickCategoryObjects
                .filter((c) => c.id !== tx.categoryId)
                .slice(0, 3)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      confirmTransactionCategory({
                        transactionId: tx.id,
                        categoryId: c.id,
                      })
                    }
                    className="px-2 py-1 rounded-lg surface-subtle text-[11px] font-medium hover:border-emerald-500/40 cursor-pointer"
                  >
                    {catLabel(c)}
                  </button>
                ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t.transactionsTitle}</h1>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onOpenCsvImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold surface-card hover:border-emerald-500/40 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" /> {t.importCsv}
          </button>
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-canvas)] cursor-pointer"
          >
            {t.addTransaction}
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="surface-card rounded-3xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl surface-subtle">
            <button
              type="button"
              onClick={() => setSubTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                subTab === 'all' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-secondary)]'
              }`}
            >
              {t.filterAll}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === 'pending' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-secondary)]'
              }`}
            >
              {t.filterPending}
              {pendingTransactions.length > 0 && (
                <span className="px-1.5 rounded-full bg-amber-500 text-white text-[10px] tabular-nums">
                  {pendingTransactions.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('transfers')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                subTab === 'transfers' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-secondary)]'
              }`}
            >
              {t.filterTransfers}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setGroupedMode((g) => !g)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
              groupedMode
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                : 'surface-subtle text-[var(--text-secondary)]'
            }`}
          >
            {groupedMode ? <Layers className="w-3.5 h-3.5" /> : <List className="w-3.5 h-3.5" />}
            {groupedMode ? t.smartGroupingOn : t.chronologicalList}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-8 py-2 rounded-xl text-xs surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t.clear}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="sm:col-span-3">
            <AppSelect
              title={t.accountLabel}
              value={accountFilter}
              onChange={setAccountFilter}
              className="text-xs"
              options={[
                { value: 'all', label: t.allAccounts },
                ...state.accounts.map((a) => ({
                  value: a.id,
                  label: a.name,
                  dotColor: a.color,
                })),
              ]}
            />
          </div>
          <div className="sm:col-span-3">
            <AppSelect
              title={t.categoryLabel}
              value={categoryFilter}
              onChange={setCategoryFilter}
              className="text-xs"
              options={[
                { value: 'all', label: t.allCategories },
                ...state.categories
                  .filter((c) => !c.parentId)
                  .map((c) => ({
                    value: c.id,
                    label: catLabel(c),
                    dotColor: c.color,
                  })),
              ]}
            />
          </div>
          <div className="sm:col-span-6 grid grid-cols-2 gap-2.5">
            <AppSelect
              title={lang === 'vi' ? 'Khoảng thời gian' : 'Date range'}
              value={dateRange}
              onChange={(val) =>
                setDateRange(val as 'all' | 'today' | '7d' | 'this_month' | 'last_month')
              }
              className="text-xs"
              options={[
                { value: 'all', label: lang === 'vi' ? 'Mọi thời điểm' : 'All dates' },
                { value: 'today', label: lang === 'vi' ? 'Hôm nay' : 'Today' },
                { value: '7d', label: lang === 'vi' ? '7 ngày qua' : 'Last 7 days' },
                { value: 'this_month', label: lang === 'vi' ? 'Tháng này' : 'This month' },
                { value: 'last_month', label: lang === 'vi' ? 'Tháng trước' : 'Last month' },
              ]}
            />
            <AppSelect
              title={lang === 'vi' ? 'Sắp xếp' : 'Sort by'}
              value={sortBy}
              onChange={(val) =>
                setSortBy(val as 'newest' | 'oldest' | 'amount_desc' | 'amount_asc')
              }
              className="text-xs"
              options={[
                { value: 'newest', label: lang === 'vi' ? 'Mới nhất' : 'Newest first' },
                { value: 'oldest', label: lang === 'vi' ? 'Cũ nhất' : 'Oldest first' },
                { value: 'amount_desc', label: lang === 'vi' ? 'Số tiền giảm dần' : 'Amount: High → Low' },
                { value: 'amount_asc', label: lang === 'vi' ? 'Số tiền tăng dần' : 'Amount: Low → High' },
              ]}
            />
          </div>
        </div>

        {/* Active Filter Summary Bar */}
        {allActive.length > 0 && (
          <div className="pt-2.5 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">
                {filteredTotals.count} {lang === 'vi' ? 'giao dịch' : 'txns'}
              </span>
              {filteredTotals.income > 0 && (
                <span className="text-emerald-500 font-semibold">
                  +{formatMoney(filteredTotals.income, { compact: true, maskStyle: 'short' })}
                </span>
              )}
              {filteredTotals.expense > 0 && (
                <span className="text-rose-500 font-semibold">
                  -{formatMoney(filteredTotals.expense, { compact: true, maskStyle: 'short' })}
                </span>
              )}
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-emerald-500 hover:underline font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                {lang === 'vi' ? 'Đặt lại bộ lọc' : 'Reset filters'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Ledger List or Clean Empty State */}
      <div className="surface-card rounded-3xl p-4">
        {allActive.length === 0 ? (
          <div className="py-14 px-4 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center">
              <Inbox className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h2 className="text-base font-semibold">{t.emptyTxTitle}</h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{t.emptyTxDesc}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {t.addFirstTransaction.replace(/^\+\s*/, '')}
              </button>
              <button
                type="button"
                onClick={onOpenCsvImport}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl surface-subtle text-xs font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" /> {t.importCsv}
              </button>
            </div>
          </div>
        ) : displayItems.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {subTab === 'pending' ? t.emptyPendingTitle : t.noMatchingTx}
            </p>
            {subTab === 'pending' && (
              <p className="text-xs text-[var(--text-tertiary)]">{t.emptyPendingDesc}</p>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {displayItems.slice(0, visibleLimit).map((item) => {
              if (item.type === 'single') {
                return renderSingleRow(item.transactions[0]);
              }

              const expanded = Boolean(expandedGroups[item.id]);
              const primaryCat = state.categories.find(
                (c) => c.id === item.transactions[0].categoryId
              );
              return (
                <div key={item.id} className="py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGroups((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                    }
                    className="w-full py-2.5 px-3 rounded-2xl hover:bg-[var(--bg-subtle)]/60 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 relative"
                        style={{ backgroundColor: primaryCat?.color ?? '#64748B' }}
                      >
                        <CategoryIcon name={primaryCat?.icon} className="w-4 h-4" />
                        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[var(--text-primary)] text-[var(--bg-canvas)] text-[10px] font-bold flex items-center justify-center">
                          {item.transactions.length}
                        </span>
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold truncate">{item.merchant}</span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
                            {item.transactions.length} {t.separateTxGrouped}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-tertiary)] mt-0.5 flex items-center gap-1">
                          {expanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          <span>{t.visualGroupHint}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-sm font-bold tabular-nums shrink-0">
                      {isBalanceHidden
                        ? formatMoney(item.totalAmount)
                        : `-${formatMoney(item.totalAmount)}`}
                    </div>
                  </button>

                  {expanded && (
                    <div className="mt-1 space-y-1">
                      {item.transactions.map((subTx) => renderSingleRow(subTx, true))}
                    </div>
                  )}
                </div>
              );
            })}
            {displayItems.length > visibleLimit && (
              <div className="pt-3 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((n) => n + 100)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold surface-subtle hover:border-emerald-500/40 cursor-pointer"
                >
                  {lang === 'vi'
                    ? `Xem thêm (${displayItems.length - visibleLimit} mục còn lại)`
                    : `Load more (${displayItems.length - visibleLimit} remaining)`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
