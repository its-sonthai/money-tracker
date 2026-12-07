import React, { useEffect, useState } from 'react';
import {
  Check,
  MapPin,
  Paperclip,
  Sparkles,
  Tag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  formatVND,
  type Transaction,
  type TransactionKind,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { formatLocalizedDate } from '../i18n/translations.ts';

interface TransactionDetailDrawerProps {
  transaction: Transaction | null;
  onClose: () => void;
}

export const TransactionDetailDrawer: React.FC<TransactionDetailDrawerProps> = ({
  transaction,
  onClose,
}) => {
  const { state, t, lang, catLabel, updateTransaction, attachReceipt, deleteTransaction } =
    useMoneyTracker();

  const [merchant, setMerchant] = useState('');
  const [kind, setKind] = useState<TransactionKind>('expense');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [note, setNote] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [linkedContact, setLinkedContact] = useState('');
  const [rememberRule, setRememberRule] = useState(false);

  useEffect(() => {
    if (!transaction) return;
    setMerchant(transaction.merchant);
    setKind(transaction.kind);
    setCategoryId(transaction.categoryId ?? '');
    setSubcategoryId(transaction.subcategoryId ?? '');
    setNote(transaction.note);
    setTagsInput(transaction.tags.join(', '));
    setLocationLabel(transaction.locationLabel ?? '');
    setLinkedContact(transaction.linkedContact ?? '');
    setRememberRule(false);
  }, [transaction]);

  if (!transaction) return null;

  const liveTx = state.transactions.find((tx) => tx.id === transaction.id) ?? transaction;
  const account = state.accounts.find((a) => a.id === liveTx.accountId);
  const parentCategories = state.categories.filter((c) => !c.parentId);
  const subCategories = state.categories.filter((c) => c.parentId === categoryId);

  const kindOptions: { value: TransactionKind; label: string }[] =
    lang === 'vi'
      ? [
          { value: 'expense', label: 'Chi tiêu (tính vào ngân sách)' },
          { value: 'income', label: 'Thu nhập' },
          { value: 'internal_transfer', label: 'Chuyển khoản nội bộ (loại trừ thu/chi)' },
          { value: 'external_transfer', label: 'Chuyển khoản cho người khác' },
          { value: 'credit_card_payment', label: 'Thanh toán thẻ tín dụng' },
          { value: 'refund', label: 'Hoàn tiền / Hoàn ứng' },
          { value: 'cash_withdrawal', label: 'Rút tiền mặt ATM' },
        ]
      : [
          { value: 'expense', label: 'Expense (counts toward budgets)' },
          { value: 'income', label: 'Income' },
          { value: 'internal_transfer', label: 'Internal Transfer (excluded)' },
          { value: 'external_transfer', label: 'Transfer to Person' },
          { value: 'credit_card_payment', label: 'Credit Card Payment' },
          { value: 'refund', label: 'Refund / Reimbursement' },
          { value: 'cash_withdrawal', label: 'Cash Withdrawal' },
        ];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const tags = tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    updateTransaction(
      liveTx.id,
      {
        merchant: merchant.trim() || liveTx.merchant,
        kind,
        categoryId: categoryId || undefined,
        subcategoryId: subcategoryId || undefined,
        note: note.trim(),
        tags,
        locationLabel: locationLabel.trim() || undefined,
        linkedContact: linkedContact.trim() || undefined,
        categoryStatus: 'confirmed',
      },
      rememberRule
    );
    onClose();
  };

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        attachReceipt(liveTx.id, {
          fileName: file.name,
          mimeType: file.type || 'image/png',
          dataUrl: reader.result,
          sizeBytes: file.size,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDelete = () => {
    deleteTransaction(liveTx.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs">
      <div className="surface-card w-full max-w-md h-full overflow-y-auto shadow-2xl flex flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div>
            <h2 className="text-base font-semibold">{t.txDetailTitle}</h2>
            <p className="text-xs text-[var(--text-tertiary)]">
              {account?.name} • {formatLocalizedDate(liveTx.occurredAt, lang, true)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5 flex-1">
          <div className="rounded-2xl surface-subtle p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-tertiary)] font-medium">
                {liveTx.direction === 'inflow' ? t.incoming : t.outgoing}
              </div>
              <div
                className={`text-2xl font-bold tabular-nums mt-0.5 ${
                  liveTx.direction === 'inflow' ? 'text-emerald-500' : 'text-[var(--text-primary)]'
                }`}
              >
                {liveTx.direction === 'inflow' ? '+' : '-'}
                {formatVND(liveTx.amount)}
              </div>
            </div>
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
                liveTx.categoryStatus === 'pending'
                  ? 'bg-amber-500/15 text-amber-500'
                  : 'bg-emerald-500/15 text-emerald-500'
              }`}
            >
              {liveTx.categoryStatus === 'pending' ? t.needsReview : t.confirmed}
            </span>
          </div>

          {liveTx.suggestion && (
            <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-500">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {t.engineSuggestion} ({Math.round(liveTx.suggestion.confidence * 100)}%)
                </span>
              </div>
              <p className="text-[var(--text-secondary)]">{liveTx.suggestion.reason}</p>
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)]">{t.merchantLabel}</label>
            <input
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="mt-1 w-full rounded-xl px-3 py-2 text-sm surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            {liveTx.rawDescription && liveTx.rawDescription !== merchant && (
              <p className="mt-1 text-[11px] font-mono text-[var(--text-tertiary)] break-all">
                {t.rawDesc}: {liveTx.rawDescription}
              </p>
            )}
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t.accountingKind}
            </label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as TransactionKind)}
              className="mt-1 w-full rounded-xl px-3 py-2 text-sm surface-subtle focus:outline-none"
            >
              {kindOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.categoryLabel}
              </label>
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setSubcategoryId('');
                }}
                className="mt-1 w-full rounded-xl px-3 py-2 text-sm surface-subtle focus:outline-none"
              >
                <option value="">{catLabel(undefined)}</option>
                {parentCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {catLabel(c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.subcategory}
              </label>
              <select
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
                disabled={subCategories.length === 0}
                className="mt-1 w-full rounded-xl px-3 py-2 text-sm surface-subtle disabled:opacity-50 focus:outline-none"
              >
                <option value="">{t.none}</option>
                {subCategories.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {catLabel(sc)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl surface-subtle cursor-pointer">
            <input
              type="checkbox"
              checked={rememberRule}
              onChange={(e) => setRememberRule(e.target.checked)}
              className="mt-0.5 rounded accent-emerald-500"
            />
            <div className="text-xs">
              <div className="font-semibold">
                {t.rememberRuleTitle} “{merchant || liveTx.merchant}”
              </div>
              <div className="text-[var(--text-tertiary)]">{t.rememberRuleDesc}</div>
            </div>
          </label>

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t.smartNoteLabel}
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.smartNotePlaceholder}
              className="mt-1 w-full rounded-xl px-3 py-2 text-sm surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1">
                <Tag className="w-3 h-3" /> {t.tagsLabel}
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="mt-1 w-full rounded-xl px-3 py-2 text-xs surface-subtle focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1">
                <User className="w-3 h-3" /> {t.linkedContact}
              </label>
              <input
                type="text"
                value={linkedContact}
                onChange={(e) => setLinkedContact(e.target.value)}
                className="mt-1 w-full rounded-xl px-3 py-2 text-xs surface-subtle focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1">
              <MapPin className="w-3 h-3" /> {t.locationLabel}
            </label>
            <input
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              className="mt-1 w-full rounded-xl px-3 py-2 text-xs surface-subtle focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1">
                <Paperclip className="w-3 h-3" /> {t.receipts} ({liveTx.attachments.length})
              </label>
              <label className="text-xs font-semibold text-emerald-500 hover:underline cursor-pointer">
                {t.attachImage}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleReceiptUpload}
                  className="hidden"
                />
              </label>
            </div>
            {liveTx.attachments.length > 0 && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {liveTx.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                  >
                    <img
                      src={att.dataUrl}
                      alt={att.fileName}
                      className="w-full h-24 object-cover"
                    />
                    <div className="px-2 py-1 text-[10px] truncate text-[var(--text-secondary)]">
                      {att.fileName}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {liveTx.transferGroupId ? t.deletePair : t.deleteBtn}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> {t.saveChanges}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
