import React from "react";
import { X, RotateCcw, Filter, Globe2, MapPin, Languages, Layers, ThumbsUp, Smile } from "lucide-react";
import { Product } from "../../types";

interface AnalyticalContextBarProps {
  product: Product;
  selectedRegion: string;
  selectedCountry: string;
  selectedLanguage: string;
  selectedAspect: string;
  selectedSentiment: string;
  selectedEmotion: string;
  onClearFilter: (filterKey: "region" | "country" | "language" | "aspect" | "sentiment" | "emotion") => void;
  onResetAll: () => void;
  selectedMarkets?: string[];
  selectedLanguages?: string[];
  onRemoveMarket?: (market: string) => void;
  onRemoveLanguage?: (language: string) => void;
}

export const AnalyticalContextBar: React.FC<AnalyticalContextBarProps> = ({
  product,
  selectedRegion,
  selectedCountry,
  selectedLanguage,
  selectedAspect,
  selectedSentiment,
  selectedEmotion,
  onClearFilter,
  onResetAll,
  selectedMarkets = [],
  selectedLanguages = [],
  onRemoveMarket,
  onRemoveLanguage,
}) => {
  const hasActiveFilters = 
    selectedMarkets.length > 0 ||
    selectedLanguages.length > 0 ||
    (selectedRegion && selectedRegion !== "all") ||
    (selectedCountry && selectedCountry !== "all") ||
    (selectedLanguage && selectedLanguage !== "all") ||
    (selectedAspect && selectedAspect !== "all") ||
    (selectedSentiment && selectedSentiment !== "all") ||
    (selectedEmotion && selectedEmotion !== "all");

  return (
    <div className="mb-6 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-3.5 shadow-2xs backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Active Context Breadcrumbs */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-800 pr-1">
            <Filter className="h-3.5 w-3.5 text-indigo-600" />
            <span>Analytical Context:</span>
          </div>

          {/* Product Base Chip */}
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800">
            {product.name}
          </span>

          {/* Markets Chips (Multiselect) */}
          {selectedMarkets.length > 0 ? (
            selectedMarkets.map((market) => (
              <span 
                key={market}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-200/70 px-2.5 py-1 text-[11px] font-semibold text-indigo-900"
              >
                <Globe2 className="h-3 w-3 text-indigo-600" />
                <span>{market}</span>
                {onRemoveMarket && (
                  <button
                    type="button"
                    onClick={() => onRemoveMarket(market)}
                    className="ml-0.5 rounded p-0.5 hover:bg-indigo-200/50 text-indigo-600 hover:text-indigo-900 transition"
                    title={`Remove ${market} filter`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))
          ) : selectedRegion && selectedRegion !== "all" ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-200/70 px-2.5 py-1 text-[11px] font-semibold text-indigo-900">
              <Globe2 className="h-3 w-3 text-indigo-600" />
              <span>{selectedRegion}</span>
              <button
                type="button"
                onClick={() => onClearFilter("region")}
                className="ml-0.5 rounded p-0.5 hover:bg-indigo-200/50 text-indigo-600 hover:text-indigo-900 transition"
                title={`Remove ${selectedRegion} filter`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ) : (
            <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
              / All Markets
            </span>
          )}

          {/* Languages Chips (Multiselect) */}
          {selectedLanguages.length > 0 ? (
            selectedLanguages.map((language) => (
              <span 
                key={language}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 border border-violet-200/70 px-2.5 py-1 text-[11px] font-semibold text-violet-900"
              >
                <Languages className="h-3 w-3 text-violet-600" />
                <span>{language}</span>
                {onRemoveLanguage && (
                  <button
                    type="button"
                    onClick={() => onRemoveLanguage(language)}
                    className="ml-0.5 rounded p-0.5 hover:bg-violet-200/50 text-violet-600 hover:text-violet-900 transition"
                    title={`Remove ${language} filter`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))
          ) : selectedLanguage && selectedLanguage !== "all" ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 border border-violet-200/70 px-2.5 py-1 text-[11px] font-semibold text-violet-900">
              <Languages className="h-3 w-3 text-violet-600" />
              <span>{selectedLanguage}</span>
              <button
                type="button"
                onClick={() => onClearFilter("language")}
                className="ml-0.5 rounded p-0.5 hover:bg-violet-200/50 text-violet-600 hover:text-violet-900 transition"
                title={`Remove ${selectedLanguage} filter`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ) : null}

          {/* Country Chip */}
          {selectedCountry && selectedCountry !== "all" && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 border border-blue-200/70 px-2.5 py-1 text-[11px] font-semibold text-blue-900">
              <MapPin className="h-3 w-3 text-blue-600" />
              <span>{selectedCountry}</span>
              <button
                type="button"
                onClick={() => onClearFilter("country")}
                className="ml-0.5 rounded p-0.5 hover:bg-blue-200/50 text-blue-600 hover:text-blue-900 transition"
                title={`Remove ${selectedCountry} filter`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {/* Language Chip */}
          {selectedLanguage && selectedLanguage !== "all" && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 border border-violet-200/70 px-2.5 py-1 text-[11px] font-semibold text-violet-900">
              <Languages className="h-3 w-3 text-violet-600" />
              <span>{selectedLanguage}</span>
              <button
                type="button"
                onClick={() => onClearFilter("language")}
                className="ml-0.5 rounded p-0.5 hover:bg-violet-200/50 text-violet-600 hover:text-violet-900 transition"
                title={`Remove ${selectedLanguage} filter`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {/* Aspect Chip */}
          {selectedAspect && selectedAspect !== "all" && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200/70 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
              <Layers className="h-3 w-3 text-amber-600" />
              <span>{selectedAspect}</span>
              <button
                type="button"
                onClick={() => onClearFilter("aspect")}
                className="ml-0.5 rounded p-0.5 hover:bg-amber-200/50 text-amber-600 hover:text-amber-900 transition"
                title={`Remove ${selectedAspect} filter`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {/* Sentiment Chip */}
          {selectedSentiment && selectedSentiment !== "all" && (
            <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
              selectedSentiment === "Positive" 
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : selectedSentiment === "Negative"
                ? "bg-rose-50 border-rose-200 text-rose-900"
                : "bg-slate-100 border-slate-200 text-slate-800"
            }`}>
              <ThumbsUp className="h-3 w-3" />
              <span>{selectedSentiment}</span>
              <button
                type="button"
                onClick={() => onClearFilter("sentiment")}
                className="ml-0.5 rounded p-0.5 hover:bg-black/10 transition"
                title={`Remove ${selectedSentiment} filter`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {/* Emotion Chip */}
          {selectedEmotion && selectedEmotion !== "all" && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-pink-50 border border-pink-200/70 px-2.5 py-1 text-[11px] font-semibold text-pink-900">
              <Smile className="h-3 w-3 text-pink-600" />
              <span>{selectedEmotion}</span>
              <button
                type="button"
                onClick={() => onClearFilter("emotion")}
                className="ml-0.5 rounded p-0.5 hover:bg-pink-200/50 text-pink-600 hover:text-pink-900 transition"
                title={`Remove ${selectedEmotion} filter`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>

        {/* Right: Reset Button */}
        {hasActiveFilters && (
          <button
            type="button"
            id="reset-analysis-filters-btn"
            onClick={onResetAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition shadow-2xs"
          >
            <RotateCcw className="h-3 w-3 text-slate-500" />
            <span>Reset Analysis</span>
          </button>
        )}
      </div>
    </div>
  );
};
