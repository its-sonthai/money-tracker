import { describe, expect, it } from 'vitest';
import {
  buildPrintableMonthlyReportHtml,
  buildTransactionFingerprint,
  checkDuplicateTransaction,
  computeAccountBalance,
  computeNetWorthOverview,
  createEmptyInitialState,
  createInternalTransferPair,
  createRuleFromCorrection,
  decryptVaultJson,
  DEFAULT_CATEGORIES,
  detectRecurringTransactions,
  encryptVaultJson,
  evaluateBudget,
  exportTransactionsToCsv,
  generateMonthlyReport,
  groupTransactionsForDisplay,
  hashPasscode,
  isCountableExpense,
  isCountableIncome,
  normalizeText,
  parseBankNotification,
  parseBankStatementCsv,
  suggestCategory,
  toDayKey,
  toMonthKey,
  verifyPasscode,
  type Account,
  type Budget,
  type CategorizationRule,
  type Transaction,
} from '../index.ts';

function acc(overrides: Partial<Account> & { id: string; name: string }): Account {
  return {
    accountType: 'bank',
    currency: 'VND',
    openingBalance: 0,
    balanceSource: 'manual',
    syncStatus: 'manual',
    color: '#059669',
    icon: 'landmark',
    includeInNetWorth: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function tx(overrides: Partial<Transaction>): Transaction {
  const base: Transaction = {
    id: overrides.id ?? 'tx_1',
    accountId: overrides.accountId ?? 'acc_a',
    kind: overrides.kind ?? 'expense',
    direction: overrides.direction ?? 'outflow',
    amount: overrides.amount ?? 50_000,
    currency: 'VND',
    occurredAt: overrides.occurredAt ?? new Date(2026, 11, 10, 12, 0, 0).toISOString(),
    merchant: overrides.merchant ?? 'Coffee Shop',
    rawDescription: overrides.rawDescription ?? 'Coffee Shop',
    categoryId: overrides.categoryId ?? 'exp_food',
    categoryStatus: 'confirmed',
    note: overrides.note ?? '',
    tags: overrides.tags ?? [],
    attachments: [],
    source: overrides.source ?? 'manual',
    fingerprint: overrides.fingerprint ?? '',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
  if (!base.fingerprint) {
    base.fingerprint = buildTransactionFingerprint({
      accountId: base.accountId,
      direction: base.direction,
      amount: base.amount,
      occurredAt: base.occurredAt,
      rawDescription: base.rawDescription,
      referenceId: base.referenceId,
    });
  }
  return base;
}

describe('Phase 2.1–2.3 — Transactions, Accounts & Internal Transfers', () => {
  it('handles Vietnamese text, long descriptions, special characters, and invalid date fallbacks safely', () => {
    const longDesc = 'Ăn tối tại Nhà hàng Phở Bò Hà Nội — ' + 'Đ'.repeat(500);
    const t = tx({
      merchant: 'Quán "Phở" & <Bún>',
      rawDescription: longDesc,
      note: 'Chi tiêu đặc biệt, "nháy kép"\nngắt dòng',
    });
    expect(isCountableExpense(t)).toBe(true);
    expect(isCountableIncome(t)).toBe(false);
    expect(normalizeText(t.merchant)).toBe('quan pho bun');
    expect(toDayKey('invalid-date-string')).toBe('invalid-da');
    expect(toMonthKey('2026-12-01')).toBe('2026-12');
  });

  it('computes multi-account balances, credit card debt, archived accounts, and orphan references accurately', () => {
    const bank = acc({ id: 'a1', name: 'VCB', openingBalance: 10_000_000 });
    const cash = acc({ id: 'a2', name: 'Cash', accountType: 'cash', openingBalance: 500_000 });
    const card = acc({ id: 'a3', name: 'Visa', accountType: 'credit_card', openingBalance: -1_200_000 });
    const archived = acc({ id: 'a4', name: 'Old Bank', openingBalance: 5_000_000, isArchived: true });

    const list = [
      tx({ id: 't1', accountId: 'a1', amount: 1_000_000, direction: 'outflow', kind: 'expense' }),
      tx({ id: 't2', accountId: 'a3', amount: 300_000, direction: 'outflow', kind: 'expense' }),
      tx({ id: 't3', accountId: 'a_nonexistent', amount: 999_999, direction: 'outflow', kind: 'expense' }),
    ];

    expect(computeAccountBalance(bank, list)).toBe(9_000_000);
    expect(computeAccountBalance(card, list)).toBe(-1_500_000);

    const nw = computeNetWorthOverview([bank, cash, card, archived], list);
    expect(nw.accounts).toHaveLength(3); // archived excluded
    expect(nw.liquidBankBalance).toBe(9_000_000);
    expect(nw.cashBalance).toBe(500_000);
    expect(nw.creditCardDebt).toBe(1_500_000);
    expect(nw.totalNetWorth).toBe(8_000_000); // 9M + 500k - 1.5M
  });

  it('classifies credit card payment and cash withdrawal transfer pairs and excludes them from income/expense', () => {
    const bank = acc({ id: 'b1', name: 'VCB', openingBalance: 10_000_000 });
    const card = acc({ id: 'c1', name: 'Visa', accountType: 'credit_card', openingBalance: -2_000_000 });
    const cash = acc({ id: 'w1', name: 'Cash', accountType: 'cash', openingBalance: 0 });

    const [ccOut, ccIn] = createInternalTransferPair({
      fromAccount: bank,
      toAccount: card,
      amount: 2_000_000,
      occurredAt: new Date(2026, 11, 10, 10, 0).toISOString(),
    });
    expect(ccOut.kind).toBe('credit_card_payment');
    expect(ccIn.kind).toBe('credit_card_payment');
    expect(isCountableExpense(ccOut)).toBe(false);
    expect(isCountableIncome(ccIn)).toBe(false);

    const [atmOut, atmIn] = createInternalTransferPair({
      fromAccount: bank,
      toAccount: cash,
      amount: 1_000_000,
      occurredAt: new Date(2026, 11, 10, 11, 0).toISOString(),
    });
    expect(atmOut.kind).toBe('cash_withdrawal');
    expect(atmIn.kind).toBe('cash_withdrawal');

    const nw = computeNetWorthOverview([bank, card, cash], [ccOut, ccIn, atmOut, atmIn]);
    expect(nw.totalNetWorth).toBe(8_000_000); // conserved: 10M - 2M initial
    expect(nw.creditCardDebt).toBe(0);
    expect(nw.cashBalance).toBe(1_000_000);
    expect(nw.liquidBankBalance).toBe(7_000_000);
  });

  it('groups same-merchant expenses within 2h visually without altering individual accounting rows', () => {
    const t1 = tx({ id: 'g1', merchant: 'Highlands Coffee', amount: 45_000, occurredAt: '2026-12-10T08:00:00+07:00' });
    const t2 = tx({ id: 'g2', merchant: 'Highlands Coffee', amount: 55_000, occurredAt: '2026-12-10T09:15:00+07:00' });
    const t3 = tx({ id: 'g3', merchant: 'Highlands Coffee', amount: 35_000, occurredAt: '2026-12-10T15:00:00+07:00' });

    const items = groupTransactionsForDisplay([t1, t2, t3]);
    expect(items).toHaveLength(2);
    const grp = items.find((i) => i.type === 'group');
    expect(grp).toBeDefined();
    expect(grp!.transactions).toHaveLength(2);
    expect(grp!.totalAmount).toBe(100_000);
  });
});

describe('Phase 2.4–2.6 — Budgets, Categorization & Deduplication', () => {
  it('evaluates daily, weekly, monthly rollover, custom, and zero-limit budgets accurately', () => {
    const baseBudget: Budget = {
      id: 'b_m',
      name: 'Food',
      periodType: 'monthly',
      categoryId: 'exp_food',
      amountLimit: 1_000_000,
      currency: 'VND',
      alertThresholds: [50, 80, 100],
      alertsEnabled: true,
      createdAt: '',
      updatedAt: '',
    };
    const decTx = tx({ id: 't_dec', amount: 850_000, occurredAt: new Date(2026, 11, 10, 12, 0).toISOString() });

    // December: 85% warning
    const decEval = evaluateBudget(baseBudget, [decTx], new Date(2026, 11, 15, 12, 0));
    expect(decEval.percentUsed).toBe(85);
    expect(decEval.status).toBe('warning');
    expect(decEval.triggeredThresholds).toEqual([50, 80]);

    // Monthly rollover to January 2027: resets to 0 spent
    const janEval = evaluateBudget(baseBudget, [decTx], new Date(2027, 0, 5, 12, 0));
    expect(janEval.spent).toBe(0);
    expect(janEval.remaining).toBe(1_000_000);
    expect(janEval.status).toBe('on_track');

    // Alerts disabled => triggeredThresholds empty even if exceeded
    const mutedEval = evaluateBudget(
      { ...baseBudget, alertsEnabled: false, amountLimit: 500_000 },
      [decTx],
      new Date(2026, 11, 15, 12, 0)
    );
    expect(mutedEval.status).toBe('exceeded');
    expect(mutedEval.triggeredThresholds).toEqual([]);

    // Zero-value budget guard (no NaN/Infinity)
    const zeroEval = evaluateBudget({ ...baseBudget, amountLimit: 0 }, [decTx], new Date(2026, 11, 15, 12, 0));
    expect(zeroEval.percentUsed).toBe(0);
    expect(Number.isFinite(zeroEval.projectedEndOfPeriod)).toBe(true);
  });

  it('resolves rule priority conflicts, handles invalid regex safely, and learns from user corrections', () => {
    const lowPriority: CategorizationRule = {
      id: 'r1',
      name: 'Generic Grab',
      matchType: 'contains',
      pattern: 'GRAB',
      targetCategoryId: 'exp_transport',
      priority: 50,
      isEnabled: true,
      hitCount: 10,
      createdFromUserCorrection: false,
      createdAt: '',
      updatedAt: '',
    };
    const highPriority: CategorizationRule = {
      id: 'r2',
      name: 'GrabFood Override',
      matchType: 'contains',
      pattern: 'GRAB FOOD',
      targetCategoryId: 'exp_food',
      priority: 10,
      isEnabled: true,
      hitCount: 1,
      createdFromUserCorrection: true,
      createdAt: '',
      updatedAt: '',
    };
    const brokenRegex: CategorizationRule = {
      id: 'r3',
      name: 'Broken Regex',
      matchType: 'regex',
      pattern: '[unclosed(',
      targetCategoryId: 'exp_other',
      priority: 1,
      isEnabled: true,
      hitCount: 0,
      createdFromUserCorrection: false,
      createdAt: '',
      updatedAt: '',
    };

    const res = suggestCategory(
      { merchant: 'GRAB FOOD HCM', rawDescription: 'GRAB FOOD HCM', direction: 'outflow' },
      { rules: [lowPriority, highPriority, brokenRegex], history: [] }
    );
    expect(res.categoryId).toBe('exp_food');
    expect(res.confidence).toBeGreaterThanOrEqual(0.95);

    // Learned rule from correction
    const learned = createRuleFromCorrection({
      merchant: 'Cơm Tấm Cali',
      direction: 'outflow',
      categoryId: 'exp_food',
    });
    const res2 = suggestCategory(
      { merchant: 'Com Tam Cali Q1', rawDescription: 'POS COM TAM CALI', direction: 'outflow' },
      { rules: [learned], history: [] }
    );
    expect(res2.categoryId).toBe('exp_food');
    expect(res2.needsUserConfirmation).toBe(false);
  });

  it('distinguishes true duplicates from legitimate separate transactions (false-positive check)', () => {
    const existing = [
      tx({
        id: 't1',
        accountId: 'acc_a',
        amount: 50_000,
        occurredAt: '2026-12-10T08:00:00+07:00',
        rawDescription: 'HIGHLANDS COFFEE',
        referenceId: 'FT100',
      }),
    ];

    // Exact reference duplicate
    expect(
      checkDuplicateTransaction(
        {
          accountId: 'acc_a',
          direction: 'outflow',
          amount: 50_000,
          occurredAt: '2026-12-10T10:00:00+07:00',
          rawDescription: 'DIFFERENT DESC',
          referenceId: 'FT100',
        },
        existing
      ).matchType
    ).toBe('exact_reference');

    // Different account => NOT duplicate
    expect(
      checkDuplicateTransaction(
        {
          accountId: 'acc_b',
          direction: 'outflow',
          amount: 50_000,
          occurredAt: '2026-12-10T08:00:30+07:00',
          rawDescription: 'HIGHLANDS COFFEE',
        },
        existing
      ).isDuplicate
    ).toBe(false);

    // Same account + amount 20 minutes later => NOT duplicate (false-positive prevention)
    expect(
      checkDuplicateTransaction(
        {
          accountId: 'acc_a',
          direction: 'outflow',
          amount: 50_000,
          occurredAt: '2026-12-10T08:20:00+07:00',
          rawDescription: 'HIGHLANDS COFFEE',
        },
        existing
      ).isDuplicate
    ).toBe(false);

    // Soft-deleted transaction does NOT block re-import
    const deletedExisting = [{ ...existing[0], deletedAt: '2026-12-10T09:00:00+07:00' }];
    expect(
      checkDuplicateTransaction(
        {
          accountId: 'acc_a',
          direction: 'outflow',
          amount: 50_000,
          occurredAt: '2026-12-10T08:00:00+07:00',
          rawDescription: 'HIGHLANDS COFFEE',
          referenceId: 'FT100',
        },
        deletedExisting
      ).isDuplicate
    ).toBe(false);
  });
});

describe('Phase 2.7–2.9 — Reporting, CSV/PDF Edge Cases & Security Crypto', () => {
  it('handles leap year February (29 days), empty months, and recurring cadence detection', () => {
    const a = acc({ id: 'a1', name: 'VCB', openingBalance: 1_000_000 });
    const leapReport = generateMonthlyReport({
      monthKey: '2024-02',
      accounts: [a],
      transactions: [],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
    });
    expect(leapReport.dailyTrends).toHaveLength(29);
    expect(leapReport.totalIncome).toBe(0);
    expect(leapReport.totalExpenses).toBe(0);
    expect(leapReport.openingBalance).toBe(1_000_000);
    expect(leapReport.closingBalance).toBe(1_000_000);

    // Monthly recurring Netflix (30d gap)
    const recurring = detectRecurringTransactions([
      tx({ id: 'n1', merchant: 'Netflix', amount: 260_000, occurredAt: '2026-10-05T08:00:00+07:00' }),
      tx({ id: 'n2', merchant: 'Netflix', amount: 260_000, occurredAt: '2026-11-04T08:00:00+07:00' }),
      tx({ id: 'n3', merchant: 'Netflix', amount: 260_000, occurredAt: '2026-12-04T08:00:00+07:00' }),
    ]);
    expect(recurring).toHaveLength(1);
    expect(recurring[0].estimatedCadence).toBe('monthly');
    expect(recurring[0].occurrences).toBe(3);
  });

  it('handles missing columns, wrong delimiter, partial failures, and large CSV imports', () => {
    // Missing columns
    const badHeaders = parseBankStatementCsv('Foo,Bar\n1,2');
    expect(badHeaders.rows).toHaveLength(0);
    expect(badHeaders.errors.length).toBeGreaterThan(0);

    // Semicolon delimiter (unsupported — reported cleanly as error, no crash)
    const semiCsv = 'Date;Description;Amount\n2026-12-10;Cafe;-50000';
    const semiRes = parseBankStatementCsv(semiCsv);
    expect(semiRes.errors.length).toBeGreaterThan(0);

    // Partial import failure: 2 valid rows + 2 invalid rows
    const mixedCsv = `Date,Description,Amount
2026-12-10,Cà phê sữa đá,-35000
not-a-date,Invalid date row,-50000
2026-12-11,Zero amount row,0
2026-12-12,Lương tháng 12,20000000`;
    const mixedRes = parseBankStatementCsv(mixedCsv);
    expect(mixedRes.rows).toHaveLength(2);
    expect(mixedRes.errors).toHaveLength(2);
    expect(mixedRes.rows[0].description).toBe('Cà phê sữa đá');

    // Large CSV (2,000 rows)
    const lines = ['Date,Reference,Description,Debit,Credit'];
    for (let i = 0; i < 2000; i++) {
      lines.push(`10/12/2026 12:00:00,REF${i},MERCHANT ${i},${10000 + i},`);
    }
    const largeRes = parseBankStatementCsv(lines.join('\n'));
    expect(largeRes.errors).toHaveLength(0);
    expect(largeRes.rows).toHaveLength(2000);
  });

  it('enforces AES-256-GCM confidentiality, randomized IVs, tamper detection, wrong key rejection, and empty/large payloads', async () => {
    const secretJson = JSON.stringify(createEmptyInitialState('vi'));

    // Randomized output (distinct salt/IV/ciphertext for identical input)
    const enc1 = await encryptVaultJson(secretJson, 'strong-pass-123');
    const enc2 = await encryptVaultJson(secretJson, 'strong-pass-123');
    expect(enc1.salt).not.toBe(enc2.salt);
    expect(enc1.iv).not.toBe(enc2.iv);
    expect(enc1.ciphertext).not.toBe(enc2.ciphertext);

    // Round-trip
    expect(await decryptVaultJson(enc1, 'strong-pass-123')).toBe(secretJson);

    // Wrong passphrase rejected
    await expect(decryptVaultJson(enc1, 'wrong-passphrase')).rejects.toThrow();

    // Tampered ciphertext / auth tag rejected
    const rawBytes = atob(enc1.ciphertext);
    const flipped = String.fromCharCode(rawBytes.charCodeAt(0) ^ 0xff) + rawBytes.slice(1);
    const tampered = { ...enc1, ciphertext: btoa(flipped) };
    await expect(decryptVaultJson(tampered, 'strong-pass-123')).rejects.toThrow();

    // Unsupported format rejected
    await expect(
      decryptVaultJson({ ...enc1, format: 'invalid-v0' as 'money-tracker-aes-gcm-v1' }, 'strong-pass-123')
    ).rejects.toThrow();

    // Empty payload & large payload (~500 KB)
    const encEmpty = await encryptVaultJson('', 'pass');
    expect(await decryptVaultJson(encEmpty, 'pass')).toBe('');

    const largePayload = 'X'.repeat(500_000);
    const encLarge = await encryptVaultJson(largePayload, 'pass');
    expect(await decryptVaultJson(encLarge, 'pass')).toBe(largePayload);

    // PIN verification with wrong PIN & malformed stored hash
    const pinHash = await hashPasscode('2580');
    expect(await verifyPasscode('2580', pinHash)).toBe(true);
    expect(await verifyPasscode('0000', pinHash)).toBe(false);
    expect(await verifyPasscode('2580', 'pbkdf2_v2:corrupted')).toBe(false);
  });

  it('escapes HTML & CSV characters safely across exports', () => {
    const a = acc({ id: 'a1', name: 'VCB "Main"' });
    const t = tx({ accountId: 'a1', merchant: 'Bánh mì, "Đặc biệt"', note: 'line1\nline2' });
    const csv = exportTransactionsToCsv([t], [a], DEFAULT_CATEGORIES);
    expect(csv).toContain('"VCB ""Main"""');
    expect(csv).toContain('"Bánh mì, ""Đặc biệt"""');

    const report = generateMonthlyReport({
      monthKey: '2026-12',
      accounts: [a],
      transactions: [t],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
      locale: 'vi',
    });
    const html = buildPrintableMonthlyReportHtml(report, 'vi');
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Báo cáo tài chính tháng');
  });

  it('still blocks accented Vietnamese OTPs in TypeScript parser', () => {
    const res = parseBankNotification(
      {
        packageName: 'com.VCB',
        title: 'VCB Digibank',
        body: 'Mã xác thực của quý khách là 849201 cho giao dịch -5,000,000 VND. Không chia sẻ mã này.',
      },
      ['com.VCB']
    );
    expect(res.status).toBe('blocked_sensitive');
  });
});
