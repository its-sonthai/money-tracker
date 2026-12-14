import { describe, expect, it } from 'vitest';
import {
  buildPrintableMonthlyReportHtml,
  checkDuplicateTransaction,
  computeNetWorthOverview,
  DEFAULT_ANOMALY_CONFIG,
  DEFAULT_CATEGORIES,
  detectSpendingAnomalies,
  evaluateAllBudgets,
  exportTransactionsToCsv,
  generateMonthlyReport,
  groupTransactionsForDisplay,
  normalizeText,
  parseBankStatementCsv,
  type Account,
  type Budget,
  type Transaction,
} from '../index.ts';

function generateSyntheticDataset(count: number): {
  accounts: Account[];
  budgets: Budget[];
  transactions: Transaction[];
} {
  const accounts: Account[] = [
    {
      id: 'acc_vcb',
      name: 'Vietcombank',
      bankCode: 'VCB',
      accountType: 'bank',
      currency: 'VND',
      openingBalance: 20_000_000,
      balanceSource: 'manual',
      syncStatus: 'manual',
      color: '#059669',
      icon: 'landmark',
      includeInNetWorth: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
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
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const budgets: Budget[] = [
    {
      id: 'bud_total',
      name: 'Monthly Total',
      periodType: 'monthly',
      amountLimit: 25_000_000,
      currency: 'VND',
      alertThresholds: [50, 80, 100],
      alertsEnabled: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'bud_food',
      name: 'Food & Drinks',
      periodType: 'monthly',
      categoryId: 'exp_food',
      amountLimit: 5_000_000,
      currency: 'VND',
      alertThresholds: [50, 80, 100],
      alertsEnabled: true,
      createdAt: '',
      updatedAt: '',
    },
  ];

  const merchants = ['Phở Bò Hà Nội', 'Highlands Coffee', 'GrabFood', 'WinMart', 'Xanh SM', 'Shopee Mall'];
  const cats = ['exp_food', 'exp_food', 'exp_food', 'exp_groceries', 'exp_transport', 'exp_shopping'];
  const baseMs = new Date(2026, 11, 14, 12, 0, 0).getTime();

  const transactions: Transaction[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const isIncome = i % 25 === 0;
    const mIdx = i % merchants.length;
    const occurredAt = new Date(baseMs - (i % 90) * 86_400_000 - (i % 60) * 60_000).toISOString();
    transactions[i] = {
      id: `perf_${i}`,
      accountId: i % 2 === 0 ? 'acc_vcb' : 'acc_mb',
      kind: isIncome ? 'income' : 'expense',
      direction: isIncome ? 'inflow' : 'outflow',
      amount: isIncome ? 20_000_000 : 25_000 + (i % 50) * 5_000,
      currency: 'VND',
      occurredAt,
      merchant: isIncome ? 'Công ty TNHH Tech Viet' : merchants[mIdx],
      rawDescription: isIncome ? 'THANH TOAN LUONG' : `POS ${merchants[mIdx]} #${i}`,
      categoryId: isIncome ? 'inc_salary' : cats[mIdx],
      categoryStatus: 'confirmed',
      note: i % 5 === 0 ? 'Ăn trưa đồng nghiệp' : '',
      tags: i % 10 === 0 ? ['office'] : [],
      attachments: [],
      source: 'manual',
      fingerprint: `fp_perf_${i}`,
      createdAt: occurredAt,
      updatedAt: occurredAt,
    };
  }
  return { accounts, budgets, transactions };
}

function measureMs<T>(fn: () => T): { ms: number; result: T } {
  const start = performance.now();
  const result = fn();
  return { ms: Number((performance.now() - start).toFixed(2)), result };
}

describe('Phase 8 — Core Performance Benchmarks (100 / 1,000 / 10,000 / 50,000 txns)', () => {
  const sizes = [100, 1_000, 10_000, 50_000];

  for (const n of sizes) {
    it(`benchmarks ${n.toLocaleString()} transactions across core financial operations`, () => {
      const { accounts, budgets, transactions } = generateSyntheticDataset(n);
      const refDate = new Date(2026, 11, 14, 15, 0, 0);

      const nw = measureMs(() => computeNetWorthOverview(accounts, transactions));
      const report = measureMs(() =>
        generateMonthlyReport({
          monthKey: '2026-12',
          accounts,
          transactions,
          categories: DEFAULT_CATEGORIES,
          budgets,
          locale: 'vi',
        })
      );
      const bud = measureMs(() => evaluateAllBudgets(budgets, transactions, refDate));
      const anom = measureMs(() =>
        detectSpendingAnomalies({
          transactions,
          categories: DEFAULT_CATEGORIES,
          config: DEFAULT_ANOMALY_CONFIG,
          referenceDate: refDate,
          locale: 'vi',
        })
      );
      const grp = measureMs(() => groupTransactionsForDisplay(transactions));
      const search = measureMs(() => {
        const q = normalizeText('pho bo');
        return transactions.filter((t) => normalizeText(t.merchant).includes(q));
      });
      const csvExp = measureMs(() => exportTransactionsToCsv(transactions, accounts, DEFAULT_CATEGORIES));
      const csvImp = n <= 10_000 ? measureMs(() => parseBankStatementCsv(csvExp.result)) : { ms: -1, result: null };
      const pdfHtml = measureMs(() => buildPrintableMonthlyReportHtml(report.result, 'vi'));
      const dedup = measureMs(() =>
        checkDuplicateTransaction(
          {
            accountId: 'acc_vcb',
            direction: 'outflow',
            amount: 35_000,
            occurredAt: refDate.toISOString(),
            rawDescription: 'POS NEW COFFEE',
          },
          transactions
        )
      );

      const heapMb = Number((process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(1));
      console.log(
        `[PERF n=${n}] netWorth=${nw.ms}ms | report=${report.ms}ms | budgets=${bud.ms}ms | anomalies=${anom.ms}ms | group=${grp.ms}ms | search=${search.ms}ms | csvExport=${csvExp.ms}ms | csvImport=${csvImp.ms}ms | pdfHtml=${pdfHtml.ms}ms | dedup=${dedup.ms}ms | heap=${heapMb}MB`
      );

      expect(nw.result.accounts).toHaveLength(2);
      expect(report.result.dailyTrends).toHaveLength(31);
      expect(bud.result).toHaveLength(2);
      expect(pdfHtml.result.length).toBeGreaterThan(200);
    }, 30_000);
  }
});
