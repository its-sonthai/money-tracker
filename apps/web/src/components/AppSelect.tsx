import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';

export interface AppSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  dotColor?: string;
}

interface AppSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: AppSelectOption[];
  title?: string;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
}

export const AppSelect: React.FC<AppSelectProps> = ({
  value,
  onChange,
  options,
  title,
  placeholder,
  disabled = false,
  compact = false,
  className = '',
  ariaLabel,
}) => {
  const { t } = useMoneyTracker();
  const [open, setOpen] = useState(false);

  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel ?? title ?? placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        className={`surface-subtle inline-flex items-center justify-between gap-2 text-left text-[var(--text-primary)] transition active:scale-[0.99] focus:outline-none focus:border-emerald-500 disabled:opacity-50 ${
          compact
            ? 'rounded-lg px-2.5 py-1.5 text-xs font-medium'
            : 'w-full rounded-xl px-3 py-2 text-sm'
        } ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selected?.dotColor && (
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: selected.dotColor }}
            />
          )}
          <span className={`truncate ${selected ? '' : 'text-[var(--text-tertiary)]'}`}>
            {selected?.label ?? placeholder ?? t.pickerSelectOption}
          </span>
        </span>
        <ChevronDown
          className={`shrink-0 text-[var(--text-tertiary)] transition-transform ${
            compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
          } ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={title ?? t.pickerSelectOption}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
            >
              {/* Mobile drag indicator */}
              <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
                <div className="w-10 h-1 rounded-full bg-slate-400/35" />
              </div>

              {/* Header */}
              <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                  {title ?? t.pickerSelectOption}
                </h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full surface-subtle flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Options list */}
              <div
                role="listbox"
                className="overflow-y-auto p-2.5 pb-6 sm:pb-3 space-y-1"
              >
                {options.length === 0 ? (
                  <p className="text-xs text-[var(--text-tertiary)] text-center py-6">
                    {t.pickerNoOptions}
                  </p>
                ) : (
                  options.map((opt) => {
                    const isSelected = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelect(opt.value)}
                        className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition ${
                          isSelected
                            ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                            : 'border-transparent text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] active:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {opt.dotColor && (
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: opt.dotColor }}
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{opt.label}</p>
                            {opt.sublabel && (
                              <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                                {opt.sublabel}
                              </p>
                            )}
                          </div>
                        </div>
                        {isSelected && (
                          <span className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
