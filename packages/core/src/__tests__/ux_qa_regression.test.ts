import { describe, expect, it } from 'vitest';
import {
  buildPrintableMonthlyReportHtml,
  computeAccountBalance,
  computeNetWorthOverview,
  createInternalTransferPair,
  DEFAULT_ANOMALY_CONFIG,
  DEFAULT_CATEGORIES,
  detectSpendingAnomalies,
  evaluateBudget,
  exportTransactionsToCsv,
  generateMonthlyReport,
  normalizeText,
  parseBankNotification,
  parseBankStatementCsv,
  parseQuickNaturalInput,
  type Account,
  type Budget,
  type Transaction,
} from '../index.ts';

function makeAcc(overrides: Partial<Account> & { id: string; name: string }): Account {
  return {
    accountType: 'bank',
    currency: 'VND',
    openingBalance: 0,
    balanceSource: 'manual',
    syncStatus: 'manual',
    color: '#059669',
    icon: 'landmark',
    includeInNetWorth: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: overrides.id ?? 'tx_test',
    accountId: overrides.accountId ?? 'acc_vcb',
    kind: overrides.kind ?? 'expense',
    direction: overrides.direction ?? 'outflow',
    amount: overrides.amount ?? 50_000,
    currency: 'VND',
    occurredAt: overrides.occurredAt ?? new Date(2026, 11, 14, 9, 0, 0).toISOString(),
    merchant: overrides.merchant ?? 'Phở sáng',
    rawDescription: overrides.rawDescription ?? 'Phở sáng',
    categoryId: overrides.categoryId ?? 'exp_food',
    categoryStatus: 'confirmed',
    note: '',
    tags: [],
    attachments: [],
    source: 'manual',
    fingerprint: 'fp_test',
    createdAt: '2026-12-14T00:00:00.000Z',
    updatedAt: '2026-12-14T00:00:00.000Z',
    ...overrides,
  };
}

describe('P0 Regression — Vietnamese Bank Parser, CSV Security & Accounting Invariants', () => {
  it('FIN-01: does not misparse hyphenated dates or reference IDs as negative VND amounts', () => {
    const withHyphenDate = parseBankNotification(
      {
        packageName: 'com.vnpay.vpbankonline',
        title: 'VPBank NEO',
        body: 'VPBank: Ngay 14-12-2026 TK *9021 giam 215,000 VND. ND: THANH TOAN PHARMACITY Q1. So du: 6,410,000 VND.',
      },
      ['com.vnpay.vpbankonline']
    );
    expect(withHyphenDate.status).toBe('parsed');
    if (withHyphenDate.status === 'parsed') {
      expect(withHyphenDate.data.direction).toBe('outflow');
      expect(withHyphenDate.data.amount).toBe(215_000);
    }

    const withHyphenRef = parseBankNotification(
      {
        packageName: 'com.VCB',
        title: 'VCB Digibank',
        body: 'VCB: Ref FT-2634001 TK 1234 giam 85,000 VND luc 14-12-2026 08:30. ND: HIGHLANDS COFFEE.',
      },
      ['com.VCB']
    );
    expect(withHyphenRef.status).toBe('parsed');
    if (withHyphenRef.status === 'parsed') {
      expect(withHyphenRef.data.direction).toBe('outflow');
      expect(withHyphenRef.data.amount).toBe(85_000);
    }
  });

  it('FIN-04: reconciles asset category subtotals strictly with totalNetWorth when accounts are excluded', () => {
    const vcb = makeAcc({ id: 'acc_vcb', name: 'VCB', openingBalance: 5_000_000, includeInNetWorth: true });
    const hiddenSavings = makeAcc({
      id: 'acc_hidden',
      name: 'Emergency Fund (Excluded)',
      accountType: 'savings',
      openingBalance: 100_000_000,
      includeInNetWorth: false,
    });
    const cash = makeAcc({ id: 'acc_cash', name: 'Tiền mặt', accountType: 'cash', openingBalance: 500_000 });

    const overview = computeNetWorthOverview([vcb, hiddenSavings, cash], []);
    expect(overview.totalNetWorth).toBe(5_500_000);
    expect(overview.liquidBankBalance).toBe(5_000_000);
    expect(overview.cashBalance).toBe(500_000);
    expect(overview.savingsBalance).toBe(0);
    expect(
      overview.liquidBankBalance +
        overview.cashBalance +
        overview.eWalletBalance +
        overview.savingsBalance -
        overview.creditCardDebt
    ).toBe(overview.totalNetWorth);
  });

  it('FIN-04: evaluates completed past-month budgets at monthEnd instead of projecting partial days', () => {
    const acc = makeAcc({ id: 'acc_vcb', name: 'VCB', openingBalance: 10_000_000 });
    const foodBudget: Budget = {
      id: 'b_food',
      name: 'Ăn uống',
      periodType: 'monthly',
      categoryId: 'exp_food',
      amountLimit: 3_000_000,
      currency: 'VND',
      alertThresholds: [50, 80, 100],
      alertsEnabled: true,
      createdAt: '',
      updatedAt: '',
    };
    const pastMonthTx = makeTx({
      id: 'tx_nov',
      amount: 2_400_000,
      occurredAt: new Date(2025, 10, 15, 12, 0, 0).toISOString(), // Nov 2025 (strictly past)
      categoryId: 'exp_food',
    });

    const report = generateMonthlyReport({
      monthKey: '2025-11',
      accounts: [acc],
      transactions: [pastMonthTx],
      categories: DEFAULT_CATEGORIES,
      budgets: [foodBudget],
    });

    expect(report.budgetPerformance).toHaveLength(1);
    expect(report.budgetPerformance[0].spent).toBe(2_400_000);
    // For a completed month evaluated at monthEnd, elapsedMs === totalDurationMs -> projected === spent!
    expect(report.budgetPerformance[0].projectedEndOfPeriod).toBe(2_400_000);
  });

  it('FIN-05: strips UTF-8 BOM, avoids "in"-substring direction bug, preserves Kind, and neutralizes CSV formula injection', () => {
    const bomCsv = `\uFEFFDate,Type,Kind,Category,Description,Amount
2026-12-10,Dining,expense,Food & Drinks,Pho Bo,-150000
2026-12-11,Online,expense,Shopping,Shopee Order,-200000
2026-12-12,Inflow,income,Salary,Monthly Salary,20000000
2026-12-13,Outflow,internal_transfer,Transfers,Transfer to MB,-2000000`;

    const parsed = parseBankStatementCsv(bomCsv);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.rows).toHaveLength(4);
    expect(parsed.rows[0].direction).toBe('outflow');
    expect(parsed.rows[0].amount).toBe(150_000);
    expect(parsed.rows[1].direction).toBe('outflow');
    expect(parsed.rows[1].amount).toBe(200_000);
    expect(parsed.rows[2].direction).toBe('inflow');
    expect(parsed.rows[2].amount).toBe(20_000_000);
    expect(parsed.rows[3].kindHint).toBe('internal_transfer');

    // CSV formula injection defense on string fields while preserving negative numeric Amount
    const acc = makeAcc({ id: 'acc_1', name: '=HYPERLINK("http://evil")' });
    const tx = makeTx({
      accountId: 'acc_1',
      merchant: '=CMD|"/C calc"!A0',
      note: '+SUM(1,2)',
      amount: 50_000,
      direction: 'outflow',
    });
    const csvOut = exportTransactionsToCsv([tx], [acc], DEFAULT_CATEGORIES);
    const dataLine = csvOut.split('\n')[1];
    expect(dataLine).toContain("'=CMD");
    expect(dataLine).toContain("'+SUM(1,2)");
    expect(dataLine).toContain("'=HYPERLINK");
    expect(dataLine).toContain(',-50000,'); // Numeric amount column stays valid number
  });
});

describe('Real-World Vietnamese Persona End-to-End Scenarios (Scenarios A–E & Localization)', () => {
  it('simulates full Vietnamese office worker monthly finances with exact VND integrity', () => {
    const vcb = makeAcc({ id: 'acc_vcb', name: 'Vietcombank', bankCode: 'VCB', openingBalance: 5_000_000 });
    const mb = makeAcc({ id: 'acc_mb', name: 'MB Bank', bankCode: 'MB', openingBalance: 2_000_000 });
    const cash = makeAcc({ id: 'acc_cash', name: 'Tiền mặt', accountType: 'cash', openingBalance: 500_000 });
    const accounts = [vcb, mb, cash];

    // Scenario A: Opening net worth = 7,500,000 VND
    expect(computeNetWorthOverview(accounts, []).totalNetWorth).toBe(7_500_000);

    // Scenario B & C: Daily expenses + 20M salary + 2.5M freelance
    const txs: Transaction[] = [
      makeTx({ id: 't1', accountId: 'acc_cash', amount: 35_000, merchant: 'Phở sáng', categoryId: 'exp_food' }),
      makeTx({ id: 't2', accountId: 'acc_mb', amount: 45_000, merchant: 'Cơm trưa văn phòng', categoryId: 'exp_food' }),
      makeTx({ id: 't3', accountId: 'acc_cash', amount: 25_000, merchant: 'Cà phê sữa đá', categoryId: 'exp_food' }),
      makeTx({ id: 't4', accountId: 'acc_mb', amount: 50_000, merchant: 'Grab đi làm', categoryId: 'exp_transport' }),
      makeTx({
        id: 't_sal',
        accountId: 'acc_vcb',
        kind: 'income',
        direction: 'inflow',
        amount: 20_000_000,
        merchant: 'Lương tháng 12',
        categoryId: 'inc_salary',
      }),
      makeTx({
        id: 't_free',
        accountId: 'acc_mb',
        kind: 'income',
        direction: 'inflow',
        amount: 2_500_000,
        merchant: 'Dự án freelance',
        categoryId: 'inc_freelance',
      }),
    ];

    // Scenario D: Internal transfer 2,000,000 VND VCB -> MB
    const beforeTransferNetWorth = computeNetWorthOverview(accounts, txs).totalNetWorth;
    const [xOut, xIn] = createInternalTransferPair({
      fromAccount: vcb,
      toAccount: mb,
      amount: 2_000_000,
      occurredAt: new Date(2026, 11, 14, 10, 0, 0).toISOString(),
      note: 'Chuyển sang MB chi tiêu',
    });
    txs.push(xOut, xIn);

    const afterTransfer = computeNetWorthOverview(accounts, txs);
    expect(afterTransfer.totalNetWorth).toBe(beforeTransferNetWorth); // Net worth invariant!
    expect(computeAccountBalance(vcb, txs)).toBe(23_000_000); // 5M + 20M - 2M
    expect(computeAccountBalance(mb, txs)).toBe(6_405_000); // 2M + 2.5M + 2M - 45k - 50k
    expect(computeAccountBalance(cash, txs)).toBe(440_000); // 500k - 35k - 25k

    // Scenario E: 3,000,000 VND Food budget exceeded by adding 3,000,000 VND dinner
    const bigDinner = makeTx({
      id: 't_dinner',
      accountId: 'acc_mb',
      amount: 3_000_000,
      merchant: 'Tiệc gia đình cuối năm',
      categoryId: 'exp_food',
    });
    txs.push(bigDinner);

    const foodBudget: Budget = {
      id: 'bud_food',
      name: 'Ngân sách Ăn uống',
      periodType: 'monthly',
      categoryId: 'exp_food',
      amountLimit: 3_000_000,
      currency: 'VND',
      alertThresholds: [50, 80, 100],
      alertsEnabled: true,
      createdAt: '',
      updatedAt: '',
    };

    const budgetEval = evaluateBudget(foodBudget, txs, new Date(2026, 11, 14, 15, 0, 0));
    expect(budgetEval.spent).toBe(3_105_000); // 35k + 45k + 25k + 3M
    expect(budgetEval.remaining).toBe(-105_000);
    expect(budgetEval.status).toBe('exceeded');
    expect(budgetEval.triggeredThresholds).toEqual([50, 80, 100]);

    // Monthly report in Vietnamese: transfers excluded, Vietnamese insights & labels
    const report = generateMonthlyReport({
      monthKey: '2026-12',
      accounts,
      transactions: txs,
      categories: DEFAULT_CATEGORIES,
      budgets: [foodBudget],
      locale: 'vi',
    });

    expect(report.totalIncome).toBe(22_500_000);
    expect(report.totalExpenses).toBe(3_155_000); // excludes 2M internal transfer!
    expect(report.netCashFlow).toBe(19_345_000);
    expect(report.monthLabel).toBe('Tháng 12, 2026');
    expect(report.weeklyTrends[0].weekLabel).toBe('Tuần 1');
    expect(report.insights.some((i) => i.title.includes('chiếm'))).toBe(true);

    // Printable PDF in Vietnamese
    const htmlVi = buildPrintableMonthlyReportHtml(report, 'vi');
    expect(htmlVi).toContain('<html lang="vi">');
    expect(htmlVi).toContain('Báo cáo tài chính tháng');

    // Anomaly detection in Vietnamese
    const alertsVi = detectSpendingAnomalies({
      transactions: txs,
      categories: DEFAULT_CATEGORIES,
      config: DEFAULT_ANOMALY_CONFIG,
      referenceDate: new Date(2026, 11, 14, 16, 0, 0),
      locale: 'vi',
    });
    expect(alertsVi.length).toBeGreaterThan(0);
    expect(alertsVi[0].title).toContain('Giao dịch');

    // Diacritic-insensitive search normalization check
    expect(normalizeText('Phở sáng').includes(normalizeText('pho'))).toBe(true);
    expect(normalizeText('Cà phê sữa đá').includes(normalizeText('ca phe'))).toBe(true);

    // Vietnamese NLP Quick Add parsing check
    const draft = parseQuickNaturalInput('Ăn sáng phở 35k hôm nay bằng MB Bank', accounts, DEFAULT_CATEGORIES);
    expect(draft.amount).toBe(35_000);
    expect(draft.categoryId).toBe('exp_food');
    expect(draft.accountId).toBe('acc_mb');
    expect(draft.merchant.toLowerCase()).not.toContain('hôm nay');
  });
});
