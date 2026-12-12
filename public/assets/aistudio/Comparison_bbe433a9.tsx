import React, { useState } from "react";
import { Product } from "../types";
import { Layers, Plus, X, ArrowRight, Check, AlertCircle } from "lucide-react";
import { getSentimentBadgeColor } from "../utils/analysis";

interface ComparisonProps {
  products: Product[];
  comparedProductIds: string[];
  onToggleCompare: (productId: string) => void;
  onClearComparison: () => void;
  onSelectProduct: (product: Product) => void;
  onNavigate: (route: string, productId?: string) => void;
}

export const Comparison: React.FC<ComparisonProps> = ({
  products,
  comparedProductIds,
  onToggleCompare,
  onClearComparison,
  onSelectProduct,
  onNavigate,
}) => {
  // Ensure we compare at least products from comparedProductIds or default to the first two
  const comparedProducts = React.useMemo(() => {
    if (comparedProductIds.length > 0) {
      return products.filter((p) => comparedProductIds.includes(p.id)).slice(0, 3);
    }
    return products.slice(0, 2);
  }, [products, comparedProductIds]);

  const availableToAdd = products.filter(
    (p) => !comparedProducts.some((cp) => cp.id === p.id)
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
              Product Intelligence Comparison
            </h1>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
              Analytical Matrix
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Side-by-side analytical evaluation of review volume, aspect polarities, and affective distributions
          </p>
        </div>

        {comparedProducts.length > 0 && (
          <button
            type="button"
            onClick={onClearComparison}
            className="text-xs font-bold text-slate-500 hover:text-rose-600 transition"
          >
            Clear Selected
          </button>
        )}
      </div>

      {/* Product Selection Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-2">
            Compared Products ({comparedProducts.length}/3 max):
          </span>
          {comparedProducts.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-1.5 text-xs font-bold text-indigo-900"
            >
              <span>{p.name}</span>
              <button
                type="button"
                onClick={() => onToggleCompare(p.id)}
                className="text-indigo-400 hover:text-indigo-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}

          {comparedProducts.length < 3 && availableToAdd.length > 0 && (
            <div className="relative">
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    onToggleCompare(e.target.value);
                    e.target.value = "";
                  }
                }}
                defaultValue=""
                className="h-8 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 focus:outline-none"
              >
                <option value="" disabled>
                  + Add product to compare...
                </option>
                {availableToAdd.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Comparison Matrix Table */}
      {comparedProducts.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4 w-1/4">Metric</th>
                {comparedProducts.map((p) => (
                  <th key={p.id} className="px-5 py-4 w-1/4">
                    <div className="font-extrabold text-slate-900 text-sm">
                      {p.name}
                    </div>
                    <div className="text-[11px] font-medium text-slate-400">
                      {p.brand} • {p.category}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {/* Reviews Analyzed */}
              <tr>
                <td className="px-5 py-3.5 font-bold text-slate-900 bg-slate-50/40">
                  Review Volume
                </td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="px-5 py-3.5 font-bold text-slate-800">
                    {p.reviewCount.toLocaleString()} reviews
                  </td>
                ))}
              </tr>

              {/* Star Rating */}
              <tr>
                <td className="px-5 py-3.5 font-bold text-slate-900 bg-slate-50/40">
                  Average Rating
                </td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="px-5 py-3.5 font-bold text-amber-500">
                    ★ {p.rating} / 5.0
                  </td>
                ))}
              </tr>

              {/* Positive Sentiment % */}
              <tr>
                <td className="px-5 py-3.5 font-bold text-slate-900 bg-slate-50/40">
                  Positive Sentiment
                </td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="px-5 py-3.5 font-extrabold text-emerald-600 text-sm">
                    {p.overallSentiment.positive}%
                  </td>
                ))}
              </tr>

              {/* Neutral Sentiment % */}
              <tr>
                <td className="px-5 py-3.5 font-bold text-slate-900 bg-slate-50/40">
                  Neutral Sentiment
                </td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="px-5 py-3.5 font-semibold text-slate-600">
                    {p.overallSentiment.neutral}%
                  </td>
                ))}
              </tr>

              {/* Negative Sentiment % */}
              <tr>
                <td className="px-5 py-3.5 font-bold text-slate-900 bg-slate-50/40">
                  Negative Sentiment
                </td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="px-5 py-3.5 font-extrabold text-rose-600 text-sm">
                    {p.overallSentiment.negative}%
                  </td>
                ))}
              </tr>

              {/* Dominant Emotion */}
              <tr>
                <td className="px-5 py-3.5 font-bold text-slate-900 bg-slate-50/40">
                  Dominant Emotion
                </td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="px-5 py-3.5">
                    <span className="rounded-md bg-indigo-50 px-2.5 py-1 font-bold text-indigo-700">
                      {p.dominantEmotion}
                    </span>
                  </td>
                ))}
              </tr>

              {/* Top Positive Aspect */}
              <tr>
                <td className="px-5 py-3.5 font-bold text-slate-900 bg-slate-50/40">
                  Top Positive Aspect
                </td>
                {comparedProducts.map((p) => {
                  const sorted = [...p.aspects].sort((a, b) => b.positive - a.positive);
                  const top = sorted[0];
                  return (
                    <td key={p.id} className="px-5 py-3.5">
                      <div className="font-bold text-emerald-700">{top?.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {top?.positive}% positive endorsement
                      </div>
                    </td>
                  );
                })}
              </tr>

              {/* Top Friction Aspect */}
              <tr>
                <td className="px-5 py-3.5 font-bold text-slate-900 bg-slate-50/40">
                  Top Negative / Friction Aspect
                </td>
                {comparedProducts.map((p) => {
                  const sorted = [...p.aspects].sort((a, b) => b.negative - a.negative);
                  const topNeg = sorted[0];
                  return (
                    <td key={p.id} className="px-5 py-3.5">
                      <div className="font-bold text-rose-700">{topNeg?.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {topNeg?.negative}% negative mentions
                      </div>
                    </td>
                  );
                })}
              </tr>

              {/* Detailed Report Action */}
              <tr>
                <td className="px-5 py-4 font-bold text-slate-900 bg-slate-50/40">
                  Detailed Dashboard
                </td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProduct(p);
                        onNavigate("dashboard", p.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-600 transition"
                    >
                      <span>Open Full Report</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Layers className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            No products selected for comparison
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Select products from the catalog to view a side-by-side metric matrix.
          </p>
        </div>
      )}

      {/* Analytical Note (Respecting Section 21) */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-xs text-slate-500 shadow-xs">
        <span className="font-semibold text-slate-700">Analytical Policy Note:</span> Metrics are displayed strictly side-by-side without subjective "Winner" or "Best" classifications to maintain neutral empirical analysis across different product categories.
      </div>
    </div>
  );
};
