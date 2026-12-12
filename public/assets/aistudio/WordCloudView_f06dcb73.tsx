import React, { useState, useMemo } from "react";
import { Review } from "../../types";
import { 
  extractWordFrequencies, 
  WordFrequencyItem 
} from "../../utils/nlpPipeline";
import { 
  Cloud, 
  Filter, 
  Sparkles, 
  Check, 
  Copy, 
  BarChart3, 
  ShieldCheck, 
  Layers, 
  Info,
  SlidersHorizontal,
  ChevronDown
} from "lucide-react";

interface WordCloudViewProps {
  reviews: Review[];
  productName?: string;
  onSelectWord?: (word: string) => void;
}

export const WordCloudView: React.FC<WordCloudViewProps> = ({
  reviews,
  productName,
  onSelectWord,
}) => {
  const [sentimentFilter, setSentimentFilter] = useState<"All" | "Positive" | "Negative">("All");
  const [filterStopwords, setFilterStopwords] = useState<boolean>(true);
  const [filterDomainWords, setFilterDomainWords] = useState<boolean>(true);
  const [selectedWord, setSelectedWord] = useState<WordFrequencyItem | null>(null);
  const [copiedWord, setCopiedWord] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"cloud" | "frequency_bars">("cloud");

  // Extract word frequencies
  const wordList = useMemo(() => {
    return extractWordFrequencies(
      reviews,
      sentimentFilter,
      filterStopwords,
      filterDomainWords
    );
  }, [reviews, sentimentFilter, filterStopwords, filterDomainWords]);

  const maxCount = useMemo(() => {
    return wordList.length > 0 ? wordList[0].count : 1;
  }, [wordList]);

  // Top 50 words for cloud display
  const displayWords = useMemo(() => {
    return wordList.slice(0, 50);
  }, [wordList]);

  // Top 15 words for frequency chart
  const topFreqWords = useMemo(() => {
    return wordList.slice(0, 15);
  }, [wordList]);

  const handleCopyWord = (word: string) => {
    navigator.clipboard.writeText(word);
    setCopiedWord(word);
    setTimeout(() => setCopiedWord(null), 1800);
  };

  const getWordStyle = (item: WordFrequencyItem) => {
    // Normalization scale 14px to 38px
    const ratio = Math.sqrt(item.count / maxCount);
    const fontSize = Math.max(13, Math.min(38, Math.round(13 + ratio * 25)));

    let colorClass = "text-slate-700 hover:text-slate-900";
    let bgHover = "hover:bg-slate-100";
    let borderClass = "border-slate-200";

    if (item.sentiment === "Positive") {
      colorClass = ratio > 0.6 ? "text-emerald-700 font-extrabold" : "text-emerald-600 font-bold";
      bgHover = "hover:bg-emerald-50 hover:border-emerald-300";
      borderClass = "border-emerald-100";
    } else if (item.sentiment === "Negative") {
      colorClass = ratio > 0.6 ? "text-rose-700 font-extrabold" : "text-rose-600 font-bold";
      bgHover = "hover:bg-rose-50 hover:border-rose-300";
      borderClass = "border-rose-100";
    } else {
      colorClass = ratio > 0.6 ? "text-indigo-700 font-extrabold" : "text-slate-600 font-semibold";
      bgHover = "hover:bg-indigo-50 hover:border-indigo-300";
      borderClass = "border-slate-200";
    }

    return {
      fontSize: `${fontSize}px`,
      colorClass,
      bgHover,
      borderClass,
    };
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600">
              <Cloud className="h-4 w-4" />
            </div>
            <h3 className="text-base font-black text-slate-900 tracking-tight">
              Customer Feedback Word Cloud
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
              NLTK Filtered • {wordList.length} Vocab
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Mining high-impact customer keywords across {reviews.length} verified reviews for{" "}
            <span className="font-semibold text-slate-700">{productName || "Selected Product"}</span>.
          </p>
        </div>

        {/* Action Controls & Sentiment Switchers */}
        <div className="flex flex-wrap items-center gap-2">
          {/* View Toggle */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode("cloud")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                viewMode === "cloud"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Cloud
            </button>
            <button
              type="button"
              onClick={() => setViewMode("frequency_bars")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition flex items-center gap-1 ${
                viewMode === "frequency_bars"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <BarChart3 className="h-3 w-3" />
              <span>Rankings</span>
            </button>
          </div>

          {/* Sentiment Filter */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSentimentFilter("All")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                sentimentFilter === "All"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              All Words
            </button>
            <button
              type="button"
              onClick={() => setSentimentFilter("Positive")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                sentimentFilter === "Positive"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-slate-500 hover:text-emerald-700"
              }`}
            >
              Positive
            </button>
            <button
              type="button"
              onClick={() => setSentimentFilter("Negative")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                sentimentFilter === "Negative"
                  ? "bg-rose-600 text-white shadow-2xs"
                  : "text-slate-500 hover:text-rose-700"
              }`}
            >
              Negative
            </button>
          </div>

          {/* Stopwords Toggles */}
          <button
            type="button"
            onClick={() => setFilterStopwords(!filterStopwords)}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition ${
              filterStopwords
                ? "border-sky-200 bg-sky-50 text-sky-700"
                : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
            }`}
            title="Toggle standard NLTK stopwords (nltk.corpus.stopwords)"
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>NLTK Stopwords: {filterStopwords ? "ON" : "OFF"}</span>
          </button>
        </div>
      </div>

      {/* CLOUD VIEW */}
      {viewMode === "cloud" && (
        <div className="relative min-h-[300px] rounded-2xl border border-slate-100 bg-slate-50/40 p-6 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 transition-all">
          {displayWords.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs font-medium">
              No matching terms found with current filter settings.
            </div>
          ) : (
            displayWords.map((item) => {
              const { fontSize, colorClass, bgHover, borderClass } = getWordStyle(item);
              const isSelected = selectedWord?.word === item.word;

              return (
                <button
                  key={item.word}
                  type="button"
                  onClick={() => {
                    setSelectedWord(item);
                    if (onSelectWord) onSelectWord(item.word);
                  }}
                  style={{ fontSize }}
                  className={`relative rounded-xl border px-3 py-1 text-center transition-transform duration-150 hover:scale-110 focus:outline-none ${colorClass} ${bgHover} ${borderClass} ${
                    isSelected ? "ring-2 ring-sky-500 shadow-sm bg-white" : "bg-white/80"
                  }`}
                  title={`${item.word}: ${item.count} mentions (${item.sentiment})`}
                >
                  <span>{item.word}</span>
                  <span className="ml-1.5 text-[10px] font-medium opacity-60">
                    {item.count}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* FREQUENCY BARS VIEW */}
      {viewMode === "frequency_bars" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {topFreqWords.map((item, idx) => {
              const pct = Math.round((item.count / maxCount) * 100);
              const isPos = item.sentiment === "Positive";
              const isNeg = item.sentiment === "Negative";

              return (
                <div
                  key={item.word}
                  onClick={() => {
                    setSelectedWord(item);
                    if (onSelectWord) onSelectWord(item.word);
                  }}
                  className="cursor-pointer rounded-xl border border-slate-100 bg-slate-50/70 p-3 hover:bg-slate-100/80 transition"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-400 w-4">
                        #{idx + 1}
                      </span>
                      <span className="font-bold text-slate-900">{item.word}</span>
                      <span
                        className={`rounded px-1.5 py-0.2 text-[9px] font-extrabold uppercase ${
                          isPos
                            ? "bg-emerald-100 text-emerald-800"
                            : isNeg
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {item.sentiment}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-600">
                      <span>{item.count}x</span>
                      <span className="text-slate-300">•</span>
                      <span className="text-slate-400 text-[10px]">TF-IDF: {item.tfidfWeight}</span>
                    </div>
                  </div>

                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isPos
                          ? "bg-emerald-500"
                          : isNeg
                          ? "bg-rose-500"
                          : "bg-slate-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Word Detail Inspector Card (When clicked) */}
      {selectedWord && (
        <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-4 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-slate-900 capitalize">
                  "{selectedWord.word}"
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    selectedWord.sentiment === "Positive"
                      ? "bg-emerald-100 text-emerald-800"
                      : selectedWord.sentiment === "Negative"
                      ? "bg-rose-100 text-rose-800"
                      : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {selectedWord.sentiment} Association
                </span>
                <span className="text-xs text-slate-500">
                  {selectedWord.count} Total Occurrences
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Found in <strong className="text-slate-800">{selectedWord.positiveCount}</strong> positive reviews and{" "}
                <strong className="text-slate-800">{selectedWord.negativeCount}</strong> negative reviews. TF-IDF weight:{" "}
                <code className="font-mono text-indigo-700 bg-white px-1.5 py-0.5 rounded border border-indigo-100">
                  {selectedWord.tfidfWeight}
                </code>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyWord(selectedWord.word)}
                className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs font-bold text-sky-700 shadow-2xs hover:bg-sky-50 transition"
              >
                {copiedWord === selectedWord.word ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Token</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSelectedWord(null)}
                className="rounded-xl px-2 py-1 text-xs text-slate-400 hover:text-slate-700"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legend & Pipeline Footnote */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span>Positive Affinity</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            <span>Negative Friction</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
            <span>Neutral / Structural</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-600" />
          <span>Python WordCloud & NLTK STOPWORDS Compatible</span>
        </div>
      </div>
    </div>
  );
};
