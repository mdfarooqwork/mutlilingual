import { useEffect, useState } from 'react';
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { AlertCircle, ChevronDown, ChevronUp, Quote } from 'lucide-react';
import { api } from '../api.ts';
import { EmptyState, ErrorBanner, LoadingPanel, PageHeader } from '../components/ui.tsx';

const RADAR_PALETTE = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed'];

const INSIGHT_LABELS: Record<string, string> = {
  best_aspect: 'Best per Aspect',
  biggest_gap: 'Biggest Gap',
  strength: 'Strength',
  weakness: 'Weakness',
  fastest_improving: 'Fastest Improving',
  most_consistent: 'Most Consistent',
};

const INSIGHT_COLORS: Record<string, string> = {
  best_aspect: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  biggest_gap: 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
  strength: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  weakness: 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  fastest_improving: 'text-blue-700 bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900',
  most_consistent: 'text-slate-700 bg-slate-100 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

function cellBg(netScore: number, lowSample: boolean): string {
  if (lowSample) return 'transparent';
  if (netScore >= 40) return 'rgba(22, 163, 74, 0.28)';
  if (netScore >= 15) return 'rgba(22, 163, 74, 0.14)';
  if (netScore <= -40) return 'rgba(220, 38, 38, 0.28)';
  if (netScore <= -15) return 'rgba(220, 38, 38, 0.14)';
  return 'rgba(100, 116, 139, 0.08)';
}

export function ComparisonPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [minMentions, setMinMentions] = useState(3);
  const [hideLowSample, setHideLowSample] = useState(false);
  const [expandedInsight, setExpandedInsight] = useState<string | null>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getCompare>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getCompare(selectedIds, minMentions)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (selectedIds.length === 0 && res.comparison.length > 0) {
          setSelectedIds(res.comparison.map((c) => c.productId));
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load comparison');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedIds.join(','), minMentions]);

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 5) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  if (loading && !data) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;
  if (!data || data.availableProducts.length === 0) {
    return (
      <>
        <PageHeader
          title="Product Comparison"
          subtitle="Compare 2–5 products across aspects, heatmap, radar chart, and evidence-backed insights"
        />
        <EmptyState
          title="No products to compare"
          description="Upload a multi-product dataset to see aspect-level comparison, heatmap, radar chart, and automatic insights."
        />
      </>
    );
  }

  const countSelected = data.comparison.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Comparison"
        subtitle="Select 2–5 products to compare aspect sentiment, radar balance, and evidence-backed insights"
        actions={
          <div className="flex items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span>Min n/cell:</span>
              <select
                value={minMentions}
                onChange={(e) => setMinMentions(Number(e.target.value))}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
              >
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={5}>5</option>
                <option value={10}>10</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={hideLowSample}
                onChange={(e) => setHideLowSample(e.target.checked)}
                className="rounded border-slate-300"
              />
              Hide low-sample
            </label>
          </div>
        }
      />

      {/* Product Selector (2-5 products) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-200">
            Selected products ({countSelected}/5)
          </span>
          {countSelected < 2 && (
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
              <AlertCircle className="w-3.5 h-3.5" />
              Select at least 2 products for side-by-side comparison
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {data.availableProducts.map((p) => {
            const active = selectedIds.includes(p.id);
            return (
              <button
                key={p.id}
                onClick={() => toggleProduct(p.id)}
                className={`px-3 py-1.5 text-xs rounded border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100 font-medium'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-slate-500'
                }`}
              >
                {p.name} <span className="opacity-70 font-mono">(n={p.reviewCount})</span>
              </button>
            );
          })}
        </div>
      </div>

      {countSelected > 0 && (
        <>
          {/* Summary Metrics Table + Radar Chart */}
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
            <div className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Aspect × Product Heatmap
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Net sentiment score (-100 to +100) with sample size. Cells below n={minMentions} are flagged or hidden.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Metric / Aspect</th>
                      {data.comparison.map((c) => (
                        <th
                          key={c.productId}
                          className="px-3 py-2.5 font-semibold text-right text-slate-900 dark:text-slate-100"
                        >
                          <div>{c.name}</div>
                          <div className="text-[10px] font-mono font-normal text-slate-400">
                            n={c.reviewCount} reviews
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    <tr>
                      <td className="px-4 py-2 text-slate-500">Avg Rating / Confidence</td>
                      {data.comparison.map((c) => (
                        <td key={c.productId} className="px-3 py-2 text-right font-mono tabular-nums">
                          {c.avgRating !== null ? `${c.avgRating}★` : '—'}{' '}
                          <span className="text-[10px] text-slate-400">
                            ({Math.round(c.avgConfidence * 100)}%)
                          </span>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-4 py-2 text-slate-500">Net Sentiment Score</td>
                      {data.comparison.map((c) => (
                        <td
                          key={c.productId}
                          className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                            c.netSentimentScore >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {c.netSentimentScore > 0 ? `+${c.netSentimentScore}` : c.netSentimentScore}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-4 py-2 text-slate-500">Dominant Emotion</td>
                      {data.comparison.map((c) => (
                        <td key={c.productId} className="px-3 py-2 text-right">
                          {c.dominantEmotion}
                        </td>
                      ))}
                    </tr>
                    {data.sharedAspects.slice(0, 14).map((aspect) => (
                      <tr key={aspect}>
                        <td className="px-4 py-2 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {aspect}
                        </td>
                        {data.comparison.map((c) => {
                          const val = c.aspects[aspect];
                          if (!val) {
                            return (
                              <td
                                key={c.productId}
                                className="px-3 py-2 text-right font-mono text-slate-400"
                              >
                                —
                              </td>
                            );
                          }
                          if (val.lowSample && hideLowSample) {
                            return (
                              <td
                                key={c.productId}
                                className="px-3 py-2 text-right text-[10px] text-slate-400 italic"
                              >
                                Hidden (n={val.mentions})
                              </td>
                            );
                          }
                          return (
                            <td
                              key={c.productId}
                              className="px-3 py-2 text-right font-mono tabular-nums"
                              style={{ backgroundColor: cellBg(val.netScore, val.lowSample) }}
                              title={`${val.positivePct}% pos / ${val.neutralPct}% neu / ${val.negativePct}% neg (n=${val.mentions})`}
                            >
                              {val.lowSample ? (
                                <span className="text-slate-400">
                                  {val.netScore > 0 ? `+${val.netScore}` : val.netScore}{' '}
                                  <span className="text-[10px] text-amber-600 dark:text-amber-400">
                                    ⚠ n={val.mentions}
                                  </span>
                                </span>
                              ) : (
                                <span className="font-medium text-slate-900 dark:text-slate-100">
                                  {val.netScore > 0 ? `+${val.netScore}` : val.netScore}{' '}
                                  <span className="text-[10px] text-slate-500">
                                    (n={val.mentions})
                                  </span>
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Radar Chart */}
            <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col">
              <div className="mb-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Aspect Balance Radar
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Normalized score (0 = all negative, 50 = neutral, 100 = all positive)
                </p>
              </div>
              {data.radarData.length < 3 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-500 py-16 text-center">
                  Need at least 3 shared aspects to render a radar comparison.
                </div>
              ) : (
                <div className="h-80 mt-auto">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={data.radarData}>
                      <PolarGrid stroke="#cbd5e1" opacity={0.5} />
                      <PolarAngleAxis dataKey="aspect" tick={{ fontSize: 10 }} />
                      <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      {data.comparison.map((c, idx) => (
                        <Radar
                          key={c.productId}
                          name={c.name}
                          dataKey={c.productId}
                          stroke={RADAR_PALETTE[idx % RADAR_PALETTE.length]}
                          fill={RADAR_PALETTE[idx % RADAR_PALETTE.length]}
                          fillOpacity={0.14}
                          strokeWidth={2}
                        />
                      ))}
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Automatic Evidence-Backed Insights */}
          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Automatic Comparison Insights ({data.insights.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Computed strictly from selected products with at least n={minMentions} mentions per aspect
              </p>
            </div>
            {data.insights.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 text-center text-xs text-slate-500">
                No comparative insights meet the minimum sample threshold (n={minMentions}). Lower the threshold or select products with more reviews.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.insights.map((ins) => {
                  const isOpen = expandedInsight === ins.id;
                  return (
                    <div
                      key={ins.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                            INSIGHT_COLORS[ins.type] || INSIGHT_COLORS.most_consistent
                          }`}
                        >
                          {INSIGHT_LABELS[ins.type] || ins.type}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          n={ins.reviewCount}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ins.title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {ins.detail}
                      </p>
                      {ins.evidence.length > 0 && (
                        <div>
                          <button
                            onClick={() => setExpandedInsight(isOpen ? null : ins.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            <Quote className="w-3 h-3" />
                            {isOpen ? 'Hide' : 'Show'} supporting reviews ({ins.evidence.length})
                            {isOpen ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                          {isOpen && (
                            <div className="mt-2 space-y-2">
                              {ins.evidence.map((ev) => (
                                <div
                                  key={ev.reviewId}
                                  className="text-xs p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 space-y-1"
                                >
                                  <p className="text-slate-700 dark:text-slate-200">
                                    “{ev.excerpt}”
                                  </p>
                                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                                    <span>
                                      {ev.productName} {ev.date ? `· ${ev.date}` : ''} ·{' '}
                                      {ev.sentiment}
                                    </span>
                                    <span className="font-mono">
                                      conf: {Math.round(ev.confidence * 100)}%
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
