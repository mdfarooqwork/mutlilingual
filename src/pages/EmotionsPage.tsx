import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, type FilterParams } from '../api.ts';
import {
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  MetricTile,
  PageHeader,
} from '../components/ui.tsx';

export function EmotionsPage({ filters }: { filters: FilterParams }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getEmotions>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getEmotions(filters)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load emotions');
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
  if (!data || data.totalReviews === 0) {
    return (
      <>
        <PageHeader title="Emotion Analysis" subtitle="Multilingual customer emotion inference" />
        <EmptyState title="No review data" description="Load or upload a dataset to inspect emotion patterns." />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Emotion Analysis"
        subtitle="Text-derived emotional cues with explicit uncertainty tracking (no rating fallback)"
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <MetricTile
          label="Dominant Emotion"
          value={data.distribution[0]?.emotion ?? 'Unknown'}
          subtext={`${data.distribution[0]?.percentage ?? 0}% of analyzed reviews`}
        />
        <MetricTile
          label="Uncertain / Weak Signal"
          value={`${data.uncertainPct}%`}
          subtext={`${data.uncertainCount} reviews labeled uncertain`}
          tone={data.uncertainPct > 40 ? 'warning' : 'default'}
        />
        <MetricTile
          label="Distinct Emotions Observed"
          value={data.distribution.length}
          subtext="Out of 11 classes + Unknown"
        />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Emotion Distribution
        </h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.distribution} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
              <XAxis dataKey="emotion" tick={{ fontSize: 11 }} angle={-18} textAnchor="end" interval={0} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#334155" name="Reviews" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Emotion Profile by Language
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Language</th>
                <th className="px-4 py-2.5 font-medium text-right">Reviews</th>
                <th className="px-4 py-2.5 font-medium">Dominant Emotion</th>
                <th className="px-4 py-2.5 font-medium">Top Signals</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.byLanguage.map((row) => (
                <tr key={row.language}>
                  <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">{row.language}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.total}</td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{row.dominantEmotion}</td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {row.breakdown.map((b) => `${b.emotion} (${b.count})`).join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
