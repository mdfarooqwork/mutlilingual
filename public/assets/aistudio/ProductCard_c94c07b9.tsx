import React from "react";
import { Product } from "../../types";
import { 
  Smartphone, 
  Tv, 
  Refrigerator, 
  Volume2, 
  Wind, 
  Package, 
  ArrowRight, 
  MessageSquare,
  Sparkles
} from "lucide-react";

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onToggleCompare?: (productId: string) => void;
  isCompared?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onSelect,
}) => {
  const getCategoryVisual = (category: string) => {
    switch (category.toLowerCase()) {
      case "smartphone":
        return {
          icon: Smartphone,
          bg: "bg-blue-50/80",
          color: "text-blue-600",
          border: "border-blue-100",
        };
      case "television":
        return {
          icon: Tv,
          bg: "bg-indigo-50/80",
          color: "text-indigo-600",
          border: "border-indigo-100",
        };
      case "audio":
        return {
          icon: Volume2,
          bg: "bg-purple-50/80",
          color: "text-purple-600",
          border: "border-purple-100",
        };
      case "climate control":
        return {
          icon: Wind,
          bg: "bg-cyan-50/80",
          color: "text-cyan-600",
          border: "border-cyan-100",
        };
      case "home appliances":
        return {
          icon: Refrigerator,
          bg: "bg-emerald-50/80",
          color: "text-emerald-600",
          border: "border-emerald-100",
        };
      default:
        return {
          icon: Package,
          bg: "bg-slate-50",
          color: "text-slate-600",
          border: "border-slate-100",
        };
    }
  };

  const visual = getCategoryVisual(product.category);
  const Icon = visual.icon;

  return (
    <div
      id={`product-card-${product.id}`}
      onClick={() => onSelect(product)}
      className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-all duration-200 hover:-translate-y-1 hover:border-indigo-400 hover:shadow-md cursor-pointer select-none"
    >
      {/* Product Information */}
      <div>
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${visual.border} ${visual.bg} ${visual.color} transition group-hover:scale-105`}
          >
            <Icon className="h-6 w-6" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>{product.brand}</span>
              <span>•</span>
              <span className="truncate">{product.category}</span>
            </div>
            <h3 className="mt-0.5 text-base font-bold text-slate-900 group-hover:text-indigo-600 transition truncate">
              {product.name}
            </h3>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400 font-medium">
              <MessageSquare className="h-3 w-3" />
              <span>{product.reviewCount.toLocaleString()} reviews analyzed</span>
            </div>
          </div>
        </div>

        {/* Sentiment Indicator */}
        <div className="mt-4 rounded-xl bg-slate-50/70 p-3 border border-slate-100/80 transition group-hover:bg-indigo-50/20 group-hover:border-indigo-100">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-600">Positive Sentiment</span>
            <span className="font-black text-emerald-600 text-sm">
              {product.overallSentiment.positive}%
            </span>
          </div>

          <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
            <div
              style={{ width: `${product.overallSentiment.positive}%` }}
              className="bg-emerald-500 transition-all duration-300"
            />
            <div
              style={{ width: `${product.overallSentiment.neutral}%` }}
              className="bg-slate-400/80"
            />
            <div
              style={{ width: `${product.overallSentiment.negative}%` }}
              className="bg-rose-500"
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 font-medium">
            <span>{product.overallSentiment.neutral}% Neutral</span>
            <span>{product.overallSentiment.negative}% Negative</span>
          </div>
        </div>

        {/* Aspects Preview Pills */}
        <div className="mt-3.5 flex flex-wrap gap-1">
          {product.aspects.slice(0, 3).map((a) => (
            <span
              key={a.id}
              className="rounded-md border border-slate-200/80 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 group-hover:border-slate-300"
            >
              {a.name}
            </span>
          ))}
          {product.aspects.length > 3 && (
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
              +{product.aspects.length - 3}
            </span>
          )}
        </div>
      </div>

      {/* Primary Action Button */}
      <div className="mt-5 border-t border-slate-100 pt-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 group-hover:text-indigo-600 transition">
            Intelligence Report
          </span>
          <div className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 group-hover:translate-x-1 transition-transform">
            <span>Analyze Reviews</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>
    </div>
  );
};
