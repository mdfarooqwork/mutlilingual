import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, type FilterParams } from '../api.ts';
import {
  CHART_COLORS,
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  MetricTile,
  PageHeader,
  SentimentLabelText,
} from '../components/ui.tsx';

export function SentimentPage({ filters }: { filters: FilterParams }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getSentiment>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getSentiment(filters)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load sentiment');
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
        <PageHeader title="Sentiment Analysis" subtitle="Text-derived sentiment compared against star ratings" />
        <EmptyState title="No review data" description="Load or upload a dataset to inspect sentiment analysis." />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sentiment Analysis"
        subtitle="Comparing independent text-derived sentiment against customer star ratings"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="Positive" value={`${data.percentages.positive}%`} subtext={`${data.counts.positive} reviews`} tone="positive" />
        <MetricTile label="Mixed" value={`${data.percentages.mixed}%`} subtext={`${data.counts.mixed} reviews`} tone="warning" />
        <MetricTile label="Neutral" value={`${data.percentages.neutral}%`} subtext={`${data.counts.neutral} reviews`} />
        <MetricTile label="Negative" value={`${data.percentages.negative}%`} subtext={`${data.counts.negative} reviews`} tone="negative" />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Star Rating vs. Text Sentiment
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
          Demonstrates why rating-based aspect sentiment fails: high-star reviews frequently contain negative or mixed text feedback.
        </p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.ratingVsText.map((r) => ({ ...r, label: `${r.rating} ★` }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="positive" stackId="s" fill={CHART_COLORS.positive} name="Positive Text" />
              <Bar dataKey="mixed" stackId="s" fill={CHART_COLORS.mixed} name="Mixed Text" />
              <Bar dataKey="neutral" stackId="s" fill={CHART_COLORS.neutral} name="Neutral Text" />
              <Bar dataKey="negative" stackId="s" fill={CHART_COLORS.negative} name="Negative Text" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Detected Rating-vs-Text Mismatches ({data.mismatchCount})
          </h2>
        </div>
        {data.mismatchExamples.length === 0 ? (
          <p className="px-5 py-8 text-xs text-slate-500 text-center">
            No strong rating-vs-text mismatches found in current selection.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.mismatchExamples.map((m) => (
              <div key={m.id} className="px-5 py-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {m.productName} · <span className="font-mono">{m.rating}★</span>
                  </span>
                  <SentimentLabelText sentiment={m.overallSentiment} />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">“{m.originalText}”</p>
                {m.aspects.length > 0 && (
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                    {m.aspects.map((a, idx) => (
                      <span key={idx}>
                        {a.aspect}: <strong className="capitalize">{a.sentiment}</strong> ({a.score})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
