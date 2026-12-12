import React from "react";
import { Aspect, Review } from "../../types";
import { X, ThumbsUp, ThumbsDown, MessageSquare, Quote, ArrowRight, TrendingUp } from "lucide-react";
import { getSentimentBadgeColor } from "../../utils/analysis";

interface AspectDetailModalProps {
  aspect: Aspect | null;
  productReviews: Review[];
  onClose: () => void;
  onViewRelatedReviews: (aspectName: string) => void;
}

export const AspectDetailModal: React.FC<AspectDetailModalProps> = ({
  aspect,
  productReviews,
  onClose,
  onViewRelatedReviews,
}) => {
  if (!aspect) return null;

  const sentimentStyle = getSentimentBadgeColor(aspect.sentiment);

  // Filter reviews specifically mentioning this aspect
  const relatedReviews = productReviews.filter((r) =>
    r.aspects.some((a) => a.toLowerCase() === aspect.name.toLowerCase() || a.toLowerCase().includes(aspect.id))
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-extrabold text-slate-900">
                {aspect.name}
              </h3>
              <span
                className={`rounded-md border px-2 py-0.5 text-xs font-bold ${sentimentStyle.bg} ${sentimentStyle.text} ${sentimentStyle.border}`}
              >
                {aspect.sentiment}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Aspect-Based Opinion & Sentiment Breakdown • {aspect.mentions.toLocaleString()} Total Mentions
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sentiment Distribution Bar */}
        <div className="mt-5 rounded-xl bg-slate-50 p-4 border border-slate-100">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Sentiment Split
          </div>
          <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              style={{ width: `${aspect.positive}%` }}
              className="bg-emerald-500 transition-all duration-500"
              title={`Positive: ${aspect.positive}%`}
            />
            <div
              style={{ width: `${aspect.neutral}%` }}
              className="bg-slate-400 transition-all duration-500"
              title={`Neutral: ${aspect.neutral}%`}
            />
            <div
              style={{ width: `${aspect.negative}%` }}
              className="bg-rose-500 transition-all duration-500"
              title={`Negative: ${aspect.negative}%`}
            />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-emerald-50 py-1.5 border border-emerald-100 font-semibold text-emerald-700">
              Positive: {aspect.positive}%
            </div>
            <div className="rounded-lg bg-slate-100 py-1.5 border border-slate-200 font-semibold text-slate-600">
              Neutral: {aspect.neutral}%
            </div>
            <div className="rounded-lg bg-rose-50 py-1.5 border border-rose-100 font-semibold text-rose-700">
              Negative: {aspect.negative}%
            </div>
          </div>
        </div>

        {/* Customer Opinions Quotes */}
        <div className="mt-5">
          <div className="flex items-center gap-2 mb-3">
            <Quote className="h-4 w-4 text-indigo-600" />
            <h4 className="text-sm font-bold text-slate-900">
              Key Extracted Customer Opinions
            </h4>
          </div>
          <div className="space-y-2">
            {aspect.opinions.map((opinion, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/50 p-3 text-sm text-slate-700"
              >
                <span className="text-indigo-400 font-serif text-lg leading-none select-none">“</span>
                <span className="flex-1 font-medium">{opinion}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Sample Customer Reviews Mentioning This Aspect */}
        <div className="mt-6 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-indigo-600" />
              <h4 className="text-sm font-bold text-slate-900">
                Related Customer Reviews ({relatedReviews.length})
              </h4>
            </div>

            <button
              type="button"
              onClick={() => {
                onViewRelatedReviews(aspect.name);
                onClose();
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800"
            >
              <span>Explore in Review Filter</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {relatedReviews.length > 0 ? (
              relatedReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                >
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="font-semibold text-slate-900">{rev.customerName}</span>
                    <span>{"★".repeat(rev.rating)}{"☆".repeat(5 - rev.rating)}</span>
                  </div>
                  <p className="mt-1 text-slate-700 italic">
                    "{rev.text}"
                  </p>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 italic">
                No direct matching demo review texts in current sample.
              </p>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onViewRelatedReviews(aspect.name);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <span>Filter Reviews by {aspect.name}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
