import React, { useState } from "react";
import { Product, Review } from "../types";
import { ReviewCard } from "../components/reviews/ReviewCard";
import { 
  Search, 
  Filter, 
  RotateCcw, 
  MessageSquare, 
  Globe2, 
  MapPin, 
  Languages, 
  Layers, 
  ThumbsUp, 
  ThumbsDown,
  Minus,
  Smile,
  ArrowLeft,
  Cloud,
  X
} from "lucide-react";
import { DEMO_REGIONS, DEMO_COUNTRIES_BY_REGION, DEMO_LANGUAGES } from "../data/regionalData";

interface ReviewsProps {
  products: Product[];
  selectedProductId: string;
  onSelectProduct: (product: Product) => void;
  prefilteredRegion?: string;
  prefilteredCountry?: string;
  prefilteredLanguage?: string;
  prefilteredAspect?: string;
  prefilteredSentiment?: string;
  prefilteredEmotion?: string;
  onClearPrefilteredRegion?: () => void;
  onClearPrefilteredCountry?: () => void;
  onClearPrefilteredLanguage?: () => void;
  onClearPrefilteredAspect?: () => void;
  onClearPrefilteredSentiment?: () => void;
  onClearPrefilteredEmotion?: () => void;
  onNavigate?: (route: string) => void;
}

export const Reviews: React.FC<ReviewsProps> = ({
  products,
  selectedProductId,
  onSelectProduct,
  prefilteredRegion,
  prefilteredCountry,
  prefilteredLanguage,
  prefilteredAspect,
  prefilteredSentiment,
  prefilteredEmotion,
  onClearPrefilteredRegion,
  onClearPrefilteredCountry,
  onClearPrefilteredLanguage,
  onClearPrefilteredAspect,
  onClearPrefilteredSentiment,
  onClearPrefilteredEmotion,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeProductId, setActiveProductId] = useState(
    selectedProductId || (products[0]?.id ?? "all")
  );
  const [activeRegion, setActiveRegion] = useState(prefilteredRegion || "all");
  const [activeCountry, setActiveCountry] = useState(prefilteredCountry || "all");
  const [activeLanguage, setActiveLanguage] = useState(prefilteredLanguage || "all");
  const [activeAspect, setActiveAspect] = useState(prefilteredAspect || "all");
  const [activeSentiment, setActiveSentiment] = useState(prefilteredSentiment || "all");
  const [activeEmotion, setActiveEmotion] = useState(prefilteredEmotion || "all");
  const [activeRating, setActiveRating] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "highest" | "lowest">("newest");

  // Sync external prefilter changes
  React.useEffect(() => {
    if (selectedProductId) setActiveProductId(selectedProductId);
  }, [selectedProductId]);

  React.useEffect(() => {
    if (prefilteredRegion) setActiveRegion(prefilteredRegion);
  }, [prefilteredRegion]);

  React.useEffect(() => {
    if (prefilteredCountry) setActiveCountry(prefilteredCountry);
  }, [prefilteredCountry]);

  React.useEffect(() => {
    if (prefilteredLanguage) setActiveLanguage(prefilteredLanguage);
  }, [prefilteredLanguage]);

  React.useEffect(() => {
    if (prefilteredAspect) setActiveAspect(prefilteredAspect);
  }, [prefilteredAspect]);

  React.useEffect(() => {
    if (prefilteredSentiment) setActiveSentiment(prefilteredSentiment);
  }, [prefilteredSentiment]);

  React.useEffect(() => {
    if (prefilteredEmotion) setActiveEmotion(prefilteredEmotion);
  }, [prefilteredEmotion]);

  // Aggregate available aspects
  const availableAspects = React.useMemo(() => {
    const aspectsSet = new Set<string>();
    const targetProducts =
      activeProductId === "all"
        ? products
        : products.filter((p) => p.id === activeProductId);

    targetProducts.forEach((p) => {
      p.aspects.forEach((a) => aspectsSet.add(a.name));
    });
    return Array.from(aspectsSet);
  }, [products, activeProductId]);

  // Aggregate available emotions
  const availableEmotions = React.useMemo(() => {
    const emotionsSet = new Set<string>();
    const targetProducts =
      activeProductId === "all"
        ? products
        : products.filter((p) => p.id === activeProductId);

    targetProducts.forEach((p) => {
      p.emotions.forEach((e) => emotionsSet.add(e.emotion));
    });
    return Array.from(emotionsSet);
  }, [products, activeProductId]);

  // Available countries based on active region
  const availableCountries = React.useMemo(() => {
    if (activeRegion && activeRegion !== "all") {
      return DEMO_COUNTRIES_BY_REGION[activeRegion] || [];
    }
    return Object.values(DEMO_COUNTRIES_BY_REGION).flat();
  }, [activeRegion]);

  // All candidate reviews
  const allCandidateReviews = React.useMemo(() => {
    if (activeProductId === "all") {
      return products.flatMap((p) => p.reviews);
    }
    const found = products.find((p) => p.id === activeProductId);
    return found ? found.reviews : [];
  }, [products, activeProductId]);

  // Filtered reviews
  const filteredReviews = React.useMemo(() => {
    return allCandidateReviews
      .filter((rev) => {
        // Search query (matches text, translation, customerName, or aspects)
        const q = searchQuery.toLowerCase().trim();
        const matchSearch =
          !q ||
          rev.text.toLowerCase().includes(q) ||
          (rev.translation ? rev.translation.toLowerCase().includes(q) : false) ||
          rev.customerName.toLowerCase().includes(q) ||
          rev.aspects.some((a) => a.toLowerCase().includes(q));

        // Region
        const matchRegion =
          activeRegion === "all" || rev.region === activeRegion;

        // Country
        const matchCountry =
          activeCountry === "all" || rev.country === activeCountry;

        // Language
        const matchLanguage =
          activeLanguage === "all" ||
          rev.language === activeLanguage ||
          rev.languageName === activeLanguage ||
          rev.languageCode?.toLowerCase() === activeLanguage.toLowerCase();

        // Aspect
        const matchAspect =
          activeAspect === "all" ||
          rev.aspects.some(
            (a) => a.toLowerCase() === activeAspect.toLowerCase()
          );

        // Sentiment
        const matchSentiment =
          activeSentiment === "all" || rev.sentiment.toLowerCase() === activeSentiment.toLowerCase();

        // Emotion
        const matchEmotion =
          activeEmotion === "all" ||
          rev.emotion.toLowerCase() === activeEmotion.toLowerCase();

        // Rating
        const matchRating =
          activeRating === "all" || rev.rating.toString() === activeRating;

        return (
          matchSearch &&
          matchRegion &&
          matchCountry &&
          matchLanguage &&
          matchAspect &&
          matchSentiment &&
          matchEmotion &&
          matchRating
        );
      })
      .sort((a, b) => {
        if (sortBy === "highest") return b.rating - a.rating;
        if (sortBy === "lowest") return a.rating - b.rating;
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      });
  }, [
    allCandidateReviews,
    searchQuery,
    activeRegion,
    activeCountry,
    activeLanguage,
    activeAspect,
    activeSentiment,
    activeEmotion,
    activeRating,
    sortBy,
  ]);

  const currentProductName = React.useMemo(() => {
    if (activeProductId === "all") return "All Products";
    const found = products.find((p) => p.id === activeProductId);
    return found ? found.name : "Selected Product";
  }, [products, activeProductId]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setActiveRegion("all");
    setActiveCountry("all");
    setActiveLanguage("all");
    setActiveAspect("all");
    setActiveSentiment("all");
    setActiveEmotion("all");
    setActiveRating("all");
    setSortBy("newest");
    if (onClearPrefilteredRegion) onClearPrefilteredRegion();
    if (onClearPrefilteredCountry) onClearPrefilteredCountry();
    if (onClearPrefilteredLanguage) onClearPrefilteredLanguage();
    if (onClearPrefilteredAspect) onClearPrefilteredAspect();
    if (onClearPrefilteredSentiment) onClearPrefilteredSentiment();
    if (onClearPrefilteredEmotion) onClearPrefilteredEmotion();
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    activeRegion !== "all" ||
    activeCountry !== "all" ||
    activeLanguage !== "all" ||
    activeAspect !== "all" ||
    activeSentiment !== "all" ||
    activeEmotion !== "all" ||
    activeRating !== "all";

  return (
    <div className="space-y-6 pb-16">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
              Explore Customer Voices
            </h1>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
              {currentProductName}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 font-medium">
            Search, filter, and inspect verified multilingual customer feedback and aspect polarity evidence.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs">
            Showing {filteredReviews.length} Reviews
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("nlp")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700 shadow-2xs hover:bg-sky-100 transition"
            >
              <Cloud className="h-3.5 w-3.5 text-sky-600" />
              <span>Word Cloud & ML</span>
            </button>
          )}
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("dashboard")}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-indigo-600 transition ml-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Analytical Context Bar & Active Filter Dismissals (Section 21) */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-indigo-50/70 p-3.5 px-4 border border-indigo-100 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 text-indigo-900 font-medium">
            <span className="font-bold mr-1 flex items-center gap-1">
              <Filter className="h-3 w-3 text-indigo-600" />
              <span>Context Filters:</span>
            </span>

            {/* Region */}
            {activeRegion !== "all" && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 font-bold text-indigo-700 shadow-2xs">
                <Globe2 className="h-3 w-3" />
                <span>Market: {activeRegion}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveRegion("all");
                    setActiveCountry("all");
                    if (onClearPrefilteredRegion) onClearPrefilteredRegion();
                  }}
                  className="ml-1 text-indigo-400 hover:text-indigo-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {/* Country */}
            {activeCountry !== "all" && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 font-bold text-blue-700 shadow-2xs">
                <MapPin className="h-3 w-3" />
                <span>Country: {activeCountry}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCountry("all");
                    if (onClearPrefilteredCountry) onClearPrefilteredCountry();
                  }}
                  className="ml-1 text-blue-400 hover:text-blue-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {/* Language */}
            {activeLanguage !== "all" && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 font-bold text-violet-700 shadow-2xs">
                <Languages className="h-3 w-3" />
                <span>Language: {activeLanguage}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveLanguage("all");
                    if (onClearPrefilteredLanguage) onClearPrefilteredLanguage();
                  }}
                  className="ml-1 text-violet-400 hover:text-violet-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {/* Aspect */}
            {activeAspect !== "all" && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 font-bold text-amber-700 shadow-2xs">
                <Layers className="h-3 w-3" />
                <span>Aspect: {activeAspect}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveAspect("all");
                    if (onClearPrefilteredAspect) onClearPrefilteredAspect();
                  }}
                  className="ml-1 text-amber-400 hover:text-amber-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {/* Sentiment */}
            {activeSentiment !== "all" && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 font-bold text-slate-800 shadow-2xs">
                <ThumbsUp className="h-3 w-3" />
                <span>Sentiment: {activeSentiment}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSentiment("all");
                    if (onClearPrefilteredSentiment) onClearPrefilteredSentiment();
                  }}
                  className="ml-1 text-slate-400 hover:text-slate-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {/* Emotion */}
            {activeEmotion !== "all" && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 font-bold text-pink-700 shadow-2xs">
                <Smile className="h-3 w-3" />
                <span>Emotion: {activeEmotion}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveEmotion("all");
                    if (onClearPrefilteredEmotion) onClearPrefilteredEmotion();
                  }}
                  className="ml-1 text-pink-400 hover:text-pink-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {/* Query */}
            {searchQuery && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 font-bold text-slate-700 shadow-2xs">
                <span>"{searchQuery}"</span>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="ml-1 text-slate-400 hover:text-slate-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:text-indigo-900 ml-3 shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset All</span>
          </button>
        </div>
      )}

      {/* 3. Filter Matrix Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6 space-y-4">
        {/* Search row: "Search within customer feedback..." */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="reviews-search-input"
            type="text"
            placeholder="Search within customer feedback (original or English translation)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-11 w-full rounded-2xl border border-slate-200 bg-slate-50/70 pl-11 pr-4 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:bg-white focus:outline-none"
          />
        </div>

        {/* Sentiment Quick Selection Pills */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Sentiment:
          </span>
          {[
            { id: "all", label: "All Sentiments" },
            { id: "Positive", label: "Positive", icon: ThumbsUp },
            { id: "Neutral", label: "Neutral", icon: Minus },
            { id: "Negative", label: "Negative", icon: ThumbsDown },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveSentiment(s.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                activeSentiment.toLowerCase() === s.id.toLowerCase()
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {s.icon && <s.icon className="h-3 w-3" />}
              <span>{s.label}</span>
            </button>
          ))}
        </div>

        {/* Filter Dropdowns Grid - Includes Region, Country, Language */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {/* Market / Region */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Market / Region
            </label>
            <select
              value={activeRegion}
              onChange={(e) => {
                setActiveRegion(e.target.value);
                setActiveCountry("all");
              }}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Markets</option>
              {DEMO_REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Country */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Country
            </label>
            <select
              value={activeCountry}
              onChange={(e) => setActiveCountry(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Countries</option>
              {availableCountries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Language */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Language
            </label>
            <select
              value={activeLanguage}
              onChange={(e) => setActiveLanguage(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Languages</option>
              {DEMO_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.name}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>

          {/* Aspect Filter */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Aspect
            </label>
            <select
              value={activeAspect}
              onChange={(e) => setActiveAspect(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Aspects</option>
              {availableAspects.map((asp) => (
                <option key={asp} value={asp}>
                  {asp}
                </option>
              ))}
            </select>
          </div>

          {/* Emotion Filter */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Emotion
            </label>
            <select
              value={activeEmotion}
              onChange={(e) => setActiveEmotion(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Emotions</option>
              {availableEmotions.map((em) => (
                <option key={em} value={em}>
                  {em}
                </option>
              ))}
            </select>
          </div>

          {/* Sort */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Sort
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              <option value="newest">Most Recent</option>
              <option value="highest">Highest Rating</option>
              <option value="lowest">Lowest Rating</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. Review Cards Grid */}
      {filteredReviews.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredReviews.map((rev) => (
            <ReviewCard
              key={rev.id}
              review={rev}
              onAspectClick={(asp) => setActiveAspect(asp)}
              onRegionClick={(reg) => {
                setActiveRegion(reg);
                setActiveCountry("all");
              }}
              onLanguageClick={(lang) => setActiveLanguage(lang)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-2xs">
          <MessageSquare className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            No reviews match your current filters.
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Try adjusting your search keywords or clearing geographical and aspect filters.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset All Filters</span>
          </button>
        </div>
      )}
    </div>
  );
};
