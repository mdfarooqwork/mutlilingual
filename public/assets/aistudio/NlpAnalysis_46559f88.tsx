import React, { useState } from "react";
import { Product, DatasetInfo } from "../types";
import { WordCloudView } from "../components/nlp/WordCloudView";
import { ModelEvaluationView } from "../components/nlp/ModelEvaluationView";
import { PythonScriptView } from "../components/nlp/PythonScriptView";
import { 
  Brain, 
  Cloud, 
  Terminal, 
  Layers, 
  Sparkles, 
  ExternalLink,
  ChevronRight,
  Package
} from "lucide-react";

interface NlpAnalysisProps {
  products: Product[];
  selectedProduct: Product;
  onSelectProduct: (product: Product) => void;
  datasetInfo: DatasetInfo;
  onNavigate: (route: string) => void;
  onSelectWordForReview?: (word: string) => void;
}

export const NlpAnalysis: React.FC<NlpAnalysisProps> = ({
  products,
  selectedProduct,
  onSelectProduct,
  datasetInfo,
  onNavigate,
  onSelectWordForReview,
}) => {
  const [activeTab, setActiveTab] = useState<"wordcloud" | "models" | "python">("wordcloud");

  // Collect all reviews for the current product or all products
  const [scope, setScope] = useState<"single" | "all">("single");

  const activeReviews = scope === "single"
    ? selectedProduct.reviews
    : products.flatMap((p) => p.reviews);

  const handleWordClick = (word: string) => {
    if (onSelectWordForReview) {
      onSelectWordForReview(word);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Banner & Scope Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-600 text-white shadow-md shadow-indigo-500/20">
            <Brain className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                NLP & Machine Learning Lab
              </h1>
              <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">
                WordCloud + Scikit-Learn
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed max-w-2xl">
              Extract semantic keyword clusters using NLTK stopword elimination, visualize positive vs. negative WordClouds, and audit TF-IDF classification benchmarks.
            </p>
          </div>
        </div>

        {/* Product / Scope Selector */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setScope("single")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                scope === "single"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Selected Product
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                scope === "all"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              All Dataset ({products.length})
            </button>
          </div>

          {scope === "single" && (
            <select
              value={selectedProduct.id}
              onChange={(e) => {
                const found = products.find((p) => p.id === e.target.value);
                if (found) onSelectProduct(found);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs focus:border-indigo-500 focus:outline-none"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name.length > 32 ? `${p.name.slice(0, 32)}...` : p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200/80 bg-white px-4 rounded-2xl shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab("wordcloud")}
          className={`flex items-center gap-2 py-3.5 px-4 text-xs font-bold transition border-b-2 ${
            activeTab === "wordcloud"
              ? "border-sky-500 text-sky-600"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Cloud className="h-4 w-4" />
          <span>Interactive Word Cloud</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("models")}
          className={`flex items-center gap-2 py-3.5 px-4 text-xs font-bold transition border-b-2 ${
            activeTab === "models"
              ? "border-indigo-500 text-indigo-600"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Brain className="h-4 w-4" />
          <span>Scikit-Learn Model Benchmarks</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("python")}
          className={`flex items-center gap-2 py-3.5 px-4 text-xs font-bold transition border-b-2 ${
            activeTab === "python"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Terminal className="h-4 w-4" />
          <span>Python Notebook Pipeline</span>
        </button>
      </div>

      {/* TAB CONTENT */}
      {activeTab === "wordcloud" && (
        <WordCloudView
          reviews={activeReviews}
          productName={scope === "single" ? selectedProduct.name : "All Products Catalog"}
          onSelectWord={handleWordClick}
        />
      )}

      {activeTab === "models" && (
        <ModelEvaluationView />
      )}

      {activeTab === "python" && (
        <PythonScriptView />
      )}
    </div>
  );
};
