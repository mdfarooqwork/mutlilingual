import { useState } from 'react';
import {
  api,
  isRtlReviewText,
  type NlpEngineMode,
  type TaxonomyDomain,
  type TextAnalysisResult,
} from '../api.ts';
import { ErrorBanner, PageHeader, SentimentLabelText } from '../components/ui.tsx';

const PRESETS: Array<{ label: string; text: string; rating: number }> = [
  {
    label: 'Sarcasm (Battery)',
    text: 'Amazing battery! Dies in just two hours.',
    rating: 1,
  },
  {
    label: 'Negation (Camera)',
    text: "The camera isn't bad at all.",
    rating: 4,
  },
  {
    label: 'Price Disappointment',
    text: 'Expected better for ₹50,000.',
    rating: 2,
  },
  {
    label: 'Telugu-English Positive',
    text: 'Battery champesthundi bro, full day vasthundi.',
    rating: 5,
  },
  {
    label: 'Telugu-English Mixed',
    text: 'Phone bagundi kani heating ekkuva.',
    rating: 3,
  },
  {
    label: 'Software Frustration',
    text: 'Another update, another problem.',
    rating: 2,
  },
  {
    label: 'Comparison',
    text: 'My previous phone was better than this one.',
    rating: 2,
  },
  {
    label: '4-Star Mixed Smartphone',
    text: 'The display is amazing, but the battery is horrible and the camera is average.',
    rating: 4,
  },
];

function traceBadgeClass(status: string): string {
  switch (status) {
    case 'used':
      return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
    case 'escalated':
      return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
    case 'unavailable':
      return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
    default:
      return 'bg-slate-500/10 text-slate-500 border-slate-500/20';
  }
}

export function LiveAnalyzerPage() {
  const [text, setText] = useState(PRESETS[0].text);
  const [rating, setRating] = useState<number>(PRESETS[0].rating);
  const [domain, setDomain] = useState<TaxonomyDomain>('auto');
  const [engineMode, setEngineMode] = useState<NlpEngineMode>('auto');
  const [result, setResult] = useState<TextAnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async (
    overrideText?: string,
    overrideRating?: number,
    overrideMode?: NlpEngineMode
  ) => {
    const t = overrideText ?? text;
    const r = overrideRating ?? rating;
    const m = overrideMode ?? engineMode;
    if (!t.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.analyzeSingle(t, r, domain, m);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setLoading(false);
    }
  };

  const activeNuances = result?.nuances
    ? Object.entries(result.nuances).filter(([, active]) => active)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Review Analyzer"
        subtitle="Hybrid NLP pipeline with language ID, sarcasm/negation/comparison detection, confidence-based routing, and per-engine latency & confidence"
      />

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              onClick={() => {
                setText(p.text);
                setRating(p.rating);
                runAnalysis(p.text, p.rating);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Review Text (supports English, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali, Urdu, Hinglish, Telugu-English, Spanish, French, German, Portuguese, Arabic, Chinese, Japanese)
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            dir={isRtlReviewText(text) ? 'rtl' : undefined}
            placeholder="Type or paste a customer review..."
            className={`w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${isRtlReviewText(text) ? 'text-right' : ''}`}
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">Engine Mode:</span>
              <select
                value={engineMode}
                onChange={(e) => {
                  const next = e.target.value as NlpEngineMode;
                  setEngineMode(next);
                  if (result) runAnalysis(text, rating, next);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="auto">Auto (Hybrid Router)</option>
                <option value="rule_based">RuleBasedProvider (Fallback)</option>
                <option value="transformer">TransformerProvider (FastAPI)</option>
                <option value="gemini">GeminiProvider (Gemini LLM)</option>
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">Star Rating (invariance test):</span>
              <select
                value={rating}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setRating(val);
                  if (result) runAnalysis(text, val);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono text-slate-900 dark:text-slate-100"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} / 5 stars
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">Domain:</span>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value as TaxonomyDomain)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="auto">Auto-detect</option>
                <option value="electronics">Electronics</option>
                <option value="ecommerce">E-commerce</option>
                <option value="restaurants">Restaurants</option>
                <option value="hotels">Hotels</option>
                <option value="healthcare">Healthcare</option>
                <option value="automotive">Automotive</option>
                <option value="banking">Banking</option>
                <option value="education">Education</option>
              </select>
            </label>
          </div>

          <button
            onClick={() => runAnalysis()}
            disabled={loading}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {loading ? 'Analyzing...' : 'Analyze Review'}
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Changing the star rating above only updates the post-hoc Rating Mismatch check — it never changes extracted aspect sentiment or emotion.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}

      {result && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Detected Language</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                {result.language.name}
              </div>
              <div className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                {result.language.code} · conf {result.language.confidence}
              </div>
              {result.language.nativeSupport === false && (
                <div className="mt-1 inline-block text-[10px] px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300">
                  LLM-assisted language
                </div>
              )}
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Overall Text Sentiment</div>
              <div className="mt-1.5">
                <SentimentLabelText sentiment={result.overallSentiment} />
              </div>
              <div className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                score {result.overallScore} · conf {result.overallConfidence}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Primary Emotion</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                {result.emotion.primaryEmotion}
                {result.emotion.uncertain && (
                  <span className="ml-1.5 text-xs font-normal text-amber-500">(uncertain)</span>
                )}
              </div>
              <div className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                conf {result.emotion.confidence}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Winning Engine & Speed</div>
              <div className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                {result.engine}
              </div>
              <div className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                {result.processingMs} ms · rating_used: false
              </div>
            </div>
          </div>

          {activeNuances.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-400 mr-1">
                Detected Nuances:
              </span>
              {activeNuances.map(([key]) => (
                <span
                  key={key}
                  className="px-2 py-0.5 rounded-md border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium"
                >
                  {key.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase())}
                </span>
              ))}
            </div>
          )}

          {result.ratingMismatch.hasMismatch && (
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
              <span className="font-semibold">Rating-vs-Text Mismatch Detected: </span>
              {result.ratingMismatch.explanation}
            </div>
          )}

          {/* Engine Routing & Speed/Confidence Trace */}
          {result.engineTrace && result.engineTrace.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Engine Routing Trace (Speed & Confidence)
                </h2>
                {result.routingReason && (
                  <span className="text-xs text-slate-500">{result.routingReason}</span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Provider</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium text-right">Speed</th>
                      <th className="px-4 py-2 font-medium text-right">Confidence</th>
                      <th className="px-4 py-2 font-medium">Routing Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.engineTrace.map((t, idx) => (
                      <tr key={`${t.provider}-${idx}`}>
                        <td className="px-4 py-2.5 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {t.provider}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded-md border capitalize font-medium ${traceBadgeClass(t.status)}`}>
                            {t.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {t.latencyMs > 0 ? `${t.latencyMs} ms` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {t.confidence !== null ? `${Math.round(t.confidence * 100)}%` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                          {t.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Extracted Aspect-Level Sentiment ({result.aspects.length})
              </h2>
              <span className="text-xs font-mono text-slate-500">
                aspectSentimentUsesRating: {String(result.aspectSentimentUsesRating)}
              </span>
            </div>
            {result.aspects.length === 0 ? (
              <p className="px-5 py-8 text-xs text-slate-500 text-center">
                No specific product aspects detected in this review.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Aspect</th>
                      <th className="px-4 py-2.5 font-medium">Sentiment</th>
                      <th className="px-4 py-2.5 font-medium text-right">Score</th>
                      <th className="px-4 py-2.5 font-medium text-right">Conf.</th>
                      <th className="px-4 py-2.5 font-medium">Method / Opinion</th>
                      <th className="px-4 py-2.5 font-medium">Isolated Clause Evidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.aspects.map((a, idx) => (
                      <tr key={`${a.aspect}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {a.aspect}
                          <span className="block text-[11px] font-normal text-slate-500">
                            matched: “{a.matchedTerm}”
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <SentimentLabelText sentiment={a.sentiment} />
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {a.score > 0 ? `+${a.score}` : a.score}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                          {a.confidence}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                          <span className="font-mono text-[11px] text-slate-500 block">{a.method}</span>
                          {a.opinions.length > 0
                            ? a.opinions.map((o) => `${o.term}${o.negated ? ' (negated)' : ''}`).join(', ')
                            : '—'}
                        </td>
                        <td
                          dir={isRtlReviewText(a.clauseText, result.language.code) ? 'rtl' : undefined}
                          className={`px-4 py-2.5 text-slate-600 dark:text-slate-400 ${isRtlReviewText(a.clauseText, result.language.code) ? 'text-right' : ''}`}
                        >
                          “{a.clauseText}”
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
