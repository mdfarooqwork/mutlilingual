import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import { api, type FilterParams } from '../api.ts';
import {
  CHART_COLORS,
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
} from '../components/ui.tsx';

type EmergingData = Awaited<ReturnType<typeof api.getEmergingIssues>>;

export function EmergingIssuesPage({
  filters,
  onOpenReviews,
}: {
  filters: FilterParams;
  onOpenReviews?: (patch: Partial<FilterParams>) => void;
}) {
  const [data, setData] = useState<EmergingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getEmergingIssues(filters)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load emerging issues.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters]);

  if (loading) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const severityStyle = (sev: 'Critical' | 'High' | 'Watch') => {
    if (sev === 'Critical')
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    if (sev === 'High')
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Emerging Issues & Anomaly Detection"
        subtitle={
          data.hasTimestamps
            ? `Normalized complaint rates across ${data.periodsAnalyzed} ${data.granularity} periods (z-score, IQR fence & Isolation Forest)`
            : 'Requires dated reviews across multiple periods to detect spikes'
        }
      />

      {!data.hasTimestamps ? (
        <EmptyState
          title="Insufficient time-series history"
          description={
            data.note ||
            'Upload a dataset with review dates spanning at least two periods to detect normalized complaint spikes and emotion shifts.'
          }
        />
      ) : (
        <>
          {data.note && (
            <div className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">
              {data.note}
            </div>
          )}

          {/* Complaint Spike Alerts */}
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              Aspect Complaint Spikes ({data.alerts.length})
            </h2>

            {data.alerts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-xs text-slate-500">
                No abnormal complaint-rate spikes detected in the latest period.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {data.alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {alert.aspect}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${severityStyle(
                              alert.severity
                            )}`}
                          >
                            {alert.severity}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Latest: {alert.latestPeriod}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Complaint rate:{' '}
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {alert.currentRatePct}%
                          </span>{' '}
                          vs baseline{' '}
                          <span className="font-mono">{alert.baselineRatePct}%</span>
                          {alert.pctChange !== null && (
                            <span className="ml-2 text-rose-600 dark:text-rose-400 font-mono font-medium">
                              ({alert.pctChange > 0 ? '+' : ''}
                              {alert.pctChange}%)
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 text-[11px]">
                        <div className="text-right">
                          <div className="text-slate-400">z-score</div>
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {alert.zScore}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-slate-400">IQR Flag</div>
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {alert.iqrTriggered ? 'Yes' : 'No'}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-slate-400">IsoForest</div>
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {alert.isolationScore}
                          </div>
                        </div>
                        {onOpenReviews && (
                          <button
                            onClick={() =>
                              onOpenReviews({ aspect: alert.aspect, sentiment: 'negative' })
                            }
                            className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            View Reviews
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                      <div className="lg:col-span-2 h-44">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={alert.series}
                            margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.35} />
                            <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                            <YAxis tick={{ fontSize: 10 }} unit="%" />
                            <Tooltip
                              formatter={(val) => [`${val ?? 0}%`, 'Complaint Rate']}
                            />
                            <Area
                              type="monotone"
                              dataKey="ratePct"
                              stroke={CHART_COLORS.negative}
                              fill={CHART_COLORS.negative}
                              fillOpacity={0.14}
                              strokeWidth={2}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="space-y-2">
                        <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                          Sample Evidence ({alert.mentionsInLatest}/{alert.totalReviewsInLatest} reviews)
                        </div>
                        <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                          {alert.sampleReviews.map((s) => (
                            <div
                              key={s.id}
                              className="text-xs p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800"
                            >
                              <div className="text-[10px] text-slate-400 mb-0.5">
                                {s.productName} {s.date ? `· ${s.date}` : ''}
                              </div>
                              <p className="text-slate-700 dark:text-slate-300 line-clamp-2">
                                {s.text}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Emotion Shifts */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-amber-500" />
              Unusual Emotion Shifts ({data.emotionShifts.length})
            </h2>
            {data.emotionShifts.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No statistically unusual emotion shifts detected in the latest period.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                      <th className="py-2 pr-4 font-medium">Emotion</th>
                      <th className="py-2 pr-4 font-medium">Severity</th>
                      <th className="py-2 pr-4 font-medium">Period</th>
                      <th className="py-2 pr-4 font-medium text-right">Current Share</th>
                      <th className="py-2 pr-4 font-medium text-right">Baseline Share</th>
                      <th className="py-2 font-medium text-right">z-score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.emotionShifts.map((shift) => (
                      <tr key={`${shift.emotion}-${shift.latestPeriod}`}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                          {shift.emotion}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${severityStyle(
                              shift.severity
                            )}`}
                          >
                            {shift.severity}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 text-slate-500">{shift.latestPeriod}</td>
                        <td className="py-2.5 pr-4 text-right font-mono">
                          {shift.currentSharePct}%
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono text-slate-500">
                          {shift.baselineSharePct}%
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold">
                          {shift.zScore}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
