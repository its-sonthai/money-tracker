import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';

export interface AppDialogConfig {
  mode: 'confirm' | 'prompt';
  title: string;
  description: string;
  tone?: 'default' | 'danger';
  confirmLabel?: string;
  cancelLabel?: string;
  inputPlaceholder?: string;
  inputType?: 'text' | 'password';
  minLength?: number;
  onConfirm: (value?: string) => void | Promise<void>;
}

interface AppDialogProps {
  dialog: AppDialogConfig | null;
  onClose: () => void;
}

export const AppDialog: React.FC<AppDialogProps> = ({ dialog, onClose }) => {
  const { t, lang } = useMoneyTracker();
  const [inputValue, setInputValue] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (dialog) {
      setInputValue('');
      setShowSecret(false);
      setValidationError(null);
      setSubmitting(false);
    }
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, submitting, onClose]);

  if (!dialog || typeof document === 'undefined') return null;

  const isDanger = dialog.tone === 'danger';
  const isPrompt = dialog.mode === 'prompt';
  const minLen = dialog.minLength ?? 1;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPrompt) {
      if (inputValue.trim().length < minLen) {
        setValidationError(
          lang === 'vi'
            ? `Vui lòng nhập ít nhất ${minLen} ký tự.`
            : `Please enter at least ${minLen} characters.`
        );
        return;
      }
    }
    setSubmitting(true);
    try {
      await dialog.onConfirm(isPrompt ? inputValue : undefined);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={dialog.title}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden"
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-400/35" />
        </div>

        <form onSubmit={(e) => void handleConfirm(e)} className="p-5 pb-7 sm:pb-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  isDanger
                    ? 'bg-rose-500/15 text-rose-500'
                    : 'bg-emerald-500/15 text-emerald-500'
                }`}
              >
                {isPrompt ? (
                  <KeyRound className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold leading-snug">{dialog.title}</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  {dialog.description}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label={t.close}
              className="w-8 h-8 rounded-full surface-subtle flex items-center justify-center text-[var(--text-secondary)] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isPrompt && (
            <div className="space-y-1.5">
              <div className="relative">
                <input
                  type={dialog.inputType === 'password' && !showSecret ? 'password' : 'text'}
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder={dialog.inputPlaceholder}
                  autoFocus
                  className="w-full rounded-xl pl-3.5 pr-10 py-2.5 text-sm surface-subtle text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                {dialog.inputType === 'password' && (
                  <button
                    type="button"
                    onClick={() => setShowSecret((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                )}
              </div>
              {validationError && <p className="text-[11px] text-rose-500">{validationError}</p>}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="py-2.5 px-4 rounded-2xl surface-subtle text-xs font-semibold text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
            >
              {dialog.cancelLabel ?? t.pickerCancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`py-2.5 px-4 rounded-2xl text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 ${
                isDanger
                  ? 'bg-rose-500 hover:bg-rose-600'
                  : 'bg-emerald-500 hover:bg-emerald-600'
              }`}
            >
              {dialog.confirmLabel ?? t.confirm}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
