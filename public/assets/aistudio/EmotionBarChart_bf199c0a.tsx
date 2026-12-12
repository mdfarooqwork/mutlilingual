import React from "react";
import { EmotionMetric } from "../../types";
import { Smile, Sparkles, Meh, AlertCircle, Frown, Flame, ArrowRight } from "lucide-react";

interface EmotionBarChartProps {
  emotions: EmotionMetric[];
  onSelectEmotion?: (emotion: string) => void;
}

export const EmotionBarChart: React.FC<EmotionBarChartProps> = ({
  emotions,
  onSelectEmotion,
}) => {
  const getEmotionMeta = (emotion: string) => {
    switch (emotion.toLowerCase()) {
      case "satisfaction":
        return {
          emoji: "😊",
          color: "bg-emerald-500",
          barBg: "bg-emerald-500",
          textColor: "text-emerald-700",
          border: "border-emerald-100",
        };
      case "joy":
      case "excitement":
        return {
          emoji: "🤩",
          color: "bg-indigo-500",
          barBg: "bg-indigo-500",
          textColor: "text-indigo-700",
          border: "border-indigo-100",
        };
      case "neutral":
        return {
          emoji: "😐",
          color: "bg-slate-400",
          barBg: "bg-slate-400",
          textColor: "text-slate-600",
          border: "border-slate-100",
        };
      case "frustration":
        return {
          emoji: "😤",
          color: "bg-amber-500",
          barBg: "bg-amber-500",
          textColor: "text-amber-700",
          border: "border-amber-100",
        };
      case "disappointment":
        return {
          emoji: "😞",
          color: "bg-rose-400",
          barBg: "bg-rose-400",
          textColor: "text-rose-700",
          border: "border-rose-100",
        };
      case "anger":
        return {
          emoji: "😡",
          color: "bg-rose-600",
          barBg: "bg-rose-600",
          textColor: "text-rose-800",
          border: "border-rose-100",
        };
      default:
        return {
          emoji: "✨",
          color: "bg-blue-500",
          barBg: "bg-blue-500",
          textColor: "text-blue-700",
          border: "border-blue-100",
        };
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs sm:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-5 gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xl font-bold tracking-tight text-slate-900">
              Customer Emotions Spectrum
            </h3>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
              Affective NLP
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 font-medium">
            Fine-grained emotional spectrum detected from verbatim review texts. Click any emotion to inspect matching feedback.
          </p>
        </div>

        <span className="text-xs text-slate-400 font-medium">
          Click bar to filter
        </span>
      </div>

      {/* Elegant Horizontal Emotional Spectrum */}
      <div className="mt-6 space-y-4">
        {emotions.map((item) => {
          const meta = getEmotionMeta(item.emotion);

          return (
            <button
              key={item.emotion}
              type="button"
              onClick={() => onSelectEmotion?.(item.emotion)}
              className="group w-full rounded-2xl border border-slate-100/90 bg-slate-50/40 p-3.5 text-left transition hover:border-slate-300 hover:bg-white hover:shadow-2xs cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <div className="flex items-center gap-2.5">
                  <span className="text-base select-none" role="img" aria-label={item.emotion}>
                    {meta.emoji}
                  </span>
                  <span className="text-slate-900 font-bold text-sm group-hover:text-indigo-600 transition">
                    {item.emotion}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      item.category === "Positive"
                        ? "bg-emerald-50 text-emerald-700"
                        : item.category === "Negative"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.category}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-slate-400 text-xs font-medium">
                    {item.count.toLocaleString()} reviews
                  </span>
                  <span className="w-12 text-right text-slate-900 font-extrabold text-sm">
                    {item.percentage}%
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>

              {/* Spectrum horizontal bar */}
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
                <div
                  style={{ width: `${item.percentage}%` }}
                  className={`h-full ${meta.barBg} rounded-full transition-all duration-500 ease-out`}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
