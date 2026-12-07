import type {
  Account,
  CategorizationRule,
  CategorySuggestion,
  ConfidenceLevel,
  Transaction,
  TransactionDirection,
  TransactionKind,
} from '../types/index.ts';
import { generateId, normalizeText, stripVietnameseDiacritics } from '../utils/format.ts';

interface KeywordRule {
  categoryId: string;
  subcategoryId?: string;
  kind?: TransactionKind;
  direction?: TransactionDirection;
  patterns: RegExp[];
  confidence: number;
  label: string;
}

const BUILTIN_KEYWORD_RULES: KeywordRule[] = [
  // Food & Drinks (must precede generic Ride-Hailing so GRAB FOOD matches Food, not Transport!)
  {
    categoryId: 'exp_food',
    subcategoryId: 'sub_delivery',
    direction: 'outflow',
    patterns: [/\b(grab\s*food|grabfood|shopee\s*food|shopeefood|baemin|be\s*food|befood|loship|gofood)\b/i],
    confidence: 0.96,
    label: 'Food delivery merchant',
  },
  {
    categoryId: 'exp_food',
    subcategoryId: 'sub_coffee',
    direction: 'outflow',
    patterns: [/\b(highlands|phuc\s*long|starbucks|the\s*coffee\s*house|katinat|phe\s*la|gong\s*cha|koi\s*the|coffee|cafe|tra\s*sua|boba|cheese\s*coffee)\b/i],
    confidence: 0.93,
    label: 'Coffee & beverage merchant',
  },
  {
    categoryId: 'exp_food',
    subcategoryId: 'sub_dining',
    direction: 'outflow',
    patterns: [/\b(pizza\s*4p|kfc|mcdonald|lotteria|jollibee|hadilao|haidilao|gogi|manwah|kichi|pho|bun\s*bo|banh\s*mi|com\s*tam|restaurant|nha\s*hang|an\s*trua|an\s*toi|quan\s*an|lunch|dinner|bakery)\b/i],
    confidence: 0.89,
    label: 'Dining & restaurant merchant',
  },

  // Subscriptions
  {
    categoryId: 'exp_subscriptions',
    direction: 'outflow',
    patterns: [/\b(netflix|spotify|youtube\s*premium|apple\.com\/bill|icloud|chatgpt|openai|claude|cursor|figma|notion|adobe|microsoft\s*365|google\s*one|canva\s*pro)\b/i],
    confidence: 0.96,
    label: 'Recurring digital subscription',
  },

  // Groceries
  {
    categoryId: 'exp_groceries',
    direction: 'outflow',
    patterns: [/\b(winmart|vinmart|bach\s*hoa\s*xanh|coop\s*mart|coopmart|big\s*c|go!\s*market|aeon\s*mall|lotte\s*mart|mega\s*market|emart|circle\s*k|gs25|familymart|7-?eleven|ministop|anam\s*gourmet|sieu\s*thi)\b/i],
    confidence: 0.92,
    label: 'Supermarket & convenience store',
  },

  // Transportation
  {
    categoryId: 'exp_transport',
    subcategoryId: 'sub_ridehail',
    direction: 'outflow',
    patterns: [/\b(grab\s*car|grab\s*bike|grabtaxi|grab\b|xanh\s*sm|be\s*car|be\s*bike|mai\s*linh|vinasun|taxi|uber|bus|metro)\b/i],
    confidence: 0.91,
    label: 'Ride-hailing & transit',
  },
  {
    categoryId: 'exp_transport',
    subcategoryId: 'sub_fuel',
    direction: 'outflow',
    patterns: [/\b(petrolimex|pvoil|do\s*xang|tram\s*xang|parking|gui\s*xe|vetc|epass|thu\s*phi)\b/i],
    confidence: 0.9,
    label: 'Fuel, tolls & parking',
  },

  // Bills & Utilities
  {
    categoryId: 'exp_bills',
    subcategoryId: 'sub_electric',
    direction: 'outflow',
    patterns: [/\b(evn|tien\s*dien|dien\s*luc|sawaco|tien\s*nuoc|cap\s*nuoc)\b/i],
    confidence: 0.95,
    label: 'Electricity & water utility',
  },
  {
    categoryId: 'exp_bills',
    subcategoryId: 'sub_internet',
    direction: 'outflow',
    patterns: [/\b(fpt\s*telecom|vnpt|viettel|mobifone|vinaphone|cuoc\s*di\s*dong|internet|wifi|nap\s*dien\s*thoai)\b/i],
    confidence: 0.92,
    label: 'Telecom & internet bill',
  },

  // Housing
  {
    categoryId: 'exp_housing',
    direction: 'outflow',
    patterns: [/\b(tien\s*nha|thue\s*nha|tien\s*phong|phi\s*quan\s*ly|vinhomes|masteri|rent|apartment)\b/i],
    confidence: 0.9,
    label: 'Housing & rent',
  },

  // Shopping
  {
    categoryId: 'exp_shopping',
    direction: 'outflow',
    patterns: [/\b(shopee|lazada|tiki|tiktok\s*shop|uniqlo|zara|h&m|muji|decathlon|the\s*gioi\s*di\s*dong|cellphones|fpt\s*shop|dien\s*may\s*xanh|nike|adidas|vincom)\b/i],
    confidence: 0.9,
    label: 'Retail & e-commerce merchant',
  },

  // Entertainment
  {
    categoryId: 'exp_entertainment',
    direction: 'outflow',
    patterns: [/\b(cgv|lotte\s*cinema|galaxy\s*cinema|bhd\s*star|steam|playstation|nintendo|ticketbox|concert|karaoke|bowling)\b/i],
    confidence: 0.92,
    label: 'Entertainment & leisure',
  },

  // Healthcare
  {
    categoryId: 'exp_healthcare',
    direction: 'outflow',
    patterns: [/\b(pharmacity|long\s*chau|an\s*khang|benh\s*vien|hospital|phong\s*kham|clinic|nha\s*khoa|dental|thuoc|vinmec|fv\s*hospital|california\s*fitness|citigym)\b/i],
    confidence: 0.92,
    label: 'Healthcare & pharmacy',
  },

  // Education
  {
    categoryId: 'exp_education',
    direction: 'outflow',
    patterns: [/\b(udemy|coursera|fahasa|nha\s*sach|hoc\s*phi|tuition|ielts|british\s*council|university|kindle)\b/i],
    confidence: 0.9,
    label: 'Education & books',
  },

  // Travel
  {
    categoryId: 'exp_travel',
    direction: 'outflow',
    patterns: [/\b(vietnam\s*airlines|vietjet|bamboo\s*airways|booking\.com|agoda|airbnb|traveloka|klook|hotel|resort|khach\s*san)\b/i],
    confidence: 0.93,
    label: 'Travel & hospitality',
  },

  // Personal Care
  {
    categoryId: 'exp_personal',
    direction: 'outflow',
    patterns: [/\b(30shine|barber|salon|spa|hasaki|guardian|watsons|sephora|skincare)\b/i],
    confidence: 0.9,
    label: 'Personal care',
  },

  // Income keywords
  {
    categoryId: 'inc_salary',
    kind: 'income',
    direction: 'inflow',
    patterns: [/\b(luong|salary|payroll|thanh\s*toan\s*luong|thu\s*nhap\s*thang|bonus|thuong)\b/i],
    confidence: 0.95,
    label: 'Payroll / salary keyword',
  },
  {
    categoryId: 'inc_freelance',
    kind: 'income',
    direction: 'inflow',
    patterns: [/\b(freelance|hop\s*dong|invoice|consulting|design\s*fee|upwork|fiverr|stripe\s*payout)\b/i],
    confidence: 0.9,
    label: 'Freelance & contract income',
  },
  {
    categoryId: 'inc_investment',
    kind: 'income',
    direction: 'inflow',
    patterns: [/\b(co\s*tuc|dividend|lai\s*tiet\s*kiem|interest|ssi|tcbs|vps|vndirect|chung\s*khoan)\b/i],
    confidence: 0.92,
    label: 'Investment & interest income',
  },
  {
    categoryId: 'inc_cashback',
    kind: 'income',
    direction: 'inflow',
    patterns: [/\b(cashback|hoan\s*tien\s*the|reward\s*credit)\b/i],
    confidence: 0.93,
    label: 'Card cashback',
  },
];

function toConfidenceLevel(confidence: number): ConfidenceLevel {
  if (confidence >= 0.82) return 'high';
  if (confidence >= 0.58) return 'medium';
  return 'low';
}

function matchesCustomRule(rule: CategorizationRule, text: string, direction: TransactionDirection): boolean {
  if (!rule.isEnabled) return false;
  if (rule.directionFilter && rule.directionFilter !== direction) return false;

  const normText = normalizeText(text);
  const normPattern = normalizeText(rule.pattern);

  switch (rule.matchType) {
    case 'exact':
      return normText === normPattern;
    case 'starts_with':
      return normText.startsWith(normPattern);
    case 'contains':
      return normPattern.length > 0 && normText.includes(normPattern);
    case 'regex':
      try {
        return new RegExp(rule.pattern, 'i').test(stripVietnameseDiacritics(text));
      } catch {
        return false;
      }
  }
}

export interface CategorizeInput {
  merchant: string;
  rawDescription: string;
  direction: TransactionDirection;
  amount?: number;
  accountId?: string;
}

export interface CategorizeContext {
  rules: CategorizationRule[];
  history: Transaction[];
  accounts?: Account[];
}

/**
 * Intelligent multi-signal transaction categorization engine:
 * 1. User-created & learned recurring rules (highest priority)
 * 2. Historical user-confirmed decisions for the same merchant
 * 3. Non-expense transaction kind detection (Refund, Cash Withdrawal, Credit Card Payment, Internal/External Transfers)
 * 4. Vietnamese + International merchant keyword matching
 * 5. Low-confidence fallback that explicitly prompts the user
 */
export function suggestCategory(
  input: CategorizeInput,
  ctx: CategorizeContext
): CategorySuggestion {
  const combined = `${input.merchant} ${input.rawDescription}`.trim();
  const plain = stripVietnameseDiacritics(combined);
  const normMerchant = normalizeText(input.merchant);

  // 1. Learned / Custom Rules (sorted by priority asc, hitCount desc)
  const sortedRules = [...ctx.rules]
    .filter((r) => r.isEnabled)
    .sort((a, b) => a.priority - b.priority || b.hitCount - a.hitCount);

  for (const rule of sortedRules) {
    if (matchesCustomRule(rule, combined, input.direction)) {
      const suggestedKind: TransactionKind =
        rule.targetKind ??
        (rule.targetCategoryId === 'exp_transfers'
          ? 'external_transfer'
          : input.direction === 'inflow'
            ? 'income'
            : 'expense');

      const confidence = rule.createdFromUserCorrection ? 0.97 : 0.95;
      return {
        categoryId: rule.targetCategoryId,
        subcategoryId: rule.targetSubcategoryId,
        suggestedKind,
        confidence,
        confidenceLevel: 'high',
        reason: `Matched rule: "${rule.name}"`,
        needsUserConfirmation: false,
      };
    }
  }

  // 2. Historical user-confirmed merchant decisions
  if (normMerchant.length >= 3) {
    const matches = ctx.history.filter(
      (t) =>
        !t.deletedAt &&
        t.categoryStatus === 'confirmed' &&
        t.categoryId &&
        t.direction === input.direction &&
        normalizeText(t.merchant) === normMerchant
    );

    if (matches.length > 0) {
      const counts = new Map<string, { count: number; kind: TransactionKind; sub?: string }>();
      for (const tx of matches) {
        const key = tx.categoryId!;
        const prev = counts.get(key);
        counts.set(key, {
          count: (prev?.count ?? 0) + 1,
          kind: tx.kind,
          sub: tx.subcategoryId,
        });
      }
      const best = [...counts.entries()].sort((a, b) => b[1].count - a[1].count)[0];
      const agreementRatio = best[1].count / matches.length;
      const confidence = Math.min(0.96, 0.78 + Math.min(0.14, matches.length * 0.04) * agreementRatio);
      return {
        categoryId: best[0],
        subcategoryId: best[1].sub,
        suggestedKind: best[1].kind,
        confidence: Number(confidence.toFixed(2)),
        confidenceLevel: toConfidenceLevel(confidence),
        reason: `Learned from ${best[1].count} previous "${input.merchant}" transaction${best[1].count > 1 ? 's' : ''}`,
        needsUserConfirmation: confidence < 0.82,
      };
    }
  }

  // 3. Special Accounting Kind Classifiers (DO NOT blindly classify outgoing transfers as expenses!)
  if (input.direction === 'inflow' && /\b(refund|hoan\s*tien|hoan\s*tra|reimbursement|bo\s*hoan)\b/i.test(plain)) {
    return {
      categoryId: 'inc_refunds',
      suggestedKind: 'refund',
      confidence: 0.91,
      confidenceLevel: 'high',
      reason: 'Detected refund / reimbursement inflow',
      needsUserConfirmation: false,
    };
  }

  if (input.direction === 'outflow' && /\b(atm|rut\s*tien\s*mat|cash\s*withdrawal|rut\s*atm)\b/i.test(plain)) {
    return {
      categoryId: 'exp_transfers',
      suggestedKind: 'cash_withdrawal',
      confidence: 0.9,
      confidenceLevel: 'high',
      reason: 'ATM cash withdrawal (transfer to cash wallet, not an expense)',
      needsUserConfirmation: true,
    };
  }

  if (input.direction === 'outflow' && /\b(thanh\s*toan\s*du\s*no|credit\s*card\s*payment|tra\s*no\s*the\s*tin\s*dung|card\s*settlement)\b/i.test(plain)) {
    return {
      categoryId: 'exp_transfers',
      suggestedKind: 'credit_card_payment',
      confidence: 0.91,
      confidenceLevel: 'high',
      reason: 'Credit card bill payment (liability transfer, excluded from double-counted spend)',
      needsUserConfirmation: true,
    };
  }

  // Check if description matches one of the user's own other accounts (internal transfer)
  if (ctx.accounts && ctx.accounts.length > 1) {
    const ownOtherAccount = ctx.accounts.find((acc) => {
      if (acc.id === input.accountId || acc.isArchived) return false;
      const digits = acc.maskedNumber?.replace(/\D/g, '') ?? '';
      const hasLast4 = digits.length >= 4 && plain.includes(digits.slice(-4));
      const mentionsSelfTransfer = /\b(chuyen\s*noi\s*bo|internal\s*transfer|chuyen\s*sang\s*tk\s*chinh\s*chu|tu\s*chuyen)\b/i.test(plain);
      return hasLast4 || (mentionsSelfTransfer && plain.toLowerCase().includes(acc.name.toLowerCase()));
    });

    if (ownOtherAccount) {
      return {
        categoryId: 'exp_transfers',
        suggestedKind: 'internal_transfer',
        confidence: 0.86,
        confidenceLevel: 'high',
        reason: `Looks like an internal transfer with your account "${ownOtherAccount.name}"`,
        needsUserConfirmation: true,
      };
    }
  }

  // 4. Built-in Vietnamese & Global Merchant Dictionary
  for (const rule of BUILTIN_KEYWORD_RULES) {
    if (rule.direction && rule.direction !== input.direction) continue;
    if (rule.patterns.some((re) => re.test(plain))) {
      return {
        categoryId: rule.categoryId,
        subcategoryId: rule.subcategoryId,
        suggestedKind: rule.kind ?? (input.direction === 'inflow' ? 'income' : 'expense'),
        confidence: rule.confidence,
        confidenceLevel: toConfidenceLevel(rule.confidence),
        reason: rule.label,
        needsUserConfirmation: rule.confidence < 0.8,
      };
    }
  }

  // 5. Generic Bank Transfer to another person (MUST NOT auto-classify as Expense!)
  if (
    /\b(transfer\s*to|chuyen\s*tien\s*(?:den|toi|cho)?|ck\s*den|ibft|napas\s*247|mb\s*bank\s*transfer|vcb\s*transfer)\b/i.test(
      plain
    )
  ) {
    return {
      categoryId: 'exp_transfers',
      suggestedKind: 'external_transfer',
      confidence: 0.55,
      confidenceLevel: 'low',
      reason: 'Peer-to-peer bank transfer detected — confirm if Transfer, Shared Bill, or Expense',
      needsUserConfirmation: true,
    };
  }

  // 6. Low-Confidence Fallback
  if (input.direction === 'inflow') {
    return {
      categoryId: 'inc_other',
      suggestedKind: 'income',
      confidence: 0.4,
      confidenceLevel: 'low',
      reason: 'Unrecognized incoming transaction — please confirm source',
      needsUserConfirmation: true,
    };
  }

  return {
    categoryId: 'exp_other',
    suggestedKind: 'expense',
    confidence: 0.35,
    confidenceLevel: 'low',
    reason: 'Low confidence match — please tap to categorize',
    needsUserConfirmation: true,
  };
}

/**
 * Creates a reusable categorization rule whenever a user corrects a suggestion
 * and opts to remember it for future matching transactions.
 */
export function createRuleFromCorrection(params: {
  merchant: string;
  direction: TransactionDirection;
  categoryId: string;
  subcategoryId?: string;
  kind?: TransactionKind;
}): CategorizationRule {
  const now = new Date().toISOString();
  const cleanPattern = params.merchant.trim();
  return {
    id: generateId('rule'),
    name: `Always "${cleanPattern}"`,
    matchType: 'contains',
    pattern: cleanPattern,
    directionFilter: params.direction,
    targetCategoryId: params.categoryId,
    targetSubcategoryId: params.subcategoryId,
    targetKind: params.kind,
    priority: 10,
    isEnabled: true,
    hitCount: 1,
    createdFromUserCorrection: true,
    createdAt: now,
    updatedAt: now,
  };
}
