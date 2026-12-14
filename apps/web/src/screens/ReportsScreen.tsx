import React, { useMemo, useState } from 'react';
import {
  Download,
  FileText,
  Printer,
  Repeat,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildPrintableMonthlyReportHtml,
  exportTransactionsToCsv,
  toMonthKey,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { AppSelect } from '../components/AppSelect.tsx';
import { formatLocalizedMonth } from '../i18n/translations.ts';
import { exportPrintablePdfReport, exportTextFile } from '../utils/fileExport.ts';

function getRecentMonthKeys(count: number): string[] {
  const now = new Date();
  const keys: string[] = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  }
  return keys;
}

export const ReportsScreen: React.FC = () => {
  const {
    state,
    t,
    lang,
    catLabel,
    getReportForMonth,
    updateNotificationSettings,
    recordAudit,
    isBalanceHidden,
    formatMoney,
  } = useMoneyTracker();
  const monthOptions = useMemo(() => {
    const set = new Set<string>(getRecentMonthKeys(6));
    for (const tx of state.transactions) {
      if (!tx.deletedAt) {
        const mk = toMonthKey(tx.occurredAt);
        if (/^\d{4}-\d{2}$/.test(mk)) set.add(mk);
      }
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [state.transactions]);
  const [selectedMonth, setSelectedMonth] = useState(monthOptions[0]);
  const [trendMode, setTrendMode] = useState<'daily' | 'weekly'>('daily');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const report = useMemo(() => getReportForMonth(selectedMonth), [getReportForMonth, selectedMonth]);
  const monthLabel = formatLocalizedMonth(selectedMonth, lang);

  const handleExportCsv = async () => {
    const monthTxs = state.transactions.filter(
      (tx) => !tx.deletedAt && toMonthKey(tx.occurredAt) === selectedMonth
    );
    const csv = exportTransactionsToCsv(monthTxs, state.accounts, state.categories);
    await exportTextFile({
      fileName: `money-tracker-${selectedMonth}.csv`,
      mimeType: 'text/csv',
      content: csv,
      dialogTitle: `CSV — ${monthLabel}`,
    });
    recordAudit('CSV_EXPORTED', 'report', `Exported CSV report for ${selectedMonth}.`);
    setExportNotice(
      lang === 'vi'
        ? `Đã xuất file CSV cho ${monthLabel} (${monthTxs.length} giao dịch).`
        : `Exported CSV for ${monthLabel} (${monthTxs.length} transactions).`
    );
    window.setTimeout(() => setExportNotice(null), 4000);
  };

  const handleExportPdf = async () => {
    const html = buildPrintableMonthlyReportHtml(report, lang);
    await exportPrintablePdfReport({
      jobName: `Money Tracker — ${selectedMonth}`,
      fallbackFileName: `money-tracker-report-${selectedMonth}.html`,
      html,
    });
    recordAudit('PDF_REPORT_GENERATED', 'report', `Generated printable PDF report for ${selectedMonth}.`);
    setExportNotice(
      lang === 'vi'
        ? `Đã mở bản in / lưu PDF cho ${monthLabel}.`
        : `Opened printable PDF report for ${monthLabel}.`
    );
    window.setTimeout(() => setExportNotice(null), 4000);
  };

  const localizedCatName = (categoryId: string, fallback: string) => {
    const cat = state.categories.find((c) => c.id === categoryId);
    return cat ? catLabel(cat) : fallback;
  };

  return (
    <div className="space-y-6">
      {/* Header & Export Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t.reportsTitle}</h1>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5">
            <AppSelect
              compact
              title={t.reportsTitle}
              value={selectedMonth}
              onChange={setSelectedMonth}
              className="!bg-[var(--bg-surface)] rounded-xl px-3 py-2 text-xs font-semibold"
              options={monthOptions.map((mk) => ({
                value: mk,
                label: formatLocalizedMonth(mk, lang),
                sublabel: mk,
              }))}
            />
          </div>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold surface-card hover:border-emerald-500/40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t.exportCsvFree}
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> {t.exportPdf}
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 text-xs font-medium text-emerald-500">
          {exportNotice}
        </div>
      )}

      {/* 6 Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          {
            label: t.openingBalance,
            value: formatMoney(report.openingBalance, { compact: true, maskStyle: 'short' }),
            tone: '',
          },
          {
            label: t.totalIncome,
            value: formatMoney(report.totalIncome, { compact: true, maskStyle: 'short' }),
            tone: 'text-emerald-500',
          },
          {
            label: t.totalExpenses,
            value: formatMoney(report.totalExpenses, { compact: true, maskStyle: 'short' }),
            tone: 'text-rose-500',
          },
          {
            label: t.netCashFlow,
            value: formatMoney(report.netCashFlow, {
              compact: true,
              signed: true,
              maskStyle: 'short',
            }),
            tone: report.netCashFlow >= 0 ? 'text-emerald-500' : 'text-rose-500',
          },
          {
            label: t.closingBalance,
            value: formatMoney(report.closingBalance, { compact: true, maskStyle: 'short' }),
            tone: '',
          },
          {
            label: t.savingsRate,
            value: isBalanceHidden ? '***' : `${report.savingsRate}%`,
            tone:
              report.savingsRate >= 20
                ? 'text-emerald-500'
                : report.savingsRate < 0
                  ? 'text-rose-500'
                  : '',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-card rounded-2xl p-4">
            <div className="text-[11px] text-[var(--text-tertiary)] font-medium">{kpi.label}</div>
            <div className={`text-lg font-bold tabular-nums mt-1 ${kpi.tone}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Spending Trends + Highlight Callouts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 surface-card rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold">
                {t.spendingTrends} ({monthLabel})
              </h2>
              <p className="text-xs text-[var(--text-tertiary)]">{t.excludesTransfers}</p>
            </div>
            <div className="inline-flex p-1 rounded-xl surface-subtle text-xs shrink-0">
              <button
                type="button"
                onClick={() => setTrendMode('daily')}
                className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap cursor-pointer ${
                  trendMode === 'daily' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-secondary)]'
                }`}
              >
                {t.daily}
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('weekly')}
                className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap cursor-pointer ${
                  trendMode === 'weekly' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-secondary)]'
                }`}
              >
                {t.weekly}
              </button>
            </div>
          </div>

          {report.totalExpenses === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[var(--text-tertiary)] text-center px-6">
              {t.emptyChartHint}
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                {trendMode === 'daily' ? (
                  <AreaChart data={report.dailyTrends} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10B981" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#10B981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      minTickGap={18}
                      interval="preserveStartEnd"
                      tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        isBalanceHidden
                          ? '***'
                          : v >= 1_000_000
                            ? `${(v / 1_000_000).toFixed(1)}M`
                            : `${Math.round(v / 1_000)}k`
                      }
                      tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                    />
                    <Tooltip
                      formatter={(v: number) => formatMoney(v)}
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="expense"
                      name={t.expense}
                      stroke="#10B981"
                      strokeWidth={2}
                      fill="url(#expGrad)"
                    />
                  </AreaChart>
                ) : (
                  <BarChart data={report.weeklyTrends} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <XAxis
                      dataKey="weekLabel"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        isBalanceHidden
                          ? '***'
                          : v >= 1_000_000
                            ? `${(v / 1_000_000).toFixed(1)}M`
                            : `${Math.round(v / 1_000)}k`
                      }
                      tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                    />
                    <Tooltip
                      formatter={(v: number) => formatMoney(v)}
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="expense" name={t.expense} fill="#10B981" radius={[8, 8, 0, 0]} maxBarSize={42} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Highlights + Insights */}
        <div className="lg:col-span-4 space-y-4">
          <div className="surface-card rounded-3xl p-5 space-y-3">
            <h2 className="text-sm font-semibold">{t.keyHighlights}</h2>
            <div className="rounded-2xl surface-subtle p-3.5">
              <div className="text-[11px] text-[var(--text-tertiary)]">{t.highestSpendingDay}</div>
              {report.highestSpendingDay ? (
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-xs font-semibold tabular-nums">
                    {report.highestSpendingDay.day}
                  </span>
                  <span className="text-sm font-bold text-rose-500 tabular-nums">
                    {formatMoney(report.highestSpendingDay.amount)}
                  </span>
                </div>
              ) : (
                <div className="text-xs text-[var(--text-secondary)] mt-1">{t.noSpendYet}</div>
              )}
            </div>
            <div className="rounded-2xl surface-subtle p-3.5">
              <div className="text-[11px] text-[var(--text-tertiary)]">{t.mostExpensiveCategory}</div>
              {report.mostExpensiveCategory ? (
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold truncate">
                    {localizedCatName(
                      report.mostExpensiveCategory.categoryId,
                      report.mostExpensiveCategory.categoryName
                    )}{' '}
                    ({report.mostExpensiveCategory.percentage}%)
                  </span>
                  <span className="text-sm font-bold tabular-nums shrink-0">
                    {formatMoney(report.mostExpensiveCategory.amount)}
                  </span>
                </div>
              ) : (
                <div className="text-xs text-[var(--text-secondary)] mt-1">{t.noSpendYet}</div>
              )}
            </div>
          </div>

          <div className="surface-card rounded-3xl p-5 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-semibold">{t.monthlyInsights}</h2>
            </div>
            {report.insights.length === 0 ? (
              <p className="text-xs text-[var(--text-tertiary)]">{t.emptyInsightsHint}</p>
            ) : (
              report.insights.map((ins) => (
                <div key={ins.id} className="rounded-xl surface-subtle p-3 text-xs">
                  <div className="font-semibold flex items-center gap-1.5">
                    {ins.tone === 'positive' ? (
                      <TrendingDown className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <TrendingUp className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    )}
                    <span>{ins.title}</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1">{ins.detail}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Expense & Income Breakdown Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 surface-card rounded-3xl p-5">
          <h2 className="text-sm font-semibold mb-3">{t.expenseBreakdown}</h2>
          {report.expenseBreakdown.length === 0 ? (
            <p className="text-xs text-[var(--text-tertiary)] py-4">{t.noExpenseMonth}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-[var(--text-tertiary)] border-b border-[var(--border-hairline)]">
                  <tr>
                    <th className="text-left pb-2.5 font-medium">{t.colCategory}</th>
                    <th className="text-right pb-2.5 font-medium">{t.colAmount}</th>
                    <th className="text-right pb-2.5 font-medium">{t.colShare}</th>
                    <th className="text-right pb-2.5 font-medium">{t.colVsLastMonth}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {report.expenseBreakdown.map((row) => (
                    <tr key={row.categoryId}>
                      <td className="py-2.5 font-medium flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: row.color }}
                        />
                        <span>{localizedCatName(row.categoryId, row.categoryName)}</span>
                      </td>
                      <td className="py-2.5 text-right font-semibold tabular-nums">
                        {formatMoney(row.amount)}
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-[var(--text-secondary)]">
                        {row.percentage}%
                      </td>
                      <td className="py-2.5 text-right tabular-nums">
                        {row.changePercent === null ? (
                          <span className="text-[var(--text-tertiary)]">{t.newBadge}</span>
                        ) : (
                          <span
                            className={
                              row.changePercent > 0
                                ? 'text-rose-500 font-semibold'
                                : 'text-emerald-500 font-semibold'
                            }
                          >
                            {row.changePercent > 0 ? '+' : ''}
                            {row.changePercent}%
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="surface-card rounded-3xl p-5">
            <h2 className="text-sm font-semibold mb-3">{t.incomeBreakdown}</h2>
            {report.incomeBreakdown.length === 0 ? (
              <p className="text-xs text-[var(--text-tertiary)]">{t.noIncomeMonth}</p>
            ) : (
              <div className="space-y-2.5">
                {report.incomeBreakdown.map((item) => (
                  <div key={item.categoryId} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-medium">
                        {localizedCatName(item.categoryId, item.categoryName)}
                      </span>
                    </div>
                    <span className="font-semibold text-emerald-500 tabular-nums">
                      {isBalanceHidden
                        ? formatMoney(item.amount)
                        : `+${formatMoney(item.amount)} (${item.percentage}%)`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card rounded-3xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Repeat className="w-4 h-4 text-blue-500" />
              <h2 className="text-sm font-semibold">{t.recurringTitle}</h2>
            </div>
            {report.recurringTransactions.length === 0 ? (
              <p className="text-xs text-[var(--text-tertiary)]">{t.recurringEmpty}</p>
            ) : (
              <div className="space-y-2">
                {report.recurringTransactions.map((rec) => (
                  <div
                    key={rec.merchant}
                    className="rounded-xl surface-subtle px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold">{rec.merchant}</div>
                      <div className="text-[11px] text-[var(--text-tertiary)]">
                        {rec.occurrences} {t.cyclesDetected}
                      </div>
                    </div>
                    <div className="font-semibold tabular-nums">
                      {isBalanceHidden ? formatMoney(rec.averageAmount) : `~${formatMoney(rec.averageAmount)}`}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Report Delivery Preferences */}
      <div className="surface-card rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <FileText className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold">{t.reportDeliveryTitle}</h3>
            <p className="text-xs text-[var(--text-tertiary)]">{t.reportDeliverySub}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={state.notificationSettings.monthlyReportNotificationEnabled}
              onChange={(e) =>
                updateNotificationSettings({ monthlyReportNotificationEnabled: e.target.checked })
              }
              className="accent-emerald-500"
            />
            <span>{t.pushWhenReady}</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={state.notificationSettings.emailReportConsent}
              onChange={(e) => updateNotificationSettings({ emailReportConsent: e.target.checked })}
              className="accent-emerald-500"
            />
            <span>{t.optInEmail}</span>
          </label>
        </div>
      </div>
    </div>
  );
};
