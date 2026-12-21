import { useEffect, useMemo, useState } from 'react';
import { ShieldAlert, Zap } from 'lucide-react';
import { api, isRtlReviewText, type FilterParams } from '../api.ts';
import { EmptyState, ErrorBanner, LoadingPanel, MetricTile, PageHeader } from '../components/ui.tsx';

type IntegrityData = Awaited<ReturnType<typeof api.getReviewIntegrity>>;
type FilterMode = 'all' | 'flagged' | 'needs_review' | 'mismatch' | 'duplicate' | 'burst' | 'promo';

export function IntegrityPage({ filters }: { filters: FilterParams }) {
  const [data, setData] = useState<IntegrityData | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getReviewIntegrity(filters)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load review integrity analysis.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters]);

  const filteredReviews = useMemo(() => {
    if (!data) return [];
    return data.reviews.filter((r) => {
      if (filterMode === 'all') return true;
      if (filterMode === 'flagged') return r.status === 'Flagged for investigation';
      if (filterMode === 'needs_review') return r.status === 'Needs review';
      if (filterMode === 'mismatch') return r.reasons.some((x) => x.toLowerCase().includes('contradicts'));
      if (filterMode === 'duplicate')
        return r.reasons.some((x) => x.toLowerCase().includes('duplicate'));
      if (filterMode === 'burst') return r.reasons.some((x) => x.toLowerCase().includes('burst'));
      if (filterMode === 'promo')
        return r.reasons.some((x) => x.toLowerCase().includes('promotional'));
      return true;
    });
  }, [data, filterMode]);

  if (loading) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;
  if (!data || data.summary.totalAnalyzed === 0) {
    return (
      <>
        <PageHeader
          title="Review Integrity Analysis"
          subtitle="Automated quality signals highlighting reviews flagged for investigation"
        />
        <EmptyState
          title="Upload a dataset to see insights"
          description="Upload a review dataset to inspect rating-text mismatches, exact and near-duplicates, review bursts, and repeated promotional phrases."
        />
      </>
    );
  }

  const s = data.summary;
  const statusStyle = (status: string) => {
    if (status === 'Flagged for investigation')
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    if (status === 'Needs review')
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review Integrity Analysis"
        subtitle={`Evaluated ${s.totalAnalyzed.toLocaleString()} reviews across mismatch, duplicate, burst, and promotional signals`}
      />

      {/* Responsible wording banner */}
      <div className="flex items-start gap-2.5 text-xs bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900 rounded-lg px-4 py-3 text-amber-900 dark:text-amber-200">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{data.disclaimer}</span>
      </div>

      {/* KPI Tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricTile
          label="Flagged for Investigation"
          value={s.flaggedCount}
          subtext="Risk score ≥ 50"
          tone={s.flaggedCount > 0 ? 'negative' : 'default'}
        />
        <MetricTile
          label="Needs Review"
          value={s.needsReviewCount}
          subtext="Risk score 25–49"
          tone={s.needsReviewCount > 0 ? 'warning' : 'default'}
        />
        <MetricTile
          label="Rating-Text Mismatches"
          value={s.mismatchCount}
          subtext="Star polarity ≠ text"
        />
        <MetricTile
          label="Duplicates (Exact / Near)"
          value={`${s.exactDuplicateCount} / ${s.nearDuplicateCount}`}
          subtext="Near threshold ≥ 80% cosine"
        />
      </div>

      {/* Bursts & Repeated Promotional Phrases */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-amber-500" />
            Detected Review Bursts ({data.bursts.length})
          </h2>
          {data.bursts.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No short-window review volume bursts detected.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.bursts.map((b, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {b.productName}
                    </div>
                    <div className="text-[11px] text-slate-500">{b.date}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-semibold text-amber-600 dark:text-amber-400">
                      {b.reviewCount} reviews
                    </div>
                    <div className="text-[10px] text-slate-400">
                      avg {b.baselineDailyAvg}/day
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Repeated Promotional Phrases ({data.topPromoPhrases.length})
          </h2>
          {data.topPromoPhrases.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No repeated promotional phrases detected in this dataset.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.topPromoPhrases.map((p) => (
                <span
                  key={p.phrase}
                  className="text-xs px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  “{p.phrase}”{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    ×{p.count}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Filter Bar & Scored Reviews List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Scored Reviews ({filteredReviews.length})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['flagged', 'Flagged'],
                ['needs_review', 'Needs Review'],
                ['mismatch', 'Mismatch'],
                ['duplicate', 'Duplicates'],
                ['burst', 'Bursts'],
                ['promo', 'Promo Phrases'],
              ] as Array<[FilterMode, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilterMode(key)}
                className={`px-2.5 py-1 text-[11px] rounded border transition-colors ${
                  filterMode === key
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100 font-medium'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredReviews.length === 0 ? (
          <p className="text-xs text-slate-500 p-8 text-center">
            No reviews match the selected integrity filter.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredReviews.map((r) => (
              <div key={r.id} className="p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {r.productName}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${statusStyle(
                        r.status
                      )}`}
                    >
                      {r.status}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {r.rating !== null ? `${r.rating}★` : 'No rating'} · {r.overallSentiment} ·{' '}
                      {r.languageName}
                      {r.date ? ` · ${r.date}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-[11px] text-slate-400">
                      conf: {Math.round(r.confidence * 100)}%
                    </span>
                    <span
                      className={`text-sm font-semibold ${
                        r.riskScore >= 50
                          ? 'text-rose-600 dark:text-rose-400'
                          : r.riskScore >= 25
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      Risk {r.riskScore}/100
                    </span>
                  </div>
                </div>

                <p
                  dir={isRtlReviewText(r.originalText) ? 'rtl' : undefined}
                  className={`text-slate-700 dark:text-slate-300 leading-relaxed ${isRtlReviewText(r.originalText) ? 'text-right' : ''}`}
                >
                  {r.originalText}
                </p>

                {r.reasons.length > 0 && (
                  <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 rounded p-2.5">
                    {r.reasons.map((reason, idx) => (
                      <li key={idx}>• {reason}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
