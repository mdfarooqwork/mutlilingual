import { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, type FilterParams, type TrendsResponse } from '../api.ts';
import {
  CHART_COLORS,
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  MetricTile,
  PageHeader,
} from '../components/ui.tsx';

export function TrendsPage({ filters }: { filters: FilterParams }) {
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [data, setData] = useState<TrendsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getTrends(filters, granularity)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load trends');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, granularity]);

  if (loading) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trend Analysis"
        subtitle="Time-series analysis derived strictly from real review timestamps"
        actions={
          <div className="inline-flex rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden text-xs">
            {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((g) => (
              <button
                key={g}
                onClick={() => setGranularity(g)}
                className={`px-3 py-1.5 capitalize whitespace-nowrap ${
                  granularity === g
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        }
      />

      {!data || !data.hasRealTimestamps || data.series.length === 0 ? (
        <EmptyState
          icon="alert"
          title="Insufficient historical data"
          description={
            data?.message ||
            'No valid timestamps exist in the active dataset. InsightLens never fabricates historical dates.'
          }
        />
      ) : (
        <>
          {data.summaryChange && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricTile
                label="Period Span"
                value={`${data.series.length} periods`}
                subtext={`${data.summaryChange.fromPeriod} → ${data.summaryChange.toPeriod}`}
              />
              <MetricTile
                label="Positive Share Change"
                value={`${data.summaryChange.positiveSharePpChange > 0 ? '+' : ''}${data.summaryChange.positiveSharePpChange} pp`}
                subtext="Percentage-point change"
                tone={data.summaryChange.positiveSharePpChange >= 0 ? 'positive' : 'negative'}
              />
              <MetricTile
                label="Negative Share Change"
                value={`${data.summaryChange.negativeSharePpChange > 0 ? '+' : ''}${data.summaryChange.negativeSharePpChange} pp`}
                subtext="Percentage-point change"
                tone={data.summaryChange.negativeSharePpChange <= 0 ? 'positive' : 'negative'}
              />
              <MetricTile
                label="Dated Reviews"
                value={data.datedReviewCount.toLocaleString()}
                subtext={`${data.undatedReviewCount} undated excluded`}
              />
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Sentiment Share Over Time (%)
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.series} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="positivePct" stroke={CHART_COLORS.positive} strokeWidth={2} name="Positive %" />
                  <Line type="monotone" dataKey="mixedPct" stroke={CHART_COLORS.mixed} strokeWidth={2} name="Mixed %" />
                  <Line type="monotone" dataKey="negativePct" stroke={CHART_COLORS.negative} strokeWidth={2} name="Negative %" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Aspect Trajectories (Negative Share Δ)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Aspect</th>
                    <th className="px-4 py-2.5 font-medium text-right">Mentions</th>
                    <th className="px-4 py-2.5 font-medium text-right">Periods</th>
                    <th className="px-4 py-2.5 font-medium text-right">Neg Share Δ (pp)</th>
                    <th className="px-4 py-2.5 font-medium">Direction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.aspectTrajectories.map((t) => (
                    <tr key={t.aspect}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">{t.aspect}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{t.totalMentions}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{t.periods}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {t.negSharePpChange !== null ? `${t.negSharePpChange > 0 ? '+' : ''}${t.negSharePpChange} pp` : '—'}
                      </td>
                      <td className="px-4 py-2.5 capitalize">
                        <span
                          className={
                            t.direction === 'worsening'
                              ? 'text-rose-600 dark:text-rose-400 font-medium'
                              : t.direction === 'improving'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : 'text-slate-500'
                          }
                        >
                          {t.direction.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
