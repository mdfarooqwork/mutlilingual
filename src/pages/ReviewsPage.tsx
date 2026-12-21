import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import { api, isRtlReviewText, type FilterParams, type ReviewRecord } from '../api.ts';
import {
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
  SentimentLabelText,
} from '../components/ui.tsx';

export function ReviewsPage({
  filters,
  onFilterChange,
}: {
  filters: FilterParams;
  onFilterChange: (patch: Partial<FilterParams>) => void;
}) {
  const [items, setItems] = useState<ReviewRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [localSearch, setLocalSearch] = useState(filters.search || '');
  const [mismatchOnly, setMismatchOnly] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getReviews({ ...filters, page, pageSize: 20, search: localSearch, mismatchOnly })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load reviews');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, page, localSearch, mismatchOnly]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Review Explorer"
        subtitle={`${total.toLocaleString()} reviews matching active filters`}
      />

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={localSearch}
            onChange={(e) => {
              setLocalSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search review text, product, or aspect..."
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={filters.sentiment || 'all'}
            onChange={(e) => {
              onFilterChange({ sentiment: e.target.value });
              setPage(1);
            }}
            className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
          >
            <option value="all">All sentiments</option>
            <option value="positive">Positive</option>
            <option value="mixed">Mixed</option>
            <option value="neutral">Neutral</option>
            <option value="negative">Negative</option>
          </select>
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={mismatchOnly}
              onChange={(e) => {
                setMismatchOnly(e.target.checked);
                setPage(1);
              }}
            />
            Rating mismatches only
          </label>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <LoadingPanel />
      ) : items.length === 0 ? (
        <EmptyState
          title="No reviews match"
          description="Try clearing search text or relaxing sentiment/product filters."
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Review</th>
                  <th className="px-4 py-2.5 font-medium">Product</th>
                  <th className="px-4 py-2.5 font-medium">Language</th>
                  <th className="px-4 py-2.5 font-medium text-right">Rating</th>
                  <th className="px-4 py-2.5 font-medium">Text Sentiment</th>
                  <th className="px-4 py-2.5 font-medium">Emotion</th>
                  <th className="px-4 py-2.5 font-medium text-right">Aspects</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((r) => {
                  const open = expandedId === r.id;
                  return (
                    <>
                      <tr
                        key={r.id}
                        onClick={() => setExpandedId(open ? null : r.id)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/30 cursor-pointer"
                      >
                        <td className="px-4 py-2.5 max-w-sm">
                          <div className="flex items-start gap-2">
                            {open ? (
                              <ChevronUp className="w-3.5 h-3.5 mt-0.5 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 mt-0.5 text-slate-400 shrink-0" />
                            )}
                            <span
                              dir={isRtlReviewText(r.originalText, r.languageCode) ? 'rtl' : undefined}
                              className={`text-slate-800 dark:text-slate-200 line-clamp-2 ${isRtlReviewText(r.originalText, r.languageCode) ? 'text-right w-full' : ''}`}
                            >
                              {r.originalText}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {r.productName}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{r.languageName}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {r.rating !== null ? `${r.rating}★` : '—'}
                          {r.hasRatingMismatch && (
                            <span className="ml-1 text-amber-600 font-semibold" title="Rating diverges from text sentiment">
                              !
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <SentimentLabelText sentiment={r.overallSentiment} />
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {r.primaryEmotion}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {r.aspects.length}
                        </td>
                      </tr>
                      {open && (
                        <tr key={`${r.id}-detail`} className="bg-slate-50/70 dark:bg-slate-950/50">
                          <td colSpan={7} className="px-6 py-4 space-y-3">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                              <div>
                                <div className="font-semibold text-slate-500 mb-1">Original Text</div>
                                <p
                                  dir={isRtlReviewText(r.originalText, r.languageCode) ? 'rtl' : undefined}
                                  className={`text-slate-800 dark:text-slate-200 ${isRtlReviewText(r.originalText, r.languageCode) ? 'text-right' : ''}`}
                                >
                                  {r.originalText}
                                </p>
                              </div>
                              <div>
                                <div className="font-semibold text-slate-500 mb-1">
                                  Metadata
                                </div>
                                <p className="font-mono text-slate-600 dark:text-slate-400">
                                  Date: {r.reviewDate || 'Missing'} · Score: {r.overallScore} · Conf: {r.overallConfidence} · Engine: {r.analysisEngine}
                                </p>
                              </div>
                            </div>
                            {r.aspects.length > 0 && (
                              <div>
                                <div className="font-semibold text-slate-500 mb-1.5">
                                  Clause-Level Aspects (Rating Never Used)
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                  {r.aspects.map((a, i) => (
                                    <div
                                      key={i}
                                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-3 py-2"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                                          {a.aspect}
                                        </span>
                                        <SentimentLabelText sentiment={a.sentiment} />
                                      </div>
                                      <p className="text-[11px] text-slate-500 mt-1">
                                        “{a.clauseText}”
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
