import React, { useState } from "react";
import { FULL_PYTHON_PIPELINE_SCRIPT } from "../../utils/nlpPipeline";
import { 
  Terminal, 
  Copy, 
  Check, 
  ExternalLink, 
  FileCode2, 
  Sparkles,
  BookOpen
} from "lucide-react";

export const PythonScriptView: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(FULL_PYTHON_PIPELINE_SCRIPT);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Terminal className="h-4 w-4" />
            </div>
            <h3 className="text-base font-black text-slate-900 tracking-tight">
              Python NLP & WordCloud Notebook Script
            </h3>
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
              Tested & Ready to Run
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Self-contained Python script to download Kaggle reviews, generate WordClouds with NLTK stopwords, and train Scikit-Learn classifiers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-2xs hover:bg-slate-800 transition"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Copied to Clipboard!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Python Script</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Code Container */}
      <div className="relative rounded-2xl bg-slate-950 p-5 font-mono text-xs text-slate-100 overflow-x-auto leading-relaxed border border-slate-800 shadow-inner max-h-[500px]">
        <pre>{FULL_PYTHON_PIPELINE_SCRIPT}</pre>
      </div>

      {/* Pipeline Explanation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 text-xs">
          <div className="font-bold text-slate-900 flex items-center gap-1.5 mb-1">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-sky-100 text-sky-700 text-[10px] font-black">
              1
            </span>
            <span>Stopwords & WordCloud</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Eliminates high-frequency noise using <code className="text-sky-700">nltk.corpus.stopwords</code> before generating high-contrast Matplotlib WordClouds.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 text-xs">
          <div className="font-bold text-slate-900 flex items-center gap-1.5 mb-1">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-black">
              2
            </span>
            <span>TF-IDF Vectorization</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Extracts top 5,000 unigrams and bigrams using <code className="text-indigo-700">TfidfVectorizer(ngram_range=(1,2))</code> for optimal context preservation.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 text-xs">
          <div className="font-bold text-slate-900 flex items-center gap-1.5 mb-1">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">
              3
            </span>
            <span>Model Evaluation</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Compares Logistic Regression against Multinomial Naive Bayes using <code className="text-emerald-700">classification_report</code> & ConfusionMatrixDisplay.
          </p>
        </div>
      </div>
    </div>
  );
};
