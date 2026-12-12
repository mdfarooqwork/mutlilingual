import React, { useState } from "react";
import { Review, Aspect } from "../../types";
import { ReviewCard } from "../reviews/ReviewCard";
import { MessageSquare, ArrowRight, Filter, Search, RotateCcw } from "lucide-react";

interface ProductReviewsSectionProps {
  reviews: Review[];
  productName: string;
  aspects: Aspect[];
  onNavigateToReviewsExplorer: () => void;
  onFilterByAspect: (aspectName: string) => void;
}

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  reviews,
  productName,
  aspects,
  onNavigateToReviewsExplorer,
  onFilterByAspect,
}) => {
  const [selectedSentiment, setSelectedSentiment] = useState<string>("all");
  const [selectedAspect, setSelectedAspect] = useState<string>("all");

  const filteredReviews = reviews.filter((rev) => {
    const matchSentiment = selectedSentiment === "all" || rev.sentiment === selectedSentiment;
    const matchAspect =
      selectedAspect === "all" ||
      rev.aspects.some((a) => a.toLowerCase() === selectedAspect.toLowerCase());
    return matchSentiment && matchAspect;
  });

  return (
    <div id="product-reviews-preview-section" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-slate-900">
              Customer Reviews Sample
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
              {reviews.length} Analyzed for {productName}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Verified customer testimonials with aspect tags and sentiment classifications.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateToReviewsExplorer}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-600 transition"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>Open Full Review Explorer</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Quick Filters */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 p-3 rounded-xl border border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Filter:
          </span>

          {/* Sentiment Filter */}
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            {["all", "Positive", "Neutral", "Negative"].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSelectedSentiment(s)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition ${
                  selectedSentiment === s
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {s === "all" ? "All Sentiments" : s}
              </button>
            ))}
          </div>

          {/* Aspect Filter */}
          <select
            value={selectedAspect}
            onChange={(e) => setSelectedAspect(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 focus:border-indigo-600 focus:outline-none"
          >
            <option value="all">All Aspects</option>
            {aspects.map((a) => (
              <option key={a.id} value={a.name}>
                Aspect: {a.name}
              </option>
            ))}
          </select>
        </div>

        {(selectedSentiment !== "all" || selectedAspect !== "all") && (
          <button
            type="button"
            onClick={() => {
              setSelectedSentiment("all");
              setSelectedAspect("all");
            }}
            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Filter</span>
          </button>
        )}
      </div>

      {/* Reviews Cards List */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredReviews.slice(0, 4).map((rev) => (
          <ReviewCard
            key={rev.id}
            review={rev}
            onAspectClick={(aspectName) => {
              setSelectedAspect(aspectName);
              onFilterByAspect(aspectName);
            }}
          />
        ))}
      </div>

      {/* Footer link */}
      {filteredReviews.length > 4 && (
        <div className="mt-4 text-center border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onNavigateToReviewsExplorer}
            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800"
          >
            <span>View all {filteredReviews.length} reviews for this product in Review Explorer</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
