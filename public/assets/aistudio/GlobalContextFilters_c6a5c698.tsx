import React, { useState, useRef, useEffect, useMemo } from "react";
import { 
  Globe2, 
  Languages, 
  Check, 
  ChevronDown, 
  X, 
  RotateCcw, 
  Search, 
  SlidersHorizontal,
  Smile,
  Heart,
  Sparkles,
  AlertCircle,
  Frown,
  Flame,
  Layers,
  ThumbsUp,
  Minus,
  ThumbsDown
} from "lucide-react";
import { LANGUAGE_FLAGS } from "../../data/regionalData";

interface GlobalContextFiltersProps {
  availableMarkets: string[];
  availableLanguages: string[];
  selectedMarkets: string[];
  selectedLanguages: string[];
  onToggleMarket: (market: string) => void;
  onSelectAllMarkets: () => void;
  onClearMarkets: () => void;
  onToggleLanguage: (language: string) => void;
  onSelectAllLanguages: () => void;
  onClearLanguages: () => void;
  onResetAll: () => void;
  filteredReviewCount: number;
  totalReviewCount: number;
  sentiment: { positive: number; neutral: number; negative: number };
  dominantEmotion: string;
  marketCounts?: Record<string, number>;
  languageCounts?: Record<string, number>;
  datasetName?: string;
}

const REGION_EMOJIS: Record<string, string> = {
  "North America": "🌎",
  "Europe": "🌍",
  "East Asia": "🌏",
  "United Kingdom": "🇬🇧",
  "Australia & Oceania": "🌏",
  "South Asia": "🌏",
};

export const GlobalContextFilters: React.FC<GlobalContextFiltersProps> = ({
  availableMarkets,
  availableLanguages,
  selectedMarkets,
  selectedLanguages,
  onToggleMarket,
  onSelectAllMarkets,
  onClearMarkets,
  onToggleLanguage,
  onSelectAllLanguages,
  onClearLanguages,
  onResetAll,
  filteredReviewCount,
  totalReviewCount,
  sentiment,
  dominantEmotion,
  marketCounts = {},
  languageCounts = {},
  datasetName,
}) => {
  const [isMarketsOpen, setIsMarketsOpen] = useState(false);
  const [isLanguagesOpen, setIsLanguagesOpen] = useState(false);
  const [marketSearch, setMarketSearch] = useState("");
  const [languageSearch, setLanguageSearch] = useState("");

  const marketsDropdownRef = useRef<HTMLDivElement>(null);
  const languagesDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        marketsDropdownRef.current &&
        !marketsDropdownRef.current.contains(event.target as Node)
      ) {
        setIsMarketsOpen(false);
      }
      if (
        languagesDropdownRef.current &&
        !languagesDropdownRef.current.contains(event.target as Node)
      ) {
        setIsLanguagesOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const hasActiveFilters = selectedMarkets.length > 0 || selectedLanguages.length > 0;

  // Filtered market options based on search
  const filteredMarketOptions = useMemo(() => {
    if (!marketSearch.trim()) return availableMarkets;
    const q = marketSearch.toLowerCase();
    return availableMarkets.filter((m) => m.toLowerCase().includes(q));
  }, [availableMarkets, marketSearch]);

  // Filtered language options based on search
  const filteredLanguageOptions = useMemo(() => {
    if (!languageSearch.trim()) return availableLanguages;
    const q = languageSearch.toLowerCase();
    return availableLanguages.filter((l) => l.toLowerCase().includes(q));
  }, [availableLanguages, languageSearch]);

  const getEmotionIcon = (emotion: string) => {
    switch (emotion.toLowerCase()) {
      case "satisfaction":
        return Smile;
      case "joy":
        return Heart;
      case "excitement":
        return Sparkles;
      case "frustration":
        return AlertCircle;
      case "disappointment":
        return Frown;
      case "anger":
        return Flame;
      default:
        return Smile;
    }
  };

  const EmotionIcon = getEmotionIcon(dominantEmotion);

  return (
    <section 
      id="global-context-filters-section"
      className="relative rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs transition-all"
    >
      {/* 1. Header & Title Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-700">
              <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" />
              <span>DATASET CONTROLS</span>
            </span>
            <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-xl">
              Global Context Filters
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 font-normal">
            Scope aspect-based sentiment, affective emotions, and review sample counts across international markets and native languages.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          {hasActiveFilters && (
            <button
              id="reset-global-context-filters-btn"
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/60 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition shadow-2xs"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Filters</span>
            </button>
          )}

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-1.5 text-xs font-semibold text-slate-600">
            <span className="text-slate-400">Scope: </span>
            <span className="font-bold text-slate-800">
              {selectedMarkets.length === 0 ? "All Markets" : `${selectedMarkets.length} Markets`}
            </span>
            <span className="text-slate-300 mx-1.5">•</span>
            <span className="font-bold text-slate-800">
              {selectedLanguages.length === 0 ? "All Languages" : `${selectedLanguages.length} Languages`}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Multiselect Dropdowns Row */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Markets Multiselect Dropdown */}
        <div className="relative" ref={marketsDropdownRef}>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Globe2 className="h-3.5 w-3.5 text-indigo-600" />
              <span>Markets</span>
            </span>
            <span className="text-[10px] text-slate-400 font-medium lowercase">
              {selectedMarkets.length === 0
                ? "all markets included"
                : `${selectedMarkets.length} of ${availableMarkets.length} selected`}
            </span>
          </label>

          <button
            id="markets-multiselect-trigger"
            type="button"
            onClick={() => {
              setIsMarketsOpen((prev) => !prev);
              setIsLanguagesOpen(false);
            }}
            className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
              selectedMarkets.length > 0
                ? "border-indigo-300 bg-indigo-50/40 text-slate-900 shadow-2xs"
                : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100/70"
            }`}
          >
            <div className="flex items-center gap-2 truncate pr-2">
              <Globe2 className="h-4 w-4 shrink-0 text-indigo-600" />
              {selectedMarkets.length === 0 ? (
                <span className="text-slate-700">All Markets ({availableMarkets.length})</span>
              ) : selectedMarkets.length === 1 ? (
                <span className="font-bold text-indigo-900">
                  {selectedMarkets[0]}
                </span>
              ) : (
                <div className="flex items-center gap-1.5 truncate">
                  <span className="rounded-md bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {selectedMarkets.length} Selected
                  </span>
                  <span className="truncate text-slate-700 font-medium">
                    {selectedMarkets.join(", ")}
                  </span>
                </div>
              )}
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                isMarketsOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {/* Markets Dropdown Popover */}
          {isMarketsOpen && (
            <div 
              id="markets-multiselect-menu"
              className="absolute left-0 top-full z-40 mt-2 w-full min-w-[280px] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl backdrop-blur-md transition-all animate-in fade-in slide-in-from-top-1"
            >
              {/* Actions Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 text-[11px]">
                <span className="font-bold text-slate-500 uppercase tracking-wider">
                  Select Markets
                </span>
                <div className="flex items-center gap-2 font-bold">
                  <button
                    type="button"
                    onClick={onSelectAllMarkets}
                    className="text-indigo-600 hover:text-indigo-800 transition"
                  >
                    Select All
                  </button>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={onClearMarkets}
                    className="text-slate-500 hover:text-slate-700 transition"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {/* Search Box */}
              <div className="relative mt-2">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter markets..."
                  value={marketSearch}
                  onChange={(e) => setMarketSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              {/* Markets List */}
              <div className="mt-2 max-h-56 space-y-1 overflow-y-auto pr-1">
                {filteredMarketOptions.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    No markets matching "{marketSearch}"
                  </div>
                ) : (
                  filteredMarketOptions.map((market) => {
                    const isSelected = selectedMarkets.includes(market);
                    const count = marketCounts[market] ?? 0;
                    const emoji = REGION_EMOJIS[market] || "🌐";

                    return (
                      <button
                        key={market}
                        type="button"
                        onClick={() => onToggleMarket(market)}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                          isSelected
                            ? "bg-indigo-50 font-bold text-indigo-900"
                            : "text-slate-700 hover:bg-slate-50 font-medium"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                              isSelected
                                ? "border-indigo-600 bg-indigo-600 text-white"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                          </div>
                          <span className="text-sm">{emoji}</span>
                          <span>{market}</span>
                        </div>
                        {count > 0 && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              isSelected
                                ? "bg-indigo-200/70 text-indigo-800"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {count} rev
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="mt-2 border-t border-slate-100 pt-2 flex items-center justify-between text-[10px] text-slate-400 font-medium">
                <span>{selectedMarkets.length === 0 ? "Showing all markets" : `${selectedMarkets.length} selected`}</span>
                <button
                  type="button"
                  onClick={() => setIsMarketsOpen(false)}
                  className="font-bold text-indigo-600 hover:text-indigo-800"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Languages Multiselect Dropdown */}
        <div className="relative" ref={languagesDropdownRef}>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Languages className="h-3.5 w-3.5 text-violet-600" />
              <span>Languages</span>
            </span>
            <span className="text-[10px] text-slate-400 font-medium lowercase">
              {selectedLanguages.length === 0
                ? "all languages included"
                : `${selectedLanguages.length} of ${availableLanguages.length} selected`}
            </span>
          </label>

          <button
            id="languages-multiselect-trigger"
            type="button"
            onClick={() => {
              setIsLanguagesOpen((prev) => !prev);
              setIsMarketsOpen(false);
            }}
            className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
              selectedLanguages.length > 0
                ? "border-violet-300 bg-violet-50/40 text-slate-900 shadow-2xs"
                : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100/70"
            }`}
          >
            <div className="flex items-center gap-2 truncate pr-2">
              <Languages className="h-4 w-4 shrink-0 text-violet-600" />
              {selectedLanguages.length === 0 ? (
                <span className="text-slate-700">All Languages ({availableLanguages.length})</span>
              ) : selectedLanguages.length === 1 ? (
                <span className="font-bold text-violet-900 flex items-center gap-1.5">
                  <span>{LANGUAGE_FLAGS[selectedLanguages[0]] || "🌐"}</span>
                  <span>{selectedLanguages[0]}</span>
                </span>
              ) : (
                <div className="flex items-center gap-1.5 truncate">
                  <span className="rounded-md bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {selectedLanguages.length} Selected
                  </span>
                  <span className="truncate text-slate-700 font-medium">
                    {selectedLanguages.join(", ")}
                  </span>
                </div>
              )}
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                isLanguagesOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {/* Languages Dropdown Popover */}
          {isLanguagesOpen && (
            <div 
              id="languages-multiselect-menu"
              className="absolute left-0 top-full z-40 mt-2 w-full min-w-[280px] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl backdrop-blur-md transition-all animate-in fade-in slide-in-from-top-1"
            >
              {/* Actions Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 text-[11px]">
                <span className="font-bold text-slate-500 uppercase tracking-wider">
                  Select Languages
                </span>
                <div className="flex items-center gap-2 font-bold">
                  <button
                    type="button"
                    onClick={onSelectAllLanguages}
                    className="text-violet-600 hover:text-violet-800 transition"
                  >
                    Select All
                  </button>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={onClearLanguages}
                    className="text-slate-500 hover:text-slate-700 transition"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {/* Search Box */}
              <div className="relative mt-2">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter languages..."
                  value={languageSearch}
                  onChange={(e) => setLanguageSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none"
                />
              </div>

              {/* Languages List */}
              <div className="mt-2 max-h-56 space-y-1 overflow-y-auto pr-1">
                {filteredLanguageOptions.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    No languages matching "{languageSearch}"
                  </div>
                ) : (
                  filteredLanguageOptions.map((language) => {
                    const isSelected = selectedLanguages.includes(language);
                    const count = languageCounts[language] ?? 0;
                    const flag = LANGUAGE_FLAGS[language] || "🌐";

                    return (
                      <button
                        key={language}
                        type="button"
                        onClick={() => onToggleLanguage(language)}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                          isSelected
                            ? "bg-violet-50 font-bold text-violet-900"
                            : "text-slate-700 hover:bg-slate-50 font-medium"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                              isSelected
                                ? "border-violet-600 bg-violet-600 text-white"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                          </div>
                          <span className="text-sm">{flag}</span>
                          <span>{language}</span>
                        </div>
                        {count > 0 && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              isSelected
                                ? "bg-violet-200/70 text-violet-800"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {count} rev
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="mt-2 border-t border-slate-100 pt-2 flex items-center justify-between text-[10px] text-slate-400 font-medium">
                <span>{selectedLanguages.length === 0 ? "Showing all languages" : `${selectedLanguages.length} selected`}</span>
                <button
                  type="button"
                  onClick={() => setIsLanguagesOpen(false)}
                  className="font-bold text-violet-600 hover:text-violet-800"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Selected Active Filter Chips (Removable) */}
      {hasActiveFilters && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Active:
          </span>

          {selectedMarkets.map((market) => (
            <span
              key={market}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 text-[11px] font-bold text-indigo-900"
            >
              <span>{REGION_EMOJIS[market] || "🌐"}</span>
              <span>{market}</span>
              <button
                type="button"
                onClick={() => onToggleMarket(market)}
                className="ml-0.5 rounded p-0.5 text-indigo-500 hover:bg-indigo-200/50 hover:text-indigo-900 transition"
                title={`Remove ${market}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {selectedLanguages.map((language) => (
            <span
              key={language}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-50 border border-violet-200/70 px-2 py-0.5 text-[11px] font-bold text-violet-900"
            >
              <span>{LANGUAGE_FLAGS[language] || "🌐"}</span>
              <span>{language}</span>
              <button
                type="button"
                onClick={() => onToggleLanguage(language)}
                className="ml-0.5 rounded p-0.5 text-violet-500 hover:bg-violet-200/50 hover:text-violet-900 transition"
                title={`Remove ${language}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          <button
            type="button"
            onClick={onResetAll}
            className="text-[11px] font-bold text-slate-400 hover:text-slate-600 underline ml-1"
          >
            Clear all
          </button>
        </div>
      )}

      {/* 4. Live Updated Metrics Strip for Selected Context */}
      <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/60 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-bold text-slate-700">Live Recalculated Scope Metrics</span>
            {hasActiveFilters ? (
              <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                Filtered Context Active
              </span>
            ) : (
              <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                Baseline (100% of Dataset)
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-400">
            Updates sentiment, emotions, and review counts live across the dashboard
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {/* Review Counts */}
          <div className="rounded-xl border border-slate-200/70 bg-white p-2.5 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Review Count
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-xl font-black text-slate-900">
                {filteredReviewCount.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                {hasActiveFilters
                  ? `of ${totalReviewCount.toLocaleString()} (${Math.round((filteredReviewCount / Math.max(1, totalReviewCount)) * 100)}%)`
                  : "total analyzed"}
              </span>
            </div>
          </div>

          {/* Recalculated Sentiment */}
          <div className="rounded-xl border border-slate-200/70 bg-white p-2.5 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Context Sentiment</span>
              <span className="text-emerald-700 font-black">{sentiment.positive}% Pos</span>
            </div>
            <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                style={{ width: `${sentiment.positive}%` }}
                className="bg-emerald-500 transition-all duration-500"
                title={`Positive: ${sentiment.positive}%`}
              />
              <div
                style={{ width: `${sentiment.neutral}%` }}
                className="bg-slate-400 transition-all duration-500"
                title={`Neutral: ${sentiment.neutral}%`}
              />
              <div
                style={{ width: `${sentiment.negative}%` }}
                className="bg-rose-500 transition-all duration-500"
                title={`Negative: ${sentiment.negative}%`}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold text-slate-500">
              <span className="text-emerald-600 flex items-center gap-0.5">
                <ThumbsUp className="h-2.5 w-2.5" />
                {sentiment.positive}%
              </span>
              <span className="text-slate-500 flex items-center gap-0.5">
                <Minus className="h-2.5 w-2.5" />
                {sentiment.neutral}%
              </span>
              <span className="text-rose-600 flex items-center gap-0.5">
                <ThumbsDown className="h-2.5 w-2.5" />
                {sentiment.negative}%
              </span>
            </div>
          </div>

          {/* Dominant Emotion */}
          <div className="rounded-xl border border-slate-200/70 bg-white p-2.5 shadow-2xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Dominant Emotion
            </div>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600">
                <EmotionIcon className="h-4 w-4" />
              </span>
              <div>
                <div className="text-base font-black text-indigo-950">
                  {dominantEmotion}
                </div>
                <div className="text-[10px] text-slate-400 font-medium">
                  Leading affective response
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
