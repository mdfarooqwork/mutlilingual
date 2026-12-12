import React, { useState } from "react";
import { Product, DatasetInfo } from "../../types";
import { useCountUp } from "../../utils/useCountUp";
import { 
  ArrowLeft, 
  MessageSquare, 
  ThumbsUp, 
  ThumbsDown, 
  Minus, 
  Smile, 
  Heart,
  Sparkles,
  AlertCircle,
  Frown,
  Flame,
  Globe2,
  MapPin,
  Languages,
  ChevronRight
} from "lucide-react";
import { DEMO_REGIONS, DEMO_COUNTRIES_BY_REGION, DEMO_LANGUAGES } from "../../data/regionalData";

interface ProductHeroProps {
  product: Product;
  datasetInfo: DatasetInfo;
  onNavigate: (route: string, productId?: string) => void;
  onFilterSentimentInReviews: (sentiment: string) => void;
  onFilterEmotionInReviews: (emotion: string) => void;
  selectedRegion?: string;
  selectedCountry?: string;
  selectedLanguage?: string;
  onSelectRegion?: (region: string) => void;
  onSelectCountry?: (country: string) => void;
  onSelectLanguage?: (language: string) => void;
}

export const ProductHero: React.FC<ProductHeroProps> = ({
  product,
  datasetInfo,
  onNavigate,
  onFilterSentimentInReviews,
  onFilterEmotionInReviews,
  selectedRegion = "all",
  selectedCountry = "all",
  selectedLanguage = "all",
  onSelectRegion,
  onSelectCountry,
  onSelectLanguage,
}) => {
  // Animated count up for the big sentiment percentage and total reviews
  const animatedPositive = useCountUp(product.overallSentiment.positive, 900);
  const animatedReviews = useCountUp(product.reviewCount, 800);

  // Circular gauge calculations (SVG radius = 70)
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (animatedPositive / 100) * circumference;

  // Emotion icon helper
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

  const EmotionIcon = getEmotionIcon(product.dominantEmotion);

  // Generate dynamic AI-style summary tailored to the product's top positive & negative aspects
  const topPositiveAspects = product.aspects
    .filter((a) => a.sentiment === "Positive")
    .slice(0, 3)
    .map((a) => a.name.toLowerCase())
    .join(", ");

  const concernAspects = product.aspects
    .filter((a) => a.sentiment === "Negative" || a.sentiment === "Mixed")
    .slice(0, 2)
    .map((a) => a.name.toLowerCase())
    .join(" and ");

  const aiSummaryText = topPositiveAspects
    ? `Customers are broadly positive about the ${product.name}, particularly its ${topPositiveAspects}. ${
        concernAspects
          ? `${concernAspects.charAt(0).toUpperCase() + concernAspects.slice(1)} generate recurring customer attention and feedback.`
          : "Overall satisfaction remains consistently favorable across recent review periods."
      }`
    : `Customers highlight key features of the ${product.name} with ${product.overallSentiment.positive}% positive sentiment across analyzed feedback.`;

  // Dynamically calculate available countries based on selected region
  const availableCountries = selectedRegion && selectedRegion !== "all"
    ? DEMO_COUNTRIES_BY_REGION[selectedRegion] || []
    : Object.values(DEMO_COUNTRIES_BY_REGION).flat();

  return (
    <div className="space-y-6">
      {/* 1. Top Section: Product Header & Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <button
          type="button"
          onClick={() => onNavigate("overview")}
          className="inline-flex items-center gap-1.5 font-bold text-slate-500 hover:text-indigo-600 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Product Discovery</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 font-semibold text-slate-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>{animatedReviews.toLocaleString()} reviews analyzed</span>
          </div>
          <span className="text-slate-300">•</span>
          <span className="rounded-md border border-slate-200/80 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500">
            {datasetInfo.sourceType === "kaggle" ? "Kaggle Ingested" : "Demo Dataset"}
          </span>
        </div>
      </div>

      {/* 2. Product Hero Card */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Column: Identity & AI-generated summary */}
          <div className="lg:col-span-8 space-y-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {product.brand}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-xs font-semibold text-slate-500">
                    {product.category}
                  </span>
                  {product.reviews[0]?.asin && (
                    <span className="rounded bg-slate-100 border border-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                      ASIN: {product.reviews[0].asin}
                    </span>
                  )}
                </div>

                {/* Perspective Status Pill */}
                {selectedRegion !== "all" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200/60 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                    <Globe2 className="h-3 w-3" />
                    <span>Focus Market: {selectedRegion}</span>
                  </span>
                )}
              </div>

              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 mt-0.5">
                {product.name}
              </h1>

              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                  {product.category}
                </span>
                <span>•</span>
                <span className="text-indigo-600 font-bold">
                  Customer Intelligence Report
                </span>
              </div>
            </div>

            {/* SECTION 13: Customer Perspective Controls in ProductHero */}
            {onSelectRegion && (
              <div className="flex flex-wrap items-center gap-2 pt-1 pb-1">
                {/* Market Selector */}
                <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-xs">
                  <Globe2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Market:</span>
                  <select
                    value={selectedRegion}
                    onChange={(e) => {
                      onSelectRegion(e.target.value);
                      if (onSelectCountry) onSelectCountry("all");
                    }}
                    className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Markets</option>
                    {DEMO_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Country Selector */}
                {onSelectCountry && (
                  <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-xs">
                    <MapPin className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Country:</span>
                    <select
                      value={selectedCountry}
                      onChange={(e) => onSelectCountry(e.target.value)}
                      className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                    >
                      <option value="all">
                        {selectedRegion !== "all" ? `All ${selectedRegion}` : "All Countries"}
                      </option>
                      {availableCountries.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Language Selector */}
                {onSelectLanguage && (
                  <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-xs">
                    <Languages className="h-3.5 w-3.5 text-violet-600 shrink-0" />
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Language:</span>
                    <select
                      value={selectedLanguage}
                      onChange={(e) => onSelectLanguage(e.target.value)}
                      className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                    >
                      <option value="all">All Languages</option>
                      {DEMO_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.name}>
                          {lang.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* AI Generated Summary Box */}
            <div className="rounded-2xl border border-indigo-100/70 bg-indigo-50/30 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 mb-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Executive AI Synthesis</span>
              </div>
              <p className="text-sm leading-relaxed text-slate-700 font-normal">
                "{aiSummaryText}"
              </p>
            </div>

            {/* Quick action buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate("reviews")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-indigo-600 transition"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Explore Customer Voices</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("insights")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                <span>Decision Intelligence</span>
              </button>
            </div>
          </div>

          {/* Right Column: Large Animated Circular Sentiment Visualization */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center">
            <div className="relative flex items-center justify-center">
              <svg className="h-44 w-44 -rotate-90 transform" viewBox="0 0 160 160">
                {/* Background track circle */}
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  stroke="#F1F5F9"
                  strokeWidth="12"
                  fill="transparent"
                />
                {/* Animated positive progress arc */}
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  stroke="#10B981"
                  strokeWidth="12"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>

              {/* Center text metric */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-4xl font-black tracking-tight text-slate-900">
                  {animatedPositive}%
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                  Positive
                </span>
                <span className="text-[10px] text-slate-400 font-medium mt-0.5">
                  Overall Sentiment
                </span>
              </div>
            </div>

            {/* Click to filter note */}
            <button
              type="button"
              onClick={() => onFilterSentimentInReviews("Positive")}
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-emerald-700 transition"
            >
              <span>Click to view positive reviews</span>
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* 3. Visually Connected Metrics Strip with Subtle Separators */}
        <div className="mt-8 border-t border-slate-100 pt-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 text-center">
            {/* 1. Reviews */}
            <div className="p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Reviews
              </div>
              <div className="mt-1 text-2xl font-black text-slate-900">
                {animatedReviews.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                Processed feedback
              </div>
            </div>

            {/* 2. Positive */}
            <button
              type="button"
              onClick={() => onFilterSentimentInReviews("Positive")}
              title="Click to view positive customer reviews"
              className="p-3 group hover:bg-emerald-50/50 rounded-xl transition text-center"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center justify-center gap-1">
                <ThumbsUp className="h-3 w-3" />
                <span>Positive</span>
              </div>
              <div className="mt-1 text-2xl font-black text-emerald-600 group-hover:scale-105 transition-transform">
                {product.overallSentiment.positive}%
              </div>
              <div className="text-[10px] text-emerald-700/80 font-medium mt-0.5">
                Click to explore →
              </div>
            </button>

            {/* 3. Neutral */}
            <button
              type="button"
              onClick={() => onFilterSentimentInReviews("Neutral")}
              title="Click to view neutral customer reviews"
              className="p-3 group hover:bg-slate-100/60 rounded-xl transition text-center"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-center gap-1">
                <Minus className="h-3 w-3" />
                <span>Neutral</span>
              </div>
              <div className="mt-1 text-2xl font-black text-slate-700 group-hover:scale-105 transition-transform">
                {product.overallSentiment.neutral}%
              </div>
              <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                Click to explore →
              </div>
            </button>

            {/* 4. Negative */}
            <button
              type="button"
              onClick={() => onFilterSentimentInReviews("Negative")}
              title="Click to investigate negative friction points"
              className="p-3 group hover:bg-rose-50/50 rounded-xl transition text-center"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 flex items-center justify-center gap-1">
                <ThumbsDown className="h-3 w-3" />
                <span>Negative</span>
              </div>
              <div className="mt-1 text-2xl font-black text-rose-600 group-hover:scale-105 transition-transform">
                {product.overallSentiment.negative}%
              </div>
              <div className="text-[10px] text-rose-700/80 font-medium mt-0.5">
                Click to investigate →
              </div>
            </button>

            {/* 5. Dominant Emotion */}
            <button
              type="button"
              onClick={() => onFilterEmotionInReviews(product.dominantEmotion)}
              title={`Click to explore reviews expressing ${product.dominantEmotion}`}
              className="p-3 group hover:bg-indigo-50/50 rounded-xl transition text-center col-span-2 sm:col-span-1"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 flex items-center justify-center gap-1">
                <EmotionIcon className="h-3 w-3 text-indigo-600" />
                <span>Dominant Emotion</span>
              </div>
              <div className="mt-1 text-xl font-black text-indigo-900 group-hover:scale-105 transition-transform truncate">
                {product.dominantEmotion}
              </div>
              <div className="text-[10px] text-indigo-600 font-medium mt-0.5">
                Affective leader →
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
