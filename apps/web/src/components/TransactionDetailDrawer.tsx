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
  type Transaction,
  type TransactionKind,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { AppSelect } from './AppSelect.tsx';
import { AppDateTimePicker } from './AppDateTimePicker.tsx';
import { AppDialog, type AppDialogConfig } from './AppDialog.tsx';
import { formatLocalizedDate } from '../i18n/translations.ts';
import { compressReceiptImage } from '../utils/fileExport.ts';

interface TransactionDetailDrawerProps {
  transaction: Transaction | null;
  onClose: () => void;
}

function toLocalDateTimeInput(isoOrDate: string): string {
  const dt = new Date(isoOrDate);
  const safe = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${safe.getFullYear()}-${pad(safe.getMonth() + 1)}-${pad(safe.getDate())}T${pad(safe.getHours())}:${pad(safe.getMinutes())}`;
}

export const TransactionDetailDrawer: React.FC<TransactionDetailDrawerProps> = ({
  transaction,
  onClose,
}) => {
  const {
    state,
    t,
    lang,
    catLabel,
    updateTransaction,
    attachReceipt,
    deleteTransaction,
    isBalanceHidden,
    formatMoney,
  } = useMoneyTracker();

  const [merchant, setMerchant] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [dateValue, setDateValue] = useState('');
  const [accountId, setAccountId] = useState('');
  const [kind, setKind] = useState<TransactionKind>('expense');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [note, setNote] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [linkedContact, setLinkedContact] = useState('');
  const [rememberRule, setRememberRule] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<AppDialogConfig | null>(null);

  useEffect(() => {
    if (!transaction) return;
    setMerchant(transaction.merchant);
    setAmountInput(String(Math.round(transaction.amount)));
    setDateValue(toLocalDateTimeInput(transaction.occurredAt));
    setAccountId(transaction.accountId);
    setKind(transaction.kind);
    setCategoryId(transaction.categoryId ?? '');
    setSubcategoryId(transaction.subcategoryId ?? '');
    setNote(transaction.note);
    setTagsInput(transaction.tags.join(', '));
    setLocationLabel(transaction.locationLabel ?? '');
    setLinkedContact(transaction.linkedContact ?? '');
    setRememberRule(false);
  }, [transaction]);

  useEffect(() => {
    if (!transaction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmDialog) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transaction, confirmDialog, onClose]);

  if (!transaction) return null;

  const liveTx = state.transactions.find((tx) => tx.id === transaction.id) ?? transaction;
  const activeAccounts = state.accounts.filter((a) => !a.isArchived || a.id === liveTx.accountId);
  const account = state.accounts.find((a) => a.id === liveTx.accountId);
  const parentCategories = state.categories.filter((c) => !c.parentId);
  const subCategories = state.categories.filter((c) => c.parentId === categoryId);
  const isLinkedTransfer = Boolean(liveTx.transferGroupId);
  const previewDirection =
    isLinkedTransfer
      ? liveTx.direction
      : kind === 'income' || kind === 'refund'
        ? 'inflow'
        : kind === 'internal_transfer'
          ? liveTx.direction
          : 'outflow';

  const parsedAmount = Number.parseInt(amountInput.replace(/[^0-9]/g, ''), 10) || 0;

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
    const safeAmount =
      parsedAmount > 0 && parsedAmount <= 999_999_999_999_999 ? parsedAmount : liveTx.amount;
    const parsedDt = new Date(dateValue);
    const safeOccurredAt = Number.isNaN(parsedDt.getTime())
      ? liveTx.occurredAt
      : parsedDt.toISOString();

    const tags = tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    updateTransaction(
      liveTx.id,
      {
        merchant: merchant.trim() || liveTx.merchant,
        amount: safeAmount,
        occurredAt: safeOccurredAt,
        accountId: isLinkedTransfer ? liveTx.accountId : accountId || liveTx.accountId,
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

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressedDataUrl = await compressReceiptImage(file, 1024, 0.72);
      attachReceipt(liveTx.id, {
        fileName: file.name,
        mimeType: 'image/jpeg',
        dataUrl: compressedDataUrl,
        sizeBytes: Math.round((compressedDataUrl.length * 3) / 4),
      });
    } catch {
      // Ignore unreadable image
    }
  };

  const requestDelete = () => {
    setConfirmDialog({
      mode: 'confirm',
      tone: 'danger',
      title: isLinkedTransfer
        ? lang === 'vi'
          ? 'Xóa cặp chuyển khoản?'
          : 'Delete transfer pair?'
        : lang === 'vi'
          ? 'Xóa giao dịch này?'
          : 'Delete this transaction?',
      description: isLinkedTransfer
        ? lang === 'vi'
          ? 'Cả 2 bút toán chuyển đi và nhận về sẽ bị xóa và số dư 2 ví sẽ được tính lại.'
          : 'Both linked transfer entries will be deleted and account balances recalculated.'
        : lang === 'vi'
          ? `Xóa "${liveTx.merchant}"? Số dư tài khoản và ngân sách sẽ tự động cập nhật lại.`
          : `Delete "${liveTx.merchant}"? Account balance and budgets will recalculate automatically.`,
      confirmLabel: isLinkedTransfer ? t.deletePair : t.deleteBtn,
      onConfirm: () => {
        deleteTransaction(liveTx.id);
        onClose();
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.txDetailTitle}
        onClick={(e) => e.stopPropagation()}
        className="surface-card w-full max-w-md h-full overflow-y-auto shadow-2xl flex flex-col safe-pb"
      >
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

        <form onSubmit={handleSave} className="p-5 space-y-4 flex-1">
          <div className="rounded-2xl surface-subtle p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-tertiary)] font-medium">
                {previewDirection === 'inflow' ? t.incoming : t.outgoing}
              </div>
              <div
                className={`text-2xl font-bold tabular-nums mt-0.5 ${
                  previewDirection === 'inflow' ? 'text-emerald-500' : 'text-[var(--text-primary)]'
                }`}
              >
                {isBalanceHidden
                  ? formatMoney(parsedAmount || liveTx.amount)
                  : `${previewDirection === 'inflow' ? '+' : '-'}${formatMoney(parsedAmount || liveTx.amount)}`}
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

          {/* Editable Amount & Date/Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.amountVnd}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={parsedAmount > 0 ? parsedAmount.toLocaleString('en-US') : ''}
                onChange={(e) => setAmountInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 15))}
                className="mt-1 w-full rounded-xl px-3 py-2 text-sm font-semibold tabular-nums surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
            <div>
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

          {/* Editable Account */}
          {activeAccounts.length > 0 && (
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.accountLabel}
              </label>
              <AppSelect
                title={t.accountLabel}
                value={accountId}
                onChange={setAccountId}
                disabled={isLinkedTransfer}
                className="mt-1"
                options={activeAccounts.map((a) => ({
                  value: a.id,
                  label: a.name,
                  dotColor: a.color,
                }))}
              />
              {isLinkedTransfer && (
                <p className="mt-1 text-[10px] text-[var(--text-tertiary)]">
                  {lang === 'vi'
                    ? 'Sửa số tiền/ngày sẽ tự đồng bộ cho cả 2 ví trong cặp chuyển khoản.'
                    : 'Amount & date edits automatically synchronize across both linked transfer legs.'}
                </p>
              )}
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
            <AppSelect
              title={t.accountingKind}
              value={kind}
              onChange={(val) => setKind(val as TransactionKind)}
              disabled={isLinkedTransfer}
              className="mt-1"
              options={kindOptions}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.categoryLabel}
              </label>
              <AppSelect
                title={t.categoryLabel}
                value={categoryId}
                onChange={(val) => {
                  setCategoryId(val);
                  setSubcategoryId('');
                }}
                className="mt-1"
                options={[
                  { value: '', label: catLabel(undefined) },
                  ...parentCategories.map((c) => ({
                    value: c.id,
                    label: catLabel(c),
                    dotColor: c.color,
                  })),
                ]}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.subcategory}
              </label>
              <AppSelect
                title={t.subcategory}
                value={subcategoryId}
                onChange={setSubcategoryId}
                disabled={subCategories.length === 0}
                className="mt-1"
                options={[
                  { value: '', label: t.none },
                  ...subCategories.map((sc) => ({
                    value: sc.id,
                    label: catLabel(sc),
                    dotColor: sc.color,
                  })),
                ]}
              />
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
                  onChange={(e) => void handleReceiptUpload(e)}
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
              onClick={requestDelete}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {isLinkedTransfer ? t.deletePair : t.deleteBtn}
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

      <AppDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
};
