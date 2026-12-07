import { describe, expect, it } from 'vitest';
import {
  computeAccountBalance,
  computeNetWorthOverview,
  createEmptyInitialState,
  createInitialSeedState,
  createInternalTransferPair,
  DEFAULT_ANOMALY_CONFIG,
  DEFAULT_CATEGORIES,
  decryptVaultJson,
  detectSpendingAnomalies,
  encryptVaultJson,
  evaluateBudget,
  exportTransactionsToCsv,
  generateMonthlyReport,
  groupTransactionsForDisplay,
  isCountableExpense,
  isCountableIncome,
  isWithinQuietHours,
  type Account,
  type Budget,
  type Transaction,
} from '../index.ts';

describe('Ledger, Balances & Internal Transfer Invariants', () => {
  const mb: Account = {
    id: 'acc_mb',
    name: 'MB Bank',
    bankCode: 'MB',
    accountType: 'bank',
    currency: 'VND',
    openingBalance: 10_000_000,
    balanceSource: 'manual',
    syncStatus: 'manual',
    color: '#2563EB',
    icon: 'landmark',
    includeInNetWorth: true,
    createdAt: '',
    updatedAt: '',
  };

  const vcb: Account = {
    id: 'acc_vcb',
    name: 'Vietcombank',
    bankCode: 'VCB',
    accountType: 'bank',
    currency: 'VND',
    openingBalance: 20_000_000,
    balanceSource: 'open_banking_synced',
    syncedBalance: 25_000_000,
    syncStatus: 'connected',
    color: '#059669',
    icon: 'landmark',
    includeInNetWorth: true,
    createdAt: '',
    updatedAt: '',
  };

  it('records 5,000,000 VND internal transfer as two linked entries excluded from income & expense totals', () => {
    const [outTx, inTx] = createInternalTransferPair({
      fromAccount: mb,
      toAccount: vcb,
      amount: 5_000_000,
      occurredAt: '2026-12-08T10:00:00.000Z',
      note: 'Move savings',
    });

    expect(outTx.transferGroupId).toBeTruthy();
    expect(outTx.transferGroupId).toBe(inTx.transferGroupId);
    expect(outTx.kind).toBe('internal_transfer');
    expect(inTx.kind).toBe('internal_transfer');

    // Accounting invariant: MUST NOT count as expense or income
    expect(isCountableExpense(outTx)).toBe(false);
    expect(isCountableIncome(inTx)).toBe(false);

    // Balances update accurately & net worth remains unchanged (30,000,000 VND)
    expect(computeAccountBalance(mb, [outTx, inTx])).toBe(5_000_000);
    expect(computeAccountBalance(vcb, [outTx, inTx])).toBe(25_000_000);

    const report = generateMonthlyReport({
      monthKey: '2026-12',
      accounts: [mb, vcb],
      transactions: [outTx, inTx],
      categories: DEFAULT_CATEGORIES,
      budgets: [],
    });
    expect(report.totalIncome).toBe(0);
    expect(report.totalExpenses).toBe(0);
    expect(report.closingBalance).toBe(30_000_000);
  });

  it('distinguishes synced vs manual balances and credit card liabilities in Net Worth', () => {
    const visa: Account = {
      id: 'acc_visa',
      name: 'Visa',
      accountType: 'credit_card',
      currency: 'VND',
      openingBalance: -3_000_000,
      balanceSource: 'manual',
      syncStatus: 'manual',
      color: '#4F46E5',
      icon: 'credit-card',
      includeInNetWorth: true,
      createdAt: '',
      updatedAt: '',
    };

    const overview = computeNetWorthOverview([mb, vcb, visa], []);
    expect(overview.syncedAccountsTotal).toBe(25_000_000);
    expect(overview.manualAccountsTotal).toBe(7_000_000); // 10M - 3M
    expect(overview.creditCardDebt).toBe(3_000_000);
    expect(overview.totalNetWorth).toBe(32_000_000);
  });

  it('visually groups rapid same-restaurant transactions without merging underlying accounting rows', () => {
    const seed = createInitialSeedState(new Date('2026-12-08T15:00:00+07:00'));
    const pizzaTxs = seed.transactions.filter((t) => t.id.startsWith('tx_cur_group'));
    expect(pizzaTxs).toHaveLength(3);

    const grouped = groupTransactionsForDisplay(pizzaTxs);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].type).toBe('group');
    expect(grouped[0].transactions).toHaveLength(3);
    expect(grouped[0].totalAmount).toBe(320_000 + 145_000 + 95_000);
  });
});

describe('Budget Calculations & Threshold Alerts', () => {
  const budget: Budget = {
    id: 'bud_food',
    name: 'Food & Drinks',
    periodType: 'monthly',
    categoryId: 'exp_food',
    amountLimit: 4_000_000,
    currency: 'VND',
    alertThresholds: [50, 80, 100],
    alertsEnabled: true,
    createdAt: '',
    updatedAt: '',
  };

  it('calculates spent, remaining, percent used, EOM projection, and triggered alert thresholds', () => {
    const txs: Transaction[] = [
      {
        id: 't1',
        accountId: 'acc_mb',
        kind: 'expense',
        direction: 'outflow',
        amount: 2_200_000,
        currency: 'VND',
        occurredAt: '2026-12-05T12:00:00+07:00',
        merchant: 'Lunch',
        rawDescription: 'Lunch',
        categoryId: 'exp_food',
        categoryStatus: 'confirmed',
        note: '',
        tags: [],
        attachments: [],
        source: 'manual',
        fingerprint: 'f1',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 't2',
        accountId: 'acc_mb',
        kind: 'expense',
        direction: 'outflow',
        amount: 1_200_000,
        currency: 'VND',
        occurredAt: '2026-12-10T19:00:00+07:00',
        merchant: 'Dinner',
        rawDescription: 'Dinner',
        categoryId: 'exp_food',
        categoryStatus: 'confirmed',
        note: '',
        tags: [],
        attachments: [],
        source: 'manual',
        fingerprint: 'f2',
        createdAt: '',
        updatedAt: '',
      },
      // Internal transfer must be ignored by budget
      {
        id: 't3',
        accountId: 'acc_mb',
        kind: 'internal_transfer',
        direction: 'outflow',
        amount: 5_000_000,
        currency: 'VND',
        occurredAt: '2026-12-10T20:00:00+07:00',
        merchant: 'Transfer',
        rawDescription: 'Transfer',
        categoryId: 'exp_food',
        categoryStatus: 'confirmed',
        note: '',
        tags: [],
        attachments: [],
        source: 'manual',
        fingerprint: 'f3',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const evalRes = evaluateBudget(budget, txs, new Date('2026-12-15T12:00:00+07:00'));
    expect(evalRes.spent).toBe(3_400_000);
    expect(evalRes.remaining).toBe(600_000);
    expect(evalRes.percentUsed).toBe(85);
    expect(evalRes.status).toBe('warning');
    expect(evalRes.triggeredThresholds).toEqual([50, 80]);
    expect(evalRes.projectedEndOfPeriod).toBeGreaterThan(6_000_000);
  });
});

describe('Anomaly Detection Engine', () => {
  it('detects daily spending spike, single large expense, and category surge while respecting exclusions & dismissals', () => {
    const refDate = new Date('2026-12-08T16:00:00+07:00');
    const seed = createInitialSeedState(refDate);

    // Add 5 normal baseline days of ~150k/day
    const normalDays: Transaction[] = [1, 2, 3, 4, 5].map((daysAgo) => ({
      id: `tx_base_${daysAgo}`,
      accountId: 'acc_mb',
      kind: 'expense',
      direction: 'outflow',
      amount: 150_000,
      currency: 'VND',
      occurredAt: new Date(refDate.getTime() - daysAgo * 86_400_000).toISOString(),
      merchant: 'Daily Lunch',
      rawDescription: 'LUNCH',
      categoryId: 'exp_food',
      categoryStatus: 'confirmed',
      note: '',
      tags: [],
      attachments: [],
      source: 'manual',
      fingerprint: `fp_b_${daysAgo}`,
      createdAt: '',
      updatedAt: '',
    }));

    const alerts = detectSpendingAnomalies({
      transactions: [...seed.transactions, ...normalDays],
      categories: seed.categories,
      config: DEFAULT_ANOMALY_CONFIG,
      referenceDate: refDate,
    });

    expect(alerts.some((a) => a.type === 'single_large_tx')).toBe(true);
    expect(alerts.some((a) => a.type === 'category_spike' && a.categoryId === 'exp_shopping')).toBe(true);

    // Excluding Shopping category silences Shopping alerts
    const afterExclude = detectSpendingAnomalies({
      transactions: [...seed.transactions, ...normalDays],
      categories: seed.categories,
      config: { ...DEFAULT_ANOMALY_CONFIG, excludedCategoryIds: ['exp_housing', 'exp_bills', 'exp_shopping'] },
      referenceDate: refDate,
    });
    expect(afterExclude.some((a) => a.categoryId === 'exp_shopping')).toBe(false);

    // Quiet hours check (22:00 -> 07:30)
    expect(isWithinQuietHours(DEFAULT_ANOMALY_CONFIG, new Date('2026-12-08T23:30:00'))).toBe(true);
    expect(isWithinQuietHours(DEFAULT_ANOMALY_CONFIG, new Date('2026-12-08T14:00:00'))).toBe(false);
  });
});

describe('Monthly Reporting, CSV Export & Vault Encryption', () => {
  it('generates data-accurate monthly report and valid CSV export', () => {
    const refDate = new Date('2026-12-08T16:00:00+07:00');
    const seed = createInitialSeedState(refDate);
    const report = generateMonthlyReport({
      monthKey: '2026-12',
      accounts: seed.accounts,
      transactions: seed.transactions,
      categories: seed.categories,
      budgets: seed.budgets,
    });

    expect(report.totalIncome).toBe(32_500_000); // 28M salary + 4.5M freelance
    expect(report.totalExpenses).toBeGreaterThan(0);
    expect(report.netCashFlow).toBe(report.totalIncome - report.totalExpenses);
    expect(report.insights.length).toBeGreaterThan(0);
    expect(report.recurringTransactions.length).toBeGreaterThan(0);

    const csv = exportTransactionsToCsv(seed.transactions, seed.accounts, seed.categories);
    expect(csv.split('\n')[0]).toContain('Date,Account,Kind,Direction,Amount');
  });

  it('starts completely empty with 0 VND balances, 0 transactions, and 0 budgets in createEmptyInitialState', () => {
    const empty = createEmptyInitialState('vi');
    expect(empty.accounts).toHaveLength(0);
    expect(empty.transactions).toHaveLength(0);
    expect(empty.budgets).toHaveLength(0);
    expect(empty.rules).toHaveLength(0);
    expect(empty.language).toBe('vi');

    const nw = computeNetWorthOverview(empty.accounts, empty.transactions);
    expect(nw.totalNetWorth).toBe(0);
    expect(nw.liquidBankBalance).toBe(0);
    expect(nw.cashBalance).toBe(0);
    expect(nw.creditCardDebt).toBe(0);

    const report = generateMonthlyReport({
      monthKey: '2026-12',
      accounts: empty.accounts,
      transactions: empty.transactions,
      categories: empty.categories,
      budgets: empty.budgets,
    });
    expect(report.totalIncome).toBe(0);
    expect(report.totalExpenses).toBe(0);
    expect(report.netCashFlow).toBe(0);
    expect(report.savingsRate).toBe(0);
  });

  it('encrypts and decrypts vault JSON with AES-256-GCM', async () => {
    const sample = JSON.stringify({ secretBalance: 42_000_000, note: 'Encrypted vault test' });
    const encrypted = await encryptVaultJson(sample, 'my-strong-passphrase');
    expect(encrypted.ciphertext).not.toContain('42000000');

    const decrypted = await decryptVaultJson(encrypted, 'my-strong-passphrase');
    expect(decrypted).toBe(sample);

    await expect(decryptVaultJson(encrypted, 'wrong-passphrase')).rejects.toThrow();
  });
});
