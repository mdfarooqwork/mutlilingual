import React from "react";
import { Aspect } from "../../types";
import { getSentimentBadgeColor } from "../../utils/analysis";
import { ChevronRight, MessageSquare, Sparkles } from "lucide-react";

interface AspectListProps {
  aspects: Aspect[];
  onSelectAspect: (aspect: Aspect) => void;
  selectedAspectId?: string;
}

export const AspectList: React.FC<AspectListProps> = ({
  aspects,
  onSelectAspect,
  selectedAspectId,
}) => {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-slate-900">
              Aspect-Level Sentiment
            </h3>
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
              {aspects.length} Aspects Analyzed
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Understand how customers feel about individual product aspects. Click any aspect for opinions and reviews.
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {aspects.map((aspect) => {
          const badge = getSentimentBadgeColor(aspect.sentiment);
          const isSelected = selectedAspectId === aspect.id;

          return (
            <div
              key={aspect.id}
              id={`aspect-card-${aspect.id}`}
              onClick={() => onSelectAspect(aspect)}
              className={`group cursor-pointer rounded-xl border p-4 transition-all hover:border-indigo-200 hover:bg-slate-50/60 hover:shadow-xs ${
                isSelected
                  ? "border-indigo-600 bg-indigo-50/20 ring-2 ring-indigo-600/10"
                  : "border-slate-200/80 bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 text-sm group-hover:text-indigo-600 transition">
                    {aspect.name}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                  >
                    {aspect.sentiment}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-slate-400">
                  <span>{aspect.mentions.toLocaleString()} mentions</span>
                  <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition" />
                </div>
              </div>

              {/* Progress Bar (Positive / Neutral / Negative) */}
              <div className="mt-3">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${aspect.positive}%` }}
                    className="bg-emerald-500 transition-all duration-300"
                    title={`Positive: ${aspect.positive}%`}
                  />
                  <div
                    style={{ width: `${aspect.neutral}%` }}
                    className="bg-slate-300 transition-all duration-300"
                    title={`Neutral: ${aspect.neutral}%`}
                  />
                  <div
                    style={{ width: `${aspect.negative}%` }}
                    className="bg-rose-500 transition-all duration-300"
                    title={`Negative: ${aspect.negative}%`}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span className="text-emerald-600 font-semibold">{aspect.positive}% Pos</span>
                  <span className="text-slate-400">{aspect.neutral}% Neu</span>
                  <span className="text-rose-600 font-semibold">{aspect.negative}% Neg</span>
                </div>
              </div>

              {/* Top opinion snippet */}
              {aspect.opinions && aspect.opinions.length > 0 && (
                <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
                  <MessageSquare className="h-3 w-3 shrink-0 text-slate-400 mt-0.5" />
                  <span className="line-clamp-1 italic">
                    "{aspect.opinions[0]}"
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
