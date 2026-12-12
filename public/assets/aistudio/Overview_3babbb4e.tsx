import React, { useState, useRef, useEffect } from "react";
import { Product, DatasetInfo, ProductSearchResult } from "../types";
import { productService } from "../services/productService";
import { ProductCard } from "../components/products/ProductCard";
import { 
  Search, 
  Sparkles, 
  Layers, 
  ArrowRight,
  TrendingUp,
  Smile,
  MessageSquare,
  Package,
  Clock,
  Flame,
  Tag,
  ChevronRight,
  X,
  AlertCircle,
  Loader2
} from "lucide-react";

interface OverviewProps {
  products: Product[];
  datasetInfo: DatasetInfo;
  onSelectProduct: (product: Product) => void;
  onNavigate: (route: string, productId?: string) => void;
  onToggleCompare: (productId: string) => void;
  comparedProductIds: string[];
}

export const Overview: React.FC<OverviewProps> = ({
  products,
  datasetInfo,
  onSelectProduct,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState("all");
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Real API Search States
  const [searchResults, setSearchResults] = useState<ProductSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Close floating search panel when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced API Search via productService.searchProducts
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    setIsSearching(true);
    setSearchError(null);

    const timer = setTimeout(async () => {
      try {
        const results = await productService.searchProducts(trimmed);
        setSearchResults(results);
      } catch (err: any) {
        console.error("API search error:", err);
        setSearchError(err?.message || "Failed to query products from API.");
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Categories list
  const categories = React.useMemo(() => {
    return Array.from(new Set(products.map((p) => p.category)));
  }, [products]);

  // Filtered products for active category in catalog view
  const filteredCatalogProducts = React.useMemo(() => {
    return products.filter((p) => {
      const matchCat =
        selectedCategoryFilter === "all" || p.category === selectedCategoryFilter;
      if (!searchQuery.trim()) return matchCat;
      const q = searchQuery.toLowerCase().trim();
      const matchText =
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.productTitle && p.productTitle.toLowerCase().includes(q)) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.id && p.id.toLowerCase().includes(q)) ||
        (p.productId && p.productId.toLowerCase().includes(q)) ||
        p.aspects.some((a) => a.name.toLowerCase().includes(q));
      return matchCat && matchText;
    });
  }, [products, searchQuery, selectedCategoryFilter]);

  // Handle direct product selection from local catalog
  const handleSelect = (product: Product) => {
    onSelectProduct(product);
    onNavigate("dashboard", product.id);
  };

  // Handle selection from API search results
  const handleSelectSearchResult = async (result: ProductSearchResult) => {
    setIsSearchFocused(false);
    try {
      const fullProduct = await productService.getProductById(result.id || result.productId || "");
      if (fullProduct) {
        onSelectProduct(fullProduct);
        onNavigate("dashboard", fullProduct.id);
        return;
      }
    } catch (e) {
      console.warn("Could not fetch full product from API, using fallback:", e);
    }

    const localMatch = products.find((p) => p.id === result.id || p.productId === result.id);
    if (localMatch) {
      onSelectProduct(localMatch);
      onNavigate("dashboard", localMatch.id);
    }
  };

  return (
    <div className="space-y-12 pb-16">
      {/* 1. HERO EXPERIENCE (Section 1) */}
      <div className="relative pt-6 pb-2 text-center max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 rounded-full border border-sky-200/90 bg-sky-50/70 px-3.5 py-1 text-xs font-semibold text-sky-800 shadow-2xs">
          <Sparkles className="h-3.5 w-3.5 text-sky-600" />
          <span>
            {datasetInfo.sourceType === "kaggle" 
              ? "Kagglehub Ingested • Amazon US Customer Reviews" 
              : "Aspect-Based Sentiment & Opinion Mining"}
          </span>
        </div>

        <h1 className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-900 leading-[1.15]">
          Understand what your customers <br className="hidden sm:inline" />
          <span className="text-indigo-600">really think.</span>
        </h1>

        <p className="mt-4 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed font-normal">
          Turn thousands of customer reviews into clear product intelligence — from sentiment and emotions to the issues customers want you to fix.
        </p>

        {/* Interactive AI Search Field & Floating Command Panel */}
        <div ref={searchContainerRef} className="relative mt-8 max-w-2xl mx-auto">
          <div
            className={`relative flex items-center rounded-2xl border bg-white shadow-xs transition-all duration-200 ${
              isSearchFocused
                ? "border-indigo-600 ring-4 ring-indigo-50 shadow-md"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <div className="pl-4.5 pr-2 text-slate-400">
              <Search className="h-5 w-5 text-slate-400" />
            </div>

            <input
              id="hero-ai-search-input"
              type="text"
              placeholder="Search Amazon customer reviews (e.g. Sony WH-1000XM4, Bose 700, Logitech, Kindle)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              className="h-14 w-full bg-transparent pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />

            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mr-2 p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            <div className="hidden sm:flex items-center pr-3">
              <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500">
                REST API Search
              </span>
            </div>
          </div>

          {/* Floating AI Command / Quick Selection Panel */}
          {isSearchFocused && (
            <div className="absolute left-0 right-0 top-16 z-50 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl text-left transition-all animate-in fade-in slide-in-from-top-2 duration-150">
              {/* Dynamic Matches if typing */}
              {searchQuery.trim() ? (
                <div>
                  <div className="flex items-center justify-between px-2 pb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      API Search Results ({searchResults.length})
                    </span>
                    {isSearching && (
                      <span className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-600">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Querying API...
                      </span>
                    )}
                  </div>

                  {/* 1. Loading State */}
                  {isSearching && searchResults.length === 0 && (
                    <div className="flex items-center justify-center gap-2 p-6 text-xs text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                      <span>Searching dataset via REST API...</span>
                    </div>
                  )}

                  {/* 2. Error State */}
                  {searchError && !isSearching && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-700">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
                      <div>
                        <p className="font-semibold">Unable to fetch products from API</p>
                        <p className="text-[11px] text-rose-600 mt-0.5">{searchError}</p>
                      </div>
                    </div>
                  )}

                  {/* 3. Results State */}
                  {!isSearching && !searchError && searchResults.length > 0 && (
                    <div className="space-y-1 max-h-72 overflow-y-auto pr-1">
                      {searchResults.map((prod) => (
                        <button
                          key={prod.id || prod.productId}
                          type="button"
                          onClick={() => handleSelectSearchResult(prod)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition hover:bg-indigo-50/60 group"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="font-bold text-slate-900 group-hover:text-indigo-600 truncate">
                              {prod.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                              <span className="font-medium text-slate-700">{prod.category}</span>
                              <span>•</span>
                              <span className="font-mono text-slate-400">ID: {prod.productId || prod.id}</span>
                              {(prod.marketplace || prod.country) && (
                                <>
                                  <span>•</span>
                                  <span className="text-slate-500">{prod.marketplace || prod.country}</span>
                                </>
                              )}
                              {typeof prod.reviewCount === "number" && prod.reviewCount > 0 && (
                                <>
                                  <span>•</span>
                                  <span className="text-slate-500">{prod.reviewCount.toLocaleString()} reviews</span>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {typeof prod.positivePercentage === "number" && (
                              <span className="font-semibold text-emerald-600 text-xs">
                                {prod.positivePercentage}% Pos
                              </span>
                            )}
                            <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* 4. Empty State */}
                  {!isSearching && !searchError && searchResults.length === 0 && (
                    <div className="p-4 text-center text-xs text-slate-500">
                      No matching products found in the current dataset.
                    </div>
                  )}
                </div>
              ) : (
                /* Default AI Command Suggestions: Recent & Popular Products + Categories */
                <div className="space-y-4">
                  {/* Recent / Suggested Products */}
                  <div>
                    <div className="flex items-center gap-1.5 px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Recent / Suggested Products</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {products.slice(0, 4).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            handleSelect(p);
                            setIsSearchFocused(false);
                          }}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-left transition hover:border-indigo-200 hover:bg-indigo-50/40 group"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="font-bold text-xs text-slate-900 group-hover:text-indigo-600 truncate">
                              {p.name}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {p.category} • ID: {p.id}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-600 shrink-0">
                            {p.overallSentiment.positive}%
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Available Categories */}
                  <div className="border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1.5 px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <Tag className="h-3.5 w-3.5" />
                      <span>Available Categories</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 px-1">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setSelectedCategoryFilter(cat);
                            setIsSearchFocused(false);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-indigo-400 hover:text-indigo-600 transition"
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. PRODUCT DISCOVERY (Section 2) */}
      <div className="pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <div>
            <h2 className="text-2xl font-black text-slate-900">
              Explore your products
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Select any product to launch its full sentiment, aspect and emotion intelligence report
            </p>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategoryFilter("all")}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                selectedCategoryFilter === "all"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              All ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategoryFilter(cat)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  selectedCategoryFilter === cat
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Visually Elegant Product Discovery Layout */}
        {filteredCatalogProducts.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCatalogProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={handleSelect}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <Package className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              No matching products found in the current dataset.
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Try selecting "All" categories or clearing your search.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategoryFilter("all");
              }}
              className="mt-4 inline-flex items-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600 transition"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* 3. ANALYTICAL CAPABILITIES BAR */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-4">
          Integrated Customer Feedback Mining Engine
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Aspect-Level Sentiment</h4>
              <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                Extracts precise product dimensions (Display, Camera, Battery, Software) and scores individual polarity.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
              <Smile className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Affective Emotion Mapping</h4>
              <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                Distinguishes customer Satisfaction and Joy from Frustration, Disappointment, and Anger.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Actionable AI Insights</h4>
              <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                Synthesizes customer likes, dislikes, improvement opportunities, and emerging risks into an executive checklist.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
