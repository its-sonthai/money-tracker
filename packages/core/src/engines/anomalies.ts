import type {
  AnomalyAlert,
  AnomalyConfig,
  AppLanguage,
  Category,
  Transaction,
} from '../types/index.ts';
import { formatVND, toDayKey, toMonthKey } from '../utils/format.ts';
import { isCountableExpense } from './ledger.ts';

export const DEFAULT_ANOMALY_CONFIG: AnomalyConfig = {
  enabled: true,
  dailySpikeMultiplier: 2.5,
  singleTxThreshold: 1_500_000,
  categorySpikeMultiplier: 1.75,
  burstWindowMinutes: 90,
  burstCountThreshold: 3,
  burstMinTotal: 1_000_000,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:30',
  excludedCategoryIds: ['exp_housing', 'exp_bills'],
};

function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function isWithinQuietHours(config: AnomalyConfig, now: Date = new Date()): boolean {
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = parseHHMM(config.quietHoursStart);
  const end = parseHHMM(config.quietHoursEnd);

  if (start === end) return false;
  if (start < end) {
    return cur >= start && cur < end;
  }
  // Crosses midnight (e.g., 22:00 -> 07:30)
  return cur >= start || cur < end;
}

/**
 * Computes statistical & threshold-based unusual spending alerts strictly from real transaction history.
 * Respects enabled flag, excluded categories, and dismissed alert IDs.
 */
export function detectSpendingAnomalies(params: {
  transactions: Transaction[];
  categories: Category[];
  config: AnomalyConfig;
  dismissedIds?: string[];
  referenceDate?: Date;
  locale?: AppLanguage;
  categoryNameResolver?: (category: Category) => string;
}): AnomalyAlert[] {
  const { transactions, categories, config, dismissedIds = [] } = params;
  if (!config.enabled) return [];

  const isVi = params.locale === 'vi';
  const refDate = params.referenceDate ?? new Date();
  const refDayKey = toDayKey(refDate.toISOString());
  const refMonthKey = toMonthKey(refDate.toISOString());
  const dismissedSet = new Set(dismissedIds);
  const excludedSet = new Set(config.excludedCategoryIds);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const getCatName = (catId?: string, fallback?: string) => {
    const cat = catId ? categoryMap.get(catId) : undefined;
    if (!cat) return fallback ?? (isVi ? 'Chi tiêu' : 'Spending');
    return params.categoryNameResolver ? params.categoryNameResolver(cat) : cat.name;
  };

  const eligibleExpenses = transactions.filter(
    (t) =>
      isCountableExpense(t) &&
      (!t.categoryId || !excludedSet.has(t.categoryId))
  );

  if (eligibleExpenses.length === 0) return [];

  const alerts: AnomalyAlert[] = [];

  // 1. Rolling Daily Average & Statistical Z-Score Check (last 30 days excluding refDay)
  const dayTotals = new Map<string, { total: number; ids: string[] }>();
  for (const tx of eligibleExpenses) {
    const dk = toDayKey(tx.occurredAt);
    const entry = dayTotals.get(dk) ?? { total: 0, ids: [] };
    entry.total += tx.amount;
    entry.ids.push(tx.id);
    dayTotals.set(dk, entry);
  }

  const refDayEntry = dayTotals.get(refDayKey);
  const pastDays: number[] = [];
  for (let i = 1; i <= 30; i++) {
    const d = new Date(refDate.getTime() - i * 86_400_000);
    const dk = toDayKey(d.toISOString());
    const val = dayTotals.get(dk)?.total;
    if (val && val > 0) pastDays.push(val);
  }

  if (refDayEntry && pastDays.length >= 3) {
    const mean = pastDays.reduce((s, v) => s + v, 0) / pastDays.length;
    const variance =
      pastDays.reduce((s, v) => s + (v - mean) ** 2, 0) / pastDays.length;
    const stdDev = Math.sqrt(variance);
    const zScore = stdDev > 0 ? (refDayEntry.total - mean) / stdDev : 0;
    const ratio = mean > 0 ? refDayEntry.total / mean : 0;

    if (
      (ratio >= config.dailySpikeMultiplier || zScore >= 2.2) &&
      refDayEntry.total >= Math.max(500_000, mean * 1.5)
    ) {
      const id = `anom_daily_${refDayKey}`;
      alerts.push({
        id,
        type: 'daily_spike',
        severity: ratio >= 4 || zScore >= 3 ? 'high' : 'warning',
        title: isVi ? 'Phát hiện chi tiêu trong ngày tăng đột biến' : 'Unusual daily spending detected',
        message: isVi
          ? `Bạn đã chi ${formatVND(refDayEntry.total)} hôm nay — cao gấp ${ratio.toFixed(1)}× mức trung bình ngày (${formatVND(mean)}).`
          : `You spent ${formatVND(refDayEntry.total)} today — ${ratio.toFixed(1)}× higher than your active-day average of ${formatVND(mean)}.`,
        observedAmount: refDayEntry.total,
        baselineAmount: Math.round(mean),
        comparisonRatio: Number(ratio.toFixed(2)),
        relatedTransactionIds: refDayEntry.ids,
        detectedAt: refDate.toISOString(),
        suggestedActions: isVi
          ? [
              'Kiểm tra các giao dịch hôm nay',
              'Đổi phân loại nếu có khoản hoàn ứng hoặc chuyển khoản',
              'Điều chỉnh ngưỡng cảnh báo ngày',
            ]
          : [
              'Review today’s transactions',
              'Reclassify if any item is a reimbursable or transfer',
              'Adjust daily anomaly threshold',
            ],
        dismissed: dismissedSet.has(id),
      });
    }
  }

  // 2. Single Large Transaction Threshold (within last 7 days)
  const sevenDaysAgoMs = refDate.getTime() - 7 * 86_400_000;
  for (const tx of eligibleExpenses) {
    const txMs = new Date(tx.occurredAt).getTime();
    if (txMs < sevenDaysAgoMs || txMs > refDate.getTime() + 86_400_000) continue;
    if (tx.amount >= config.singleTxThreshold) {
      const catName = getCatName(tx.categoryId, isVi ? 'Chi tiêu' : 'Spending');
      const id = `anom_single_${tx.id}`;
      const ratio = tx.amount / Math.max(1, config.singleTxThreshold);
      alerts.push({
        id,
        type: 'single_large_tx',
        severity: tx.amount >= config.singleTxThreshold * 2 ? 'high' : 'warning',
        title: isVi ? `Giao dịch ${catName} giá trị lớn` : `Large ${catName} transaction`,
        message: isVi
          ? `Bạn đã chi ${formatVND(tx.amount)} tại ${tx.merchant || 'cửa hàng'} (${catName}), vượt ngưỡng cảnh báo ${formatVND(config.singleTxThreshold)}.`
          : `You spent ${formatVND(tx.amount)} at ${tx.merchant || 'a merchant'} (${catName}), exceeding your ${formatVND(config.singleTxThreshold)} alert threshold.`,
        observedAmount: tx.amount,
        baselineAmount: config.singleTxThreshold,
        comparisonRatio: Number(ratio.toFixed(2)),
        relatedTransactionIds: [tx.id],
        categoryId: tx.categoryId,
        detectedAt: tx.occurredAt,
        suggestedActions: isVi
          ? [
              'Kiểm tra lại cửa hàng & hóa đơn',
              'Loại trừ danh mục này nếu đây là khoản chi định kỳ',
              'Bỏ qua cảnh báo này',
            ]
          : [
              'Verify merchant & receipt',
              'Exclude this category if expected',
              'Ignore this alert',
            ],
        dismissed: dismissedSet.has(id),
      });
    }
  }

  // 3. Category Monthly Spike vs Prior Month(s) Average
  const byCategoryAndMonth = new Map<string, Map<string, { total: number; ids: string[] }>>();
  for (const tx of eligibleExpenses) {
    if (!tx.categoryId) continue;
    const mk = toMonthKey(tx.occurredAt);
    const catMap = byCategoryAndMonth.get(tx.categoryId) ?? new Map();
    const cur = catMap.get(mk) ?? { total: 0, ids: [] };
    cur.total += tx.amount;
    cur.ids.push(tx.id);
    catMap.set(mk, cur);
    byCategoryAndMonth.set(tx.categoryId, catMap);
  }

  for (const [catId, monthMap] of byCategoryAndMonth.entries()) {
    const currentMonthData = monthMap.get(refMonthKey);
    if (!currentMonthData || currentMonthData.total < 500_000) continue;

    const priorTotals: number[] = [];
    for (const [mk, data] of monthMap.entries()) {
      if (mk < refMonthKey && data.total > 0) priorTotals.push(data.total);
    }
    if (priorTotals.length === 0) continue;

    const avgPrior = priorTotals.reduce((s, v) => s + v, 0) / priorTotals.length;
    const ratio = currentMonthData.total / Math.max(1, avgPrior);
    if (ratio >= config.categorySpikeMultiplier) {
      const catName = getCatName(catId, isVi ? 'Danh mục' : 'Category');
      const id = `anom_cat_${catId}_${refMonthKey}`;
      alerts.push({
        id,
        type: 'category_spike',
        severity: ratio >= 2.5 ? 'high' : 'warning',
        title: isVi ? `Chi tiêu ${catName} tăng vọt` : `${catName} spending surge`,
        message: isVi
          ? `${catName} đã đạt ${formatVND(currentMonthData.total)} tháng này — cao hơn ${Math.round((ratio - 1) * 100)}% so với trung bình các tháng trước (${formatVND(avgPrior)}).`
          : `${catName} reached ${formatVND(currentMonthData.total)} this month — ${Math.round((ratio - 1) * 100)}% above your prior monthly average (${formatVND(avgPrior)}).`,
        observedAmount: currentMonthData.total,
        baselineAmount: Math.round(avgPrior),
        comparisonRatio: Number(ratio.toFixed(2)),
        relatedTransactionIds: currentMonthData.ids,
        categoryId: catId,
        detectedAt: refDate.toISOString(),
        suggestedActions: isVi
          ? [
              `Đặt hoặc siết chặt ngân sách cho ${catName}`,
              'Kiểm tra các khoản chi lớn nhất trong danh mục',
            ]
          : [
              `Set or tighten a ${catName} budget`,
              'Inspect largest items in this category',
            ],
        dismissed: dismissedSet.has(id),
      });
    }
  }

  // 4. Rapid Burst / Velocity Detection (multiple transactions in short window within last 48h)
  const recentWindowStart = refDate.getTime() - 48 * 3_600_000;
  const recentSorted = eligibleExpenses
    .filter((t) => new Date(t.occurredAt).getTime() >= recentWindowStart)
    .sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());

  const burstWindowMs = config.burstWindowMinutes * 60_000;
  for (let i = 0; i < recentSorted.length; i++) {
    const startMs = new Date(recentSorted[i].occurredAt).getTime();
    const cluster = [recentSorted[i]];
    let sum = recentSorted[i].amount;

    for (let j = i + 1; j < recentSorted.length; j++) {
      const ms = new Date(recentSorted[j].occurredAt).getTime();
      if (ms - startMs <= burstWindowMs) {
        cluster.push(recentSorted[j]);
        sum += recentSorted[j].amount;
      } else {
        break;
      }
    }

    if (cluster.length >= config.burstCountThreshold && sum >= config.burstMinTotal) {
      const id = `anom_burst_${cluster[0].id}`;
      alerts.push({
        id,
        type: 'burst_activity',
        severity: 'warning',
        title: isVi ? 'Phát hiện nhiều giao dịch liên tiếp' : 'Multiple rapid transactions detected',
        message: isVi
          ? `${cluster.length} khoản chi tổng cộng ${formatVND(sum)} phát sinh trong vòng ${config.burstWindowMinutes} phút.`
          : `${cluster.length} expenses totaling ${formatVND(sum)} occurred within ${config.burstWindowMinutes} minutes.`,
        observedAmount: sum,
        baselineAmount: config.burstMinTotal,
        comparisonRatio: Number((sum / Math.max(1, config.burstMinTotal)).toFixed(2)),
        relatedTransactionIds: cluster.map((t) => t.id),
        detectedAt: cluster[cluster.length - 1].occurredAt,
        suggestedActions: isVi
          ? [
              'Kiểm tra xem có bị trừ tiền trùng lặp không',
              'Xác nhận tất cả giao dịch đều do bạn thực hiện',
            ]
          : [
              'Check for accidental duplicate charges',
              'Confirm all transactions belong to you',
            ],
        dismissed: dismissedSet.has(id),
      });
      break; // Emit at most one active burst alert to avoid notification fatigue
    }
  }

  return alerts.filter((a) => !a.dismissed);
}
