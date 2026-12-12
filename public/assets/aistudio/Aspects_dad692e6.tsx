import React, { useState } from "react";
import { Product, Aspect } from "../types";
import { AspectDetailModal } from "../components/aspects/AspectDetailModal";
import { getSentimentBadgeColor } from "../utils/analysis";
import { 
  Layers, 
  MessageSquare, 
  Sparkles, 
  ChevronRight, 
  Quote, 
  ArrowRight,
  TrendingUp,
  Info
} from "lucide-react";

interface AspectsPageProps {
  products: Product[];
  selectedProduct: Product;
  onSelectProduct: (product: Product) => void;
  onNavigate: (route: string, productId?: string) => void;
  onSelectAspectForReview: (aspectName: string) => void;
}

export const AspectsPage: React.FC<AspectsPageProps> = ({
  products,
  selectedProduct,
  onSelectProduct,
  onNavigate,
  onSelectAspectForReview,
}) => {
  const [activeAspect, setActiveAspect] = useState<Aspect>(selectedProduct.aspects[0] || null);
  const [modalAspect, setModalAspect] = useState<Aspect | null>(null);

  // When selectedProduct changes, update activeAspect
  React.useEffect(() => {
    if (selectedProduct.aspects.length > 0) {
      setActiveAspect(selectedProduct.aspects[0]);
    }
  }, [selectedProduct]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header with Product Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
              Aspect-Level Sentiment Analysis
            </h1>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
              ABSOM Core Engine
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Deconstruct feedback into granular aspects, sentiment polarity scores, and verbatim customer opinions
          </p>
        </div>

        {/* Product Switcher */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-slate-500">Product:</label>
          <select
            value={selectedProduct.id}
            onChange={(e) => {
              const found = products.find((p) => p.id === e.target.value);
              if (found) onSelectProduct(found);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 shadow-xs focus:border-indigo-600 focus:outline-none"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.category})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Dual-Pane Layout: Left = Aspects List, Right = Selected Aspect Deep Dive */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Aspects Overview List (5 Cols) */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Detected Aspects ({selectedProduct.aspects.length})
            </span>
            <span className="text-xs text-slate-400">Click to inspect</span>
          </div>

          <div className="space-y-2.5">
            {selectedProduct.aspects.map((asp) => {
              const badge = getSentimentBadgeColor(asp.sentiment);
              const isSelected = activeAspect?.id === asp.id;

              return (
                <div
                  key={asp.id}
                  onClick={() => setActiveAspect(asp)}
                  className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                    isSelected
                      ? "border-indigo-600 bg-white shadow-md ring-2 ring-indigo-600/10"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">
                        {asp.name}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                      >
                        {asp.sentiment}
                      </span>
                    </div>

                    <span className="text-xs text-slate-400 font-medium">
                      {asp.mentions.toLocaleString()} mentions
                    </span>
                  </div>

                  {/* Micro Sentiment Bar */}
                  <div className="mt-3">
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        style={{ width: `${asp.positive}%` }}
                        className="bg-emerald-500"
                        title={`Pos: ${asp.positive}%`}
                      />
                      <div
                        style={{ width: `${asp.neutral}%` }}
                        className="bg-slate-300"
                        title={`Neu: ${asp.neutral}%`}
                      />
                      <div
                        style={{ width: `${asp.negative}%` }}
                        className="bg-rose-500"
                        title={`Neg: ${asp.negative}%`}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 font-semibold">
                      <span className="text-emerald-600">{asp.positive}% Pos</span>
                      <span>{asp.neutral}% Neu</span>
                      <span className="text-rose-600">{asp.negative}% Neg</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Aspect Deep Dive Panel (7 Cols) */}
        {activeAspect && (
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              {/* Aspect Detail Header */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4 gap-2">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-xl font-black text-slate-900">
                      {activeAspect.name}
                    </h2>
                    <span
                      className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${
                        getSentimentBadgeColor(activeAspect.sentiment).bg
                      } ${getSentimentBadgeColor(activeAspect.sentiment).text} ${
                        getSentimentBadgeColor(activeAspect.sentiment).border
                      }`}
                    >
                      {activeAspect.sentiment} Sentiment
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Product: {selectedProduct.name} • Total mentions: {activeAspect.mentions.toLocaleString()}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectAspectForReview(activeAspect.name);
                    onNavigate("reviews");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 transition"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Explore All Reviews</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Sentiment Metrics Breakdown */}
              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-emerald-50/80 p-4 border border-emerald-100 text-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Positive
                  </span>
                  <div className="mt-1 text-2xl font-black text-emerald-700">
                    {activeAspect.positive}%
                  </div>
                  <span className="text-[10px] text-emerald-600">
                    ~{Math.round((activeAspect.mentions * activeAspect.positive) / 100)} mentions
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 text-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Neutral
                  </span>
                  <div className="mt-1 text-2xl font-black text-slate-700">
                    {activeAspect.neutral}%
                  </div>
                  <span className="text-[10px] text-slate-500">
                    ~{Math.round((activeAspect.mentions * activeAspect.neutral) / 100)} mentions
                  </span>
                </div>

                <div className="rounded-xl bg-rose-50/80 p-4 border border-rose-100 text-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-800">
                    Negative
                  </span>
                  <div className="mt-1 text-2xl font-black text-rose-700">
                    {activeAspect.negative}%
                  </div>
                  <span className="text-[10px] text-rose-600">
                    ~{Math.round((activeAspect.mentions * activeAspect.negative) / 100)} mentions
                  </span>
                </div>
              </div>

              {/* Customer Opinions Extracted Quotes */}
              <div className="mt-6">
                <div className="flex items-center gap-2 mb-3">
                  <Quote className="h-4 w-4 text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Extracted Customer Opinions & Arguments
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {activeAspect.opinions.map((op, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 text-sm text-slate-700"
                    >
                      <span className="text-indigo-500 font-serif text-lg leading-none select-none">“</span>
                      <span className="font-medium">{op}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Category Benchmark Context */}
              {activeAspect.benchmarkedVsCategory !== undefined && (
                <div className="mt-6 rounded-xl bg-indigo-50/50 p-4 border border-indigo-100 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-indigo-600" />
                    <span className="font-semibold text-slate-800">
                      Category Benchmark:
                    </span>
                  </div>
                  <span
                    className={`font-bold ${
                      activeAspect.benchmarkedVsCategory >= 0
                        ? "text-emerald-600"
                        : "text-rose-600"
                    }`}
                  >
                    {activeAspect.benchmarkedVsCategory >= 0 ? "+" : ""}
                    {activeAspect.benchmarkedVsCategory}% vs. Industry Average
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
