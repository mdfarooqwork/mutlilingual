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
import { api, type AspectAggregate, type FilterParams } from '../api.ts';
import {
  CHART_COLORS,
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
  SentimentLabelText,
} from '../components/ui.tsx';

export function AspectsPage({ filters }: { filters: FilterParams }) {
  const [aspects, setAspects] = useState<AspectAggregate[]>([]);
  const [selected, setSelected] = useState<AspectAggregate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getAspects(filters)
      .then((res) => {
        if (!active) return;
        setAspects(res.aspects);
        if (res.aspects.length > 0) setSelected(res.aspects[0]);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load aspects');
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
  if (aspects.length === 0) {
    return (
      <>
        <PageHeader title="Aspect Intelligence" subtitle="Clause-level aspect extraction and opinion mining" />
        <EmptyState
          title="No aspects detected"
          description="Upload a review dataset with descriptive product feedback to extract aspect-level sentiment."
        />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Aspect Intelligence"
        subtitle={`${aspects.length} distinct aspects extracted across filtered reviews`}
      />

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Aspect Sentiment Breakdown (Top 12)
        </h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={aspects.slice(0, 12)} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
              <XAxis dataKey="aspect" tick={{ fontSize: 11 }} angle={-18} textAnchor="end" interval={0} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="positive" stackId="a" fill={CHART_COLORS.positive} name="Positive" />
              <Bar dataKey="neutral" stackId="a" fill={CHART_COLORS.neutral} name="Neutral" />
              <Bar dataKey="negative" stackId="a" fill={CHART_COLORS.negative} name="Negative" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Aspect</th>
                  <th className="px-4 py-2.5 font-medium text-right">Mentions</th>
                  <th className="px-4 py-2.5 font-medium text-right">Pos %</th>
                  <th className="px-4 py-2.5 font-medium text-right">Neu %</th>
                  <th className="px-4 py-2.5 font-medium text-right">Neg %</th>
                  <th className="px-4 py-2.5 font-medium text-right">Net</th>
                  <th className="px-4 py-2.5 font-medium">Dominant Emotion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {aspects.map((a) => (
                  <tr
                    key={a.aspect}
                    onClick={() => setSelected(a)}
                    className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      selected?.aspect === a.aspect ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                      {a.aspect}
                      {a.isDiscovered && (
                        <span className="ml-1.5 text-[10px] font-normal text-slate-400">(discovered)</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{a.mentions}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {a.positivePct}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                      {a.neutralPct}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                      {a.negativePct}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">
                      {a.netScore > 0 ? `+${a.netScore}` : a.netScore}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{a.dominantEmotion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          {selected ? (
            <>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {selected.aspect}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Domain: {selected.category} · Avg confidence: {selected.avgConfidence}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="font-medium text-emerald-700 dark:text-emerald-400 mb-1">Positive Terms</div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {selected.topPositiveOpinions.map((o) => `${o.term} (${o.count})`).join(', ') || 'None'}
                  </p>
                </div>
                <div>
                  <div className="font-medium text-rose-700 dark:text-rose-400 mb-1">Negative Terms</div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {selected.topNegativeOpinions.map((o) => `${o.term} (${o.count})`).join(', ') || 'None'}
                  </p>
                </div>
              </div>
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-medium text-slate-500">Supporting Clause Excerpts</div>
                {selected.sampleQuotes.slice(0, 4).map((q, idx) => (
                  <div key={idx} className="text-xs bg-slate-50 dark:bg-slate-950/60 rounded p-2.5 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium text-slate-700 dark:text-slate-300">{q.productName}</span>
                      <SentimentLabelText sentiment={q.sentiment} />
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">“{q.excerpt}”</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500">Select an aspect row to inspect evidence quotes.</p>
          )}
        </div>
      </div>
    </div>
  );
}
