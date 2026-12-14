import { getBankByPackage, VIETNAM_BANKS } from '../constants/banks.ts';
import type { TransactionDirection, VietnamBankCode } from '../types/index.ts';
import { stripVietnameseDiacritics } from '../utils/format.ts';

export interface RawBankNotification {
  packageName: string;
  title: string;
  body: string;
  receivedAt?: string; // ISO-8601
}

export interface ParsedBankTransaction {
  bankCode: VietnamBankCode;
  bankName: string;
  packageName: string;
  direction: TransactionDirection;
  amount: number; // positive integer VND
  currency: 'VND';
  occurredAt: string;
  maskedAccount?: string;
  balanceAfter?: number;
  referenceId?: string;
  rawDescription: string;
  merchant: string;
  parserUsed: string;
  parseConfidence: number; // 0..1
}

export type NotificationParseResult =
  | { status: 'parsed'; data: ParsedBankTransaction }
  | { status: 'blocked_sensitive'; reason: string }
  | { status: 'ignored_not_allowlisted'; reason: string }
  | { status: 'ignored_non_transaction'; reason: string };

// Strict local-first security guard: NEVER process OTPs, PINs, passwords, or auth codes
const SENSITIVE_PATTERNS: RegExp[] = [
  /\b(smart\s*otp|m-?otp|otp|ma\s*xac\s*thuc|ma\s*xac\s*nhan|verification\s*code|security\s*code)\b/i,
  /\b(mat\s*khau|password|passcode|pin\s*code|ma\s*pin|cvv|cvc)\b/i,
  /\b(khong\s*chia\s*se\s*ma|do\s*not\s*share\s*this\s*code)\b/i,
];

const PROMO_OR_NON_TX_PATTERNS: RegExp[] = [
  /\b(uu\s*dai|khuyen\s*mai|voucher|flash\s*sale|mo\s*the|vay\s*tieu\s*dung|lai\s*suat\s*tiet\s*kiem)\b/i,
  /\b(dang\s*nhap\s*thanh\s*cong|login\s*alert|new\s*device\s*login)\b/i,
];

export function isSensitiveNotification(text: string): boolean {
  const plain = stripVietnameseDiacritics(text);
  return SENSITIVE_PATTERNS.some((re) => re.test(plain));
}

function parseVndNumber(raw: string): number | null {
  const cleaned = raw.replace(/[.,\s_]/g, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number.parseInt(cleaned, 10);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseVietnamTimestamp(plain: string, fallbackIso: string): string {
  // Matches DD/MM/YYYY HH:mm(:ss)? or DD-MM-YYYY HH:mm(:ss)?
  const dmy = plain.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[\s,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmy) {
    const [, dd, mm, yyyy, hh = '12', min = '00', ss = '00'] = dmy;
    const iso = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T${hh.padStart(2, '0')}:${min.padStart(2, '0')}:${ss.padStart(2, '0')}+07:00`;
    const date = new Date(iso);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }
  return fallbackIso;
}

function extractBalanceAfter(plain: string): number | undefined {
  const balMatch = plain.match(
    /(?:so\s*du(?:\s*tk|\s*kha\s*dung|\s*cuoi|\s*hien\s*tai)?|sd(?:\s*cuoi)?)\s*[:\-]?\s*([0-9][0-9.,]*)\s*(?:vnd|d\b)?/i
  );
  if (!balMatch) return undefined;
  return parseVndNumber(balMatch[1]) ?? undefined;
}

function extractMaskedAccount(plain: string): string | undefined {
  const m = plain.match(
    /(?:tai\s*khoan|tk|stk)(?:\s+[a-z]{2,6})?\s*[:\-]?\s*([*xX0-9]{4,20})/i
  );
  return m ? m[1] : undefined;
}

function extractReferenceId(plain: string): string | undefined {
  const m = plain.match(/(?:ref|ma\s*gd|ft)\s*[:.#\-]?\s*([A-Z0-9._-]{4,24})/i);
  return m ? m[1].replace(/\.$/, '') : undefined;
}

function extractDescription(rawBody: string): string {
  const plain = stripVietnameseDiacritics(rawBody);
  // Look for explicit ND: / Noi dung: / Ref: ...
  const ndMatch = plain.match(
    /(?:noi\s*dung|nd|mo\s*ta)\s*[:\-]\s*(.+?)(?:\s*\|\s*(?:so\s*du|sd)|\.?\s*(?:so\s*du|sd\s*tk|sd\s*:)|$)/i
  );
  if (ndMatch && ndMatch[1].trim().length > 1) {
    return ndMatch[1].trim().replace(/\.$/, '');
  }

  // VCB pattern: Ref: 065896. <DESCRIPTION>. So du: ...
  const vcbRefDesc = plain.match(
    /ref\s*[:\-]?\s*[A-Z0-9._-]+\.?\s+(.+?)(?:\.?\s*(?:so\s*du|sd)\s*[:\-]|$)/i
  );
  if (vcbRefDesc && vcbRefDesc[1].trim().length > 1) {
    return vcbRefDesc[1].trim().replace(/\.$/, '');
  }

  return rawBody.trim();
}

export function extractMerchantFromDescription(description: string): string {
  const cleaned = stripVietnameseDiacritics(description)
    .replace(/\b(thanh\s*toan(?:\s*the|\s*hoa\s*don)?|pos|qr\s*pay|chuyen\s*tien|ct|gd|ft\d+|mbvcb\.[0-9]+|ref\s*[a-z0-9]+)\b/gi, ' ')
    .replace(/\b\d{5,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return description.trim().slice(0, 48) || 'Bank Transaction';

  // Preserve readable capitalization
  const words = cleaned.split(' ').slice(0, 6);
  return words
    .map((w) => {
      if (w.includes('.COM') || w.includes('.VN') || w.length <= 3) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(' ');
}

function extractAmountAndDirection(plain: string): { amount: number; direction: TransactionDirection; confidence: number } | null {
  // Mask out date tokens (DD-MM-YYYY / YYYY-MM-DD) so hyphens in dates are NEVER mistaken for negative amounts
  const withoutDates = plain
    .replace(/\b\d{1,2}-\d{1,2}-\d{2,4}\b/g, ' ')
    .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, ' ');

  // 1. Explicit signed amount WITH currency suffix, preceded by start/whitespace/delimiter (avoids hyphenated ref codes like FT-2634001)
  const signedWithCurrency = withoutDates.match(
    /(?:^|[\s:|])(?:(?:\(([+-])\)\s*_?)|([+-])\s*)([0-9][0-9.,]*)\s*(?:vnd|d\b)/i
  );
  if (signedWithCurrency) {
    const sign = signedWithCurrency[1] || signedWithCurrency[2];
    const amount = parseVndNumber(signedWithCurrency[3]);
    if (amount) {
      return {
        amount,
        direction: sign === '+' ? 'inflow' : 'outflow',
        confidence: 0.96,
      };
    }
  }

  // 2. Verbal direction with currency: "giam 215,000 VND", "tang 4,500,000 VND", "nhan 2,000,000 VND", "chi tieu 150,000 VND"
  const verbalMatch = withoutDates.match(
    /\b(giam|tru|chi\s*tieu|thanh\s*toan|rut|tang|nhan|cong)\b[^0-9]{0,16}([0-9][0-9.,]*)\s*(?:vnd|d\b)/i
  );
  if (verbalMatch) {
    const verb = verbalMatch[1].toLowerCase();
    const amount = parseVndNumber(verbalMatch[2]);
    if (amount) {
      const isInflow = /^(tang|nhan|cong)/.test(verb);
      return {
        amount,
        direction: isInflow ? 'inflow' : 'outflow',
        confidence: 0.88,
      };
    }
  }

  // 3. Fallback: standalone signed amount without explicit currency unit (requires delimiter before sign & >= 1,000 VND)
  const signedFallback = withoutDates.match(
    /(?:^|[\s:|])(?:(?:\(([+-])\)\s*_?)|([+-])\s*)([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,12})(?=\s|$|[.,;])/i
  );
  if (signedFallback) {
    const sign = signedFallback[1] || signedFallback[2];
    const amount = parseVndNumber(signedFallback[3]);
    if (amount && amount >= 1_000) {
      return {
        amount,
        direction: sign === '+' ? 'inflow' : 'outflow',
        confidence: 0.85,
      };
    }
  }

  return null;
}

function detectBankSpec(packageName: string, combinedText: string) {
  const byPkg = getBankByPackage(packageName);
  if (byPkg) return byPkg;

  const plain = stripVietnameseDiacritics(combinedText).toLowerCase();
  return VIETNAM_BANKS.find(
    (b) =>
      plain.includes(b.name.toLowerCase()) ||
      plain.includes(b.appName.toLowerCase()) ||
      new RegExp(`\\b${b.code.toLowerCase()}\\b`).test(plain)
  );
}

/**
 * Local-first parser for Vietnamese banking notifications.
 * - Enforces allowlist filtering (only processes user-selected banking apps)
 * - Strictly blocks OTP/PIN/password messages before extraction
 * - Handles VCB, MB Bank, Techcombank, BIDV, VietinBank, TPBank, VPBank, ACB + format-drift fallback
 */
export function parseBankNotification(
  notification: RawBankNotification,
  allowedPackageNames?: string[]
): NotificationParseResult {
  const combined = `${notification.title} ${notification.body}`.trim();

  // 1. Strict allowlist enforcement (empty array [] rejects ALL packages)
  if (allowedPackageNames !== undefined) {
    const allowedSet = new Set(allowedPackageNames.map((p) => p.toLowerCase()));
    if (!allowedSet.has(notification.packageName.toLowerCase())) {
      return {
        status: 'ignored_not_allowlisted',
        reason: `Package ${notification.packageName} is not enabled in user allowlist.`,
      };
    }
  }

  // 2. Strict OTP / Credential Blocker (before any further processing)
  if (isSensitiveNotification(combined)) {
    return {
      status: 'blocked_sensitive',
      reason: 'Notification contains OTP, PIN, or credential keywords and was dropped locally.',
    };
  }

  const plain = stripVietnameseDiacritics(combined);

  // 3. Ignore marketing / login notifications
  if (PROMO_OR_NON_TX_PATTERNS.some((re) => re.test(plain))) {
    return {
      status: 'ignored_non_transaction',
      reason: 'Promotional or non-transaction security notification ignored.',
    };
  }

  const bank = detectBankSpec(notification.packageName, combined);
  if (!bank) {
    return {
      status: 'ignored_non_transaction',
      reason: 'Unsupported or unrecognized banking application.',
    };
  }

  const extracted = extractAmountAndDirection(plain);
  if (!extracted) {
    return {
      status: 'ignored_non_transaction',
      reason: 'No valid VND transaction amount and direction detected.',
    };
  }

  const fallbackIso = notification.receivedAt ?? new Date().toISOString();
  const occurredAt = parseVietnamTimestamp(plain, fallbackIso);
  const rawDescription = extractDescription(notification.body);
  const merchant = extractMerchantFromDescription(rawDescription);
  const balanceAfter = extractBalanceAfter(plain);
  const maskedAccount = extractMaskedAccount(plain);
  const referenceId = extractReferenceId(plain);

  return {
    status: 'parsed',
    data: {
      bankCode: bank.code,
      bankName: bank.name,
      packageName: bank.androidPackage,
      direction: extracted.direction,
      amount: extracted.amount,
      currency: 'VND',
      occurredAt,
      maskedAccount,
      balanceAfter,
      referenceId,
      rawDescription,
      merchant,
      parserUsed: `vn_${bank.code.toLowerCase()}_v1`,
      parseConfidence: extracted.confidence,
    },
  };
}
