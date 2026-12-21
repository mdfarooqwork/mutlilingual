import { GEMINI_MODEL } from './runtimeConfig.ts';
import crypto from 'node:crypto';
import { GoogleGenAI, Type, type Content, type FunctionDeclaration } from '@google/genai';
import {
  computeAspectAggregates,
  computeProductSummaries,
  computeSentimentSummary,
  computeTrends,
} from './analytics.ts';
import type { ReviewRecord } from './types.ts';

const ASK_CACHE_TTL_MS = 5 * 60 * 1000;
const ASK_CACHE_MAX = 200;
const askCache = new Map<string, { expiresAt: number; response: AskResponse }>();

export function clearAskCache(): void {
  askCache.clear();
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('resource_exhausted') ||
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('overloaded') ||
    msg.includes('fetch failed') ||
    msg.includes('econnreset')
  );
}

export async function withGeminiRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  opts?: { maxRetries?: number; timeoutMs?: number; baseDelayMs?: number }
): Promise<T> {
  const maxRetries = opts?.maxRetries ?? 3;
  const timeoutMs = opts?.timeoutMs ?? 12000;
  const baseDelayMs = opts?.baseDelayMs ?? 350;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await Promise.race([
        fn(controller.signal),
        new Promise<T>((_, reject) => {
          controller.signal.addEventListener('abort', () => {
            reject(new Error('Request timed out'));
          });
        }),
      ]);
    } catch (err) {
      lastErr = err;
      clearTimeout(timer);
      if (attempt < maxRetries && isRetryableGeminiError(err)) {
        const jitter = Math.floor(Math.random() * 180);
        const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

export function friendlyGeminiFallbackMessage(err?: unknown): string {
  const msg = (err instanceof Error ? err.message : '').toLowerCase();
  if (msg.includes('timeout') || msg.includes('abort')) {
    return 'The AI assistant took too long to respond. Showing a verified summary computed directly from the database instead.';
  }
  if (msg.includes('429') || msg.includes('quota') || msg.includes('resource_exhausted')) {
    return 'The AI assistant is temporarily busy due to rate limits. Showing a verified summary computed directly from the database instead.';
  }
  return 'The AI assistant is temporarily unavailable due to high demand. Showing a verified summary computed directly from the database instead.';
}

export interface AskStat {
  label: string;
  value: string;
}

export interface AskChart {
  type: 'bar' | 'line';
  title: string;
  data: Array<{
    name: string;
    positive?: number;
    neutral?: number;
    negative?: number;
    value?: number;
  }>;
}

export interface AskQuote {
  reviewId: string;
  productName: string;
  rating: number | null;
  sentiment: string;
  date: string | null;
  text: string;
  confidence: number;
}

export interface AskActionSuggestion {
  title: string;
  aspect: string | null;
  productName: string | null;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
}

export interface AskResponse {
  question: string;
  engine: string;
  insufficientData: boolean;
  directAnswer: string;
  stats: AskStat[];
  chart: AskChart | null;
  quotes: AskQuote[];
  sourceReviewIds: string[];
  recommendedActions: AskActionSuggestion[];
  toolsCalled: Array<{ name: string; args: Record<string, unknown> }>;
}

const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'getAspectSentiment',
    description:
      'Aggregate aspect-level positive, neutral, negative counts, net score, and average confidence from real database reviews.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        productName: { type: Type.STRING, description: 'Optional product name filter (substring match).' },
        aspect: { type: Type.STRING, description: 'Optional aspect name filter.' },
        language: { type: Type.STRING, description: 'Optional language code or name filter.' },
      },
    },
  },
  {
    name: 'getTrend',
    description:
      'Get monthly sentiment trend series (net score, positive/negative/neutral counts) from real dated reviews.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        productName: { type: Type.STRING, description: 'Optional product name filter.' },
        aspect: { type: Type.STRING, description: 'Optional aspect filter.' },
      },
    },
  },
  {
    name: 'getTopComplaints',
    description:
      'Rank the most complained-about aspects with negative mention counts, share %, and sample negative quotes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        productName: { type: Type.STRING, description: 'Optional product name filter.' },
        limit: { type: Type.NUMBER, description: 'Max number of aspects to return (default 6).' },
      },
    },
  },
  {
    name: 'searchReviews',
    description:
      'Search real customer reviews in the database by product, aspect, sentiment, rating range, mismatch flag, or keyword.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        productName: { type: Type.STRING, description: 'Optional product name substring.' },
        aspect: { type: Type.STRING, description: 'Optional aspect name substring.' },
        sentiment: { type: Type.STRING, description: 'positive, neutral, negative, or mixed.' },
        ratingMin: { type: Type.NUMBER, description: 'Minimum star rating (1-5).' },
        ratingMax: { type: Type.NUMBER, description: 'Maximum star rating (1-5).' },
        mismatchOnly: { type: Type.BOOLEAN, description: 'If true, only rating-text mismatch reviews.' },
        query: { type: Type.STRING, description: 'Optional keyword search in review text.' },
        limit: { type: Type.NUMBER, description: 'Max reviews to return (default 10).' },
      },
    },
  },
  {
    name: 'compareProducts',
    description: 'Compare 2 to 5 products side by side using real review counts, ratings, and net sentiment scores.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        productNames: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional list of product names to compare.',
        },
      },
    },
  },
];

function filterByProduct(reviews: ReviewRecord[], productName?: string): ReviewRecord[] {
  if (!productName || !productName.trim()) return reviews;
  const q = productName.trim().toLowerCase();
  return reviews.filter(
    (r) =>
      r.productName.toLowerCase().includes(q) ||
      r.productId.toLowerCase().includes(q)
  );
}

function toQuote(r: ReviewRecord): AskQuote {
  return {
    reviewId: r.id,
    productName: r.productName,
    rating: r.rating,
    sentiment: r.overallSentiment,
    date: r.reviewDate,
    text: r.originalText.slice(0, 220),
    confidence: Number(r.overallConfidence.toFixed(2)),
  };
}

interface ToolExecutionContext {
  collectedStats: AskStat[];
  collectedQuotes: AskQuote[];
  collectedChart: AskChart | null;
  collectedActions: AskActionSuggestion[];
  toolsCalled: Array<{ name: string; args: Record<string, unknown> }>;
}

function executeTool(
  name: string,
  args: Record<string, unknown>,
  allReviews: ReviewRecord[],
  ctx: ToolExecutionContext
): Record<string, unknown> {
  ctx.toolsCalled.push({ name, args });

  if (name === 'getAspectSentiment') {
    const productName = typeof args.productName === 'string' ? args.productName : undefined;
    const aspectFilter = typeof args.aspect === 'string' ? args.aspect.toLowerCase() : undefined;
    const langFilter = typeof args.language === 'string' ? args.language.toLowerCase() : undefined;

    let subset = filterByProduct(allReviews, productName);
    if (langFilter) {
      subset = subset.filter(
        (r) =>
          r.languageCode.toLowerCase() === langFilter ||
          r.languageName.toLowerCase().includes(langFilter)
      );
    }
    let aspects = computeAspectAggregates(subset);
    if (aspectFilter) {
      aspects = aspects.filter((a) => a.aspect.toLowerCase().includes(aspectFilter));
    }
    const top = aspects.slice(0, 8);
    if (top.length > 0) {
      ctx.collectedStats.push(
        { label: 'Reviews Analyzed', value: String(subset.length) },
        { label: 'Aspects Found', value: String(aspects.length) }
      );
      ctx.collectedChart = {
        type: 'bar',
        title: productName ? `Aspect Sentiment — ${productName}` : 'Aspect Sentiment Breakdown',
        data: top.map((a) => ({
          name: a.aspect,
          positive: a.positive,
          neutral: a.neutral,
          negative: a.negative,
        })),
      };
    }
    const matchingReviews = subset
      .filter((r) => !aspectFilter || r.aspects.some((a) => a.aspect.toLowerCase().includes(aspectFilter)))
      .slice(0, 4);
    for (const r of matchingReviews) ctx.collectedQuotes.push(toQuote(r));

    return {
      totalReviews: subset.length,
      aspects: top.map((a) => ({
        aspect: a.aspect,
        mentions: a.mentions,
        positive: a.positive,
        neutral: a.neutral,
        negative: a.negative,
        netScore: a.netScore,
        avgConfidence: a.avgConfidence,
      })),
    };
  }

  if (name === 'getTrend') {
    const productName = typeof args.productName === 'string' ? args.productName : undefined;
    const aspectFilter = typeof args.aspect === 'string' ? args.aspect : undefined;
    const subset = filterByProduct(allReviews, productName);
    const trends = computeTrends(subset, 'monthly', aspectFilter);
    if (trends.series.length > 0) {
      ctx.collectedChart = {
        type: 'line',
        title: `Net Sentiment Trend${productName ? ` — ${productName}` : ''}`,
        data: trends.series.map((s) => ({
          name: s.period,
          value: s.netSentimentScore,
        })),
      };
      ctx.collectedStats.push({
        label: 'Periods Analyzed',
        value: String(trends.series.length),
      });
    }
    return {
      hasRealTimestamps: trends.hasRealTimestamps,
      series: trends.series.slice(-12),
      summaryChange: trends.summaryChange,
    };
  }

  if (name === 'getTopComplaints') {
    const productName = typeof args.productName === 'string' ? args.productName : undefined;
    const limit = Math.min(10, Math.max(1, Number(args.limit || 6)));
    const subset = filterByProduct(allReviews, productName);
    const aspects = computeAspectAggregates(subset)
      .filter((a) => a.negative > 0)
      .sort((a, b) => b.negative - a.negative)
      .slice(0, limit);

    const sent = computeSentimentSummary(subset);
    ctx.collectedStats.push(
      { label: 'Reviews Matched', value: String(subset.length) },
      { label: 'Negative Share', value: `${sent.percentages.negative}%` }
    );
    if (aspects.length > 0) {
      ctx.collectedChart = {
        type: 'bar',
        title: productName ? `Top Complaints — ${productName}` : 'Top Negative Aspects',
        data: aspects.map((a) => ({
          name: a.aspect,
          negative: a.negative,
          neutral: a.neutral,
          positive: a.positive,
        })),
      };
      for (const a of aspects.slice(0, 3)) {
        ctx.collectedActions.push({
          title: `Investigate ${a.aspect} complaints${productName ? ` for ${productName}` : ''}`,
          aspect: a.aspect,
          productName: productName || null,
          priority: a.negativePct >= 50 ? 'Critical' : a.negativePct >= 30 ? 'High' : 'Medium',
        });
      }
    }

    const negReviews = subset.filter((r) =>
      r.aspects.some((a) => a.sentiment === 'negative')
    );
    for (const r of negReviews.slice(0, 4)) ctx.collectedQuotes.push(toQuote(r));

    return {
      totalReviews: subset.length,
      complaints: aspects.map((a) => ({
        aspect: a.aspect,
        negativeCount: a.negative,
        totalMentions: a.mentions,
        negativePct: a.negativePct,
        topNegativeTerms: a.topNegativeOpinions.slice(0, 4).map((t) => t.term),
      })),
      sampleReviewIds: negReviews.slice(0, 8).map((r) => r.id),
    };
  }

  if (name === 'searchReviews') {
    const productName = typeof args.productName === 'string' ? args.productName : undefined;
    const aspectFilter = typeof args.aspect === 'string' ? args.aspect.toLowerCase() : undefined;
    const sentiment = typeof args.sentiment === 'string' ? args.sentiment.toLowerCase() : undefined;
    const ratingMin = typeof args.ratingMin === 'number' ? args.ratingMin : undefined;
    const ratingMax = typeof args.ratingMax === 'number' ? args.ratingMax : undefined;
    const mismatchOnly = Boolean(args.mismatchOnly);
    const query = typeof args.query === 'string' ? args.query.toLowerCase() : undefined;
    const limit = Math.min(20, Math.max(1, Number(args.limit || 10)));

    const matched = filterByProduct(allReviews, productName).filter((r) => {
      if (aspectFilter && !r.aspects.some((a) => a.aspect.toLowerCase().includes(aspectFilter)))
        return false;
      if (sentiment && r.overallSentiment.toLowerCase() !== sentiment) return false;
      if (ratingMin !== undefined && (r.rating === null || r.rating < ratingMin)) return false;
      if (ratingMax !== undefined && (r.rating === null || r.rating > ratingMax)) return false;
      if (mismatchOnly && !r.hasRatingMismatch) return false;
      if (query && !r.originalText.toLowerCase().includes(query)) return false;
      return true;
    });

    ctx.collectedStats.push({ label: 'Matching Reviews', value: String(matched.length) });
    for (const r of matched.slice(0, 5)) ctx.collectedQuotes.push(toQuote(r));

    return {
      totalMatched: matched.length,
      reviews: matched.slice(0, limit).map((r) => ({
        id: r.id,
        productName: r.productName,
        rating: r.rating,
        overallSentiment: r.overallSentiment,
        date: r.reviewDate,
        language: r.languageName,
        text: r.originalText.slice(0, 260),
        confidence: Number(r.overallConfidence.toFixed(2)),
      })),
    };
  }

  if (name === 'compareProducts') {
    const names = Array.isArray(args.productNames)
      ? args.productNames.filter((x): x is string => typeof x === 'string')
      : [];
    const summaries = computeProductSummaries(allReviews);
    const selected =
      names.length > 0
        ? summaries.filter((p) =>
            names.some((n) => p.name.toLowerCase().includes(n.toLowerCase()))
          )
        : summaries.slice(0, 4);

    if (selected.length > 0) {
      ctx.collectedChart = {
        type: 'bar',
        title: 'Product Net Sentiment Comparison',
        data: selected.map((p) => ({
          name: p.name,
          value: p.netSentimentScore,
        })),
      };
      ctx.collectedStats.push({ label: 'Products Compared', value: String(selected.length) });
    }
    return {
      products: selected.map((p) => ({
        name: p.name,
        reviewCount: p.reviewCount,
        avgRating: p.avgRating,
        netSentimentScore: p.netSentimentScore,
        dominantEmotion: p.dominantEmotion,
      })),
    };
  }

  return { error: `Unknown tool: ${name}` };
}

function dedupeQuotes(quotes: AskQuote[]): AskQuote[] {
  const seen = new Set<string>();
  const out: AskQuote[] = [];
  for (const q of quotes) {
    if (seen.has(q.reviewId)) continue;
    seen.add(q.reviewId);
    out.push(q);
  }
  return out.slice(0, 6);
}

function dedupeStats(stats: AskStat[]): AskStat[] {
  const map = new Map<string, string>();
  for (const s of stats) map.set(s.label, s.value);
  return Array.from(map.entries())
    .slice(0, 6)
    .map(([label, value]) => ({ label, value }));
}

function runDeterministicFallback(
  question: string,
  reviews: ReviewRecord[],
  ctx: ToolExecutionContext
): AskResponse {
  const q = question.toLowerCase();
  const matchedProduct = reviews.find((r) =>
    q.includes(r.productName.toLowerCase())
  )?.productName;

  if (reviews.length === 0) {
    return {
      question,
      engine: 'deterministic_sql_tools',
      insufficientData: true,
      directAnswer: 'There are no reviews in the database yet. Upload a dataset to ask questions about customer feedback.',
      stats: [],
      chart: null,
      quotes: [],
      sourceReviewIds: [],
      recommendedActions: [],
      toolsCalled: [],
    };
  }

  if (q.includes('5-star') && (q.includes('negative') || q.includes('complaint') || q.includes('mismatch'))) {
    const res = executeTool(
      'searchReviews',
      { ratingMin: 5, sentiment: 'negative', limit: 10 },
      reviews,
      ctx
    ) as { totalMatched: number };
    const quotes = dedupeQuotes(ctx.collectedQuotes);
    return {
      question,
      engine: 'deterministic_sql_tools',
      insufficientData: res.totalMatched === 0,
      directAnswer:
        res.totalMatched > 0
          ? `Found ${res.totalMatched} 5-star review(s) where the text sentiment is negative.`
          : 'No 5-star reviews with negative text sentiment were found in the current dataset.',
      stats: dedupeStats(ctx.collectedStats),
      chart: ctx.collectedChart,
      quotes,
      sourceReviewIds: quotes.map((x) => x.reviewId),
      recommendedActions: [],
      toolsCalled: ctx.toolsCalled,
    };
  }

  if (q.includes('compare')) {
    const res = executeTool('compareProducts', {}, reviews, ctx) as {
      products: Array<{ name: string; netSentimentScore: number; reviewCount: number }>;
    };
    const quotes = dedupeQuotes(ctx.collectedQuotes);
    return {
      question,
      engine: 'deterministic_sql_tools',
      insufficientData: res.products.length < 2,
      directAnswer:
        res.products.length >= 2
          ? `Compared ${res.products.length} products. Top net sentiment: ${res.products[0].name} (${res.products[0].netSentimentScore > 0 ? '+' : ''}${res.products[0].netSentimentScore}, n=${res.products[0].reviewCount}).`
          : 'At least 2 products are needed in the database for a comparison.',
      stats: dedupeStats(ctx.collectedStats),
      chart: ctx.collectedChart,
      quotes,
      sourceReviewIds: quotes.map((x) => x.reviewId),
      recommendedActions: [],
      toolsCalled: ctx.toolsCalled,
    };
  }

  if (q.includes('trend') || q.includes('over time')) {
    executeTool('getTrend', { productName: matchedProduct }, reviews, ctx);
    const quotes = dedupeQuotes(ctx.collectedQuotes);
    return {
      question,
      engine: 'deterministic_sql_tools',
      insufficientData: !ctx.collectedChart,
      directAnswer: ctx.collectedChart
        ? `Retrieved monthly net sentiment trend${matchedProduct ? ` for ${matchedProduct}` : ''} from real dated reviews.`
        : 'Insufficient dated reviews to compute a trend.',
      stats: dedupeStats(ctx.collectedStats),
      chart: ctx.collectedChart,
      quotes,
      sourceReviewIds: quotes.map((x) => x.reviewId),
      recommendedActions: [],
      toolsCalled: ctx.toolsCalled,
    };
  }

  const res = executeTool(
    'getTopComplaints',
    { productName: matchedProduct, limit: 6 },
    reviews,
    ctx
  ) as {
    totalReviews: number;
    complaints: Array<{ aspect: string; negativeCount: number; negativePct: number }>;
  };
  const quotes = dedupeQuotes(ctx.collectedQuotes);
  const top = res.complaints[0];
  return {
    question,
    engine: 'deterministic_sql_tools',
    insufficientData: res.totalReviews === 0 || !top,
    directAnswer: top
      ? `Across ${res.totalReviews} review(s)${matchedProduct ? ` for ${matchedProduct}` : ''}, the top complaint is ${top.aspect} (${top.negativeCount} negative mentions, ${top.negativePct}% negative share).`
      : `Analyzed ${res.totalReviews} review(s), with no significant negative aspect complaints detected.`,
    stats: dedupeStats(ctx.collectedStats),
    chart: ctx.collectedChart,
    quotes,
    sourceReviewIds: quotes.map((x) => x.reviewId),
    recommendedActions: ctx.collectedActions.slice(0, 3),
    toolsCalled: ctx.toolsCalled,
  };
}

export async function askInsightLens(
  question: string,
  reviews: ReviewRecord[]
): Promise<AskResponse> {
  const ctx: ToolExecutionContext = {
    collectedStats: [],
    collectedQuotes: [],
    collectedChart: null,
    collectedActions: [],
    toolsCalled: [],
  };

  if (reviews.length === 0) {
    return {
      question,
      engine: 'deterministic_sql_tools',
      insufficientData: true,
      directAnswer:
        'There are no reviews in the database yet. Upload a dataset first so I can query real customer feedback.',
      stats: [],
      chart: null,
      quotes: [],
      sourceReviewIds: [],
      recommendedActions: [],
      toolsCalled: [],
    };
  }

  const cacheFingerprint = crypto
    .createHash('sha256')
    .update(`${reviews.length}:${reviews[0]?.id ?? ''}:${reviews[reviews.length - 1]?.id ?? ''}:${question.trim().toLowerCase()}`)
    .digest('hex');
  const cached = askCache.get(cacheFingerprint);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.response;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const fb = runDeterministicFallback(question, reviews, ctx);
    return fb;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const productList = Array.from(new Set(reviews.map((r) => r.productName))).slice(0, 15);
  const systemInstruction = [
    'You are InsightLens, a strict, evidence-grounded customer feedback analyst.',
    'RULES:',
    '1. NEVER invent or guess numbers. Always call the provided database tools first.',
    '2. Answer using ONLY numbers and quotes returned by those tool calls.',
    '3. If the returned data is insufficient or empty, state that clearly.',
    '4. Never infer customer geographic location from language.',
    '5. Never call a review "fake"; say "flagged for investigation".',
    `Available products in active dataset: ${productList.join(', ') || 'None'}.`,
    'Keep the final direct answer concise (2-4 clear sentences).',
  ].join('\n');

  const contents: Content[] = [
    { role: 'user', parts: [{ text: question }] },
  ];

  let finalText = '';
  try {
    for (let round = 0; round < 3; round++) {
      const resp = await withGeminiRetry(
        () =>
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents,
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
            },
          }),
        { maxRetries: 3, timeoutMs: 12000, baseDelayMs: 350 }
      );

      const candidateContent = resp.candidates?.[0]?.content;
      const calls = resp.functionCalls;

      if (!calls || calls.length === 0) {
        finalText = (resp.text || '').trim();
        break;
      }

      if (candidateContent) {
        contents.push(candidateContent);
      }

      const responseParts = calls.map((fc) => {
        const toolResult = executeTool(
          fc.name || '',
          (fc.args as Record<string, unknown>) || {},
          reviews,
          ctx
        );
        return {
          functionResponse: {
            id: fc.id,
            name: fc.name || '',
            response: toolResult,
          },
        };
      });

      contents.push({ role: 'user', parts: responseParts });
    }
  } catch (err) {
    // Graceful friendly fallback — NEVER leak raw provider error / 503 JSON to the UI!
    const fallbackCtx: ToolExecutionContext = {
      collectedStats: [],
      collectedQuotes: [],
      collectedChart: null,
      collectedActions: [],
      toolsCalled: [],
    };
    const fb = runDeterministicFallback(question, reviews, fallbackCtx);
    const friendlyNote = friendlyGeminiFallbackMessage(err);
    const fallbackResponse: AskResponse = {
      ...fb,
      engine: 'deterministic_sql_fallback',
      directAnswer: `${friendlyNote} ${fb.directAnswer}`,
    };
    return fallbackResponse;
  }

  const quotes = dedupeQuotes(ctx.collectedQuotes);
  const finalResponse: AskResponse = {
    question,
    engine: `${GEMINI_MODEL} (function calling)`,
    insufficientData: ctx.toolsCalled.length === 0 && quotes.length === 0,
    directAnswer:
      finalText ||
      'Queried the database, but no summary text was returned. See the returned statistics and quotes below.',
    stats: dedupeStats(ctx.collectedStats),
    chart: ctx.collectedChart,
    quotes,
    sourceReviewIds: quotes.map((q) => q.reviewId),
    recommendedActions: ctx.collectedActions.slice(0, 3),
    toolsCalled: ctx.toolsCalled,
  };

  if (askCache.size >= ASK_CACHE_MAX) {
    const firstKey = askCache.keys().next().value;
    if (firstKey) askCache.delete(firstKey);
  }
  askCache.set(cacheFingerprint, {
    expiresAt: Date.now() + ASK_CACHE_TTL_MS,
    response: finalResponse,
  });

  return finalResponse;
}
