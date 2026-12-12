import React, { useState } from "react";
import { Product } from "../types";
import { TrendChart } from "../components/dashboard/TrendChart";
import { TrendingUp, Calendar, ArrowUpRight, ArrowDownRight, Sparkles, Filter } from "lucide-react";

interface TrendsProps {
  products: Product[];
  selectedProduct: Product;
  onSelectProduct: (product: Product) => void;
}

export const Trends: React.FC<TrendsProps> = ({
  products,
  selectedProduct,
  onSelectProduct,
}) => {
  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
              Sentiment & Aspect Trends
            </h1>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
              Temporal Analysis
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Track historical sentiment trajectories and analyze how specific feature perceptions change over time
          </p>
        </div>

        {/* Product selector */}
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
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Primary Trend Chart Component */}
      <TrendChart
        trends={selectedProduct.trends}
        aspects={selectedProduct.aspects}
      />

      {/* Monthly Timeline Breakdown Cards */}
      <div>
        <h3 className="text-base font-bold text-slate-900 mb-3">
          Monthly Ingestion Snapshot ({selectedProduct.trends.length} Months)
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {selectedProduct.trends.map((t, idx) => {
            const prev = idx > 0 ? selectedProduct.trends[idx - 1] : null;
            const posDiff = prev ? t.positive - prev.positive : 0;

            return (
              <div
                key={t.month}
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {t.month}
                </div>
                <div className="mt-2 text-xl font-black text-slate-900">
                  {t.positive}%
                </div>
                <div className="text-[11px] text-slate-500">
                  Positive Net
                </div>

                <div className="mt-3 flex items-center gap-1 text-[10px] font-semibold border-t border-slate-100 pt-2">
                  {posDiff > 0 ? (
                    <span className="flex items-center text-emerald-600">
                      <ArrowUpRight className="h-3 w-3" />
                      +{posDiff}% MoM
                    </span>
                  ) : posDiff < 0 ? (
                    <span className="flex items-center text-rose-600">
                      <ArrowDownRight className="h-3 w-3" />
                      {posDiff}% MoM
                    </span>
                  ) : (
                    <span className="text-slate-400">Steady</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Trend Insights */}
      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5">
        <div className="flex items-center gap-2 mb-2">
          <Sparkles className="h-4 w-4 text-indigo-600" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-900">
            Automated Trend Observations
          </h4>
        </div>
        <p className="text-xs text-indigo-950 leading-relaxed font-medium">
          Sentiment for <span className="font-bold">{selectedProduct.name}</span> remained stable with a peak positive rate in March ({selectedProduct.trends[2]?.positive}%). Negative mentions are driven predominantly by secondary aspects such as packaging, accessory bundles, and peak summer thermal factors.
        </p>
      </div>
    </div>
  );
};
