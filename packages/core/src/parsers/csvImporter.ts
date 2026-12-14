import type { TransactionDirection, TransactionKind } from '../types/index.ts';
import { stripVietnameseDiacritics } from '../utils/format.ts';

export interface ParsedCsvRow {
  rowNumber: number;
  occurredAt: string;
  amount: number;
  direction: TransactionDirection;
  description: string;
  referenceId?: string;
  categoryHint?: string;
  kindHint?: TransactionKind;
}

export interface CsvImportPreview {
  detectedFormat: string;
  rows: ParsedCsvRow[];
  errors: { rowNumber: number; message: string }[];
}

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function parseMoneyCell(raw?: string): number | null {
  if (!raw) return null;
  const trimmed = raw.replace(/\s|vnd|₫/gi, '').trim();
  if (!trimmed || trimmed === '-' || trimmed === '0') return null;

  const negative = trimmed.startsWith('-') || (trimmed.startsWith('(') && trimmed.endsWith(')'));
  const unsigned = trimmed.replace(/^[+-]/, '').replace(/^\((.*)\)$/, '$1');

  // Detect fractional decimal suffix (e.g., "185,000.00", "185.000,00", "150000.50")
  // so ".00" is never stripped into a 100x inflated integer!
  let integerPart = unsigned;
  let fracPart = 0;
  const dotDecimal = /^([0-9,]+)\.(\d{1,2})$/.exec(unsigned);
  const commaDecimal = /^([0-9.]+),(\d{1,2})$/.exec(unsigned);
  if (dotDecimal) {
    integerPart = dotDecimal[1];
    fracPart = Number.parseFloat(`0.${dotDecimal[2]}`);
  } else if (commaDecimal) {
    integerPart = commaDecimal[1];
    fracPart = Number.parseFloat(`0.${commaDecimal[2]}`);
  }

  const digits = integerPart.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const val = Math.round(Number.parseInt(digits, 10) + fracPart);
  if (!Number.isFinite(val) || val === 0) return null;
  return negative ? -val : val;
}

function parseDateCell(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();

  // ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const dt = new Date(trimmed.length === 10 ? `${trimmed}T12:00:00+07:00` : trimmed);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }

  // DD/MM/YYYY or DD-MM-YYYY (common in Vietnamese bank CSV exports)
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmy) {
    const [, d, m, y, hh = '12', mm = '00', ss = '00'] = dmy;
    const dt = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T${hh.padStart(2, '0')}:${mm.padStart(2, '0')}:${ss.padStart(2, '0')}+07:00`);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function parseBankStatementCsv(csvText: string): CsvImportPreview {
  const table = parseCsvLines(csvText);
  if (table.length < 2) {
    return {
      detectedFormat: 'unknown',
      rows: [],
      errors: [{ rowNumber: 1, message: 'CSV must include a header row and at least one transaction row.' }],
    };
  }

  const headers = table[0].map((h) => stripVietnameseDiacritics(h).toLowerCase());

  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const dateIdx = findCol(['date', 'ngay', 'time', 'occurred']);
  const descIdx = findCol(['description', 'noi dung', 'dien giai', 'detail', 'memo', 'merchant', 'remark']);
  const refIdx = findCol(['ref', 'ma gd', 'so ct', 'doc no', 'reference']);
  const debitIdx = findCol(['debit', 'ghi no', 'chi', 'outflow', 'withdrawal']);
  const creditIdx = findCol(['credit', 'ghi co', 'thu', 'inflow', 'deposit']);
  const amountIdx = findCol(['amount', 'so tien', 'value']);
  const typeIdx = findCol(['type', 'direction', 'loai']);
  const kindIdx = findCol(['kind']);
  const catIdx = findCol(['category', 'danh muc']);

  const detectedFormat =
    debitIdx >= 0 && creditIdx >= 0
      ? 'Vietnamese Bank Statement (Debit/Credit columns)'
      : amountIdx >= 0
        ? 'Standard Signed Amount CSV'
        : 'Unrecognized CSV Format';

  if (dateIdx < 0 || (amountIdx < 0 && debitIdx < 0 && creditIdx < 0)) {
    return {
      detectedFormat,
      rows: [],
      errors: [
        {
          rowNumber: 1,
          message: 'Missing required columns. Expected Date/Ngay and Amount/So tien (or Debit/Credit).',
        },
      ],
    };
  }

  const rows: ParsedCsvRow[] = [];
  const errors: { rowNumber: number; message: string }[] = [];

  for (let i = 1; i < table.length; i++) {
    const cols = table[i];
    const rowNumber = i + 1;
    const occurredAt = parseDateCell(cols[dateIdx]);
    if (!occurredAt) {
      errors.push({ rowNumber, message: `Invalid date: "${cols[dateIdx] ?? ''}"` });
      continue;
    }

    let amount: number | null = null;
    let direction: TransactionDirection = 'outflow';

    if (debitIdx >= 0 || creditIdx >= 0) {
      const debit = debitIdx >= 0 ? parseMoneyCell(cols[debitIdx]) : null;
      const credit = creditIdx >= 0 ? parseMoneyCell(cols[creditIdx]) : null;
      if (credit && Math.abs(credit) > 0) {
        amount = Math.abs(credit);
        direction = 'inflow';
      } else if (debit && Math.abs(debit) > 0) {
        amount = Math.abs(debit);
        direction = 'outflow';
      }
    }

    if (amount === null && amountIdx >= 0) {
      const parsed = parseMoneyCell(cols[amountIdx]);
      if (parsed !== null) {
        amount = Math.abs(parsed);
        const typeCell = typeIdx >= 0 ? stripVietnameseDiacritics(cols[typeIdx] ?? '').toLowerCase().trim() : '';
        const isOutflowType = /\b(outflow|out|debit|ghi\s*no|chi|expense|withdrawal|spend|payment)\b/i.test(typeCell);
        const isInflowType = /\b(inflow|in|credit|ghi\s*co|thu|income|deposit|salary|refund)\b/i.test(typeCell);
        if (isOutflowType && !isInflowType) {
          direction = 'outflow';
        } else if (isInflowType && !isOutflowType) {
          direction = 'inflow';
        } else {
          direction = parsed > 0 ? 'inflow' : 'outflow';
        }
      }
    }

    if (!amount) {
      errors.push({ rowNumber, message: 'Zero or invalid transaction amount.' });
      continue;
    }

    const rawKind = kindIdx >= 0 ? (cols[kindIdx] ?? '').trim().toLowerCase() : '';
    const validKinds: TransactionKind[] = [
      'expense',
      'income',
      'internal_transfer',
      'external_transfer',
      'credit_card_payment',
      'refund',
      'cash_withdrawal',
    ];
    const kindHint = validKinds.includes(rawKind as TransactionKind)
      ? (rawKind as TransactionKind)
      : undefined;

    rows.push({
      rowNumber,
      occurredAt,
      amount,
      direction,
      description: (descIdx >= 0 ? cols[descIdx] : '') || 'Imported Transaction',
      referenceId: refIdx >= 0 && cols[refIdx] ? cols[refIdx] : undefined,
      categoryHint: catIdx >= 0 && cols[catIdx] ? cols[catIdx] : undefined,
      kindHint,
    });
  }

  return { detectedFormat, rows, errors };
}

export const SAMPLE_VN_BANK_CSV = `Date,Reference,Description,Debit,Credit
06/12/2026 08:30:00,FT2634001,POS HIGHLANDS COFFEE DISTRICT 1,85000,
06/12/2026 12:18:00,FT2634002,GRAB FOOD 08219234,145000,
06/12/2026 18:45:00,FT2634003,QR PAY WINMART NGUYEN THI MINH KHAI,320000,
07/12/2026 09:10:00,FT2634004,CTY TNHH TECH VIET FREELANCE BONUS,,3500000
07/12/2026 14:22:00,FT2634005,MB BANK TRANSFER TO TRAN MINH B,500000,
07/12/2026 20:05:00,FT2634006,NETFLIX.COM SUBSCRIPTION,260000,`;
