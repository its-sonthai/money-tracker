import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseLocalDateParts(dateStr: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (match) {
    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10);
    const day = Number.parseInt(match[3], 10);
    if (year >= 1970 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

function parseTimeParts(timeStr: string): { hour: number; minute: number } {
  const match = /(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (match) {
    const hour = Math.min(23, Math.max(0, Number.parseInt(match[1], 10)));
    const minute = Math.min(59, Math.max(0, Number.parseInt(match[2], 10)));
    return { hour, minute };
  }
  const now = new Date();
  return { hour: now.getHours(), minute: now.getMinutes() };
}

function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function formatDisplayDate(year: number, month: number, day: number, lang: 'vi' | 'en'): string {
  const d = new Date(year, month - 1, day);
  if (lang === 'vi') {
    return `${pad2(day)}/${pad2(month)}/${year}`;
  }
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getMonthHeading(year: number, month: number, lang: 'vi' | 'en'): string {
  const d = new Date(year, month - 1, 1);
  if (lang === 'vi') {
    return `Tháng ${month}, ${year}`;
  }
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function buildCalendarDays(year: number, month: number): (number | null)[] {
  // Monday-first grid (0 = Mon ... 6 = Sun)
  const firstDayJs = new Date(year, month - 1, 1).getDay();
  const leadingBlanks = (firstDayJs + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < leadingBlanks; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  return cells;
}

const WEEKDAYS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAYS_EN = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

interface SharedPickerProps {
  value: string;
  onChange: (value: string) => void;
  title?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Custom high-contrast Date Picker Bottom Sheet (YYYY-MM-DD)
 */
export const AppDatePicker: React.FC<SharedPickerProps> = ({
  value,
  onChange,
  title,
  disabled = false,
  className = '',
}) => {
  const { t, lang } = useMoneyTracker();
  const [open, setOpen] = useState(false);

  const selected = useMemo(() => parseLocalDateParts(value), [value]);
  const [viewYear, setViewYear] = useState(selected.year);
  const [viewMonth, setViewMonth] = useState(selected.month);

  useEffect(() => {
    if (open) {
      setViewYear(selected.year);
      setViewMonth(selected.month);
    }
  }, [open, selected.year, selected.month]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const now = new Date();
  const todayY = now.getFullYear();
  const todayM = now.getMonth() + 1;
  const todayD = now.getDate();

  const cells = useMemo(() => buildCalendarDays(viewYear, viewMonth), [viewYear, viewMonth]);
  const weekdays = lang === 'vi' ? WEEKDAYS_VI : WEEKDAYS_EN;

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const pickRelativeDay = (offsetDays: number) => {
    const dt = new Date();
    dt.setDate(dt.getDate() + offsetDays);
    onChange(formatYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()));
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        className={`surface-subtle w-full rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] inline-flex items-center justify-between gap-2 transition active:scale-[0.99] focus:outline-none focus:border-emerald-500 disabled:opacity-50 ${className}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          <Calendar className="w-4 h-4 shrink-0 text-emerald-500" />
          <span className="tabular-nums truncate">
            {formatDisplayDate(selected.year, selected.month, selected.day, lang)}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 shrink-0 text-[var(--text-tertiary)]" />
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
              aria-label={title ?? t.pickerPickDate}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden"
            >
              <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
                <div className="w-10 h-1 rounded-full bg-slate-400/35" />
              </div>

              {/* Header */}
              <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
                <h3 className="text-sm font-semibold">{title ?? t.pickerPickDate}</h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full surface-subtle flex items-center justify-center text-[var(--text-secondary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 pb-6 sm:pb-4 space-y-3.5">
                {/* Quick chips */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => pickRelativeDay(0)}
                    className="flex-1 py-2 rounded-xl surface-subtle text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40 transition"
                  >
                    {t.pickerToday}
                  </button>
                  <button
                    type="button"
                    onClick={() => pickRelativeDay(-1)}
                    className="flex-1 py-2 rounded-xl surface-subtle text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40 transition"
                  >
                    {t.pickerYesterday}
                  </button>
                </div>

                {/* Month switcher */}
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={prevMonth}
                    className="w-9 h-9 rounded-xl surface-subtle flex items-center justify-center text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-semibold">
                    {getMonthHeading(viewYear, viewMonth, lang)}
                  </span>
                  <button
                    type="button"
                    onClick={nextMonth}
                    className="w-9 h-9 rounded-xl surface-subtle flex items-center justify-center text-[var(--text-primary)]"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Weekday headers */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {weekdays.map((wd) => (
                    <span
                      key={wd}
                      className="text-[11px] font-semibold text-[var(--text-tertiary)] py-1"
                    >
                      {wd}
                    </span>
                  ))}
                </div>

                {/* Day grid */}
                <div className="grid grid-cols-7 gap-1">
                  {cells.map((dayNum, idx) => {
                    if (dayNum === null) {
                      return <div key={`blank-${idx}`} className="h-9" />;
                    }
                    const isSelected =
                      viewYear === selected.year &&
                      viewMonth === selected.month &&
                      dayNum === selected.day;
                    const isToday =
                      viewYear === todayY && viewMonth === todayM && dayNum === todayD;
                    return (
                      <button
                        key={dayNum}
                        type="button"
                        onClick={() => {
                          onChange(formatYmd(viewYear, viewMonth, dayNum));
                          setOpen(false);
                        }}
                        className={`h-9 rounded-xl text-sm font-medium tabular-nums transition ${
                          isSelected
                            ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm'
                            : isToday
                              ? 'border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 font-semibold hover:bg-emerald-500/10'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

/**
 * Custom high-contrast Date & Time Picker Bottom Sheet (YYYY-MM-DDTHH:mm)
 */
export const AppDateTimePicker: React.FC<SharedPickerProps> = ({
  value,
  onChange,
  title,
  disabled = false,
  className = '',
}) => {
  const { t, lang } = useMoneyTracker();
  const [open, setOpen] = useState(false);

  const initialDate = useMemo(() => parseLocalDateParts(value), [value]);
  const initialTime = useMemo(
    () => parseTimeParts(value.includes('T') ? value.split('T')[1] : ''),
    [value]
  );

  const [draftYear, setDraftYear] = useState(initialDate.year);
  const [draftMonth, setDraftMonth] = useState(initialDate.month);
  const [draftDay, setDraftDay] = useState(initialDate.day);
  const [draftHour, setDraftHour] = useState(initialTime.hour);
  const [draftMinute, setDraftMinute] = useState(initialTime.minute);
  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonth, setViewMonth] = useState(initialDate.month);

  useEffect(() => {
    if (open) {
      setDraftYear(initialDate.year);
      setDraftMonth(initialDate.month);
      setDraftDay(initialDate.day);
      setDraftHour(initialTime.hour);
      setDraftMinute(initialTime.minute);
      setViewYear(initialDate.year);
      setViewMonth(initialDate.month);
    }
  }, [open, initialDate, initialTime]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const now = new Date();
  const todayY = now.getFullYear();
  const todayM = now.getMonth() + 1;
  const todayD = now.getDate();

  const cells = useMemo(() => buildCalendarDays(viewYear, viewMonth), [viewYear, viewMonth]);
  const weekdays = lang === 'vi' ? WEEKDAYS_VI : WEEKDAYS_EN;

  const commit = (y = draftYear, m = draftMonth, d = draftDay, h = draftHour, min = draftMinute) => {
    onChange(`${formatYmd(y, m, d)}T${pad2(h)}:${pad2(min)}`);
    setOpen(false);
  };

  const applyNow = () => {
    const dt = new Date();
    setDraftYear(dt.getFullYear());
    setDraftMonth(dt.getMonth() + 1);
    setDraftDay(dt.getDate());
    setDraftHour(dt.getHours());
    setDraftMinute(dt.getMinutes());
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth() + 1);
  };

  const applyRelativeDay = (offset: number) => {
    const dt = new Date();
    dt.setDate(dt.getDate() + offset);
    setDraftYear(dt.getFullYear());
    setDraftMonth(dt.getMonth() + 1);
    setDraftDay(dt.getDate());
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth() + 1);
  };

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        className={`surface-subtle w-full rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] inline-flex items-center justify-between gap-2 transition active:scale-[0.99] focus:outline-none focus:border-emerald-500 disabled:opacity-50 ${className}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          <Calendar className="w-4 h-4 shrink-0 text-emerald-500" />
          <span className="tabular-nums truncate">
            {formatDisplayDate(initialDate.year, initialDate.month, initialDate.day, lang)} •{' '}
            {pad2(initialTime.hour)}:{pad2(initialTime.minute)}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 shrink-0 text-[var(--text-tertiary)]" />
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
              aria-label={title ?? t.pickerPickDateTime}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-400/35" />
              </div>

              {/* Header */}
              <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
                <h3 className="text-sm font-semibold">{title ?? t.pickerPickDateTime}</h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full surface-subtle flex items-center justify-center text-[var(--text-secondary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto p-4 pb-6 sm:pb-4 space-y-3.5">
                {/* Quick shortcuts */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={applyNow}
                    className="py-2 rounded-xl surface-subtle text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40 transition"
                  >
                    {t.pickerNow}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRelativeDay(0)}
                    className="py-2 rounded-xl surface-subtle text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40 transition"
                  >
                    {t.pickerToday}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRelativeDay(-1)}
                    className="py-2 rounded-xl surface-subtle text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40 transition"
                  >
                    {t.pickerYesterday}
                  </button>
                </div>

                {/* Month switcher */}
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={prevMonth}
                    className="w-8 h-8 rounded-xl surface-subtle flex items-center justify-center text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-semibold">
                    {getMonthHeading(viewYear, viewMonth, lang)}
                  </span>
                  <button
                    type="button"
                    onClick={nextMonth}
                    className="w-8 h-8 rounded-xl surface-subtle flex items-center justify-center text-[var(--text-primary)]"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Weekday headers */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {weekdays.map((wd) => (
                    <span
                      key={wd}
                      className="text-[11px] font-semibold text-[var(--text-tertiary)] py-0.5"
                    >
                      {wd}
                    </span>
                  ))}
                </div>

                {/* Day grid */}
                <div className="grid grid-cols-7 gap-1">
                  {cells.map((dayNum, idx) => {
                    if (dayNum === null) {
                      return <div key={`blank-${idx}`} className="h-8" />;
                    }
                    const isSelected =
                      viewYear === draftYear &&
                      viewMonth === draftMonth &&
                      dayNum === draftDay;
                    const isToday =
                      viewYear === todayY && viewMonth === todayM && dayNum === todayD;
                    return (
                      <button
                        key={dayNum}
                        type="button"
                        onClick={() => {
                          setDraftYear(viewYear);
                          setDraftMonth(viewMonth);
                          setDraftDay(dayNum);
                        }}
                        className={`h-8 rounded-xl text-xs font-medium tabular-nums transition ${
                          isSelected
                            ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm'
                            : isToday
                              ? 'border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>

                {/* Time selector */}
                <div className="rounded-2xl surface-subtle p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-500" />
                      {t.pickerPickTime}
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatDisplayDate(draftYear, draftMonth, draftDay, lang)} •{' '}
                      {pad2(draftHour)}:{pad2(draftMinute)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {/* Hour stepper */}
                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-2 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setDraftHour((h) => (h + 23) % 24)}
                        aria-label="-1h"
                        className="w-8 h-8 rounded-lg surface-subtle flex items-center justify-center text-[var(--text-primary)]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <div className="text-center">
                        <p className="text-base font-bold tabular-nums leading-tight">
                          {pad2(draftHour)}
                        </p>
                        <p className="text-[10px] text-[var(--text-tertiary)]">{t.pickerHour}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftHour((h) => (h + 1) % 24)}
                        aria-label="+1h"
                        className="w-8 h-8 rounded-lg surface-subtle flex items-center justify-center text-[var(--text-primary)]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Minute stepper */}
                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-2 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setDraftMinute((m) => (m + 55) % 60)}
                        aria-label="-5m"
                        className="w-8 h-8 rounded-lg surface-subtle flex items-center justify-center text-[var(--text-primary)]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <div className="text-center">
                        <p className="text-base font-bold tabular-nums leading-tight">
                          {pad2(draftMinute)}
                        </p>
                        <p className="text-[10px] text-[var(--text-tertiary)]">{t.pickerMinute}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftMinute((m) => (m + 5) % 60)}
                        aria-label="+5m"
                        className="w-8 h-8 rounded-lg surface-subtle flex items-center justify-center text-[var(--text-primary)]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Confirm button */}
                <button
                  type="button"
                  onClick={() => commit()}
                  className="w-full py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
                >
                  {t.pickerDone}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

/**
 * Custom high-contrast Time Picker Bottom Sheet (HH:mm)
 */
export const AppTimePicker: React.FC<SharedPickerProps> = ({
  value,
  onChange,
  title,
  disabled = false,
  className = '',
}) => {
  const { t } = useMoneyTracker();
  const [open, setOpen] = useState(false);

  const initial = useMemo(() => parseTimeParts(value), [value]);
  const [draftHour, setDraftHour] = useState(initial.hour);
  const [draftMinute, setDraftMinute] = useState(initial.minute);

  useEffect(() => {
    if (open) {
      setDraftHour(initial.hour);
      setDraftMinute(initial.minute);
    }
  }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const quickPresets = ['06:00', '07:00', '08:00', '21:00', '22:00', '23:00', '00:00'];

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        className={`surface-subtle w-full rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] inline-flex items-center justify-between gap-2 transition active:scale-[0.99] focus:outline-none focus:border-emerald-500 disabled:opacity-50 ${className}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          <Clock className="w-4 h-4 shrink-0 text-emerald-500" />
          <span className="tabular-nums font-medium">
            {pad2(initial.hour)}:{pad2(initial.minute)}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 shrink-0 text-[var(--text-tertiary)]" />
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
              aria-label={title ?? t.pickerPickTime}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden"
            >
              <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
                <div className="w-10 h-1 rounded-full bg-slate-400/35" />
              </div>

              <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
                <h3 className="text-sm font-semibold">{title ?? t.pickerPickTime}</h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full surface-subtle flex items-center justify-center text-[var(--text-secondary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 pb-6 sm:pb-4 space-y-4">
                {/* Large crisp readout */}
                <div className="text-center py-2">
                  <span className="text-4xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                    {pad2(draftHour)}:{pad2(draftMinute)}
                  </span>
                </div>

                {/* Hour & Minute steppers */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl surface-subtle p-2.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setDraftHour((h) => (h + 23) % 24)}
                      className="w-9 h-9 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)]"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                      <p className="text-lg font-bold tabular-nums">{pad2(draftHour)}</p>
                      <p className="text-[11px] text-[var(--text-tertiary)]">{t.pickerHour}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftHour((h) => (h + 1) % 24)}
                      className="w-9 h-9 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="rounded-2xl surface-subtle p-2.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setDraftMinute((m) => (m + 55) % 60)}
                      className="w-9 h-9 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)]"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                      <p className="text-lg font-bold tabular-nums">{pad2(draftMinute)}</p>
                      <p className="text-[11px] text-[var(--text-tertiary)]">{t.pickerMinute}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftMinute((m) => (m + 5) % 60)}
                      className="w-9 h-9 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Quick presets */}
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {quickPresets.map((preset) => {
                    const active = `${pad2(draftHour)}:${pad2(draftMinute)}` === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          const p = parseTimeParts(preset);
                          setDraftHour(p.hour);
                          setDraftMinute(p.minute);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium tabular-nums border transition ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                            : 'surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onChange(`${pad2(draftHour)}:${pad2(draftMinute)}`);
                    setOpen(false);
                  }}
                  className="w-full py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
                >
                  {t.pickerDone}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
