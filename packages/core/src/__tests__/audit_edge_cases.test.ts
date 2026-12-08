import { describe, expect, it } from 'vitest';
import {
  buildPrintableMonthlyReportHtml,
  computeAccountBalance,
  createInternalTransferPair,
  DEFAULT_CATEGORIES,
  evaluateBudget,
  formatVND,
  generateMonthlyReport,
  hashPasscode,
  isLegacyPasscodeHash,
  parseBankNotification,
  parseBankStatementCsv,
  toDayKey,
  toMonthKey,
  verifyPasscode,
  type Account,
  type Budget,
  type Transaction,
} from '../index.ts';

function makeAcc(id: string, name: string, openingBalance: number): Account {
  return {
    id,
    name,
    accountType: 'bank',
    currency: 'VND',
    openingBalance,
    balanceSource: 'manual',
    syncStatus: 'manual',
    color: '#059669',
    icon: 'landmark',
    includeInNetWorth: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: overrides.id ?? 'tx_1',
    accountId: overrides.accountId ?? 'acc_1',
    kind: overrides.kind ?? 'expense',
    direction: overrides.direction ?? 'outflow',
    amount: overrides.amount ?? 100_000,
    currency: 'VND',
    occurredAt: overrides.occurredAt ?? new Date(2026, 11, 8, 9, 0, 0).toISOString(),
    merchant: overrides.merchant ?? 'Coffee',
    rawDescription: overrides.rawDescription ?? 'Coffee',
    categoryId: overrides.categoryId,
    categoryStatus: 'confirmed',
    note: '',
    tags: [],
    attachments: [],
    source: 'manual',
    fingerprint: 'fp_test',
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
    ...overrides,
  };
}

describe('Phase 8 Audit Regression — Timezone, Format & Ledger Accuracy', () => {
  it('computes toDayKey and toMonthKey in local calendar time (prevents UTC+7 early-morning month drift)', () => {
    // 02:30 AM local time on Dec 1, 2026 (in UTC+7 this is 2026-11-30T19:30:00.000Z!)
    const localEarlyDec1 = new Date(2026, 11, 1, 2, 30, 0);
    const iso = localEarlyDec1.toISOString();

    expect(toDayKey(iso)).toBe('2026-12-01');
    expect(toMonthKey(iso)).toBe('2026-12');

    // Bare YYYY-MM-DD and YYYY-MM keys remain exact
    expect(toDayKey('2026-12-01')).toBe('2026-12-01');
    expect(toMonthKey('2026-12-01')).toBe('2026-12');
    expect(toMonthKey('2026-12')).toBe('2026-12');

    // Monthly report opening + net cashflow must equal closing balance even for early morning Dec 1 transactions
    const acc = makeAcc('acc_1', 'VCB', 5_000_000);
    const tx = makeTx({ amount: 50_000, occurredAt: iso, categoryId: 'exp_food' });
    const report = generateMonthlyReport({
      monthKey: '2026-12',
      accounts: [acc],
      transactions: [tx],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
    });

    expect(report.openingBalance).toBe(5_000_000);
    expect(report.totalExpenses).toBe(50_000);
    expect(report.closingBalance).toBe(4_950_000);
    expect(report.openingBalance + report.netCashFlow).toBe(report.closingBalance);
  });

  it('formats compact VND consistently including zero and sub-1000 values', () => {
    expect(formatVND(0, { compact: true })).toBe('0 ₫');
    expect(formatVND(500, { compact: true })).toBe('500 ₫');
    expect(formatVND(435_000, { compact: true })).toBe('435k ₫');
    expect(formatVND(27_600_000, { compact: true })).toBe('27.6M ₫');
  });

  it('recalculates account balance accurately across create, edit, soft-delete, huge amounts, and identical timestamps', () => {
    const acc = makeAcc('acc_1', 'Cash', 1_000_000);
    const sameTime = new Date(2026, 11, 8, 12, 0, 0).toISOString();

    // Add 100k expense -> 900k
    const tx1 = makeTx({ id: 't1', amount: 100_000, occurredAt: sameTime });
    expect(computeAccountBalance(acc, [tx1])).toBe(900_000);

    // Edit to 150k -> 850k
    const tx1Edited = { ...tx1, amount: 150_000 };
    expect(computeAccountBalance(acc, [tx1Edited])).toBe(850_000);

    // Second tx with identical timestamp & large amount (50 billion VND)
    const tx2 = makeTx({
      id: 't2',
      kind: 'income',
      direction: 'inflow',
      amount: 50_000_000_000,
      occurredAt: sameTime,
    });
    expect(computeAccountBalance(acc, [tx1Edited, tx2])).toBe(50_000_850_000);

    // Soft-delete tx1Edited -> 50,001,000,000
    const tx1Deleted = { ...tx1Edited, deletedAt: '2026-12-08T13:00:00.000Z' };
    expect(computeAccountBalance(acc, [tx1Deleted, tx2])).toBe(50_001_000_000);
  });

  it('rejects invalid transfers (same account, zero, negative) and handles missing/deleted categories gracefully in reports', () => {
    const a = makeAcc('acc_a', 'A', 1_000_000);
    const b = makeAcc('acc_b', 'B', 1_000_000);

    expect(() =>
      createInternalTransferPair({ fromAccount: a, toAccount: a, amount: 500_000, occurredAt: new Date().toISOString() })
    ).toThrow();
    expect(() =>
      createInternalTransferPair({ fromAccount: a, toAccount: b, amount: 0, occurredAt: new Date().toISOString() })
    ).toThrow();
    expect(() =>
      createInternalTransferPair({ fromAccount: a, toAccount: b, amount: -50_000, occurredAt: new Date().toISOString() })
    ).toThrow();

    // Transaction referencing a deleted custom category must still aggregate safely into report
    const orphanTx = makeTx({
      amount: 200_000,
      categoryId: 'cat_deleted_custom',
      occurredAt: new Date(2026, 11, 5, 10, 0, 0).toISOString(),
    });
    const report = generateMonthlyReport({
      monthKey: '2026-12',
      accounts: [a],
      transactions: [orphanTx],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
    });
    expect(report.totalExpenses).toBe(200_000);
    expect(report.expenseBreakdown[0].categoryName).toBe('Other');
  });

  it('evaluates budget recalculation cleanly when an expense is edited or deleted', () => {
    const budget: Budget = {
      id: 'b1',
      name: 'Monthly Limit',
      periodType: 'monthly',
      amountLimit: 3_000_000,
      currency: 'VND',
      alertThresholds: [50, 80, 100],
      alertsEnabled: true,
      createdAt: '',
      updatedAt: '',
    };
    const ref = new Date(2026, 11, 15, 12, 0, 0);
    const t1 = makeTx({ id: 't1', amount: 1_500_000, occurredAt: new Date(2026, 11, 5, 12, 0, 0).toISOString() });
    const t2 = makeTx({ id: 't2', amount: 1_000_000, occurredAt: new Date(2026, 11, 6, 12, 0, 0).toISOString() });
    const t3 = makeTx({ id: 't3', amount: 600_000, occurredAt: new Date(2026, 11, 7, 12, 0, 0).toISOString() });

    expect(evaluateBudget(budget, [t1], ref).triggeredThresholds).toEqual([50]);
    expect(evaluateBudget(budget, [t1, t2], ref).triggeredThresholds).toEqual([50, 80]);
    expect(evaluateBudget(budget, [t1, t2, t3], ref).triggeredThresholds).toEqual([50, 80, 100]);
    expect(evaluateBudget(budget, [t1, t2, t3], ref).status).toBe('exceeded');

    // Delete t3 -> drops back to 83.3% warning
    const afterDelete = evaluateBudget(
      budget,
      [t1, t2, { ...t3, deletedAt: '2026-12-08T00:00:00.000Z' }],
      ref
    );
    expect(afterDelete.spent).toBe(2_500_000);
    expect(afterDelete.status).toBe('warning');
    expect(afterDelete.triggeredThresholds).toEqual([50, 80]);
  });
});

describe('Phase 8 Audit Regression — Security, CSV Decimals & Allowlist', () => {
  it('parses bank CSV amounts with .00 / ,00 decimals without 100x inflation', () => {
    const csv = `Date,Reference,Description,Debit,Credit
08/12/2026 09:00:00,REF01,HIGHLANDS COFFEE,"185,000.00",
08/12/2026 10:00:00,REF02,SALARY BONUS,,"3,500,000.00"
08/12/2026 11:00:00,REF03,VN FORMAT,"250.000,00",`;

    const res = parseBankStatementCsv(csv);
    expect(res.errors).toHaveLength(0);
    expect(res.rows).toHaveLength(3);
    expect(res.rows[0].amount).toBe(185_000);
    expect(res.rows[1].amount).toBe(3_500_000);
    expect(res.rows[2].amount).toBe(250_000);
  });

  it('uses salted PBKDF2-SHA256 for new PINs while staying backwards-compatible with legacy v1 hashes', async () => {
    const h1 = await hashPasscode('2468');
    const h2 = await hashPasscode('2468');

    expect(h1.startsWith('pbkdf2_v2:')).toBe(true);
    expect(h1).not.toBe(h2); // Unique random salt per hash
    expect(isLegacyPasscodeHash(h1)).toBe(false);
    expect(await verifyPasscode('2468', h1)).toBe(true);
    expect(await verifyPasscode('1234', h1)).toBe(false);

    // Backwards-compatible legacy v1 SHA-256 check
    const legacyEnc = new TextEncoder().encode('money-tracker-v1:1357');
    const legacyDigest = new Uint8Array(await crypto.subtle.digest('SHA-256', legacyEnc));
    let binary = '';
    for (let i = 0; i < legacyDigest.length; i++) binary += String.fromCharCode(legacyDigest[i]);
    const legacyHash = btoa(binary);

    expect(isLegacyPasscodeHash(legacyHash)).toBe(true);
    expect(await verifyPasscode('1357', legacyHash)).toBe(true);
    expect(await verifyPasscode('9999', legacyHash)).toBe(false);
  });

  it('escapes untrusted HTML/script tags in printable monthly report export', () => {
    const acc = makeAcc('acc_1', 'VCB', 1_000_000);
    const maliciousBudget: Budget = {
      id: 'b_xss',
      name: '<script>alert("xss")</script> & Food',
      periodType: 'monthly',
      amountLimit: 500_000,
      currency: 'VND',
      alertThresholds: [80],
      alertsEnabled: true,
      createdAt: '',
      updatedAt: '',
    };
    const report = generateMonthlyReport({
      monthKey: '2026-12',
      accounts: [acc],
      transactions: [],
      categories: DEFAULT_CATEGORIES,
      budgets: [maliciousBudget],
    });
    const html = buildPrintableMonthlyReportHtml(report);
    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; Food');
  });

  it('strictly rejects all notifications when allowedPackageNames is an empty array []', () => {
    const res = parseBankNotification(
      {
        packageName: 'com.VCB',
        title: 'VCB Digibank',
        body: 'So du TK VCB xxxxx1234 -185,000 VND luc 08-12-2026 12:15:30. GRAB FOOD.',
      },
      []
    );
    expect(res.status).toBe('ignored_not_allowlisted');
  });
});
