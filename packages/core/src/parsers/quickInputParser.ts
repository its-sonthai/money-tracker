import type { Account, Category, TransactionDirection, TransactionKind } from '../types/index.ts';
import { normalizeText, stripVietnameseDiacritics } from '../utils/format.ts';

export interface QuickInputDraft {
  amount?: number;
  direction: TransactionDirection;
  kind: TransactionKind;
  categoryId?: string;
  accountId?: string;
  occurredAt: string;
  note: string;
  merchant: string;
  confidence: number;
  ambiguities: string[];
}

const INCOME_CUES = /\b(received|earned|got\s*paid|salary|freelance|income|refund|cashback|nhan|luong|thu\s*nhap|hoan\s*tien|\+)\b/i;
const TRANSFER_CUES = /\b(transfer|chuyen\s*khoan|chuyen\s*tien|rut\s*tien|withdraw)\b/i;

const QUICK_CATEGORY_HINTS: { categoryId: string; keywords: string[] }[] = [
  { categoryId: 'exp_food', keywords: ['lunch', 'dinner', 'breakfast', 'coffee', 'cafe', 'tea', 'boba', 'pho', 'bun', 'hu tieu', 'banh mi', 'food', 'drink', 'an trua', 'an toi', 'an sang', 'ca phe', 'tra sua', 'tra da', 'grab food', 'grabfood', 'shopeefood', 'highlands', 'phuc long', 'com'] },
  { categoryId: 'exp_groceries', keywords: ['grocery', 'groceries', 'supermarket', 'winmart', 'coopmart', 'bach hoa xanh', 'sieu thi', 'di cho', 'circle k'] },
  { categoryId: 'exp_transport', keywords: ['grab', 'uber', 'taxi', 'xanh sm', 'be ', 'bus', 'gas', 'fuel', 'parking', 'xang', 'do xang', 'gui xe', 'di lai', 'di lam'] },
  { categoryId: 'exp_shopping', keywords: ['shopee', 'lazada', 'tiki', 'uniqlo', 'zara', 'clothes', 'shoes', 'mua sam', 'shopping', 'amazon'] },
  { categoryId: 'exp_entertainment', keywords: ['movie', 'cinema', 'cgv', 'lotte', 'game', 'concert', 'xem phim', 'giai tri', 'bar', 'karaoke'] },
  { categoryId: 'exp_bills', keywords: ['electric', 'electricity', 'water', 'internet', 'wifi', 'phone', 'bill', 'evn', 'vnpt', 'fpt', 'tien dien', 'tien nuoc', 'hoa don'] },
  { categoryId: 'exp_housing', keywords: ['rent', 'apartment', 'housing', 'tien nha', 'thue nha', 'phi quan ly'] },
  { categoryId: 'exp_healthcare', keywords: ['doctor', 'hospital', 'pharmacy', 'medicine', 'pharmacity', 'long chau', 'kham benh', 'thuoc', 'gym'] },
  { categoryId: 'exp_education', keywords: ['book', 'course', 'tuition', 'udemy', 'coursera', 'hoc phi', 'sach'] },
  { categoryId: 'exp_travel', keywords: ['flight', 'hotel', 'airbnb', 'vietjet', 'vietnam airlines', 'du lich', 've may bay'] },
  { categoryId: 'exp_subscriptions', keywords: ['netflix', 'spotify', 'youtube', 'icloud', 'chatgpt', 'subscription'] },
  { categoryId: 'exp_gifts', keywords: ['gift', 'present', 'donate', 'charity', 'qua tang', 'tu thien'] },
  { categoryId: 'inc_salary', keywords: ['salary', 'payroll', 'luong'] },
  { categoryId: 'inc_freelance', keywords: ['freelance', 'client', 'project', 'invoice'] },
  { categoryId: 'inc_refunds', keywords: ['refund', 'hoan tien', 'reimbursement'] },
  { categoryId: 'inc_cashback', keywords: ['cashback', 'hoan cuc'] },
];

function extractNaturalAmount(plain: string): number | undefined {
  // Supports: 150k, 1.5tr, 2.5m, 250,000, 250.000, 150000
  const shorthand = plain.match(/(?:^|\s|[+-])(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|m|mil)\b/i);
  if (shorthand) {
    const num = Number.parseFloat(shorthand[1].replace(',', '.'));
    const unit = shorthand[2].toLowerCase();
    if (!Number.isFinite(num) || num <= 0) return undefined;
    if (unit === 'k' || unit === 'nghin' || unit === 'ngan') return Math.round(num * 1_000);
    if (unit === 'tr' || unit === 'trieu' || unit === 'm' || unit === 'mil') return Math.round(num * 1_000_000);
  }

  const fullNum = plain.match(/(?:^|\s|[+-])(\d{1,3}(?:[.,]\d{3})+|\d{4,12})(?:\s*(?:vnd|d\b))?(?=\s|$)/i);
  if (fullNum) {
    const val = Number.parseInt(fullNum[1].replace(/[.,]/g, ''), 10);
    if (Number.isFinite(val) && val > 0) return val;
  }

  return undefined;
}

function extractNaturalDate(plain: string, referenceNow: Date): string {
  const lower = plain.toLowerCase();
  const dt = new Date(referenceNow.getTime());

  if (/\b(yesterday|hom\s*qua)\b/.test(lower)) {
    dt.setDate(dt.getDate() - 1);
    return dt.toISOString();
  }
  if (/\b(today|hom\s*nay)\b/.test(lower)) {
    return dt.toISOString();
  }
  const dmy = lower.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (dmy) {
    const day = Number.parseInt(dmy[1], 10);
    const month = Number.parseInt(dmy[2], 10) - 1;
    let year = dmy[3] ? Number.parseInt(dmy[3], 10) : dt.getFullYear();
    if (year < 100) year += 2000;
    const candidate = new Date(year, month, day, dt.getHours(), dt.getMinutes());
    if (!Number.isNaN(candidate.getTime())) return candidate.toISOString();
  }
  return dt.toISOString();
}

function matchAccount(plain: string, accounts: Account[]): { accountId?: string; ambiguous: boolean } {
  const norm = normalizeText(plain);
  const matches: Account[] = [];

  for (const acc of accounts) {
    if (acc.isArchived) continue;
    const nameNorm = normalizeText(acc.name);
    const codeNorm = acc.bankCode ? acc.bankCode.toLowerCase() : '';
    const tokens = [nameNorm];
    if (codeNorm) tokens.push(codeNorm);
    if (acc.bankCode === 'VCB') tokens.push('vietcombank', 'vcb');
    if (acc.bankCode === 'MB') tokens.push('mb bank', 'mbbank', 'mb');
    if (acc.bankCode === 'TCB') tokens.push('techcombank', 'tcb');
    if (acc.accountType === 'cash') tokens.push('cash', 'tien mat');
    if (acc.accountType === 'credit_card') tokens.push('credit', 'visa', 'mastercard', 'the tin dung');

    if (tokens.some((t) => t && new RegExp(`\\b${t.replace(/\s+/g, '\\s+')}\\b`).test(norm))) {
      matches.push(acc);
    }
  }

  if (matches.length === 1) return { accountId: matches[0].id, ambiguous: false };
  if (matches.length > 1) return { accountId: matches[0].id, ambiguous: true };
  return { accountId: undefined, ambiguous: false };
}

/**
 * Parses natural-language input such as:
 * "Spent 150k on lunch today using MB Bank"
 * Always returns explicit ambiguities so the user can review before saving.
 */
export function parseQuickNaturalInput(
  input: string,
  accounts: Account[],
  categories: Category[],
  now: Date = new Date()
): QuickInputDraft {
  const trimmed = input.trim();
  const plain = stripVietnameseDiacritics(trimmed);
  const norm = normalizeText(trimmed);
  const ambiguities: string[] = [];

  const amount = extractNaturalAmount(plain);
  if (!amount) {
    ambiguities.push('Amount could not be clearly detected — please enter amount.');
  }

  const isIncome = INCOME_CUES.test(plain) && !/\b(spent|paid|bought|mua|chi|tra)\b/i.test(plain);
  const isTransfer = TRANSFER_CUES.test(plain);

  let direction: TransactionDirection = isIncome ? 'inflow' : 'outflow';
  let kind: TransactionKind = isIncome ? 'income' : isTransfer ? 'external_transfer' : 'expense';
  if (/\b(refund|hoan\s*tien)\b/i.test(plain)) {
    direction = 'inflow';
    kind = 'refund';
  }

  const occurredAt = extractNaturalDate(plain, now);

  // Category matching
  let categoryId: string | undefined;
  const availableIds = new Set(categories.map((c) => c.id));
  for (const hint of QUICK_CATEGORY_HINTS) {
    if (!availableIds.has(hint.categoryId)) continue;
    const isIncomeCat = hint.categoryId.startsWith('inc_');
    if (direction === 'inflow' && !isIncomeCat) continue;
    if (direction === 'outflow' && isIncomeCat) continue;
    if (hint.keywords.some((kw) => norm.includes(kw))) {
      categoryId = hint.categoryId;
      break;
    }
  }

  if (!categoryId) {
    if (isTransfer) {
      categoryId = 'exp_transfers';
    } else {
      ambiguities.push('Category is uncertain — please confirm before saving.');
    }
  }

  // Account matching
  const accMatch = matchAccount(plain, accounts);
  if (!accMatch.accountId) {
    ambiguities.push('No account specified — defaulting to primary account.');
  } else if (accMatch.ambiguous) {
    ambiguities.push('Multiple accounts matched — please verify selected account.');
  }

  // Build clean merchant / note (strip English & Vietnamese filler words including accented forms)
  const note = trimmed;
  const fillerTokens = new Set([
    'spent', 'paid', 'bought', 'received', 'earned', 'got', 'on', 'for', 'using', 'via', 'from', 'with',
    'today', 'yesterday', 'chi', 'tieu', 'mua', 'tra', 'nhan', 'bang', 'tai', 'qua', 'tu',
  ]);
  const cleanedWords = trimmed
    .replace(/\b(hôm\s*nay|hôm\s*qua|hom\s*nay|hom\s*qua)\b/gi, ' ')
    .replace(/\d+(?:[.,]\d+)?\s*(?:k|nghin|ngan|tr|trieu|m|mil|vnd|đ|d)\b/gi, ' ')
    .replace(/\b\d{1,3}(?:[.,]\d{3})+\b/g, ' ')
    .split(/\s+/)
    .filter((w) => {
      const stripped = stripVietnameseDiacritics(w).toLowerCase().replace(/[^a-z0-9]/g, '');
      return stripped.length > 0 && !fillerTokens.has(stripped);
    });
  const merchant =
    cleanedWords.join(' ').trim().slice(0, 48) ||
    (direction === 'inflow' ? 'Quick Income' : 'Quick Expense');

  let confidence = 0.92;
  if (!amount) confidence -= 0.45;
  if (!categoryId) confidence -= 0.25;
  if (!accMatch.accountId) confidence -= 0.1;
  if (accMatch.ambiguous) confidence -= 0.12;

  return {
    amount,
    direction,
    kind,
    categoryId,
    accountId: accMatch.accountId,
    occurredAt,
    note,
    merchant,
    confidence: Math.max(0.1, Math.min(1, Number(confidence.toFixed(2)))),
    ambiguities,
  };
}
