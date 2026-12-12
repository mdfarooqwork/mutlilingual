import React, { useState } from "react";
import { Aspect } from "../../types";
import { 
  Quote, 
  MessageSquare, 
  ArrowRight, 
  Smile, 
  AlertCircle, 
  Frown, 
  ThumbsUp, 
  ThumbsDown, 
  Minus,
  Sparkles
} from "lucide-react";

interface WhatCustomersAreSayingProps {
  aspects: Aspect[];
  onSelectAspect?: (aspect: Aspect) => void;
  onExploreAspectInReviews: (aspectName: string) => void;
}

export const WhatCustomersAreSaying: React.FC<WhatCustomersAreSayingProps> = ({
  aspects,
  onExploreAspectInReviews,
}) => {
  const [selectedAspectId, setSelectedAspectId] = useState<string>(aspects[0]?.id || "");

  const selectedAspect = aspects.find((a) => a.id === selectedAspectId) || aspects[0];

  // Maximum mentions for relative bar scaling
  const maxMentions = Math.max(...aspects.map((a) => a.mentions), 1);

  // Aspect sentiment theme helper
  const getAspectColor = (sentiment: string) => {
    switch (sentiment) {
      case "Positive":
        return {
          bar: "bg-emerald-500",
          text: "text-emerald-700",
          bg: "bg-emerald-50",
          border: "border-emerald-200",
          pill: "border-emerald-200/80 bg-emerald-50/40 text-emerald-800",
          activePill: "border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20",
        };
      case "Negative":
        return {
          bar: "bg-rose-500",
          text: "text-rose-700",
          bg: "bg-rose-50",
          border: "border-rose-200",
          pill: "border-rose-200/80 bg-rose-50/40 text-rose-800",
          activePill: "border-rose-600 bg-rose-50 text-rose-900 ring-2 ring-rose-500/20",
        };
      case "Mixed":
      default:
        return {
          bar: "bg-amber-500",
          text: "text-amber-700",
          bg: "bg-amber-50",
          border: "border-amber-200",
          pill: "border-amber-200/80 bg-amber-50/40 text-amber-800",
          activePill: "border-amber-600 bg-amber-50 text-amber-900 ring-2 ring-amber-500/20",
        };
    }
  };

  // Derive contextual customer emotions for the selected aspect
  const getAspectEmotions = (aspect: Aspect) => {
    if (aspect.sentiment === "Positive") {
      return [
        { name: "Satisfaction", icon: Smile, color: "text-emerald-600 bg-emerald-50" },
        { name: "Joy", icon: Sparkles, color: "text-indigo-600 bg-indigo-50" },
      ];
    }
    if (aspect.sentiment === "Negative") {
      return [
        { name: "Frustration", icon: AlertCircle, color: "text-rose-600 bg-rose-50" },
        { name: "Disappointment", icon: Frown, color: "text-amber-600 bg-amber-50" },
      ];
    }
    return [
      { name: "Satisfaction", icon: Smile, color: "text-emerald-600 bg-emerald-50" },
      { name: "Frustration", icon: AlertCircle, color: "text-rose-600 bg-rose-50" },
      { name: "Disappointment", icon: Frown, color: "text-amber-600 bg-amber-50" },
    ];
  };

  if (!aspects || aspects.length === 0) return null;

  return (
    <div id="what-customers-are-talking-about" className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs sm:p-8">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-5 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              What customers are talking about
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
              Aspect Opinion Mining
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Click any aspect node to smoothly reveal sentiment distribution, representative customer opinions, and emotions.
          </p>
        </div>

        <span className="text-xs text-slate-400 font-medium self-start sm:self-auto">
          {aspects.length} Analyzed Aspects
        </span>
      </div>

      {/* 6. Aspect Bubbles / Interactive Visual Nodes */}
      <div className="mt-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {aspects.map((aspect) => {
            const isSelected = selectedAspect?.id === aspect.id;
            const colors = getAspectColor(aspect.sentiment);
            const relativeWidth = Math.max(Math.round((aspect.mentions / maxMentions) * 100), 20);

            return (
              <button
                key={aspect.id}
                type="button"
                onClick={() => setSelectedAspectId(aspect.id)}
                className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-150 cursor-pointer ${
                  isSelected
                    ? `${colors.activePill} shadow-xs -translate-y-0.5`
                    : "border-slate-200/80 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-900 text-sm">
                      {aspect.name}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.2 text-[10px] font-bold ${colors.bg} ${colors.text} border ${colors.border}`}
                    >
                      {aspect.sentiment}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>{aspect.mentions.toLocaleString()} mentions</span>
                    <span className="font-bold text-slate-700">
                      {aspect.positive}% Pos
                    </span>
                  </div>
                </div>

                {/* Relative Volume & Sentiment Bar */}
                <div className="mt-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      style={{ width: `${relativeWidth}%` }}
                      className={`h-full ${colors.bar} rounded-full transition-all duration-300`}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 7. ASPECT INTERACTION: Smoothly Revealed Detail Section (Section 7) */}
      {selectedAspect && (
        <div
          id="aspect-analysis-expanded-panel"
          className="mt-8 rounded-2xl border border-slate-200/90 bg-slate-50/60 p-6 transition-all duration-200"
        >
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/70 pb-4 gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-lg font-black uppercase tracking-wide text-slate-900">
                  {selectedAspect.name}
                </h3>
                <span className="text-slate-300">•</span>
                <span className="text-xs font-semibold text-slate-600">
                  {selectedAspect.mentions.toLocaleString()} mentions
                </span>
                <span className="text-slate-300">•</span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                    getAspectColor(selectedAspect.sentiment).bg
                  } ${getAspectColor(selectedAspect.sentiment).text} ${
                    getAspectColor(selectedAspect.sentiment).border
                  }`}
                >
                  {selectedAspect.sentiment} sentiment
                </span>
              </div>
            </div>

            {/* Direct CTA: Explore related reviews */}
            <button
              type="button"
              onClick={() => onExploreAspectInReviews(selectedAspect.name)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-indigo-600 transition"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Explore {selectedAspect.mentions.toLocaleString()} reviews →</span>
            </button>
          </div>

          {/* Segmented Horizontal Sentiment Visualization */}
          <div className="mt-5 rounded-xl bg-white p-4 border border-slate-200/70 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span className="text-slate-500 uppercase tracking-wider text-[11px]">
                Sentiment Distribution
              </span>
              <div className="flex items-center gap-4">
                <span className="text-emerald-600">{selectedAspect.positive}% Positive</span>
                <span className="text-slate-500">{selectedAspect.neutral}% Neutral</span>
                <span className="text-rose-600">{selectedAspect.negative}% Negative</span>
              </div>
            </div>

            {/* Segmented progress bar */}
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                style={{ width: `${selectedAspect.positive}%` }}
                className="bg-emerald-500 transition-all duration-300"
                title={`Positive: ${selectedAspect.positive}%`}
              />
              <div
                style={{ width: `${selectedAspect.neutral}%` }}
                className="bg-slate-400"
                title={`Neutral: ${selectedAspect.neutral}%`}
              />
              <div
                style={{ width: `${selectedAspect.negative}%` }}
                className="bg-rose-500"
                title={`Negative: ${selectedAspect.negative}%`}
              />
            </div>
          </div>

          {/* Representative Opinions ("What customers are saying") */}
          <div className="mt-6">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
              <Quote className="h-3.5 w-3.5 text-indigo-600" />
              <span>What customers are saying about {selectedAspect.name}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Positive Representative Opinion */}
              <div className="rounded-xl border border-emerald-100 bg-white p-4 shadow-2xs">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 mb-2">
                  <ThumbsUp className="h-3 w-3" />
                  <span>Positive Opinion</span>
                </div>
                <p className="text-xs text-slate-700 font-medium leading-relaxed italic">
                  "{selectedAspect.opinions[0] || `${selectedAspect.name} easily exceeds expectations in daily usage.`}"
                </p>
              </div>

              {/* Neutral Representative Opinion */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 mb-2">
                  <Minus className="h-3 w-3" />
                  <span>Neutral Opinion</span>
                </div>
                <p className="text-xs text-slate-700 font-medium leading-relaxed italic">
                  "{selectedAspect.opinions[1] || `${selectedAspect.name} performance is average and consistent.`}"
                </p>
              </div>

              {/* Negative Representative Opinion */}
              <div className="rounded-xl border border-rose-100 bg-white p-4 shadow-2xs">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-700 mb-2">
                  <ThumbsDown className="h-3 w-3" />
                  <span>Critical Opinion</span>
                </div>
                <p className="text-xs text-slate-700 font-medium leading-relaxed italic">
                  "{selectedAspect.opinions[2] || `${selectedAspect.name} occasionally encounters friction during peak usage.`}"
                </p>
              </div>
            </div>
          </div>

          {/* Customer Emotions for this aspect */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 pt-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">
                Customer Emotions:
              </span>
              <div className="flex items-center gap-1.5">
                {getAspectEmotions(selectedAspect).map((em) => {
                  const Icon = em.icon;
                  return (
                    <span
                      key={em.name}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${em.color}`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{em.name}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onExploreAspectInReviews(selectedAspect.name)}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 transition"
            >
              <span>Explore related reviews in Review Explorer</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
