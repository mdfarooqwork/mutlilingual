import React, { useState } from "react";
import { Product } from "../types";
import { ProductCard } from "../components/products/ProductCard";
import { 
  Search, 
  Filter, 
  LayoutGrid, 
  List, 
  ArrowRight, 
  ThumbsUp, 
  MessageSquare,
  Sparkles
} from "lucide-react";

interface ProductsProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onNavigate: (route: string, productId?: string) => void;
  onToggleCompare: (productId: string) => void;
  comparedProductIds: string[];
}

export const Products: React.FC<ProductsProps> = ({
  products,
  onSelectProduct,
  onNavigate,
  onToggleCompare,
  comparedProductIds,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBrand, setSelectedBrand] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedSentimentTier, setSelectedSentimentTier] = useState("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  // Dynamically extract categories and brands from current dataset
  const brands = React.useMemo(() => {
    return Array.from(new Set(products.map((p) => p.brand)));
  }, [products]);

  const categories = React.useMemo(() => {
    return Array.from(new Set(products.map((p) => p.category)));
  }, [products]);

  const filteredProducts = React.useMemo(() => {
    return products.filter((p) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.productTitle && p.productTitle.toLowerCase().includes(q)) ||
        (p.id && p.id.toLowerCase().includes(q)) ||
        (p.productId && p.productId.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        p.aspects.some((a) => a.name.toLowerCase().includes(q));

      const matchBrand = selectedBrand === "all" || p.brand === selectedBrand;
      const matchCat = selectedCategory === "all" || p.category === selectedCategory;

      let matchTier = true;
      if (selectedSentimentTier === "high") {
        matchTier = p.overallSentiment.positive >= 70;
      } else if (selectedSentimentTier === "moderate") {
        matchTier = p.overallSentiment.positive >= 60 && p.overallSentiment.positive < 70;
      } else if (selectedSentimentTier === "mixed") {
        matchTier = p.overallSentiment.positive < 60;
      }

      return matchQuery && matchBrand && matchCat && matchTier;
    });
  }, [products, searchQuery, selectedBrand, selectedCategory, selectedSentimentTier]);

  return (
    <div className="space-y-6 pb-12">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
            Product Catalog
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Select any product to analyze customer reviews, aspect sentiment, and improvement insights.
          </p>
        </div>

        {/* View toggle & optional compare */}
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded-lg p-1.5 transition ${
                viewMode === "grid" ? "bg-slate-100 text-slate-900" : "text-slate-400 hover:text-slate-600"
              }`}
              title="Grid View"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`rounded-lg p-1.5 transition ${
                viewMode === "table" ? "bg-slate-100 text-slate-900" : "text-slate-400 hover:text-slate-600"
              }`}
              title="Table View"
            >
              <List className="h-4 w-4" />
            </button>
          </div>

          {comparedProductIds.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate("compare")}
              className="text-xs font-semibold text-slate-500 hover:text-indigo-600 transition px-2"
            >
              Comparison ({comparedProductIds.length})
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Categories ({categories.length})</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Brand Filter */}
          <div>
            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Brands ({brands.length})</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* Sentiment Filter */}
          <div>
            <select
              value={selectedSentimentTier}
              onChange={(e) => setSelectedSentimentTier(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Sentiments</option>
              <option value="high">High Positive (&gt; 70%)</option>
              <option value="moderate">Moderate Positive (60–70%)</option>
              <option value="mixed">Mixed Sentiment (&lt; 60%)</option>
            </select>
          </div>
        </div>

        {/* Active Filter Clear */}
        {(searchQuery || selectedCategory !== "all" || selectedBrand !== "all" || selectedSentimentTier !== "all") && (
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-500">
            <span>
              Showing {filteredProducts.length} of {products.length} products
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("all");
                setSelectedBrand("all");
                setSelectedSentimentTier("all");
              }}
              className="font-bold text-indigo-600 hover:text-indigo-800"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Grid or Table Display */}
      {filteredProducts.length > 0 ? (
        viewMode === "grid" ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={(p) => {
                  onSelectProduct(p);
                  onNavigate("dashboard", p.id);
                }}
                onToggleCompare={onToggleCompare}
                isCompared={comparedProductIds.includes(product.id)}
              />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Product</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Reviews</th>
                  <th className="px-4 py-3.5">Sentiment</th>
                  <th className="px-4 py-3.5">Dominant Emotion</th>
                  <th className="px-4 py-3.5">Top Aspects</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-400">{p.brand}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {p.category}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {p.reviewCount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-emerald-600 text-xs">
                          {p.overallSentiment.positive}%
                        </span>
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                          <div
                            style={{ width: `${p.overallSentiment.positive}%` }}
                            className="h-full bg-emerald-500"
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                        {p.dominantEmotion}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {p.aspects.slice(0, 3).map((a) => a.name).join(", ")}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProduct(p);
                          onNavigate("dashboard", p.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-600 transition"
                      >
                        <span>Analyze Reviews</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <h3 className="text-base font-bold text-slate-900">
            No matching products found in the current dataset.
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Try searching by product name, product ID, or category.
          </p>
        </div>
      )}
    </div>
  );
};
