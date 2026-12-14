import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import {
  buildTransactionFingerprint,
  checkDuplicateTransaction,
  formatVND,
  parseBankStatementCsv,
  SAMPLE_VN_BANK_CSV,
  toDayKey,
  type Transaction,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { AppSelect } from './AppSelect.tsx';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({ open, onClose }) => {
  const { state, t, importCsvTransactions } = useMoneyTracker();
  const activeAccounts = state.accounts.filter((a) => !a.isArchived);

  const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? '');
  const [csvText, setCsvText] = useState('');
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const resolvedAccountId =
    activeAccounts.some((a) => a.id === accountId) ? accountId : activeAccounts[0]?.id ?? '';

  const preview = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseBankStatementCsv(csvText);
  }, [csvText]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const annotatedRows = useMemo(() => {
    if (!preview) return [];
    const targetAccId = resolvedAccountId || '__preview_auto_acc__';
    const workingPool: Transaction[] = [...state.transactions];
    return preview.rows.map((row) => {
      const candidate = {
        accountId: targetAccId,
        direction: row.direction,
        amount: row.amount,
        occurredAt: row.occurredAt,
        rawDescription: row.description,
        referenceId: row.referenceId,
      };
      const dup = checkDuplicateTransaction(candidate, workingPool);
      if (!dup.isDuplicate) {
        workingPool.push({
          id: `preview_${row.rowNumber}`,
          accountId: targetAccId,
          kind: row.kindHint ?? (row.direction === 'inflow' ? 'income' : 'expense'),
          direction: row.direction,
          amount: Math.round(row.amount),
          currency: 'VND',
          occurredAt: row.occurredAt,
          merchant: row.description,
          rawDescription: row.description,
          referenceId: row.referenceId,
          categoryStatus: 'pending',
          note: '',
          tags: [],
          attachments: [],
          source: 'csv_import',
          fingerprint: buildTransactionFingerprint(candidate),
          createdAt: row.occurredAt,
          updatedAt: row.occurredAt,
        });
      }
      return { ...row, dup };
    });
  }, [preview, resolvedAccountId, state.transactions]);

  if (!open) return null;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
        setResultMsg(null);
      }
    };
    reader.readAsText(file);
  };

  const handleImport = () => {
    if (!preview || preview.rows.length === 0) return;
    const res = importCsvTransactions({
      accountId: resolvedAccountId || undefined,
      rows: preview.rows,
    });
    setResultMsg(
      state.language === 'vi'
        ? `Đã nhập ${res.imported} giao dịch (bỏ qua ${res.skippedDuplicates} giao dịch trùng).`
        : `Imported ${res.imported} transaction(s) (${res.skippedDuplicates} duplicates skipped).`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.csvTitle}
        onClick={(e) => e.stopPropagation()}
        className="surface-card w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90vh] overflow-y-auto safe-pb"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-emerald-500" />
            <div>
              <h2 className="text-base font-semibold">{t.csvTitle}</h2>
              <p className="text-xs text-[var(--text-tertiary)]">{t.csvSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t.csvTargetAccount}
              </label>
              {activeAccounts.length === 0 ? (
                <div className="mt-1 rounded-xl px-3 py-2 text-xs surface-subtle text-[var(--text-secondary)]">
                  {t.autoAccount}
                </div>
              ) : (
                <AppSelect
                  title={t.csvTargetAccount}
                  value={resolvedAccountId}
                  onChange={setAccountId}
                  className="mt-1"
                  options={activeAccounts.map((acc) => ({
                    value: acc.id,
                    label: acc.name,
                    dotColor: acc.color,
                  }))}
                />
              )}
            </div>
            <div className="flex items-end gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold surface-subtle hover:border-emerald-500/40 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {t.csvChooseFile}
                <input type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => {
                  setCsvText(SAMPLE_VN_BANK_CSV);
                  setResultMsg(null);
                }}
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
              >
                {t.csvLoadSample}
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setResultMsg(null);
            }}
            placeholder="Date, Reference, Description, Debit, Credit..."
            className="w-full rounded-xl p-3 text-xs font-mono surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />

          {preview && preview.errors.length > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-600 dark:text-amber-400 space-y-1.5">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  {state.language === 'vi'
                    ? `Phát hiện ${preview.errors.length} dòng lỗi (sẽ được bỏ qua):`
                    : `${preview.errors.length} invalid row(s) detected (will be skipped):`}
                </span>
              </div>
              <ul className="space-y-0.5 pl-5 list-disc text-[11px] max-h-24 overflow-y-auto">
                {preview.errors.slice(0, 6).map((err, idx) => (
                  <li key={`${err.rowNumber}-${idx}`}>
                    {state.language === 'vi' ? `Dòng ${err.rowNumber}` : `Row ${err.rowNumber}`}: {err.message}
                  </li>
                ))}
                {preview.errors.length > 6 && (
                  <li>
                    {state.language === 'vi'
                      ? `...và ${preview.errors.length - 6} dòng lỗi khác.`
                      : `...and ${preview.errors.length - 6} more error(s).`}
                  </li>
                )}
              </ul>
            </div>
          )}

          {preview && annotatedRows.length > 0 && (
            <div className="rounded-xl border border-[var(--border-hairline)] overflow-hidden max-h-56 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-tertiary)]">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">{t.dateTimeLabel}</th>
                    <th className="text-left px-3 py-2 font-medium">{t.merchantLabel}</th>
                    <th className="text-right px-3 py-2 font-medium">{t.colAmount}</th>
                    <th className="text-right px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {annotatedRows.map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="px-3 py-2 tabular-nums text-[var(--text-secondary)]">
                        {toDayKey(row.occurredAt)}
                      </td>
                      <td className="px-3 py-2 max-w-[200px] truncate">{row.description}</td>
                      <td
                        className={`px-3 py-2 text-right font-semibold tabular-nums ${
                          row.direction === 'inflow' ? 'text-emerald-500' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {row.direction === 'inflow' ? '+' : '-'}
                        {formatVND(row.amount)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {row.dup.isDuplicate ? (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">
                            Dup
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
                            {t.newBadge}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {resultMsg && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 text-xs text-emerald-500 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{resultMsg}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold surface-subtle cursor-pointer"
            >
              {t.close}
            </button>
            <button
              type="button"
              disabled={!preview || preview.rows.length === 0}
              onClick={handleImport}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-canvas)] disabled:opacity-40 cursor-pointer"
            >
              {t.csvImportBtn} ({annotatedRows.filter((r) => !r.dup.isDuplicate).length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
