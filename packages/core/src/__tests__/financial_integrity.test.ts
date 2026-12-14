import { describe, expect, it } from 'vitest';
import {
  computeAccountBalance,
  computeNetWorthOverview,
  createInternalTransferPair,
  DEFAULT_CATEGORIES,
  generateMonthlyReport,
  isCountableExpense,
  isCountableIncome,
  type Account,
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
    accountId: overrides.accountId ?? 'acc_a',
    kind: overrides.kind ?? 'expense',
    direction: overrides.direction ?? 'outflow',
    amount: overrides.amount ?? 10_000,
    currency: 'VND',
    occurredAt: overrides.occurredAt ?? new Date(2026, 11, 10, 12, 0, 0).toISOString(),
    merchant: overrides.merchant ?? 'Merchant',
    rawDescription: overrides.rawDescription ?? 'Merchant',
    categoryId: overrides.categoryId ?? 'exp_food',
    categoryStatus: 'confirmed',
    note: '',
    tags: [],
    attachments: [],
    source: 'manual',
    fingerprint: 'fp_fin',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

/**
 * Deterministic Linear Congruential Generator (repeatable property-based tests).
 */
function createPrng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

describe('Phase 3 — Financial Integrity Verification (Independent Oracle)', () => {
  it('6.1 Mandatory VND Scenario matches independent oracle to the exact dong', () => {
    // Independent hand-computed expected values (Oracle):
    // Account A opening: 5,000,000
    // + Salary 20,000,000 = 25,000,000
    // - Breakfast 35,000 - Lunch 45,000 - Coffee 25,000 - Transport 50,000 - Shopping 2,000,000
    //   (total expenses = 2,155,000) -> 22,845,000
    // - Transfer 3,000,000 (A -> B) -> Account A = 19,845,000
    // Account B opening: 2,000,000 + Transfer 3,000,000 = 5,000,000
    // Total Assets = 19,845,000 + 5,000,000 = 24,845,000
    // Total Income = 20,000,000
    // Total Expenses = 2,155,000
    // Net Cash Flow = 20,000,000 - 2,155,000 = 17,845,000
    const EXPECTED_ACC_A = 19_845_000;
    const EXPECTED_ACC_B = 5_000_000;
    const EXPECTED_TOTAL_ASSETS = 24_845_000;
    const EXPECTED_INCOME = 20_000_000;
    const EXPECTED_EXPENSES = 2_155_000;
    const EXPECTED_NET_CASH_FLOW = 17_845_000;

    const accA = makeAcc('acc_a', 'Account A (VCB)', 5_000_000);
    const accB = makeAcc('acc_b', 'Account B (MB)', 2_000_000);
    const accounts = [accA, accB];

    const [xferOut, xferIn] = createInternalTransferPair({
      fromAccount: accA,
      toAccount: accB,
      amount: 3_000_000,
      occurredAt: new Date(2026, 11, 10, 15, 0, 0).toISOString(),
      note: 'Transfer A -> B',
    });

    const transactions: Transaction[] = [
      makeTx({ id: 't_sal', accountId: 'acc_a', kind: 'income', direction: 'inflow', amount: 20_000_000, categoryId: 'inc_salary' }),
      makeTx({ id: 't_bkf', accountId: 'acc_a', kind: 'expense', direction: 'outflow', amount: 35_000, categoryId: 'exp_food' }),
      makeTx({ id: 't_lun', accountId: 'acc_a', kind: 'expense', direction: 'outflow', amount: 45_000, categoryId: 'exp_food' }),
      makeTx({ id: 't_cof', accountId: 'acc_a', kind: 'expense', direction: 'outflow', amount: 25_000, categoryId: 'exp_food' }),
      makeTx({ id: 't_trn', accountId: 'acc_a', kind: 'expense', direction: 'outflow', amount: 50_000, categoryId: 'exp_transport' }),
      makeTx({ id: 't_shp', accountId: 'acc_a', kind: 'expense', direction: 'outflow', amount: 2_000_000, categoryId: 'exp_shopping' }),
      xferOut,
      xferIn,
    ];

    const overview = computeNetWorthOverview(accounts, transactions);
    const report = generateMonthlyReport({
      monthKey: '2026-12',
      accounts,
      transactions,
      categories: DEFAULT_CATEGORIES,
      budgets: [],
    });

    expect(computeAccountBalance(accA, transactions)).toBe(EXPECTED_ACC_A);
    expect(computeAccountBalance(accB, transactions)).toBe(EXPECTED_ACC_B);
    expect(overview.totalNetWorth).toBe(EXPECTED_TOTAL_ASSETS);
    expect(report.totalIncome).toBe(EXPECTED_INCOME);
    expect(report.totalExpenses).toBe(EXPECTED_EXPENSES);
    expect(report.netCashFlow).toBe(EXPECTED_NET_CASH_FLOW);
    expect(report.openingBalance).toBe(7_000_000);
    expect(report.closingBalance).toBe(EXPECTED_TOTAL_ASSETS);
    expect(report.openingBalance + report.netCashFlow).toBe(report.closingBalance);

    // Category totals reconcile strictly to totalExpenses
    const sumCategories = report.expenseBreakdown.reduce((s, c) => s + c.amount, 0);
    expect(sumCategories).toBe(EXPECTED_EXPENSES);
  });

  it('6.2 & 6.3 Property-Based Invariant Testing across 25 randomized ledgers', () => {
    const rand = createPrng(20261214);
    const expCats = ['exp_food', 'exp_transport', 'exp_shopping', 'exp_bills', 'exp_entertainment'];
    const incCats = ['inc_salary', 'inc_freelance', 'inc_investment'];

    for (let trial = 0; trial < 25; trial++) {
      const a1Open = Math.floor(rand() * 20_000_000);
      const a2Open = Math.floor(rand() * 10_000_000);
      const a3Open = Math.floor(rand() * 5_000_000);
      const accounts = [
        makeAcc('a1', 'VCB', a1Open),
        makeAcc('a2', 'MB', a2Open),
        makeAcc('a3', 'Cash', a3Open),
      ];

      // Independent shadow oracle state
      const shadowBalances: Record<string, number> = { a1: a1Open, a2: a2Open, a3: a3Open };
      let shadowIncome = 0;
      let shadowExpense = 0;
      const txs: Transaction[] = [];

      const opCount = 30 + Math.floor(rand() * 50);
      for (let op = 0; op < opCount; op++) {
        const roll = rand();
        const day = 1 + Math.floor(rand() * 28);
        const hour = Math.floor(rand() * 24);
        const occurredAt = new Date(2026, 11, day, hour, 15, 0).toISOString();
        const amount = 1 + Math.floor(rand() * 5_000_000);

        if (roll < 0.5) {
          // Expense
          const accIdx = Math.floor(rand() * 3);
          const accId = accounts[accIdx].id;
          const catId = expCats[Math.floor(rand() * expCats.length)];
          txs.push(makeTx({ id: `t_${trial}_${op}`, accountId: accId, kind: 'expense', direction: 'outflow', amount, occurredAt, categoryId: catId }));
          shadowBalances[accId] -= amount;
          shadowExpense += amount;
        } else if (roll < 0.75) {
          // Income
          const accIdx = Math.floor(rand() * 3);
          const accId = accounts[accIdx].id;
          const catId = incCats[Math.floor(rand() * incCats.length)];
          txs.push(makeTx({ id: `t_${trial}_${op}`, accountId: accId, kind: 'income', direction: 'inflow', amount, occurredAt, categoryId: catId }));
          shadowBalances[accId] += amount;
          shadowIncome += amount;
        } else {
          // Internal transfer (conserves total assets!)
          const fromIdx = Math.floor(rand() * 3);
          const toIdx = (fromIdx + 1 + Math.floor(rand() * 2)) % 3;
          const [outTx, inTx] = createInternalTransferPair({
            fromAccount: accounts[fromIdx],
            toAccount: accounts[toIdx],
            amount,
            occurredAt,
          });
          txs.push(outTx, inTx);
          shadowBalances[accounts[fromIdx].id] -= amount;
          shadowBalances[accounts[toIdx].id] += amount;
        }
      }

      // Soft-delete 2 random non-transfer transactions and verify reversal
      const deletable = txs.filter((t) => !t.transferGroupId);
      for (let d = 0; d < Math.min(2, deletable.length); d++) {
        const target = deletable[d];
        target.deletedAt = new Date(2026, 11, 29, 12, 0).toISOString();
        if (target.direction === 'inflow') {
          shadowBalances[target.accountId] -= target.amount;
          if (isCountableIncome({ ...target, deletedAt: undefined })) shadowIncome -= target.amount;
        } else {
          shadowBalances[target.accountId] += target.amount;
          if (isCountableExpense({ ...target, deletedAt: undefined })) shadowExpense -= target.amount;
        }
      }

      const nw = computeNetWorthOverview(accounts, txs);
      const report = generateMonthlyReport({
        monthKey: '2026-12',
        accounts,
        transactions: txs,
        categories: DEFAULT_CATEGORIES,
        budgets: [],
      });

      const shadowTotal = shadowBalances.a1 + shadowBalances.a2 + shadowBalances.a3;

      // Invariant 1 & 7: Exact integer sum of accounts === totalNetWorth
      expect(nw.totalNetWorth).toBe(shadowTotal);
      expect(Number.isInteger(nw.totalNetWorth)).toBe(true);
      expect(computeAccountBalance(accounts[0], txs)).toBe(shadowBalances.a1);
      expect(computeAccountBalance(accounts[1], txs)).toBe(shadowBalances.a2);
      expect(computeAccountBalance(accounts[2], txs)).toBe(shadowBalances.a3);

      // Invariant 2 & 5: Transfers excluded, income/expense reconcile
      expect(report.totalIncome).toBe(shadowIncome);
      expect(report.totalExpenses).toBe(shadowExpense);
      expect(report.netCashFlow).toBe(shadowIncome - shadowExpense);
      expect(report.openingBalance + report.netCashFlow).toBe(report.closingBalance);
      expect(report.closingBalance).toBe(shadowTotal);

      // Invariant 6: Category breakdown sums strictly to totalExpenses
      const catSum = report.expenseBreakdown.reduce((s, c) => s + c.amount, 0);
      expect(catSum).toBe(shadowExpense);
    }
  });

  it('6.3 Boundary values: 1 VND, 999,999,999,999,999 VND, leap year 2024-02-29, and month-end', () => {
    const a = makeAcc('a1', 'VCB', 0);
    const MAX_UI_VND = 999_999_999_999_999;

    const oneVnd = makeTx({ id: 't_1', accountId: 'a1', amount: 1, kind: 'income', direction: 'inflow', occurredAt: '2024-02-29T23:59:00+07:00', categoryId: 'inc_other' });
    expect(computeAccountBalance(a, [oneVnd])).toBe(1);

    const leapReport = generateMonthlyReport({
      monthKey: '2024-02',
      accounts: [a],
      transactions: [oneVnd],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
    });
    expect(leapReport.totalIncome).toBe(1);
    expect(leapReport.dailyTrends[28].day).toBe('2024-02-29');
    expect(leapReport.dailyTrends[28].income).toBe(1);

    const hugeTx = makeTx({ id: 't_max', accountId: 'a1', amount: MAX_UI_VND, kind: 'income', direction: 'inflow', categoryId: 'inc_business' });
    expect(computeAccountBalance(a, [hugeTx])).toBe(MAX_UI_VND);
    expect(Number.isSafeInteger(computeAccountBalance(a, [hugeTx]))).toBe(true);
  });
});
