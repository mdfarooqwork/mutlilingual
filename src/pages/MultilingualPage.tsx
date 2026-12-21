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
import { AlertTriangle, Globe, Info, Languages } from 'lucide-react';
import { api, isRtlReviewText, type FilterParams } from '../api.ts';
import { EmptyState, ErrorBanner, LoadingPanel, MetricTile, PageHeader } from '../components/ui.tsx';

type MultilingualData = Awaited<ReturnType<typeof api.getMultilingualIntelligence>>;

const EMO_COLORS = ['#2563eb', '#16a34a', '#dc2626', '#d97706', '#7c3aed', '#64748b'];

export function MultilingualPage({
  filters,
  onOpenReviews,
}: {
  filters: FilterParams;
  onOpenReviews?: (patch: Partial<FilterParams>) => void;
}) {
  const [data, setData] = useState<MultilingualData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getMultilingualIntelligence(filters)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load multilingual intelligence.');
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
        <PageHeader
          title="Multilingual Intelligence Centre"
          subtitle="Language-level sentiment, emotions, code-mixing, and model confidence"
        />
        <EmptyState
          title="Upload a dataset to see insights"
          description="Upload a multilingual review dataset to inspect per-language sentiment, code-mixed reviews, and confidence scores."
        />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Multilingual Intelligence Centre"
        subtitle={`${data.languageCount} detected language(s) across ${data.totalReviews.toLocaleString()} reviews`}
      />

      {/* Privacy / No location inference note */}
      <div className="flex items-start gap-2.5 text-xs bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900 rounded-lg px-4 py-3 text-blue-900 dark:text-blue-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{data.locationNote}</span>
      </div>

      {/* Top KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="Languages Detected"
          value={data.languageCount}
          subtext="From review text only"
        />
        <MetricTile
          label="Code-Mixed Reviews"
          value={data.codeMixedAnalysis.totalCodeMixed.toLocaleString()}
          subtext={`${data.codeMixedAnalysis.sharePct}% of filtered reviews`}
        />
        <MetricTile
          label="Language-Specific Alerts"
          value={data.languageEmergingIssues.length}
          subtext="Normalized spike signals"
          tone={data.languageEmergingIssues.length > 0 ? 'warning' : 'default'}
        />
        <MetricTile
          label="Low-Confidence Reviews"
          value={data.confidenceByLanguage.reduce((s, c) => s + c.lowConfidenceCount, 0)}
          subtext="Overall confidence < 65%"
        />
      </div>

      {/* Per-Language Summary Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Globe className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Per-Language Performance Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Language</th>
                <th className="px-3 py-2.5 font-medium text-right">Reviews</th>
                <th className="px-3 py-2.5 font-medium text-right">Positive %</th>
                <th className="px-3 py-2.5 font-medium text-right">Negative %</th>
                <th className="px-3 py-2.5 font-medium text-right">Mixed %</th>
                <th className="px-3 py-2.5 font-medium text-right">Code-Mixed</th>
                <th className="px-3 py-2.5 font-medium">Top Complaint</th>
                <th className="px-3 py-2.5 font-medium text-right">Avg Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.languageTable.map((row) => (
                <tr key={row.languageCode} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                    <button
                      onClick={() => onOpenReviews?.({ language: row.languageCode })}
                      className="hover:underline text-left"
                    >
                      {row.languageName}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">{row.reviewCount}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400">
                    {row.positivePct}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-rose-600 dark:text-rose-400">
                    {row.negativePct}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-amber-600 dark:text-amber-400">
                    {row.mixedPct}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {row.codeMixedCount} ({row.codeMixedPct}%)
                  </td>
                  <td className="px-3 py-2.5">
                    {row.topComplaint ? (
                      <span className="text-slate-700 dark:text-slate-200">
                        {row.topComplaint.aspect}{' '}
                        <span className="text-[10px] font-mono text-rose-500">
                          ({row.topComplaint.negativePct}% neg, n={row.topComplaint.negativeCount})
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-400">None</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {Math.round(row.avgConfidence * 100)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Emotion Distribution by Language + Model Confidence by Language */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Emotion Distribution by Language
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Primary detected emotion counts per language
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.emotionByLanguage} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.35} />
                <XAxis dataKey="language" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                {data.emotionKeys.map((emo, idx) => (
                  <Bar
                    key={emo}
                    dataKey={emo}
                    stackId="a"
                    fill={EMO_COLORS[idx % EMO_COLORS.length]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Model Confidence by Language
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Average sentiment vs emotion prediction confidence (%)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.confidenceByLanguage}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.35} />
                <XAxis dataKey="languageName" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar
                  dataKey="avgOverallConfidence"
                  name="Sentiment Conf %"
                  fill="#2563eb"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="avgEmotionConfidence"
                  name="Emotion Conf %"
                  fill="#64748b"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Code-Mixed Review Analysis */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Languages className="w-4 h-4 text-blue-500" />
              Code-Mixed Review Analysis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {data.codeMixedAnalysis.totalCodeMixed} reviews ({data.codeMixedAnalysis.sharePct}%) combine multiple languages (e.g., Telugu-English, Hindi-English)
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span className="text-emerald-600 dark:text-emerald-400">
              Pos {data.codeMixedAnalysis.sentimentBreakdown.positive}%
            </span>
            <span className="text-rose-600 dark:text-rose-400">
              Neg {data.codeMixedAnalysis.sentimentBreakdown.negative}%
            </span>
            <span className="text-amber-600 dark:text-amber-400">
              Mixed {data.codeMixedAnalysis.sentimentBreakdown.mixed}%
            </span>
          </div>
        </div>

        {data.codeMixedAnalysis.samples.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No code-mixed reviews detected in the current filter.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.codeMixedAnalysis.samples.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span className="font-medium">
                    {s.languageName} · {s.productName}
                  </span>
                  <span className="font-mono">
                    {s.overallSentiment} ({Math.round(s.confidence * 100)}%)
                  </span>
                </div>
                <p
                  dir={isRtlReviewText(s.originalText) ? 'rtl' : undefined}
                  className={`text-slate-800 dark:text-slate-200 ${isRtlReviewText(s.originalText) ? 'text-right' : ''}`}
                >
                  {s.originalText}
                </p>
                {s.aspects.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {s.aspects.map((a, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        {a.aspect}: {a.sentiment}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Original vs Normalized / Transliterated Review View */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Original vs Normalized / Transliterated View
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Shows original customer text beside the NLP pipeline’s normalized representation (no fabricated translations).
          </p>
        </div>
        {data.originalVsNormalized.length === 0 ? (
          <p className="text-xs text-slate-500 p-8 text-center">
            No non-English or normalized review differences in the current filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Language</th>
                  <th className="px-4 py-2.5 font-medium">Original Review</th>
                  <th className="px-4 py-2.5 font-medium">Normalized / Transliterated</th>
                  <th className="px-3 py-2.5 font-medium text-right">Sentiment</th>
                  <th className="px-3 py-2.5 font-medium text-right">Conf</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.originalVsNormalized.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                      {row.languageName}
                    </td>
                    <td
                      dir={isRtlReviewText(row.originalText, row.languageCode) ? 'rtl' : undefined}
                      className={`px-4 py-2.5 text-slate-800 dark:text-slate-200 max-w-xs ${isRtlReviewText(row.originalText, row.languageCode) ? 'text-right' : ''}`}
                    >
                      {row.originalText}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400 max-w-xs">
                      {row.hasDifference ? row.normalizedText : <span className="italic text-slate-400">Identical to original</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right capitalize">{row.overallSentiment}</td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {Math.round(row.confidence * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Language-Specific Emerging Issues */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500" />
          Language-Specific Emerging Issues ({data.languageEmergingIssues.length})
        </h2>
        {data.languageEmergingIssues.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No language-specific complaint spikes detected across multiple time periods.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.languageEmergingIssues.map((issue, idx) => (
              <div
                key={`${issue.languageCode}-${issue.aspect}-${idx}`}
                className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {issue.languageName} · {issue.aspect}
                  </span>
                  <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                    {issue.severity}
                  </span>
                </div>
                <div className="text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                  {issue.currentRatePct}% vs {issue.baselineRatePct}% baseline (z={issue.zScore})
                </div>
                <div className="text-[10px] text-slate-400">Period: {issue.latestPeriod}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
