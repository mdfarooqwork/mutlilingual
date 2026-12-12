import React, { useState } from "react";
import { 
  Globe2, 
  MapPin, 
  Languages, 
  ChevronRight, 
  SlidersHorizontal,
  Info,
  Layers,
  Smile,
  ArrowRight
} from "lucide-react";
import { Product } from "../../types";
import { 
  DEMO_REGIONS, 
  DEMO_COUNTRIES_BY_REGION, 
  COUNTRY_FLAGS, 
  DEFAULT_MARKET_SENTIMENTS, 
  DEFAULT_LANGUAGE_SENTIMENTS, 
  DEFAULT_ASPECT_SENTIMENT_BY_MARKET, 
  DEFAULT_EMOTIONS_BY_MARKET,
  getLanguagesForRegionAndCountry 
} from "../../data/regionalData";

interface CustomerPerspectiveProps {
  product: Product;
  selectedRegion: string;
  selectedCountry: string;
  selectedLanguage: string;
  selectedAspect: string;
  onSelectRegion: (region: string) => void;
  onSelectCountry: (country: string) => void;
  onSelectLanguage: (language: string) => void;
  onSelectAspect: (aspect: string) => void;
  onNavigateToReviews: (filters?: { region?: string; country?: string; language?: string; aspect?: string; sentiment?: string }) => void;
}

export const CustomerPerspective: React.FC<CustomerPerspectiveProps> = ({
  product,
  selectedRegion,
  selectedCountry,
  selectedLanguage,
  selectedAspect,
  onSelectRegion,
  onSelectCountry,
  onSelectLanguage,
  onSelectAspect,
  onNavigateToReviews,
}) => {
  // Local tab for Aspect Sentiment by Market
  const [activeAspectTab, setActiveAspectTab] = useState<string>("Battery");
  // Active view toggle between Matrix and Visual
  const [perspectiveTab, setPerspectiveTab] = useState<"markets" | "languages" | "aspects" | "emotions">("markets");

  // Get available countries dynamically
  const availableCountries = selectedRegion && selectedRegion !== "all" 
    ? DEMO_COUNTRIES_BY_REGION[selectedRegion] || []
    : Object.values(DEMO_COUNTRIES_BY_REGION).flat();

  // Get dynamic language distribution
  const currentLanguages = getLanguagesForRegionAndCountry(selectedRegion, selectedCountry);

  // Active aspect metric
  const currentAspectMetric = DEFAULT_ASPECT_SENTIMENT_BY_MARKET.find(
    (a) => a.aspect.toLowerCase() === activeAspectTab.toLowerCase()
  ) || DEFAULT_ASPECT_SENTIMENT_BY_MARKET[1]; // default Battery

  return (
    <section className="mb-12 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8">
      {/* 1. Header Section (Section 3 & 16) */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
              <Globe2 className="h-3.5 w-3.5" />
              <span>CUSTOMER PERSPECTIVE</span>
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
              Cross-Market Intelligence
            </span>
          </div>
          <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
            Multilingual & Regional Perception Dynamics
          </h2>
          <p className="mt-1 text-sm text-slate-500 font-normal">
            See how customer sentiment, opinions, and aspect priorities shift across international markets and native languages.
          </p>
        </div>

        {/* Disclaimer Tag (Section 16 & 23) */}
        <div className="flex items-center gap-2 self-start rounded-xl border border-amber-200/60 bg-amber-50/60 px-3 py-2 text-xs text-amber-900/90 lg:self-center">
          <Info className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="text-[11px] leading-tight">
            Phase 1 demonstration dataset across 6 international markets. Not real-world brand statistics.
          </span>
        </div>
      </div>

      {/* 2. Global/Product-Level Filter Controls (Section 5 & 6) */}
      <div className="mt-6 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          {/* Market / Region selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <SlidersHorizontal className="h-3 w-3" />
              <span>Market:</span>
            </span>

            <button
              type="button"
              onClick={() => {
                onSelectRegion("all");
                onSelectCountry("all");
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                selectedRegion === "all" || !selectedRegion
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              All Markets
            </button>

            {DEMO_REGIONS.map((region) => (
              <button
                key={region}
                type="button"
                onClick={() => {
                  onSelectRegion(region);
                  onSelectCountry("all");
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  selectedRegion === region
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {region}
              </button>
            ))}
          </div>

          {/* Quick Tab Switcher for Customer Perspective Subsections */}
          <div className="flex items-center gap-1 self-start rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold text-slate-600 shadow-2xs">
            <button
              type="button"
              onClick={() => setPerspectiveTab("markets")}
              className={`rounded-lg px-2.5 py-1 transition ${
                perspectiveTab === "markets" ? "bg-slate-900 text-white" : "hover:text-slate-900"
              }`}
            >
              Sentiment by Market
            </button>
            <button
              type="button"
              onClick={() => setPerspectiveTab("aspects")}
              className={`rounded-lg px-2.5 py-1 transition ${
                perspectiveTab === "aspects" ? "bg-slate-900 text-white" : "hover:text-slate-900"
              }`}
            >
              Aspects by Market
            </button>
            <button
              type="button"
              onClick={() => setPerspectiveTab("languages")}
              className={`rounded-lg px-2.5 py-1 transition ${
                perspectiveTab === "languages" ? "bg-slate-900 text-white" : "hover:text-slate-900"
              }`}
            >
              Languages
            </button>
            <button
              type="button"
              onClick={() => setPerspectiveTab("emotions")}
              className={`rounded-lg px-2.5 py-1 transition ${
                perspectiveTab === "emotions" ? "bg-slate-900 text-white" : "hover:text-slate-900"
              }`}
            >
              Emotions
            </button>
          </div>
        </div>

        {/* Country Drilldown Level (Section 6) */}
        {selectedRegion && selectedRegion !== "all" && (
          <div className="mt-3.5 pt-3 border-t border-slate-200/60 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              <span>Countries in {selectedRegion}:</span>
            </span>

            <button
              type="button"
              onClick={() => onSelectCountry("all")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                selectedCountry === "all" || !selectedCountry
                  ? "bg-slate-800 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              All {selectedRegion}
            </button>

            {availableCountries.map((country) => (
              <button
                key={country}
                type="button"
                onClick={() => onSelectCountry(country)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  selectedCountry === country
                    ? "bg-blue-600 text-white shadow-2xs"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>{COUNTRY_FLAGS[country] || "📍"}</span>
                <span>{country}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. Dynamic Subsections Based on Perspective Tab */}
      <div className="mt-8">
        {/* SUBSECTION A: CUSTOMER SENTIMENT BY MARKET (Section 4 & 10) */}
        {perspectiveTab === "markets" && (
          <div>
            <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span>Customer Sentiment Distribution by International Market</span>
                  <span className="text-xs font-normal text-slate-400">(Click a market to isolate reviews)</span>
                </h3>
                <p className="text-xs text-slate-500 font-normal">
                  Comparative volume and positive-neutral-negative ratios across geographical consumer regions.
                </p>
              </div>

              <div className="flex items-center gap-4 text-xs font-semibold">
                <span className="flex items-center gap-1 text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" /> Positive
                </span>
                <span className="flex items-center gap-1 text-slate-600">
                  <span className="h-2 w-2 rounded-full bg-slate-400" /> Neutral
                </span>
                <span className="flex items-center gap-1 text-rose-700">
                  <span className="h-2 w-2 rounded-full bg-rose-500" /> Negative
                </span>
              </div>
            </div>

            {/* Visual Segmented Bars */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {DEFAULT_MARKET_SENTIMENTS.map((m) => {
                const isSelected = selectedRegion === m.region;
                return (
                  <div
                    key={m.region}
                    onClick={() => {
                      onSelectRegion(isSelected ? "all" : m.region);
                      onSelectCountry("all");
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        onSelectRegion(isSelected ? "all" : m.region);
                      }
                    }}
                    className={`group cursor-pointer rounded-2xl border p-4 transition-all ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-600/20 shadow-xs"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition">
                          {m.region}
                        </span>
                        {isSelected && (
                          <span className="rounded-md bg-indigo-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                            Active
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-slate-400">
                        {m.reviewCount} reviews
                      </span>
                    </div>

                    {/* Proportional Segmented Progress Bar */}
                    <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        style={{ width: `${m.positive}%` }}
                        className="bg-emerald-500 transition-all group-hover:opacity-90"
                        title={`Positive: ${m.positive}%`}
                      />
                      <div
                        style={{ width: `${m.neutral}%` }}
                        className="bg-slate-300 transition-all"
                        title={`Neutral: ${m.neutral}%`}
                      />
                      <div
                        style={{ width: `${m.negative}%` }}
                        className="bg-rose-500 transition-all"
                        title={`Negative: ${m.negative}%`}
                      />
                    </div>

                    {/* Numeric breakdown */}
                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-600">{m.positive}% Pos</span>
                      <span className="font-semibold text-slate-500">{m.neutral}% Neu</span>
                      <span className="font-bold text-rose-600">{m.negative}% Neg</span>
                    </div>

                    {/* Footer with dominant emotion and countries */}
                    <div className="mt-3 border-t border-slate-100 pt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Dominant: <strong className="text-slate-800 font-bold">{m.dominantEmotion}</strong></span>
                      <span className="text-indigo-600 font-semibold group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5">
                        Filter <ChevronRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SUBSECTION B: ASPECT SENTIMENT ACROSS MARKETS (Section 11) */}
        {perspectiveTab === "aspects" && (
          <div>
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Aspect Sentiment Across International Markets
                </h3>
                <p className="text-xs text-slate-500 font-normal">
                  Evaluate how customer satisfaction for specific hardware or software aspects varies geographically.
                </p>
              </div>

              {/* Aspect Selector Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {DEFAULT_ASPECT_SENTIMENT_BY_MARKET.map((item) => (
                  <button
                    key={item.aspect}
                    type="button"
                    onClick={() => {
                      setActiveAspectTab(item.aspect);
                      onSelectAspect(item.aspect);
                    }}
                    className={`rounded-xl px-3 py-1 text-xs font-bold transition ${
                      activeAspectTab.toLowerCase() === item.aspect.toLowerCase()
                        ? "bg-slate-900 text-white shadow-2xs"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {item.aspect}
                  </button>
                ))}
              </div>
            </div>

            {/* Informative Insight Callout for active aspect */}
            <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs text-indigo-950 flex items-start gap-2.5">
              <Layers className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
              <div>
                <span className="font-bold text-indigo-900">Market Aspect Disparity: </span>
                {activeAspectTab === "Battery" && (
                  <span>
                    Battery feedback displays higher customer friction in <strong>Europe (28% negative)</strong> and <strong>South Asia (29% negative)</strong> compared to <strong>North America (19% negative)</strong> and <strong>East Asia (21% negative)</strong>.
                  </span>
                )}
                {activeAspectTab === "Camera" && (
                  <span>
                    Camera sentiment maintains high universal praise globally, exceeding <strong>78% positive</strong> in all six regions, with leading satisfaction in <strong>North America (86%)</strong> and <strong>Australia & Oceania (84%)</strong>.
                  </span>
                )}
                {activeAspectTab === "Price" && (
                  <span>
                    Price sensitivity is most pronounced in <strong>South Asia (38% negative)</strong> and <strong>Europe (32% negative)</strong>, reflecting consumer perception of international import duties and currency differences.
                  </span>
                )}
                {activeAspectTab === "Display" && (
                  <span>
                    Display is the highest consensus aspect, maintaining <strong>87% to 92% approval</strong> across every market with minimal regional variation.
                  </span>
                )}
                {activeAspectTab === "Performance" && (
                  <span>
                    Snapdragon performance is consistently praised across all regions (<strong>78%–86% positive</strong>), with occasional thermal remarks under tropical ambient climates in South Asia.
                  </span>
                )}
                {activeAspectTab === "Build Quality" && (
                  <span>
                    Armor aluminum chassis and compact ergonomics receive balanced praise across all markets (<strong>82%–88% positive</strong>).
                  </span>
                )}
                {activeAspectTab === "Charging" && (
                  <span>
                    25W charging speed receives moderate negative sentiment across <strong>Europe (26% negative)</strong> and <strong>South Asia (28% negative)</strong> where competitors feature ultra-fast charging adapters.
                  </span>
                )}
              </div>
            </div>

            {/* Aspect across Markets Comparison Grid */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(currentAspectMetric.marketScores).map(([market, score]) => (
                <div
                  key={market}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">{market}</span>
                    <span className="text-xs font-bold text-emerald-600">
                      {score.positive}% Pos
                    </span>
                  </div>

                  {/* Horizontal Bar */}
                  <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{ width: `${score.positive}%` }}
                      className="bg-emerald-500 transition-all"
                    />
                    <div
                      style={{ width: `${score.neutral}%` }}
                      className="bg-slate-300 transition-all"
                    />
                    <div
                      style={{ width: `${score.negative}%` }}
                      className="bg-rose-500 transition-all"
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{score.neutral}% Neutral</span>
                    <span className="font-bold text-rose-600">{score.negative}% Negative</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectRegion(market);
                      onSelectAspect(activeAspectTab);
                      onNavigateToReviews({ region: market, aspect: activeAspectTab });
                    }}
                    className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 text-center text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition flex items-center justify-center gap-1"
                  >
                    <span>View {market} {activeAspectTab} Reviews</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SUBSECTION C: LANGUAGE DISTRIBUTION & SENTIMENT BY LANGUAGE (Section 7, 8, 9) */}
        {perspectiveTab === "languages" && (
          <div className="space-y-6">
            {/* Top row: Language Distribution in current selection */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Languages className="h-4 w-4 text-indigo-600" />
                    <span>Language Distribution in {selectedRegion !== "all" ? selectedRegion : "Global Dataset"}</span>
                  </h3>
                  <p className="text-xs text-slate-500 font-normal">
                    Relative proportion of customer reviews processed by language.
                  </p>
                </div>
              </div>

              {/* Language Chips */}
              <div className="flex flex-wrap items-center gap-2">
                {currentLanguages.map((lang) => (
                  <button
                    key={lang.language}
                    type="button"
                    onClick={() => onSelectLanguage(selectedLanguage === lang.language ? "all" : lang.language)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      selectedLanguage === lang.language
                        ? "border-violet-600 bg-violet-600 text-white shadow-2xs"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span>{lang.flag}</span>
                    <span>{lang.language}</span>
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                      selectedLanguage === lang.language ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                    }`}>
                      {lang.percentage}%
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom: Sentiment by Language Matrix (Section 9) */}
            <div>
              <h3 className="mb-2 text-base font-bold text-slate-900">
                Sentiment by Native Customer Language
              </h3>
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Language</th>
                      <th className="px-4 py-3">Share</th>
                      <th className="px-4 py-3">Sentiment Ratio</th>
                      <th className="px-4 py-3 text-emerald-700">Positive</th>
                      <th className="px-4 py-3 text-slate-600">Neutral</th>
                      <th className="px-4 py-3 text-rose-700">Negative</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {DEFAULT_LANGUAGE_SENTIMENTS.map((l) => (
                      <tr 
                        key={l.language}
                        className="hover:bg-slate-50/80 transition"
                      >
                        <td className="px-4 py-3 font-bold text-slate-900 flex items-center gap-2">
                          <span className="text-base">{l.flag}</span>
                          <span>{l.language}</span>
                          <span className="text-[10px] text-slate-400 font-mono uppercase">({l.languageCode})</span>
                        </td>
                        <td className="px-4 py-3 text-slate-500 font-bold">{l.percentage}%</td>
                        <td className="px-4 py-3 w-44">
                          <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div style={{ width: `${l.positive}%` }} className="bg-emerald-500" />
                            <div style={{ width: `${l.neutral}%` }} className="bg-slate-300" />
                            <div style={{ width: `${l.negative}%` }} className="bg-rose-500" />
                          </div>
                        </td>
                        <td className="px-4 py-3 font-bold text-emerald-600">{l.positive}%</td>
                        <td className="px-4 py-3 font-medium text-slate-500">{l.neutral}%</td>
                        <td className="px-4 py-3 font-bold text-rose-600">{l.negative}%</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectLanguage(l.language);
                              onNavigateToReviews({ language: l.language });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-600 transition"
                          >
                            <span>Explore Voices</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SUBSECTION D: CUSTOMER EMOTIONS BY MARKET (Section 12) */}
        {perspectiveTab === "emotions" && (
          <div>
            <div className="mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Smile className="h-4 w-4 text-indigo-600" />
                <span>Customer Emotions by Market</span>
              </h3>
              <p className="text-xs text-slate-500 font-normal">
                Affective emotion spectrum (Satisfaction, Excitement, Neutral, Frustration, Disappointment, Anger) per regional market.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {DEFAULT_EMOTIONS_BY_MARKET.map((m) => (
                <div
                  key={m.region}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-sm font-bold text-slate-900">{m.region}</span>
                    <span className="text-xs font-semibold text-indigo-600">
                      Emotion Breakdown
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    {m.emotions.map((em) => (
                      <div key={em.emotion} className="text-xs">
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="font-semibold text-slate-700">{em.emotion}</span>
                          <span className="font-bold text-slate-900">{em.percentage}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            style={{ 
                              width: `${em.percentage}%`,
                              backgroundColor: em.color || "#6366F1"
                            }}
                            className="h-full rounded-full transition-all"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectRegion(m.region);
                      onNavigateToReviews({ region: m.region });
                    }}
                    className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 text-center text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                  >
                    View {m.region} Emotions in Reviews →
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
