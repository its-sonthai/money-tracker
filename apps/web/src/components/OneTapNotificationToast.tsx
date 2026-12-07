import React, { useState } from 'react';
import { BellRing, Check, MessageSquarePlus, Sparkles, X } from 'lucide-react';
import { formatVND, ONE_TAP_QUICK_CATEGORY_IDS } from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';

export const OneTapNotificationToast: React.FC = () => {
  const { activeToast, dismissToast, state, t, catLabel, confirmTransactionCategory } =
    useMoneyTracker();
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [note, setNote] = useState('');

  if (!activeToast) return null;

  const { transaction, bankName, isSimulation } = activeToast;
  const suggestion = transaction.suggestion;
  const suggestedCategory = state.categories.find((c) => c.id === suggestion?.categoryId);

  const quickCategories =
    transaction.direction === 'inflow'
      ? state.categories.filter((c) =>
          ['inc_salary', 'inc_freelance', 'inc_refunds', 'inc_cashback', 'inc_other'].includes(c.id)
        )
      : ONE_TAP_QUICK_CATEGORY_IDS.map((id) => state.categories.find((c) => c.id === id)).filter(
          (c): c is NonNullable<typeof c> => Boolean(c)
        );

  const handleSelect = (categoryId: string) => {
    confirmTransactionCategory({
      transactionId: transaction.id,
      categoryId,
      note: note.trim() || undefined,
      rememberRule: false,
    });
    setNote('');
    setShowNoteInput(false);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-lg"
    >
      <div className="surface-card rounded-2xl shadow-2xl shadow-black/30 p-4 border border-emerald-500/30">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold tracking-wide uppercase text-[var(--text-secondary)]">
                  {bankName}
                </span>
                {isSimulation && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-500 border border-amber-500/25">
                    {t.simBadge}
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold mt-0.5 tabular-nums">
                {transaction.direction === 'outflow' ? t.toastSpent : t.toastReceived}
                <span className={transaction.direction === 'outflow' ? 'text-rose-500' : 'text-emerald-500'}>
                  {formatVND(transaction.amount)}
                </span>
                <span className="font-normal text-[var(--text-secondary)]">
                  {' '}
                  • {transaction.merchant}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            className="p-1.5 rounded-lg text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {suggestion && suggestedCategory && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="truncate text-[var(--text-secondary)]">
                {t.toastSuggested}:{' '}
                <strong className="text-[var(--text-primary)]">{catLabel(suggestedCategory)}</strong>{' '}
                ({Math.round(suggestion.confidence * 100)}%)
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleSelect(suggestedCategory.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-white font-medium hover:bg-emerald-600 shrink-0 cursor-pointer"
            >
              <Check className="w-3 h-3" /> {t.confirm}
            </button>
          </div>
        )}

        <div className="mt-3">
          <div className="text-[11px] font-medium text-[var(--text-tertiary)] mb-1.5">
            {t.toastPrompt}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelect(cat.id)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium surface-subtle hover:border-emerald-500/40 hover:text-emerald-500 cursor-pointer"
              >
                {catLabel(cat)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowNoteInput((s) => !s)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium surface-subtle hover:border-blue-500/40 hover:text-blue-500 cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" /> {t.toastAddNote}
            </button>
          </div>
        </div>

        {showNoteInput && (
          <div className="mt-2.5 flex gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.smartNotePlaceholder}
              autoFocus
              className="flex-1 text-xs rounded-xl px-3 py-2 surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            {suggestedCategory && (
              <button
                type="button"
                onClick={() => handleSelect(suggestedCategory.id)}
                className="px-3 py-2 rounded-xl bg-[var(--text-primary)] text-[var(--bg-canvas)] text-xs font-semibold cursor-pointer"
              >
                {t.confirm}
              </button>
            )}
          </div>
        )}

        <p className="mt-2.5 text-[11px] text-[var(--text-tertiary)]">{t.toastDismissHint}</p>
      </div>
    </div>
  );
};
