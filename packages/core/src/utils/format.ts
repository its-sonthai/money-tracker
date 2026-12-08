import type { CurrencyCode } from '../types/index.ts';

export function formatVND(amount: number, options?: { compact?: boolean; signed?: boolean }): string {
  const abs = Math.abs(Math.round(amount));
  const sign = amount < 0 ? '-' : options?.signed && amount > 0 ? '+' : '';

  if (options?.compact) {
    if (abs >= 1_000_000_000) {
      return `${sign}${(abs / 1_000_000_000).toFixed(abs % 1_000_000_000 === 0 ? 0 : 1)}B ₫`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${(abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1)}M ₫`;
    }
    if (abs >= 1_000) {
      return `${sign}${Math.round(abs / 1_000)}k ₫`;
    }
    return `${sign}${abs} ₫`;
  }

  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(abs);
  return `${sign}${formatted} VND`;
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'VND',
  options?: { compact?: boolean; signed?: boolean }
): string {
  if (currency === 'VND') {
    return formatVND(amount, options);
  }
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : options?.signed && amount > 0 ? '+' : '';
  return `${sign}$${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs)}`;
}

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function normalizeText(input: string): string {
  return stripVietnameseDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

export function toMonthKey(isoDate: string): string {
  const trimmed = isoDate.trim();
  if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed.slice(0, 7);
  const dt = new Date(trimmed);
  if (!Number.isNaN(dt.getTime())) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  return trimmed.slice(0, 7); // fallback YYYY-MM
}

export function toDayKey(isoDate: string): string {
  const trimmed = isoDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dt = new Date(trimmed);
  if (!Number.isNaN(dt.getTime())) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return trimmed.slice(0, 10); // fallback YYYY-MM-DD
}
