import { useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Send, Sparkles } from 'lucide-react';
import { api, isRtlReviewText, type FilterParams } from '../api.ts';
import { CreateActionModal, type ActionDraft } from '../components/CreateActionModal.tsx';
import { CHART_COLORS, ErrorBanner, PageHeader } from '../components/ui.tsx';

type AskAnswer = Awaited<ReturnType<typeof api.askInsightLens>>;

const SUGGESTED_QUESTIONS = [
  'Why are customers unhappy with Velora S12?',
  'Show me 5-star reviews with negative text',
  'What are the top complaints across all products?',
  'Compare product net sentiment scores',
  'What is the sentiment trend over time?',
];

export function AskPage({
  filters,
  onOpenReviews,
}: {
  filters?: FilterParams;
  onOpenReviews?: (patch: Partial<FilterParams>) => void;
}) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<AskAnswer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionDraft, setActionDraft] = useState<ActionDraft | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const runQuery = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    setQuestion('');
    try {
      const res = await api.askInsightLens(trimmed, filters?.datasetId, filters?.productId);
      setHistory((prev) => [res, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run query.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runQuery(question);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ask InsightLens"
        subtitle={
          filters?.productId && filters.productId !== 'all'
            ? 'Scoped strictly to the selected product — tool-grounded analyst with zero invented numbers'
            : 'Tool-grounded analyst powered by Gemini function calling over real database queries — zero invented numbers'
        }
      />

      {toast && (
        <div className="text-xs px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
          {toast}
        </div>
      )}

      {/* Input & Suggested Questions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about your customer reviews..."
            className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {loading ? 'Querying...' : 'Ask'}
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => runQuery(sq)}
              disabled={loading}
              className="text-xs px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500 transition-colors"
            >
              {sq}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Answer Feed */}
      <div className="space-y-5">
        {history.map((item, idx) => (
          <div
            key={`${idx}-${item.question}`}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {item.question}
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500">
                <Sparkles className="w-3 h-3 text-blue-500" />
                <span>{item.engine}</span>
                {item.toolsCalled.length > 0 && (
                  <span>
                    · Tools: {item.toolsCalled.map((t) => t.name).join(', ')}
                  </span>
                )}
              </div>
            </div>

            {/* Direct Answer */}
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {item.directAnswer}
            </p>

            {/* Supporting Stats */}
            {item.stats.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {item.stats.map((st) => (
                  <div
                    key={st.label}
                    className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800"
                  >
                    <div className="text-[10px] text-slate-500">{st.label}</div>
                    <div className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-100">
                      {st.value}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Inline Chart */}
            {item.chart && item.chart.data.length > 0 && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
                  {item.chart.title}
                </div>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    {item.chart.type === 'line' ? (
                      <LineChart data={item.chart.data} margin={{ top: 6, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.35} />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="value"
                          stroke={CHART_COLORS.primary}
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          name="Net Score"
                        />
                      </LineChart>
                    ) : (
                      <BarChart data={item.chart.data} margin={{ top: 6, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.35} />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip />
                        {item.chart.data[0]?.positive !== undefined ? (
                          <>
                            <Bar dataKey="positive" stackId="a" fill={CHART_COLORS.positive} name="Positive" />
                            <Bar dataKey="neutral" stackId="a" fill={CHART_COLORS.neutral} name="Neutral" />
                            <Bar dataKey="negative" stackId="a" fill={CHART_COLORS.negative} name="Negative" />
                          </>
                        ) : (
                          <Bar dataKey="value" fill={CHART_COLORS.primary} name="Score" />
                        )}
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Customer Quotes & Clickable Source Review IDs */}
            {item.quotes.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Customer Quotes & Source Reviews
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {item.quotes.map((q) => (
                    <div
                      key={q.reviewId}
                      className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-xs space-y-1"
                    >
                      <p
                        dir={isRtlReviewText(q.text) ? 'rtl' : undefined}
                        className={`text-slate-700 dark:text-slate-200 ${isRtlReviewText(q.text) ? 'text-right' : ''}`}
                      >
                        “{q.text}”
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>
                          {q.productName} · {q.rating !== null ? `${q.rating}★` : 'No rating'} ·{' '}
                          {q.sentiment} (conf {Math.round(q.confidence * 100)}%)
                        </span>
                        <button
                          onClick={() => onOpenReviews?.({ search: q.text.slice(0, 28) })}
                          className="font-mono text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {q.reviewId}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recommended Actions */}
            {item.recommendedActions.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Recommended Actions
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.recommendedActions.map((act, aIdx) => (
                    <button
                      key={aIdx}
                      onClick={() =>
                        setActionDraft({
                          title: act.title,
                          aspect: act.aspect,
                          productName: act.productName,
                          priority: act.priority,
                          linkedReviewIds: item.sourceReviewIds,
                        })
                      }
                      className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Create action: {act.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {actionDraft && (
        <CreateActionModal
          initial={actionDraft}
          onClose={() => setActionDraft(null)}
          onCreated={(created) => {
            setToast(`Action created: "${created.title}"`);
            setTimeout(() => setToast(null), 4000);
          }}
        />
      )}
    </div>
  );
}
