import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, type BusinessRecommendation, type FilterParams } from '../api.ts';
import { CreateActionModal, type ActionDraft } from '../components/CreateActionModal.tsx';
import {
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
  PriorityText,
  SentimentLabelText,
} from '../components/ui.tsx';

export function RecommendationsPage({ filters }: { filters: FilterParams }) {
  const [recs, setRecs] = useState<BusinessRecommendation[]>([]);
  const [formula, setFormula] = useState('');
  const [minMentions, setMinMentions] = useState(3);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionDraft, setActionDraft] = useState<ActionDraft | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getRecommendations(filters, minMentions)
      .then((res) => {
        if (!active) return;
        setRecs(res.recommendations);
        setFormula(res.formula);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load recommendations');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, minMentions]);

  if (loading) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Recommendations"
        subtitle="Transparent, evidence-traced priorities with zero fabricated ROI or root-cause claims"
        actions={
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>Min mentions:</span>
            <input
              type="number"
              min={1}
              max={50}
              value={minMentions}
              onChange={(e) => setMinMentions(Math.max(1, Number(e.target.value)))}
              className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono tabular-nums"
            />
          </label>
        }
      />

      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
        <span className="font-semibold text-slate-800 dark:text-slate-200">Priority Score Formula: </span>
        <code className="font-mono text-[11px]">{formula}</code>
      </div>

      {recs.length === 0 ? (
        <EmptyState
          title="No recommendations above threshold"
          description="Try lowering the minimum mentions filter or uploading a larger review dataset."
        />
      ) : (
        <div className="space-y-4">
          {recs.map((r) => (
            <div
              key={r.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {r.aspect}
                  </h2>
                  <PriorityText priority={r.priority} />
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    Score {r.priorityScore} / 100 · {r.negativeMentions} neg of {r.mentions} mentions ({r.negativeSharePct}%)
                  </span>
                  <button
                    onClick={() =>
                      setActionDraft({
                        title: `Address ${r.aspect} issues${r.productName ? ` for ${r.productName}` : ''}`,
                        aspect: r.aspect,
                        productName: r.productName || null,
                        priority: r.priority === 'Insufficient evidence' ? 'Medium' : r.priority,
                        priorityScore: r.priorityScore,
                        recommendationId: r.id,
                        notes: r.possibleAction,
                        linkedReviewIds: r.evidence.map((e) => e.reviewId),
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create action
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-200 mb-0.5">Observed Signal</div>
                  <p className="text-slate-600 dark:text-slate-400">{r.observation}</p>
                </div>
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-200 mb-0.5">Suggested Next Step</div>
                  <p className="text-slate-600 dark:text-slate-400">{r.possibleAction}</p>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 font-mono">
                Breakdown: negShare={r.scoreBreakdown.negativeShareComponent} + volume={r.scoreBreakdown.volumeComponent} + emotion={r.scoreBreakdown.emotionSeverityComponent} + trend={r.scoreBreakdown.trendPenaltyComponent} × confFactor({r.scoreBreakdown.confidenceFactor})
              </div>

              <div className="text-[11px] text-amber-700 dark:text-amber-400">
                Caveat: {r.limitations}
              </div>

              {r.evidence.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-500">Traceable Review Evidence</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {r.evidence.map((ev, i) => (
                      <div
                        key={`${ev.reviewId}-${i}`}
                        className="bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 rounded px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {ev.productName} · {ev.language}
                          </span>
                          <SentimentLabelText sentiment={ev.sentiment} />
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">“{ev.excerpt}”</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 right-6 z-40 text-xs px-4 py-2.5 rounded-lg bg-emerald-600 text-white shadow-lg">
          {toast}
        </div>
      )}

      {actionDraft && (
        <CreateActionModal
          initial={actionDraft}
          onClose={() => setActionDraft(null)}
          onCreated={(created) => {
            setToast(`Action created: "${created.title}"`);
            setTimeout(() => setToast(null), 3500);
          }}
        />
      )}
    </div>
  );
}
