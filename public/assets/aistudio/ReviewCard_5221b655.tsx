import React, { useState } from "react";
import { Review } from "../../types";
import { Star, CheckCircle, Globe, MapPin, Languages, ChevronDown, ChevronUp } from "lucide-react";
import { getSentimentBadgeColor, getEmotionColor } from "../../utils/analysis";
import { COUNTRY_FLAGS, LANGUAGE_FLAGS } from "../../data/regionalData";

interface ReviewCardProps {
  review: Review;
  onAspectClick?: (aspectName: string) => void;
  onRegionClick?: (region: string) => void;
  onLanguageClick?: (language: string) => void;
}

export const ReviewCard: React.FC<ReviewCardProps> = ({
  review,
  onAspectClick,
  onRegionClick,
  onLanguageClick,
}) => {
  const [showTranslation, setShowTranslation] = useState(true);
  const sentimentStyle = getSentimentBadgeColor(review.sentiment);
  const emotionColor = getEmotionColor(review.emotion);

  const countryFlag = review.country ? COUNTRY_FLAGS[review.country] || "📍" : "";
  const langFlag = review.language ? LANGUAGE_FLAGS[review.language] || "🌐" : "";

  return (
    <div
      id={`review-card-${review.id}`}
      className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-sm"
    >
      {/* Top Header: Customer Info, Region/Country, Language & Rating */}
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900 text-sm">
                {review.customerName}
              </span>
              {(review.verifiedPurchase || review.verified) && (
                <span className="inline-flex items-center gap-0.5 rounded bg-amber-50/80 border border-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                  <CheckCircle className="h-3 w-3 text-amber-600" />
                  <span>Verified Purchase</span>
                </span>
              )}
              {review.isVineVoice && (
                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  <span>Vine Voice</span>
                </span>
              )}
              {review.asin && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                  {review.asin}
                </span>
              )}
            </div>

            {/* Geographical & Language Metadata (Section 21) */}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span>{review.date}</span>

              {/* Country & Region */}
              {review.country && (
                <>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={() => review.region && onRegionClick && onRegionClick(review.region)}
                    className="inline-flex items-center gap-1 rounded bg-slate-100/80 px-1.5 py-0.5 font-medium text-slate-700 hover:bg-slate-200 transition"
                    title={`Market: ${review.region || "Global"}`}
                  >
                    <span>{countryFlag}</span>
                    <span>{review.country}</span>
                    {review.region && <span className="text-slate-400">({review.region})</span>}
                  </button>
                </>
              )}

              {/* Language */}
              {review.language && (
                <>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={() => onLanguageClick && onLanguageClick(review.language)}
                    className="inline-flex items-center gap-1 rounded bg-violet-50 px-1.5 py-0.5 font-medium text-violet-800 hover:bg-violet-100 transition"
                  >
                    <Languages className="h-3 w-3 text-violet-600" />
                    <span>{review.language}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Star Rating */}
          <div className="flex items-center gap-0.5 text-amber-400">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star
                key={i}
                className={`h-3.5 w-3.5 ${
                  i < review.rating ? "fill-amber-400 text-amber-400" : "text-slate-200"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Review Headline (Amazon format) */}
        {review.reviewHeadline && (
          <h4 className="mt-3 text-sm font-bold text-slate-900 leading-snug">
            {review.reviewHeadline}
          </h4>
        )}

        {/* Original Review Text (Dominant) */}
        <p className={`${review.reviewHeadline ? "mt-1.5" : "mt-3.5"} text-sm leading-relaxed text-slate-800 font-normal`}>
          "{review.text}"
        </p>

        {/* Amazon Helpful Votes */}
        {review.helpfulVotes !== undefined && review.helpfulVotes > 0 && (
          <div className="mt-2 text-[11px] text-slate-400 font-medium">
            {review.helpfulVotes.toLocaleString()} people found this helpful
          </div>
        )}

        {/* Translation Snippet if original text is non-English */}
        {review.translation && (
          <div className="mt-2.5 rounded-xl border border-indigo-100 bg-indigo-50/40 p-2.5 text-xs text-indigo-950">
            <div className="flex items-center justify-between font-bold text-indigo-900 text-[11px] mb-1">
              <span className="flex items-center gap-1">
                <Globe className="h-3 w-3 text-indigo-600" />
                <span>English Translation</span>
              </span>
              <button
                type="button"
                onClick={() => setShowTranslation(!showTranslation)}
                className="text-indigo-600 hover:underline text-[10px]"
              >
                {showTranslation ? "Hide" : "Show"}
              </button>
            </div>
            {showTranslation && (
              <p className="text-xs text-indigo-900/90 italic font-normal">
                "{review.translation}"
              </p>
            )}
          </div>
        )}

        {/* Multi-Aspect Extraction Badges */}
        {review.aspectSentiments && review.aspectSentiments.length > 0 ? (
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Extracted Aspects & Polarities
            </div>
            <div className="flex flex-wrap gap-1.5">
              {review.aspectSentiments.map((asp, idx) => {
                const aspStyle = getSentimentBadgeColor(asp.sentiment);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onAspectClick && onAspectClick(asp.aspect)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition hover:opacity-80 ${aspStyle.bg} ${aspStyle.text} ${aspStyle.border}`}
                  >
                    <span>{asp.aspect}:</span>
                    <span className="font-bold">{asp.sentiment}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          review.aspects.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Aspects
              </div>
              <div className="flex flex-wrap gap-1.5">
                {review.aspects.map((asp, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onAspectClick && onAspectClick(asp)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {asp}
                  </button>
                ))}
              </div>
            </div>
          )
        )}
      </div>

      {/* Footer: Sentiment & Emotion Badges */}
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-400 text-[11px]">Sentiment:</span>
          <span
            className={`rounded-md border px-2 py-0.5 font-bold ${sentimentStyle.bg} ${sentimentStyle.text} ${sentimentStyle.border}`}
          >
            {review.sentiment}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-400 text-[11px]">Emotion:</span>
          <span
            style={{ color: emotionColor }}
            className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-[11px]"
          >
            {review.emotion}
          </span>
        </div>
      </div>
    </div>
  );
};
