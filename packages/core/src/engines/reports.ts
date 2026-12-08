import type {
  Account,
  Budget,
  BudgetEvaluation,
  Category,
  Transaction,
} from '../types/index.ts';
import { formatVND, normalizeText, toDayKey, toMonthKey } from '../utils/format.ts';
import { evaluateAllBudgets } from './budgets.ts';
import { isCountableExpense, isCountableIncome } from './ledger.ts';

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
  amount: number;
  percentage: number;
  previousMonthAmount: number;
  changePercent: number | null;
  transactionCount: number;
}

export interface DailySpendPoint {
  day: string; // YYYY-MM-DD
  label: string; // e.g. "08"
  expense: number;
  income: number;
}

export interface WeeklySpendPoint {
  weekLabel: string;
  expense: number;
  income: number;
}

export interface MonthlyComparisonPoint {
  monthKey: string; // YYYY-MM
  label: string;    // e.g. "Oct", "Nov", "Dec"
  income: number;
  expense: number;
  netCashFlow: number;
}

export interface RecurringCandidate {
  merchant: string;
  categoryId?: string;
  averageAmount: number;
  occurrences: number;
  estimatedCadence: 'monthly' | 'weekly';
  lastOccurredAt: string;
}

export interface FinancialInsight {
  id: string;
  tone: 'positive' | 'neutral' | 'attention';
  title: string;
  detail: string;
}

export interface MonthlyFinancialReport {
  monthKey: string;
  monthLabel: string;
  previousMonthKey: string;
  openingBalance: number;
  totalIncome: number;
  totalExpenses: number;
  netCashFlow: number;
  closingBalance: number;
  savingsRate: number; // percentage
  previousMonthExpenses: number;
  previousMonthIncome: number;
  previousSavingsRate: number;
  expenseChangePercent: number | null;
  savingsRateDeltaPoints: number;
  expenseBreakdown: CategoryBreakdownItem[];
  incomeBreakdown: CategoryBreakdownItem[];
  dailyTrends: DailySpendPoint[];
  weeklyTrends: WeeklySpendPoint[];
  monthlyComparisons: MonthlyComparisonPoint[];
  highestSpendingDay: { day: string; amount: number } | null;
  mostExpensiveCategory: CategoryBreakdownItem | null;
  budgetPerformance: BudgetEvaluation[];
  exceededBudgets: BudgetEvaluation[];
  insights: FinancialInsight[];
  recurringTransactions: RecurringCandidate[];
}

function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y, m - 2, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatShortMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
}

export function detectRecurringTransactions(transactions: Transaction[]): RecurringCandidate[] {
  const activeExpenses = transactions.filter((t) => isCountableExpense(t) && t.merchant.trim().length > 1);
  const byMerchant = new Map<string, Transaction[]>();

  for (const tx of activeExpenses) {
    const key = normalizeText(tx.merchant);
    if (!key) continue;
    const list = byMerchant.get(key) ?? [];
    list.push(tx);
    byMerchant.set(key, list);
  }

  const results: RecurringCandidate[] = [];
  for (const list of byMerchant.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort(
      (a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
    );
    const avgAmount = Math.round(sorted.reduce((s, t) => s + t.amount, 0) / sorted.length);
    const amountConsistent = sorted.every((t) => Math.abs(t.amount - avgAmount) <= avgAmount * 0.2);
    if (!amountConsistent) continue;

    const gapsDays: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const gap =
        (new Date(sorted[i].occurredAt).getTime() - new Date(sorted[i - 1].occurredAt).getTime()) /
        86_400_000;
      gapsDays.push(gap);
    }
    const avgGap = gapsDays.reduce((s, g) => s + g, 0) / gapsDays.length;
    if (avgGap >= 24 && avgGap <= 36) {
      results.push({
        merchant: sorted[sorted.length - 1].merchant,
        categoryId: sorted[sorted.length - 1].categoryId,
        averageAmount: avgAmount,
        occurrences: sorted.length,
        estimatedCadence: 'monthly',
        lastOccurredAt: sorted[sorted.length - 1].occurredAt,
      });
    } else if (avgGap >= 5 && avgGap <= 9 && sorted.length >= 3) {
      results.push({
        merchant: sorted[sorted.length - 1].merchant,
        categoryId: sorted[sorted.length - 1].categoryId,
        averageAmount: avgAmount,
        occurrences: sorted.length,
        estimatedCadence: 'weekly',
        lastOccurredAt: sorted[sorted.length - 1].occurredAt,
      });
    }
  }

  return results.sort((a, b) => b.averageAmount - a.averageAmount);
}

/**
 * Generates an accurate monthly financial report strictly computed from ledger transactions.
 * Zero invented or hardcoded insights.
 */
export function generateMonthlyReport(params: {
  monthKey: string; // YYYY-MM
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
}): MonthlyFinancialReport {
  const { monthKey, accounts, transactions, categories, budgets } = params;
  const previousMonthKey = getPreviousMonthKey(monthKey);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const [year, month] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const monthStart = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);
  const daysInMonth = monthEnd.getDate();

  const activeAccountIds = new Set(
    accounts.filter((a) => !a.isArchived && a.includeInNetWorth).map((a) => a.id)
  );
  const baseOpening = accounts
    .filter((a) => !a.isArchived && a.includeInNetWorth)
    .reduce((sum, a) => sum + Math.round(a.openingBalance), 0);

  // Opening balance = base opening + all net ledger changes strictly before monthStart
  let priorNetDelta = 0;
  let monthNetLedgerDelta = 0;

  let totalIncome = 0;
  let totalExpenses = 0;
  let previousMonthIncome = 0;
  let previousMonthExpenses = 0;

  const curExpByCat = new Map<string, { amount: number; count: number }>();
  const prevExpByCat = new Map<string, number>();
  const curIncByCat = new Map<string, { amount: number; count: number }>();
  const prevIncByCat = new Map<string, number>();

  const dailyMap = new Map<string, { expense: number; income: number }>();
  for (let d = 1; d <= daysInMonth; d++) {
    const dk = `${monthKey}-${String(d).padStart(2, '0')}`;
    dailyMap.set(dk, { expense: 0, income: 0 });
  }

  for (const tx of transactions) {
    if (tx.deletedAt) continue;
    const txMs = new Date(tx.occurredAt).getTime();
    const txMonth = toMonthKey(tx.occurredAt);

    if (activeAccountIds.has(tx.accountId)) {
      const signed = tx.direction === 'inflow' ? tx.amount : -tx.amount;
      if (txMs < monthStart.getTime()) {
        priorNetDelta += signed;
      } else if (txMs <= monthEnd.getTime()) {
        monthNetLedgerDelta += signed;
      }
    }

    if (txMonth === monthKey) {
      const dk = toDayKey(tx.occurredAt);
      const dayEntry = dailyMap.get(dk);

      if (isCountableExpense(tx)) {
        totalExpenses += tx.amount;
        const catId = tx.categoryId ?? 'exp_other';
        const cur = curExpByCat.get(catId) ?? { amount: 0, count: 0 };
        cur.amount += tx.amount;
        cur.count += 1;
        curExpByCat.set(catId, cur);
        if (dayEntry) dayEntry.expense += tx.amount;
      } else if (isCountableIncome(tx)) {
        totalIncome += tx.amount;
        const catId = tx.categoryId ?? 'inc_other';
        const cur = curIncByCat.get(catId) ?? { amount: 0, count: 0 };
        cur.amount += tx.amount;
        cur.count += 1;
        curIncByCat.set(catId, cur);
        if (dayEntry) dayEntry.income += tx.amount;
      }
    } else if (txMonth === previousMonthKey) {
      if (isCountableExpense(tx)) {
        previousMonthExpenses += tx.amount;
        const catId = tx.categoryId ?? 'exp_other';
        prevExpByCat.set(catId, (prevExpByCat.get(catId) ?? 0) + tx.amount);
      } else if (isCountableIncome(tx)) {
        previousMonthIncome += tx.amount;
        const catId = tx.categoryId ?? 'inc_other';
        prevIncByCat.set(catId, (prevIncByCat.get(catId) ?? 0) + tx.amount);
      }
    }
  }

  const openingBalance = baseOpening + priorNetDelta;
  const closingBalance = openingBalance + monthNetLedgerDelta;
  const netCashFlow = totalIncome - totalExpenses;
  const savingsRate =
    totalIncome > 0 ? Number((((totalIncome - totalExpenses) / totalIncome) * 100).toFixed(1)) : 0;
  const previousSavingsRate =
    previousMonthIncome > 0
      ? Number((((previousMonthIncome - previousMonthExpenses) / previousMonthIncome) * 100).toFixed(1))
      : 0;

  const expenseChangePercent =
    previousMonthExpenses > 0
      ? Number((((totalExpenses - previousMonthExpenses) / previousMonthExpenses) * 100).toFixed(1))
      : null;

  const savingsRateDeltaPoints = Number((savingsRate - previousSavingsRate).toFixed(1));

  const buildBreakdown = (
    map: Map<string, { amount: number; count: number }>,
    prevMap: Map<string, number>,
    grandTotal: number
  ): CategoryBreakdownItem[] => {
    return [...map.entries()]
      .map(([categoryId, data]) => {
        const cat = categoryMap.get(categoryId);
        const prevAmt = prevMap.get(categoryId) ?? 0;
        const changePercent =
          prevAmt > 0 ? Number((((data.amount - prevAmt) / prevAmt) * 100).toFixed(1)) : null;
        return {
          categoryId,
          categoryName: cat?.name ?? 'Other',
          color: cat?.color ?? '#64748B',
          icon: cat?.icon ?? 'circle-ellipsis',
          amount: data.amount,
          percentage: grandTotal > 0 ? Number(((data.amount / grandTotal) * 100).toFixed(1)) : 0,
          previousMonthAmount: prevAmt,
          changePercent,
          transactionCount: data.count,
        };
      })
      .sort((a, b) => b.amount - a.amount);
  };

  const expenseBreakdown = buildBreakdown(curExpByCat, prevExpByCat, totalExpenses);
  const incomeBreakdown = buildBreakdown(curIncByCat, prevIncByCat, totalIncome);

  const dailyTrends: DailySpendPoint[] = [...dailyMap.entries()].map(([day, val]) => ({
    day,
    label: day.slice(8, 10),
    expense: val.expense,
    income: val.income,
  }));

  const weeklyTrends: WeeklySpendPoint[] = [0, 1, 2, 3, 4].map((w) => {
    const slice = dailyTrends.slice(w * 7, Math.min(daysInMonth, (w + 1) * 7));
    return {
      weekLabel: `Week ${w + 1}`,
      expense: slice.reduce((s, d) => s + d.expense, 0),
      income: slice.reduce((s, d) => s + d.income, 0),
    };
  }).filter((_, i) => i * 7 < daysInMonth);

  // Build 4-month comparison window ending at monthKey
  const monthlyComparisons: MonthlyComparisonPoint[] = [];
  let cursorKey = monthKey;
  const keys: string[] = [];
  for (let i = 0; i < 4; i++) {
    keys.unshift(cursorKey);
    cursorKey = getPreviousMonthKey(cursorKey);
  }
  for (const mk of keys) {
    let inc = 0;
    let exp = 0;
    for (const tx of transactions) {
      if (tx.deletedAt || toMonthKey(tx.occurredAt) !== mk) continue;
      if (isCountableIncome(tx)) inc += tx.amount;
      else if (isCountableExpense(tx)) exp += tx.amount;
    }
    monthlyComparisons.push({
      monthKey: mk,
      label: formatShortMonth(mk),
      income: inc,
      expense: exp,
      netCashFlow: inc - exp,
    });
  }

  let highestSpendingDay: { day: string; amount: number } | null = null;
  for (const pt of dailyTrends) {
    if (pt.expense > 0 && (!highestSpendingDay || pt.expense > highestSpendingDay.amount)) {
      highestSpendingDay = { day: pt.day, amount: pt.expense };
    }
  }

  const mostExpensiveCategory = expenseBreakdown[0] ?? null;

  const budgetRefDate = new Date(year, month - 1, Math.min(daysInMonth, new Date().getDate()));
  const budgetPerformance = evaluateAllBudgets(budgets, transactions, budgetRefDate);
  const exceededBudgets = budgetPerformance.filter((b) => b.status === 'exceeded');

  // 100% Data-Derived Financial Insights
  const insights: FinancialInsight[] = [];
  if (expenseChangePercent !== null) {
    const dir = expenseChangePercent >= 0 ? 'increased' : 'decreased';
    insights.push({
      id: 'ins_mom_total',
      tone: expenseChangePercent > 10 ? 'attention' : expenseChangePercent < 0 ? 'positive' : 'neutral',
      title: `Spending ${dir} ${Math.abs(expenseChangePercent)}% vs ${formatShortMonth(previousMonthKey)}`,
      detail: `Total expenses are ${formatVND(totalExpenses)} compared to ${formatVND(previousMonthExpenses)} in ${formatShortMonth(previousMonthKey)}.`,
    });
  }

  if (mostExpensiveCategory) {
    insights.push({
      id: 'ins_top_cat',
      tone: 'neutral',
      title: `${mostExpensiveCategory.categoryName} accounts for ${mostExpensiveCategory.percentage}% of expenses`,
      detail: `You spent ${formatVND(mostExpensiveCategory.amount)} across ${mostExpensiveCategory.transactionCount} transaction${mostExpensiveCategory.transactionCount > 1 ? 's' : ''}.`,
    });
  }

  const risingCat = expenseBreakdown.find(
    (c) => c.changePercent !== null && c.changePercent >= 15 && c.amount >= 300_000
  );
  if (risingCat && risingCat.changePercent !== null) {
    insights.push({
      id: 'ins_rising_cat',
      tone: 'attention',
      title: `${risingCat.categoryName} rose ${risingCat.changePercent}% vs last month`,
      detail: `Up from ${formatVND(risingCat.previousMonthAmount)} to ${formatVND(risingCat.amount)}.`,
    });
  }

  if (totalIncome > 0 && previousMonthIncome > 0 && Math.abs(savingsRateDeltaPoints) >= 1) {
    insights.push({
      id: 'ins_savings_rate',
      tone: savingsRateDeltaPoints > 0 ? 'positive' : 'attention',
      title:
        savingsRateDeltaPoints > 0
          ? `Savings rate improved by ${savingsRateDeltaPoints} percentage points`
          : `Savings rate dropped by ${Math.abs(savingsRateDeltaPoints)} percentage points`,
      detail: `Current savings rate is ${savingsRate}% (${formatVND(netCashFlow)} net cash flow).`,
    });
  }

  const activeCategoryBudget = budgetPerformance.find((b) => b.budget.categoryId && b.remaining > 0);
  if (activeCategoryBudget) {
    insights.push({
      id: 'ins_budget_rem',
      tone: activeCategoryBudget.status === 'warning' ? 'attention' : 'positive',
      title: `${formatVND(activeCategoryBudget.remaining)} remaining in ${activeCategoryBudget.budget.name}`,
      detail: `${activeCategoryBudget.percentUsed}% used so far (${formatVND(activeCategoryBudget.spent)} / ${formatVND(activeCategoryBudget.budget.amountLimit)}).`,
    });
  }

  return {
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    previousMonthKey,
    openingBalance,
    totalIncome,
    totalExpenses,
    netCashFlow,
    closingBalance,
    savingsRate,
    previousMonthExpenses,
    previousMonthIncome,
    previousSavingsRate,
    expenseChangePercent,
    savingsRateDeltaPoints,
    expenseBreakdown,
    incomeBreakdown,
    dailyTrends,
    weeklyTrends,
    monthlyComparisons,
    highestSpendingDay,
    mostExpensiveCategory,
    budgetPerformance,
    exceededBudgets,
    insights,
    recurringTransactions: detectRecurringTransactions(transactions),
  };
}

/**
 * Exports transactions to RFC-4180 CSV (always free, never paywalled).
 */
export function exportTransactionsToCsv(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[]
): string {
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const esc = (v: string | number | undefined) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const headers = [
    'Date',
    'Account',
    'Kind',
    'Direction',
    'Amount',
    'Currency',
    'Category',
    'Merchant',
    'Note',
    'Tags',
    'Reference',
    'Source',
    'Status',
  ];

  const lines = [headers.join(',')];
  const sorted = [...transactions]
    .filter((t) => !t.deletedAt)
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  for (const tx of sorted) {
    lines.push(
      [
        esc(tx.occurredAt),
        esc(accMap.get(tx.accountId) ?? tx.accountId),
        esc(tx.kind),
        esc(tx.direction),
        esc(tx.direction === 'inflow' ? tx.amount : -tx.amount),
        esc(tx.currency),
        esc(tx.categoryId ? catMap.get(tx.categoryId) ?? tx.categoryId : 'Uncategorized'),
        esc(tx.merchant),
        esc(tx.note),
        esc(tx.tags.join(';')),
        esc(tx.referenceId ?? ''),
        esc(tx.source),
        esc(tx.categoryStatus),
      ].join(',')
    );
  }

  return lines.join('\n');
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates clean, self-contained HTML formatted for browser Save-as-PDF / Print export.
 */
export function buildPrintableMonthlyReportHtml(report: MonthlyFinancialReport): string {
  const expRows = report.expenseBreakdown
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.categoryName)}</td>
        <td style="text-align:right">${formatVND(item.amount)}</td>
        <td style="text-align:right">${item.percentage}%</td>
        <td style="text-align:right">${item.changePercent === null ? '—' : `${item.changePercent > 0 ? '+' : ''}${item.changePercent}%`}</td>
      </tr>`
    )
    .join('');

  const budgetRows = report.budgetPerformance
    .map(
      (b) => `
      <tr>
        <td>${escapeHtml(b.budget.name)}</td>
        <td style="text-align:right">${formatVND(b.budget.amountLimit)}</td>
        <td style="text-align:right">${formatVND(b.spent)}</td>
        <td style="text-align:right">${b.percentUsed}%</td>
      </tr>`
    )
    .join('');

  const insightItems = report.insights
    .map((ins) => `<li><strong>${escapeHtml(ins.title)}</strong> — ${escapeHtml(ins.detail)}</li>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Money Tracker — Monthly Report (${escapeHtml(report.monthLabel)})</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; color: #0f172a; margin: 36px; line-height: 1.5; }
    h1 { font-size: 24px; margin: 0 0 4px; }
    .sub { color: #64748b; margin-bottom: 24px; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
    .value { font-size: 18px; font-weight: 700; margin-top: 4px; }
    h2 { font-size: 15px; margin: 24px 0 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 8px 6px; border-bottom: 1px solid #f1f5f9; text-align: left; }
    th { color: #64748b; font-weight: 600; font-size: 11px; text-transform: uppercase; }
    ul { padding-left: 18px; font-size: 13px; }
    li { margin-bottom: 6px; }
    .footer { margin-top: 32px; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  </style>
</head>
<body>
  <h1>Money Tracker — Monthly Financial Report</h1>
  <div class="sub">${escapeHtml(report.monthLabel)} • Generated locally from verified ledger entries</div>
  <div class="grid">
    <div class="card"><div class="label">Opening Balance</div><div class="value">${formatVND(report.openingBalance)}</div></div>
    <div class="card"><div class="label">Total Income</div><div class="value" style="color:#059669">${formatVND(report.totalIncome)}</div></div>
    <div class="card"><div class="label">Total Expenses</div><div class="value" style="color:#dc2626">${formatVND(report.totalExpenses)}</div></div>
    <div class="card"><div class="label">Net Cash Flow</div><div class="value">${formatVND(report.netCashFlow, { signed: true })}</div></div>
    <div class="card"><div class="label">Closing Balance</div><div class="value">${formatVND(report.closingBalance)}</div></div>
    <div class="card"><div class="label">Savings Rate</div><div class="value">${report.savingsRate}%</div></div>
  </div>
  <h2>Expense Breakdown</h2>
  <table>
    <thead><tr><th>Category</th><th style="text-align:right">Amount</th><th style="text-align:right">Share</th><th style="text-align:right">vs Prev Month</th></tr></thead>
    <tbody>${expRows || '<tr><td colspan="4">No expenses recorded this month.</td></tr>'}</tbody>
  </table>
  <h2>Budget Performance</h2>
  <table>
    <thead><tr><th>Budget</th><th style="text-align:right">Limit</th><th style="text-align:right">Actual</th><th style="text-align:right">Used</th></tr></thead>
    <tbody>${budgetRows || '<tr><td colspan="4">No budgets configured.</td></tr>'}</tbody>
  </table>
  <h2>Data-Driven Insights</h2>
  <ul>${insightItems || '<li>Record additional transactions to generate month-over-month insights.</li>'}</ul>
  <div class="footer">Money Tracker • Exported locally on ${new Date().toLocaleString()} • Internal transfers are excluded from income/expense totals.</div>
</body>
</html>`;
}
