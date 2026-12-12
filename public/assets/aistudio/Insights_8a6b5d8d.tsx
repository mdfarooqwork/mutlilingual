import React from "react";
import { Product } from "../types";
import { InsightsGrid } from "../components/insights/InsightsGrid";
import { Sparkles, CheckSquare, Target, ArrowRight, ShieldCheck, Zap } from "lucide-react";

interface InsightsPageProps {
  products: Product[];
  selectedProduct: Product;
  onSelectProduct: (product: Product) => void;
  onNavigate: (route: string, productId?: string) => void;
}

export const InsightsPage: React.FC<InsightsPageProps> = ({
  products,
  selectedProduct,
  onSelectProduct,
  onNavigate,
}) => {
  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
              AI Decision Intelligence
            </h1>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
              Actionable Synthesis
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Convert aspect-based customer feedback into prioritized product, engineering, and marketing decisions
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

      {/* Main AI Insights 4 Quadrants Grid */}
      <InsightsGrid
        insights={selectedProduct.insights}
        productName={selectedProduct.name}
      />

      {/* Strategic Decision Support Module */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Target className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Executive Action Checklist
            </h3>
            <p className="text-xs text-slate-500">
              Automated high-impact tasks derived from recurring negative aspect mentions
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-700">
              <Zap className="h-4 w-4" />
              <span>Engineering Priority</span>
            </div>
            <p className="mt-2 text-xs text-slate-700 font-medium">
              Analyze battery firmware management and calibrate standby thermal throttling profiles.
            </p>
            <div className="mt-3 text-[10px] font-semibold text-slate-400">
              Impact: High • Effort: Medium
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-700">
              <ShieldCheck className="h-4 w-4" />
              <span>Customer Support Priority</span>
            </div>
            <p className="mt-2 text-xs text-slate-700 font-medium">
              Publish video guides in companion app for accessory compatibility, fast charging setup, and Wi-Fi pairing.
            </p>
            <div className="mt-3 text-[10px] font-semibold text-slate-400">
              Impact: High • Effort: Low
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-purple-700">
              <CheckSquare className="h-4 w-4" />
              <span>Packaging & Marketing</span>
            </div>
            <p className="mt-2 text-xs text-slate-700 font-medium">
              Review promotional trade-in incentives to alleviate consumer price friction points.
            </p>
            <div className="mt-3 text-[10px] font-semibold text-slate-400">
              Impact: Medium • Effort: Low
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
