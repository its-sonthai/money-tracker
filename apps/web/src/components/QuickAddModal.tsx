import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import {
  formatVND,
  parseQuickNaturalInput,
  type TransactionKind,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { AppSelect } from './AppSelect.tsx';
import { AppDateTimePicker } from './AppDateTimePicker.tsx';
import { CategoryIcon } from './CategoryIcon.tsx';

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
}

type QuickTab = 'expense' | 'income' | 'transfer';

const QUICK_VND_CHIPS = [10_000, 25_000, 50_000, 100_000, 200_000, 500_000];
const MAX_SAFE_VND = 999_999_999_999_999;

export const QuickAddModal: React.FC<QuickAddModalProps> = ({ open, onClose }) => {
  const { state, t, catLabel, addManualTransaction, addInternalTransfer } = useMoneyTracker();
  const activeAccounts = state.accounts.filter((a) => !a.isArchived);

  const [tab, setTab] = useState<QuickTab>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [categoryId, setCategoryId] = useState('exp_food');
  const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(activeAccounts[1]?.id ?? activeAccounts[0]?.id ?? '');
  const [dateValue, setDateValue] = useState(() => toLocalDateTimeInput(new Date()));
  const [naturalText, setNaturalText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    submittingRef.current = false;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const parsedNatural = useMemo(() => {
    if (!naturalText.trim()) return null;
    return parseQuickNaturalInput(naturalText, activeAccounts, state.categories);
  }, [naturalText, activeAccounts, state.categories]);

  if (!open) return null;

  const numericAmount = Number.parseInt(amountInput.replace(/[^0-9]/g, ''), 10) || 0;
  const resolvedAccountId =
    activeAccounts.some((a) => a.id === accountId) ? accountId : activeAccounts[0]?.id ?? '';
  const resolvedToAccountId =
    activeAccounts.some((a) => a.id === toAccountId && a.id !== resolvedAccountId)
      ? toAccountId
      : activeAccounts.find((a) => a.id !== resolvedAccountId)?.id ?? '';

  const visibleCategories = state.categories.filter(
    (c) =>
      !c.parentId &&
      ((tab === 'expense' && c.appliesTo === 'expense') ||
        (tab === 'income' && c.appliesTo === 'income'))
  );

  const applyNaturalDraft = () => {
    if (!parsedNatural) return;
    if (parsedNatural.amount) setAmountInput(String(parsedNatural.amount));
    if (parsedNatural.direction === 'inflow') {
      setTab('income');
      setCategoryId(parsedNatural.categoryId ?? 'inc_other');
    } else if (parsedNatural.kind === 'external_transfer') {
      setTab('expense');
      setCategoryId('exp_transfers');
    } else {
      setTab('expense');
      if (parsedNatural.categoryId) setCategoryId(parsedNatural.categoryId);
    }
    if (parsedNatural.accountId) setAccountId(parsedNatural.accountId);
    setMerchant(parsedNatural.merchant);
    setNote(parsedNatural.note);
    const parsedDt = new Date(parsedNatural.occurredAt);
    setDateValue(Number.isNaN(parsedDt.getTime()) ? toLocalDateTimeInput(new Date()) : toLocalDateTimeInput(parsedDt));
  };

  const handleAddChip = (delta: number) => {
    const next = Math.min(MAX_SAFE_VND, numericAmount + delta);
    setAmountInput(String(next));
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    if (numericAmount <= 0 || numericAmount > MAX_SAFE_VND) {
      setError(t.enterValidAmount);
      return;
    }

    const parsedDate = new Date(dateValue);
    const occurredAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    if (tab === 'transfer') {
      if (activeAccounts.length < 2) {
        setError(t.needTwoAccountsError);
        return;
      }
      submittingRef.current = true;
      const res = addInternalTransfer({
        fromAccountId: resolvedAccountId,
        toAccountId: resolvedToAccountId,
        amount: numericAmount,
        occurredAt,
        note: note.trim(),
      });
      if (!res.ok) {
        submittingRef.current = false;
        setError(res.error ?? 'Transfer failed.');
        return;
      }
      resetAndClose();
      return;
    }

    const kind: TransactionKind =
      tab === 'income'
        ? categoryId === 'inc_refunds'
          ? 'refund'
          : 'income'
        : categoryId === 'exp_transfers'
          ? 'external_transfer'
          : 'expense';

    const catObj = state.categories.find((c) => c.id === categoryId);
    submittingRef.current = true;
    const res = addManualTransaction({
      accountId: resolvedAccountId || undefined,
      kind,
      direction: tab === 'income' ? 'inflow' : 'outflow',
      amount: numericAmount,
      occurredAt,
      merchant: merchant.trim() || note.trim() || catLabel(catObj),
      categoryId,
      note: note.trim(),
      source: 'manual',
    });
    if (!res.ok) {
      submittingRef.current = false;
      setError(res.duplicateReason ?? t.enterValidAmount);
      return;
    }

    resetAndClose();
  };

  const resetAndClose = () => {
    setAmountInput('');
    setMerchant('');
    setNote('');
    setNaturalText('');
    setError(null);
    onClose();
  };

  const tabLabels: Record<QuickTab, string> = {
    expense: t.tabExpense,
    income: t.tabIncome,
    transfer: t.tabTransfer,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={resetAndClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.quickAddTitle}
        onClick={(e) => e.stopPropagation()}
        className="surface-card w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92vh] overflow-y-auto safe-pb"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div>
            <h2 className="text-base font-semibold">{t.quickAddTitle}</h2>
            <p className="text-xs text-[var(--text-tertiary)]">{t.quickAddSub}</p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label={t.close}
            className="p-2 rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Type Switcher (Front-and-center for 1-tap mobile entry) */}
          <div className="grid grid-cols-3 p-1 rounded-xl surface-subtle">
            {(['expense', 'income', 'transfer'] as QuickTab[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setTab(item);
                  setError(null);
                  if (item === 'expense') setCategoryId('exp_food');
                  if (item === 'income') setCategoryId('inc_salary');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  tab === item
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tabLabels[item]}
              </button>
            ))}
          </div>

          {/* Primary Amount Entry */}
          <div className="text-center py-1">
            <label className="text-[11px] uppercase tracking-wider text-[var(--text-tertiary)] font-medium">
              {t.amountVnd}
            </label>
            <div className="mt-1 flex items-center justify-center gap-1">
              <input
                type="text"
                inputMode="numeric"
                value={numericAmount > 0 ? numericAmount.toLocaleString('en-US') : ''}
                onChange={(e) => {
                  setAmountInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 15));
                  setError(null);
                }}
                placeholder="0"
                autoFocus
                className={`w-full text-center text-4xl font-bold tabular-nums bg-transparent focus:outline-none ${
                  tab === 'income'
                    ? 'text-emerald-500'
                    : tab === 'transfer'
                      ? 'text-blue-500'
                      : 'text-[var(--text-primary)]'
                }`}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
              {QUICK_VND_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleAddChip(chip)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium tabular-nums surface-subtle hover:border-emerald-500/40 transition-colors cursor-pointer"
                >
                  +{chip >= 1_000_000 ? `${chip / 1_000_000}M` : `${chip / 1_000}k`}
                </button>
              ))}
              {numericAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setAmountInput('')}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-500 surface-subtle cursor-pointer"
                >
                  {t.clear}
                </button>
              )}
            </div>
          </div>

          {/* Compact Natural Language Quick Capture Helper */}
          <div className="rounded-2xl surface-subtle px-3 py-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <input
                type="text"
                value={naturalText}
                onChange={(e) => setNaturalText(e.target.value)}
                placeholder={t.nlpPlaceholder}
                aria-label={t.nlpLabel}
                className="flex-1 text-xs bg-transparent focus:outline-none placeholder:text-[var(--text-tertiary)]"
              />
              {parsedNatural && (
                <button
                  type="button"
                  onClick={applyNaturalDraft}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-xs font-medium hover:bg-emerald-600 shrink-0 cursor-pointer"
                >
                  {t.apply}
                </button>
              )}
            </div>
            {parsedNatural && (
              <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap gap-1.5 text-[11px]">
                {parsedNatural.amount && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 font-medium tabular-nums">
                    {formatVND(parsedNatural.amount)}
                  </span>
                )}
                {parsedNatural.categoryId && (
                  <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    {catLabel(state.categories.find((c) => c.id === parsedNatural.categoryId))}
                  </span>
                )}
                {parsedNatural.accountId && (
                  <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    {activeAccounts.find((a) => a.id === parsedNatural.accountId)?.name}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Accounts */}
          {tab === 'transfer' ? (
            <div className="space-y-3">
              {activeAccounts.length < 2 ? (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-500">
                  {t.needTwoAccountsError}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t.fromAccount}
                    </label>
                    <AppSelect
                      title={t.fromAccount}
                      value={resolvedAccountId}
                      onChange={setAccountId}
                      className="mt-1 py-2.5"
                      options={activeAccounts.map((acc) => ({
                        value: acc.id,
                        label: acc.name,
                        dotColor: acc.color,
                      }))}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t.toAccount}
                    </label>
                    <AppSelect
                      title={t.toAccount}
                      value={resolvedToAccountId}
                      onChange={setToAccountId}
                      className="mt-1 py-2.5"
                      options={activeAccounts.map((acc) => ({
                        value: acc.id,
                        label: acc.name,
                        dotColor: acc.color,
                      }))}
                    />
                  </div>
                </div>
              )}
              <div className="flex items-start gap-2 rounded-xl bg-blue-500/10 border border-blue-500/20 px-3 py-2.5 text-xs text-blue-400">
                <ArrowLeftRight className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t.transferRuleHint}</span>
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.accountLabel}
                </label>
                {activeAccounts.length === 0 ? (
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl surface-subtle px-3 py-2.5 text-xs text-[var(--text-secondary)]">
                    <Wallet className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{t.autoCashWalletHint}</span>
                  </div>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {activeAccounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setAccountId(acc.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer border ${
                          resolvedAccountId === acc.id
                            ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] border-transparent'
                            : 'surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {acc.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Category Grid */}
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.categoryLabel}
                </label>
                <div className="mt-1.5 grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                  {visibleCategories.map((cat) => {
                    const selected = categoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl text-center transition-all cursor-pointer border ${
                          selected
                            ? 'border-emerald-500 bg-emerald-500/10 text-[var(--text-primary)]'
                            : 'surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                          style={{ backgroundColor: cat.color }}
                        >
                          <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-[11px] font-medium leading-tight line-clamp-1">
                          {catLabel(cat)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Merchant, Note & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tab !== 'transfer' && (
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.merchantLabel}
                </label>
                <input
                  type="text"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder={t.merchantPlaceholder}
                  className="mt-1 w-full rounded-xl px-3 py-2 text-sm surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>
            )}
            <div className={tab === 'transfer' ? 'sm:col-span-2' : ''}>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.dateTimeLabel}
              </label>
              <AppDateTimePicker
                title={t.dateTimeLabel}
                value={dateValue}
                onChange={setDateValue}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t.smartNoteLabel}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.smartNotePlaceholder}
              className="mt-1 w-full rounded-xl px-3 py-2 text-sm surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-500 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-[var(--text-primary)] text-[var(--bg-canvas)] font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Check className="w-4 h-4" />
            {tab === 'transfer' ? t.saveTransfer : tab === 'income' ? t.saveIncome : t.saveExpense}
          </button>
        </form>
      </div>
    </div>
  );
};
