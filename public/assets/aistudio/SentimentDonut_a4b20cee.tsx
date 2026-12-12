import React from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { SentimentScore } from "../../types";
import { generateSentimentSummary } from "../../utils/analysis";
import { ThumbsUp, Minus, ThumbsDown, HelpCircle } from "lucide-react";

interface SentimentDonutProps {
  sentiment: SentimentScore;
  totalReviews: number;
}

export const SentimentDonut: React.FC<SentimentDonutProps> = ({
  sentiment,
  totalReviews,
}) => {
  const data = [
    { name: "Positive", value: sentiment.positive, color: "#10B981" },
    { name: "Neutral", value: sentiment.neutral, color: "#64748B" },
    { name: "Negative", value: sentiment.negative, color: "#EF4444" },
  ];

  const summary = generateSentimentSummary(sentiment);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Overall Sentiment</h3>
          <p className="text-xs text-slate-500">
            Aggregated sentiment distribution across {totalReviews.toLocaleString()} processed reviews
          </p>
        </div>
        <div className="mt-2 sm:mt-0 flex items-center gap-1.5 text-xs text-slate-400">
          <HelpCircle className="h-3.5 w-3.5" />
          <span>Calculated via Aspect-Sentiment Model</span>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Donut Chart */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center relative">
          <div className="h-56 w-full max-w-[240px] relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={85}
                  paddingAngle={3}
                  dataKey="value"
                  stroke="none"
                >
                  {data.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: any, name: any) => [`${val}%`, name]}
                  contentStyle={{
                    backgroundColor: "#1E293B",
                    borderRadius: "8px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    border: "none",
                  }}
                  itemStyle={{ color: "#FFFFFF" }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Donut Center Metric */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-3xl font-extrabold text-slate-900">
                {sentiment.positive}%
              </span>
              <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">
                Positive Net
              </span>
            </div>
          </div>

          {/* Clean Legend */}
          <div className="mt-2 flex items-center justify-center gap-4 text-xs font-semibold">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <span className="text-slate-700">Positive {sentiment.positive}%</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
              <span className="text-slate-700">Neutral {sentiment.neutral}%</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              <span className="text-slate-700">Negative {sentiment.negative}%</span>
            </div>
          </div>
        </div>

        {/* Sentiment Summary Box */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-xl bg-slate-50/80 p-5 border border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <ThumbsUp className="h-3.5 w-3.5" />
              </span>
              <h4 className="text-sm font-bold text-slate-900">
                Sentiment Summary
              </h4>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {summary}
            </p>
          </div>

          {/* Three breakdown mini-cards */}
          <div className="mt-5 grid grid-cols-3 gap-2.5 border-t border-slate-200/60 pt-4">
            <div className="rounded-lg bg-white p-2.5 border border-slate-200/60 text-center">
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-emerald-600">
                <ThumbsUp className="h-3 w-3" />
                <span>Positive</span>
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900">
                {sentiment.positive}%
              </div>
              <div className="text-[10px] text-slate-400">
                ~{Math.round((totalReviews * sentiment.positive) / 100)} reviews
              </div>
            </div>

            <div className="rounded-lg bg-white p-2.5 border border-slate-200/60 text-center">
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500">
                <Minus className="h-3 w-3" />
                <span>Neutral</span>
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900">
                {sentiment.neutral}%
              </div>
              <div className="text-[10px] text-slate-400">
                ~{Math.round((totalReviews * sentiment.neutral) / 100)} reviews
              </div>
            </div>

            <div className="rounded-lg bg-white p-2.5 border border-slate-200/60 text-center">
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-rose-600">
                <ThumbsDown className="h-3 w-3" />
                <span>Negative</span>
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900">
                {sentiment.negative}%
              </div>
              <div className="text-[10px] text-slate-400">
                ~{Math.round((totalReviews * sentiment.negative) / 100)} reviews
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
