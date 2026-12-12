import { useEffect, useState } from 'react';
import { Layers, Quote } from 'lucide-react';
import { api, type FilterParams } from '../api.ts';
import {
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
} from '../components/ui.tsx';

type RootCauseData = Awaited<ReturnType<typeof api.getRootCauses>>;

export function RootCausePage({ filters }: { filters: FilterParams }) {
  const [selectedAspect, setSelectedAspect] = useState<string>('');
  const [data, setData] = useState<RootCauseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getRootCauses(filters, selectedAspect || undefined)
      .then((res) => {
        if (active) {
          setData(res);
          if (!selectedAspect && res.aspect) {
            setSelectedAspect(res.aspect);
          }
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load root causes.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, selectedAspect]);

  if (loading) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;
  if (!data || data.availableAspects.length === 0) {
    return (
      <>
        <PageHeader
          title="Root Cause Investigation"
          subtitle="Semantic clustering of negative aspect complaints into sub-issues"
        />
        <EmptyState
          title="No negative aspect complaints found"
          description="Upload a review dataset with negative aspect mentions to cluster recurring sub-issues and inspect representative quotes."
        />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Root Cause Investigation"
        subtitle={`TF-IDF cosine clustering of ${data.totalNegative} negative complaints for ${data.aspect ?? 'selected aspect'}`}
        actions={
          <select
            value={selectedAspect || data.aspect || ''}
            onChange={(e) => setSelectedAspect(e.target.value)}
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium"
          >
            {data.availableAspects.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        }
      />

      {data.clusters.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-xs text-slate-500">
          Not enough negative complaints to form clusters for this aspect.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {data.clusters.map((cluster) => (
            <div
              key={cluster.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-rose-500" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {cluster.label}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    {cluster.count} negative mention{cluster.count === 1 ? '' : 's'}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {cluster.sharePct}%
                </span>
              </div>

              <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden">
                <div
                  className="h-full bg-rose-500"
                  style={{ width: `${Math.min(100, cluster.sharePct)}%` }}
                />
              </div>

              {cluster.topTerms.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {cluster.topTerms.map((term) => (
                    <span
                      key={term}
                      className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium"
                    >
                      {term}
                    </span>
                  ))}
                </div>
              )}

              <div className="space-y-2 pt-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Quote className="w-3 h-3" />
                  Representative Quotes
                </div>
                {cluster.quotes.map((q) => (
                  <div
                    key={q.reviewId}
                    className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-xs space-y-1"
                  >
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                      “{q.text}”
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>
                        {q.productName} {q.date ? `· ${q.date}` : ''}
                      </span>
                      <span className="font-mono">
                        Confidence: {(q.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
