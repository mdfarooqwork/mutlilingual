import React, { useState, useMemo } from "react";
import { Product, Aspect, DatasetInfo, EmotionMetric } from "../types";
import { GlobalContextFilters } from "../components/dashboard/GlobalContextFilters";
import { ProductHero } from "../components/dashboard/ProductHero";
import { AnalyticalContextBar } from "../components/dashboard/AnalyticalContextBar";
import { CustomerPerspective } from "../components/dashboard/CustomerPerspective";
import { WhatCustomersAreSaying } from "../components/dashboard/WhatCustomersAreSaying";
import { AspectList } from "../components/dashboard/AspectList";
import { EmotionBarChart } from "../components/dashboard/EmotionBarChart";
import { TrendChart } from "../components/dashboard/TrendChart";
import { ProductReviewsSection } from "../components/dashboard/ProductReviewsSection";
import { InsightsGrid } from "../components/insights/InsightsGrid";
import { ActionChecklist } from "../components/dashboard/ActionChecklist";
import { AspectDetailModal } from "../components/aspects/AspectDetailModal";
import { DEMO_REGIONS, DEMO_LANGUAGES } from "../data/regionalData";
import { Info } from "lucide-react";

interface ProductDashboardProps {
  product: Product;
  datasetInfo: DatasetInfo;
  onNavigate: (route: string, productId?: string) => void;
  onSelectAspectForReview: (aspectName: string) => void;
  onFilterSentimentInReviews: (sentiment: string) => void;
  onFilterEmotionInReviews: (emotion: string) => void;
  onNavigateToReviewsWithFilters?: (filters?: { 
    region?: string; 
    country?: string; 
    language?: string; 
    aspect?: string; 
    sentiment?: string; 
    emotion?: string 
  }) => void;
}

export const ProductDashboard: React.FC<ProductDashboardProps> = ({
  product,
  datasetInfo,
  onNavigate,
  onSelectAspectForReview,
  onFilterSentimentInReviews,
  onFilterEmotionInReviews,
  onNavigateToReviewsWithFilters,
}) => {
  // Global Multiselect Context Filters
  const [selectedMarkets, setSelectedMarkets] = useState<string[]>([]);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);

  // Granular Contextual Filters
  const [selectedRegion, setSelectedRegion] = useState<string>("all");
  const [selectedCountry, setSelectedCountry] = useState<string>("all");
  const [selectedLanguage, setSelectedLanguage] = useState<string>("all");
  const [selectedAspect, setSelectedAspect] = useState<string>("all");
  const [selectedSentiment, setSelectedSentiment] = useState<string>("all");
  const [selectedEmotion, setSelectedEmotion] = useState<string>("all");

  const [activeAspectModal, setActiveAspectModal] = useState<Aspect | null>(null);

  // Available Markets & Languages populated from current demo dataset & active product reviews
  const availableMarkets = useMemo(() => {
    const fromDataset =
      datasetInfo.regions && datasetInfo.regions.length > 0
        ? datasetInfo.regions
        : [...DEMO_REGIONS];
    const fromReviews = Array.from(
      new Set(product.reviews.map((r) => r.region).filter(Boolean) as string[])
    );
    const merged = Array.from(new Set([...fromDataset, ...fromReviews]));
    return merged.length > 0 ? merged : [...DEMO_REGIONS];
  }, [datasetInfo.regions, product.reviews]);

  const availableLanguages = useMemo(() => {
    const fromDataset =
      datasetInfo.languages && datasetInfo.languages.length > 0
        ? datasetInfo.languages
        : DEMO_LANGUAGES.map((l) => l.name);
    const fromReviews = Array.from(
      new Set(product.reviews.map((r) => r.language).filter(Boolean) as string[])
    );
    const merged = Array.from(new Set([...fromDataset, ...fromReviews]));
    return merged.length > 0 ? merged : DEMO_LANGUAGES.map((l) => l.name);
  }, [datasetInfo.languages, product.reviews]);

  // Review volume per market and language for badge counts
  const marketCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    availableMarkets.forEach((m) => {
      counts[m] = product.reviews.filter(
        (r) => r.region === m || r.country === m || r.marketplace === m
      ).length;
    });
    return counts;
  }, [availableMarkets, product.reviews]);

  const languageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    availableLanguages.forEach((l) => {
      counts[l] = product.reviews.filter(
        (r) => r.language === l || r.languageCode === l
      ).length;
    });
    return counts;
  }, [availableLanguages, product.reviews]);

  // Handle Multiselect Market operations
  const handleToggleMarket = (market: string) => {
    setSelectedMarkets((prev) => {
      const next = prev.includes(market) ? prev.filter((m) => m !== market) : [...prev, market];
      if (next.length === 1) {
        setSelectedRegion(next[0]);
      } else {
        setSelectedRegion("all");
      }
      return next;
    });
  };

  const handleSelectAllMarkets = () => {
    setSelectedMarkets([...availableMarkets]);
    setSelectedRegion("all");
  };

  const handleClearMarkets = () => {
    setSelectedMarkets([]);
    setSelectedRegion("all");
  };

  // Handle Multiselect Language operations
  const handleToggleLanguage = (language: string) => {
    setSelectedLanguages((prev) => {
      const next = prev.includes(language) ? prev.filter((l) => l !== language) : [...prev, language];
      if (next.length === 1) {
        setSelectedLanguage(next[0]);
      } else {
        setSelectedLanguage("all");
      }
      return next;
    });
  };

  const handleSelectAllLanguages = () => {
    setSelectedLanguages([...availableLanguages]);
    setSelectedLanguage("all");
  };

  const handleClearLanguages = () => {
    setSelectedLanguages([]);
    setSelectedLanguage("all");
  };

  // Matching reviews strictly based on Global Context Filters (selectedMarkets & selectedLanguages)
  const globalFilteredReviews = useMemo(() => {
    return product.reviews.filter((rev) => {
      const marketMatches =
        selectedMarkets.length === 0 ||
        (rev.region && selectedMarkets.includes(rev.region)) ||
        (rev.country && selectedMarkets.includes(rev.country)) ||
        (rev.marketplace && selectedMarkets.includes(rev.marketplace));

      const languageMatches =
        selectedLanguages.length === 0 ||
        (rev.language && selectedLanguages.includes(rev.language)) ||
        (rev.languageCode && selectedLanguages.includes(rev.languageCode));

      return marketMatches && languageMatches;
    });
  }, [product.reviews, selectedMarkets, selectedLanguages]);

  // Recalculate Sentiment, Emotions, and Review Counts live
  const {
    effectiveReviewCount,
    effectiveSentiment,
    effectiveEmotions,
    effectiveDominantEmotion,
  } = useMemo(() => {
    const isDefault = selectedMarkets.length === 0 && selectedLanguages.length === 0;
    if (isDefault) {
      return {
        effectiveReviewCount: product.reviewCount,
        effectiveSentiment: product.overallSentiment,
        effectiveEmotions: product.emotions,
        effectiveDominantEmotion: product.dominantEmotion,
      };
    }

    const sampleTotal = product.reviews.length;
    const matchCount = globalFilteredReviews.length;

    if (matchCount === 0) {
      return {
        effectiveReviewCount: 0,
        effectiveSentiment: product.overallSentiment,
        effectiveEmotions: product.emotions,
        effectiveDominantEmotion: product.dominantEmotion,
      };
    }

    // 1. Scaled review volume
    const ratio = sampleTotal > 0 ? matchCount / sampleTotal : 1;
    const scaledCount = Math.max(matchCount, Math.round(product.reviewCount * ratio));

    // 2. Sentiment percentages
    const posCount = globalFilteredReviews.filter((r) => r.sentiment === "Positive").length;
    const neuCount = globalFilteredReviews.filter((r) => r.sentiment === "Neutral").length;
    const negCount = globalFilteredReviews.filter((r) => r.sentiment === "Negative").length;

    const posPct = Math.round((posCount / matchCount) * 100);
    const neuPct = Math.round((neuCount / matchCount) * 100);
    const negPct = Math.max(0, 100 - posPct - neuPct);

    // 3. Emotions distribution
    const emotionColorMap: Record<string, string> = {
      Satisfaction: "#10B981",
      Excitement: "#06B6D4",
      Joy: "#06B6D4",
      Neutral: "#64748B",
      Frustration: "#F59E0B",
      Disappointment: "#EF4444",
      Anger: "#DC2626",
    };

    const emotionCategoryMap: Record<string, "Positive" | "Negative" | "Neutral"> = {
      Satisfaction: "Positive",
      Excitement: "Positive",
      Joy: "Positive",
      Neutral: "Neutral",
      Frustration: "Negative",
      Disappointment: "Negative",
      Anger: "Negative",
    };

    const emoCounts: Record<string, number> = {};
    globalFilteredReviews.forEach((r) => {
      if (r.emotion) {
        emoCounts[r.emotion] = (emoCounts[r.emotion] || 0) + 1;
      }
    });

    const calculatedEmotions: EmotionMetric[] = Object.entries(emoCounts)
      .map(([emotion, count]) => {
        const percentage = Math.round((count / matchCount) * 100);
        return {
          emotion,
          percentage,
          count: Math.round(scaledCount * (count / matchCount)),
          category: emotionCategoryMap[emotion] || "Neutral",
          color: emotionColorMap[emotion] || "#6366F1",
        };
      })
      .sort((a, b) => b.percentage - a.percentage);

    const topEmotion =
      calculatedEmotions.length > 0 ? calculatedEmotions[0].emotion : product.dominantEmotion;

    return {
      effectiveReviewCount: scaledCount,
      effectiveSentiment: {
        positive: posPct,
        neutral: neuPct,
        negative: negPct,
      },
      effectiveEmotions: calculatedEmotions.length > 0 ? calculatedEmotions : product.emotions,
      effectiveDominantEmotion: topEmotion,
    };
  }, [product, globalFilteredReviews, selectedMarkets, selectedLanguages]);

  // Derived effective product passed to Hero, Metrics, and sub-components
  const effectiveProduct: Product = useMemo(() => {
    return {
      ...product,
      reviewCount: effectiveReviewCount,
      overallSentiment: effectiveSentiment,
      emotions: effectiveEmotions,
      dominantEmotion: effectiveDominantEmotion,
    };
  }, [product, effectiveReviewCount, effectiveSentiment, effectiveEmotions, effectiveDominantEmotion]);

  const handleSelectAspect = (aspect: Aspect) => {
    setActiveAspectModal(aspect);
  };

  const handleViewRelatedReviews = (aspectName: string) => {
    setSelectedAspect(aspectName);
    onSelectAspectForReview(aspectName);
    onNavigate("reviews");
  };

  const handleClearFilter = (
    filterKey: "region" | "country" | "language" | "aspect" | "sentiment" | "emotion"
  ) => {
    switch (filterKey) {
      case "region":
        setSelectedRegion("all");
        setSelectedMarkets([]);
        setSelectedCountry("all");
        break;
      case "country":
        setSelectedCountry("all");
        break;
      case "language":
        setSelectedLanguage("all");
        setSelectedLanguages([]);
        break;
      case "aspect":
        setSelectedAspect("all");
        break;
      case "sentiment":
        setSelectedSentiment("all");
        break;
      case "emotion":
        setSelectedEmotion("all");
        break;
    }
  };

  const handleResetAll = () => {
    setSelectedMarkets([]);
    setSelectedLanguages([]);
    setSelectedRegion("all");
    setSelectedCountry("all");
    setSelectedLanguage("all");
    setSelectedAspect("all");
    setSelectedSentiment("all");
    setSelectedEmotion("all");
  };

  const handleNavigateToReviews = (filters?: {
    region?: string;
    country?: string;
    language?: string;
    aspect?: string;
    sentiment?: string;
  }) => {
    if (onNavigateToReviewsWithFilters) {
      onNavigateToReviewsWithFilters({
        region: filters?.region || (selectedMarkets.length === 1 ? selectedMarkets[0] : selectedRegion !== "all" ? selectedRegion : undefined),
        country: filters?.country || (selectedCountry !== "all" ? selectedCountry : undefined),
        language: filters?.language || (selectedLanguages.length === 1 ? selectedLanguages[0] : selectedLanguage !== "all" ? selectedLanguage : undefined),
        aspect: filters?.aspect || (selectedAspect !== "all" ? selectedAspect : undefined),
        sentiment: filters?.sentiment || (selectedSentiment !== "all" ? selectedSentiment : undefined),
      });
    } else {
      if (filters?.aspect) onSelectAspectForReview(filters.aspect);
      if (filters?.sentiment) onFilterSentimentInReviews(filters.sentiment);
      onNavigate("reviews");
    }
  };

  // Filter reviews shown in the dashboard sample based on current selection
  const contextualReviews = useMemo(() => {
    return product.reviews.filter((rev) => {
      // 1. Markets multiselect filter
      if (selectedMarkets.length > 0) {
        const match =
          (rev.region && selectedMarkets.includes(rev.region)) ||
          (rev.country && selectedMarkets.includes(rev.country)) ||
          (rev.marketplace && selectedMarkets.includes(rev.marketplace));
        if (!match) return false;
      } else if (selectedRegion !== "all" && rev.region !== selectedRegion) {
        return false;
      }

      // 2. Languages multiselect filter
      if (selectedLanguages.length > 0) {
        const match =
          (rev.language && selectedLanguages.includes(rev.language)) ||
          (rev.languageCode && selectedLanguages.includes(rev.languageCode));
        if (!match) return false;
      } else if (selectedLanguage !== "all" && rev.language !== selectedLanguage && rev.languageCode !== selectedLanguage) {
        return false;
      }

      if (selectedCountry !== "all" && rev.country !== selectedCountry) return false;
      if (selectedAspect !== "all" && !rev.aspects.includes(selectedAspect)) return false;
      if (selectedSentiment !== "all" && rev.sentiment !== selectedSentiment) return false;
      if (selectedEmotion !== "all" && rev.emotion !== selectedEmotion) return false;
      return true;
    });
  }, [
    product.reviews,
    selectedMarkets,
    selectedLanguages,
    selectedRegion,
    selectedCountry,
    selectedLanguage,
    selectedAspect,
    selectedSentiment,
    selectedEmotion,
  ]);

  return (
    <div className="space-y-8 pb-16">
      {/* 0. NEW UI CONTROL SECTION: GLOBAL CONTEXT FILTERS */}
      <GlobalContextFilters
        availableMarkets={availableMarkets}
        availableLanguages={availableLanguages}
        selectedMarkets={selectedMarkets}
        selectedLanguages={selectedLanguages}
        onToggleMarket={handleToggleMarket}
        onSelectAllMarkets={handleSelectAllMarkets}
        onClearMarkets={handleClearMarkets}
        onToggleLanguage={handleToggleLanguage}
        onSelectAllLanguages={handleSelectAllLanguages}
        onClearLanguages={handleClearLanguages}
        onResetAll={handleResetAll}
        filteredReviewCount={effectiveReviewCount}
        totalReviewCount={product.reviewCount}
        sentiment={effectiveSentiment}
        dominantEmotion={effectiveDominantEmotion}
        marketCounts={marketCounts}
        languageCounts={languageCounts}
        datasetName={datasetInfo.name}
      />

      {/* 1. PRODUCT HERO & CONNECTED METRICS STRIP WITH REGIONAL CONTROLS */}
      <ProductHero
        product={effectiveProduct}
        datasetInfo={datasetInfo}
        onNavigate={onNavigate}
        onFilterSentimentInReviews={(s) => {
          setSelectedSentiment(s);
          onFilterSentimentInReviews(s);
        }}
        onFilterEmotionInReviews={(e) => {
          setSelectedEmotion(e);
          onFilterEmotionInReviews(e);
        }}
        selectedRegion={selectedMarkets.length === 1 ? selectedMarkets[0] : selectedRegion}
        selectedCountry={selectedCountry}
        selectedLanguage={selectedLanguages.length === 1 ? selectedLanguages[0] : selectedLanguage}
        onSelectRegion={(reg) => {
          if (reg === "all") {
            setSelectedMarkets([]);
            setSelectedRegion("all");
          } else {
            setSelectedMarkets([reg]);
            setSelectedRegion(reg);
          }
          setSelectedCountry("all");
        }}
        onSelectCountry={(c) => setSelectedCountry(c)}
        onSelectLanguage={(l) => {
          if (l === "all") {
            setSelectedLanguages([]);
            setSelectedLanguage("all");
          } else {
            setSelectedLanguages([l]);
            setSelectedLanguage(l);
          }
        }}
      />

      {/* 2. PERSISTENT ANALYTICAL CONTEXT BAR (Section 22 & 23) */}
      <AnalyticalContextBar
        product={effectiveProduct}
        selectedRegion={selectedRegion}
        selectedCountry={selectedCountry}
        selectedLanguage={selectedLanguage}
        selectedAspect={selectedAspect}
        selectedSentiment={selectedSentiment}
        selectedEmotion={selectedEmotion}
        selectedMarkets={selectedMarkets}
        selectedLanguages={selectedLanguages}
        onRemoveMarket={handleToggleMarket}
        onRemoveLanguage={handleToggleLanguage}
        onClearFilter={handleClearFilter}
        onResetAll={handleResetAll}
      />

      {/* 3. PROMINENT CUSTOMER PERSPECTIVE SECTION (Sections 3, 4, 7, 8, 9, 10, 11, 12) */}
      <CustomerPerspective
        product={effectiveProduct}
        selectedRegion={selectedMarkets.length === 1 ? selectedMarkets[0] : selectedRegion}
        selectedCountry={selectedCountry}
        selectedLanguage={selectedLanguages.length === 1 ? selectedLanguages[0] : selectedLanguage}
        selectedAspect={selectedAspect}
        onSelectRegion={(reg) => {
          if (reg === "all") {
            setSelectedMarkets([]);
            setSelectedRegion("all");
          } else {
            setSelectedMarkets([reg]);
            setSelectedRegion(reg);
          }
          setSelectedCountry("all");
        }}
        onSelectCountry={(c) => setSelectedCountry(c)}
        onSelectLanguage={(l) => {
          if (l === "all") {
            setSelectedLanguages([]);
            setSelectedLanguage("all");
          } else {
            setSelectedLanguages([l]);
            setSelectedLanguage(l);
          }
        }}
        onSelectAspect={(asp) => setSelectedAspect(asp)}
        onNavigateToReviews={handleNavigateToReviews}
      />

      {/* 4. "WHAT CUSTOMERS ARE TALKING ABOUT" & ASPECT INTERACTION */}
      <WhatCustomersAreSaying
        aspects={product.aspects}
        onSelectAspect={handleSelectAspect}
        onExploreAspectInReviews={handleViewRelatedReviews}
      />

      {/* 5. ASPECT DEEP DIVE BENCHMARKING */}
      <AspectList
        aspects={product.aspects}
        onSelectAspect={handleSelectAspect}
      />

      {/* 6. EMOTION SPECTRUM & LONGITUDINAL TRENDS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Emotional Spectrum */}
        <div className="lg:col-span-5">
          <EmotionBarChart
            emotions={effectiveProduct.emotions}
            onSelectEmotion={(em) => {
              setSelectedEmotion(em);
              onFilterEmotionInReviews(em);
            }}
          />
        </div>

        {/* Right: Trend Evolution with Aspect Selector */}
        <div className="lg:col-span-7">
          <TrendChart
            trends={product.trends}
            aspects={product.aspects}
          />
        </div>
      </div>

      {/* 7. VERIFIED CUSTOMER REVIEWS SAMPLE (Context-aware) */}
      <ProductReviewsSection
        reviews={contextualReviews}
        productName={product.name}
        aspects={product.aspects}
        onNavigateToReviewsExplorer={() => handleNavigateToReviews()}
        onFilterByAspect={handleViewRelatedReviews}
      />

      {/* 8. AI DECISION INTELLIGENCE FLOWING REPORT WITH MULTI-DIMENSIONAL SYNTHESIS (Section 15) */}
      <InsightsGrid
        insights={product.insights}
        productName={product.name}
        onSelectAspect={handleViewRelatedReviews}
        filterContext={{
          region: selectedMarkets.length > 0 ? selectedMarkets.join(", ") : selectedRegion,
          country: selectedCountry,
          language: selectedLanguages.length > 0 ? selectedLanguages.join(", ") : selectedLanguage,
          aspect: selectedAspect,
        }}
      />

      {/* 9. EXECUTIVE RECOMMENDED ACTIONS CHECKLIST */}
      <ActionChecklist
        product={product}
        onSelectAspect={handleViewRelatedReviews}
      />

      {/* Unobtrusive Dataset Notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-4 text-xs text-slate-500 shadow-2xs">
        <Info className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" />
        <p>
          <span className="font-semibold text-slate-700">Generic Feedback Intelligence Platform:</span>{" "}
          Phase 1 demonstration dataset active for {product.name} across multi-channel international feedback streams.
        </p>
      </div>

      {/* Aspect Detail Modal */}
      <AspectDetailModal
        aspect={activeAspectModal}
        productReviews={product.reviews}
        onClose={() => setActiveAspectModal(null)}
        onViewRelatedReviews={handleViewRelatedReviews}
      />
    </div>
  );
};
