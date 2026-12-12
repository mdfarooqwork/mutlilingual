import React from "react";
import { Insights } from "../../types";
import { 
  Sparkles, 
  Heart, 
  ThumbsDown, 
  Lightbulb, 
  AlertTriangle, 
  CheckCircle2,
  Globe2,
  MapPin,
  Languages,
  Layers,
  Info
} from "lucide-react";

interface InsightsGridProps {
  insights: Insights;
  productName: string;
  onSelectAspect?: (aspectName: string) => void;
  filterContext?: {
    region?: string;
    country?: string;
    language?: string;
    aspect?: string;
  };
}

export const InsightsGrid: React.FC<InsightsGridProps> = ({
  insights,
  productName,
  filterContext,
}) => {
  return (
    <div id="ai-decision-intelligence-report" className="space-y-6">
      {/* 1. Intelligence Report Header */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-5 gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                AI Decision Intelligence
              </h2>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                Executive Synthesis
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 font-medium">
              Multidimensional feedback intelligence synthesizing customer sentiment, geography, and languages for <span className="font-bold text-slate-800">{productName}</span>.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
              Generic Multi-Brand Model
            </span>
          </div>
        </div>

        {/* SECTION 15: MULTI-DIMENSIONAL CONTEXTUAL SYNTHESIS (Global, Regional, Language, Aspect) */}
        <div className="mt-6 rounded-2xl border border-indigo-100 bg-[#FBFBFE] p-5">
          <div className="flex items-center justify-between border-b border-indigo-100/70 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-950">
                Context-Aware Analytical Synthesis
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
              <Info className="h-3 w-3 text-slate-400" />
              <span>Demonstration AI synthesis. Non-causal analytical representation.</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. Global Insight */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1.5">
                <Globe2 className="h-3.5 w-3.5 text-indigo-600" />
                <span>Global Dataset Insight</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed font-normal">
                {insights.globalInsight || `Battery and Camera represent the two most prominent conversational pillars across the aggregate global customer feedback dataset for ${productName}.`}
              </p>
            </div>

            {/* 2. Regional Insight */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1.5">
                <MapPin className="h-3.5 w-3.5 text-blue-600" />
                <span>Regional Market Insight {filterContext?.region && filterContext.region !== "all" ? `(${filterContext.region})` : ""}</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed font-normal">
                {insights.regionalInsight || "Customer sentiment is highest in North America (84% positive) and East Asia (82% positive). Battery-related negative feedback is more prominent in the European demonstration dataset."}
              </p>
            </div>

            {/* 3. Language Insight */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1.5">
                <Languages className="h-3.5 w-3.5 text-violet-600" />
                <span>Multilingual Nuance Insight {filterContext?.language && filterContext.language !== "all" ? `(${filterContext.language})` : ""}</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed font-normal">
                {insights.languageInsight || "Negative battery-related feedback appears frequently within the selected Korean and German review groups, while English and Spanish customer cohorts emphasize camera quality and display vibrancy."}
              </p>
            </div>

            {/* 4. Aspect Insight */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1.5">
                <Layers className="h-3.5 w-3.5 text-amber-600" />
                <span>Aspect Polarity Insight {filterContext?.aspect && filterContext.aspect !== "all" ? `(${filterContext.aspect})` : ""}</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed font-normal">
                {insights.aspectInsight || "Camera receives consistently positive sentiment (78%–86%) across several international markets, while Price and Battery remain the dominant drivers of negative customer sentiment."}
              </p>
            </div>
          </div>
        </div>

        {/* Section 1 & 2: Love & Dislike */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Section 1: WHAT CUSTOMERS LOVE */}
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/25 p-5 transition hover:border-emerald-200">
            <div className="flex items-center gap-2 pb-3 border-b border-emerald-100/80">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <Heart className="h-3.5 w-3.5 fill-emerald-600" />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                  Section 1 • What Customers Love
                </h3>
                <p className="text-[11px] text-emerald-700/80">
                  Primary brand advocates & satisfaction drivers
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-3">
              {(insights.whatCustomersLove || [insights.positiveSummary || "Strong performance and reliable quality."]).map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700 font-medium leading-relaxed">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Section 2: WHAT CUSTOMERS DISLIKE */}
          <div className="rounded-2xl border border-rose-100 bg-rose-50/25 p-5 transition hover:border-rose-200">
            <div className="flex items-center gap-2 pb-3 border-b border-rose-100/80">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
                <ThumbsDown className="h-3.5 w-3.5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-rose-900">
                  Section 2 • What Customers Dislike
                </h3>
                <p className="text-[11px] text-rose-700/80">
                  Recurring friction points & negative sentiment clusters
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-3">
              {(insights.whatCustomersDislike || [insights.criticalSummary || "Occasional minor build or packaging variations."]).map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700 font-medium leading-relaxed">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold mt-0.5">
                    ✕
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Section 3: WHAT COULD BE IMPROVED */}
        <div className="mt-6 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200/60">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
              <Lightbulb className="h-3.5 w-3.5" />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Section 3 • What Could Be Improved
              </h3>
              <p className="text-[11px] text-slate-500">
                Numbered prioritized recommendations for engineering, packaging, and firmware teams
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {(insights.whatCouldBeImproved || insights.actionRecommendations || ["Refine thermal dissipation profiles.", "Improve out-of-box documentation.", "Enhance accessory compatibility."]).map((item, idx) => (
              <div
                key={idx}
                className="relative rounded-xl border border-slate-200/70 bg-white p-4 shadow-2xs flex flex-col justify-between"
              >
                <div>
                  <div className="text-xl font-black text-indigo-600/70 tracking-tight font-mono">
                    0{idx + 1}
                  </div>
                  <p className="mt-2 text-xs text-slate-700 font-medium leading-relaxed">
                    {item}
                  </p>
                </div>
                <div className="mt-3 text-[10px] font-bold text-indigo-600 uppercase tracking-wider">
                  Product Action
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 4: EMERGING CONCERNS */}
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                  Section 4 • Emerging Concerns & Risk Detection
                </h3>
                <span className="rounded bg-amber-200/80 px-1.5 py-0.2 text-[10px] font-bold text-amber-900">
                  Warning Alert
                </span>
              </div>

              <div className="mt-2 space-y-2">
                {(insights.emergingConcerns || ["Monitor thermal throttling under direct sunlight.", "Track long-term kickstand hinge wear reports."]).map((concern, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 text-xs text-amber-950 font-medium leading-relaxed"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-600 mt-1.5 shrink-0" />
                    <span>{concern}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
