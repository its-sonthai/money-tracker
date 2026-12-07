import type { Budget, BudgetEvaluation, Transaction } from '../types/index.ts';
import { isCountableExpense } from './ledger.ts';

function getPeriodBounds(budget: Budget, referenceDate: Date): { start: Date; end: Date } {
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth();
  const d = referenceDate.getDate();

  switch (budget.periodType) {
    case 'daily': {
      const start = new Date(y, m, d, 0, 0, 0, 0);
      const end = new Date(y, m, d, 23, 59, 59, 999);
      return { start, end };
    }
    case 'weekly': {
      // Monday-start week
      const dayOfWeek = referenceDate.getDay(); // 0 = Sun
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const start = new Date(y, m, d + diffToMonday, 0, 0, 0, 0);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
      return { start, end };
    }
    case 'monthly': {
      const start = new Date(y, m, 1, 0, 0, 0, 0);
      const end = new Date(y, m + 1, 0, 23, 59, 59, 999);
      return { start, end };
    }
    case 'custom': {
      const start = budget.startDate
        ? new Date(`${budget.startDate}T00:00:00`)
        : new Date(y, m, 1, 0, 0, 0, 0);
      const end = budget.endDate
        ? new Date(`${budget.endDate}T23:59:59.999`)
        : new Date(y, m + 1, 0, 23, 59, 59, 999);
      return { start, end };
    }
  }
}

export function evaluateBudget(
  budget: Budget,
  transactions: Transaction[],
  referenceDate: Date = new Date()
): BudgetEvaluation {
  const { start, end } = getPeriodBounds(budget, referenceDate);
  const startMs = start.getTime();
  const endMs = end.getTime();

  let spent = 0;
  for (const tx of transactions) {
    if (!isCountableExpense(tx)) continue;
    const ms = new Date(tx.occurredAt).getTime();
    if (ms < startMs || ms > endMs) continue;
    if (budget.categoryId && tx.categoryId !== budget.categoryId) continue;
    spent += tx.amount;
  }

  const remaining = budget.amountLimit - spent;
  const percentUsed = budget.amountLimit > 0 ? Number(((spent / budget.amountLimit) * 100).toFixed(1)) : 0;

  // Estimate end-of-period spending using elapsed fraction (minimum 1 day elapsed to avoid early-day spikes)
  const totalDurationMs = Math.max(1, endMs - startMs);
  const elapsedMs = Math.max(
    24 * 60 * 60 * 1000,
    Math.min(totalDurationMs, referenceDate.getTime() - startMs)
  );
  const projectedEndOfPeriod =
    budget.periodType === 'daily'
      ? spent
      : Math.round((spent / elapsedMs) * totalDurationMs);

  const triggeredThresholds = budget.alertsEnabled
    ? [...budget.alertThresholds]
        .filter((t) => percentUsed >= t)
        .sort((a, b) => a - b)
    : [];

  const status: BudgetEvaluation['status'] =
    percentUsed >= 100 ? 'exceeded' : percentUsed >= 80 ? 'warning' : 'on_track';

  return {
    budget,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    spent,
    remaining,
    percentUsed,
    projectedEndOfPeriod,
    triggeredThresholds,
    status,
  };
}

export function evaluateAllBudgets(
  budgets: Budget[],
  transactions: Transaction[],
  referenceDate: Date = new Date()
): BudgetEvaluation[] {
  return budgets.map((b) => evaluateBudget(b, transactions, referenceDate));
}
