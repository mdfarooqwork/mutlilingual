import { GEMINI_MODEL } from './runtimeConfig.ts';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  computeAspectAggregates,
  computeRecommendations,
  computeSentimentSummary,
  computeTrends,
} from './analytics.ts';
import type { ActionItem, FilterParams, ReviewRecord } from './types.ts';

// ---------------------------------------------------------------------------
// Deterministic pseudo-RNG for reproducible Isolation Forest
// ---------------------------------------------------------------------------
function makeRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

// ---------------------------------------------------------------------------
// Lightweight Isolation Forest (multi-signal anomaly detection)
// ---------------------------------------------------------------------------
function pathLength(
  point: number[],
  data: number[][],
  depth: number,
  maxDepth: number,
  rng: () => number
): number {
  if (depth >= maxDepth || data.length <= 1) {
    if (data.length <= 1) return depth;
    const n = data.length;
    return depth + (2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n);
  }
  const dims = point.length;
  const dim = Math.floor(rng() * dims);
  let minV = Infinity;
  let maxV = -Infinity;
  for (const row of data) {
    if (row[dim] < minV) minV = row[dim];
    if (row[dim] > maxV) maxV = row[dim];
  }
  if (minV === maxV) return depth;
  const split = minV + rng() * (maxV - minV);
  const subset =
    point[dim] < split
      ? data.filter((r) => r[dim] < split)
      : data.filter((r) => r[dim] >= split);
  return pathLength(point, subset, depth + 1, maxDepth, rng);
}

function isolationForestScores(points: number[][], trees = 48): number[] {
  const n = points.length;
  if (n < 3) return points.map(() => 0);
  const cN = 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n;
  const maxDepth = Math.ceil(Math.log2(n));
  const rng = makeRng(202501);

  return points.map((pt) => {
    let totalPath = 0;
    for (let t = 0; t < trees; t++) {
      totalPath += pathLength(pt, points, 0, maxDepth, rng);
    }
    const avgPath = totalPath / trees;
    return Number(Math.pow(2, -avgPath / Math.max(0.001, cN)).toFixed(4));
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function mean(vals: number[]): number {
  if (vals.length === 0) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function stdDev(vals: number[]): number {
  if (vals.length < 2) return 0;
  const m = mean(vals);
  return Math.sqrt(vals.reduce((s, v) => s + (v - m) ** 2, 0) / vals.length);
}

function iqrUpperFence(vals: number[]): number {
  if (vals.length < 4) return Infinity;
  const sorted = [...vals].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  return q3 + 1.5 * (q3 - q1);
}

function getBucketKey(dateStr: string, mode: 'weekly' | 'monthly'): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return 'unknown';
  if (mode === 'monthly') return dateStr.slice(0, 7);
  const day = d.getUTCDay();
  const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
  return monday.toISOString().slice(0, 10);
}

function chooseGranularity(reviews: ReviewRecord[]): 'weekly' | 'monthly' {
  const dates = reviews
    .map((r) => r.reviewDate)
    .filter((d): d is string => Boolean(d))
    .sort();
  if (dates.length < 2) return 'monthly';
  const spanDays =
    (new Date(dates[dates.length - 1] + 'T00:00:00Z').getTime() -
      new Date(dates[0] + 'T00:00:00Z').getTime()) /
    (1000 * 60 * 60 * 24);
  return spanDays <= 95 ? 'weekly' : 'monthly';
}

// ---------------------------------------------------------------------------
// 2. Emerging Issues (volume-normalized rates + z-score + IQR + Isolation Forest)
// ---------------------------------------------------------------------------
export interface EmergingIssueAlert {
  id: string;
  aspect: string;
  severity: 'Critical' | 'High' | 'Watch';
  currentRatePct: number;
  baselineRatePct: number;
  pctChange: number | null;
  zScore: number;
  iqrTriggered: boolean;
  isolationScore: number;
  latestPeriod: string;
  mentionsInLatest: number;
  totalReviewsInLatest: number;
  series: Array<{ period: string; ratePct: number; negativeCount: number; totalReviews: number }>;
  sampleReviews: Array<{ id: string; productName: string; text: string; date: string | null; sentiment: string }>;
}

export interface EmotionShiftAlert {
  emotion: string;
  severity: 'High' | 'Watch';
  currentSharePct: number;
  baselineSharePct: number;
  zScore: number;
  latestPeriod: string;
}

export function computeEmergingIssues(reviews: ReviewRecord[]): {
  hasTimestamps: boolean;
  granularity: 'weekly' | 'monthly';
  periodsAnalyzed: number;
  alerts: EmergingIssueAlert[];
  emotionShifts: EmotionShiftAlert[];
  note: string | null;
} {
  const dated = reviews.filter((r) => r.hasRealTimestamp && r.reviewDate);
  if (dated.length < 3) {
    return {
      hasTimestamps: dated.length > 0,
      granularity: 'monthly',
      periodsAnalyzed: 0,
      alerts: [],
      emotionShifts: [],
      note: 'At least 3 dated reviews across multiple periods are required to detect normalized complaint spikes.',
    };
  }

  const granularity = chooseGranularity(dated);
  const byPeriod = new Map<string, ReviewRecord[]>();
  for (const r of dated) {
    const k = getBucketKey(r.reviewDate!, granularity);
    const list = byPeriod.get(k) ?? [];
    list.push(r);
    byPeriod.set(k, list);
  }
  const periods = Array.from(byPeriod.keys()).sort();
  if (periods.length < 2) {
    return {
      hasTimestamps: true,
      granularity,
      periodsAnalyzed: periods.length,
      alerts: [],
      emotionShifts: [],
      note: 'Only one time period exists in the filtered dataset; spike detection requires at least 2 periods.',
    };
  }

  const aspects = Array.from(new Set(dated.flatMap((r) => r.aspects.map((a) => a.aspect))));
  const rawSeriesByAspect = aspects.map((aspect) => {
    const series = periods.map((p) => {
      const list = byPeriod.get(p) ?? [];
      const negCount = list.filter((r) =>
        r.aspects.some((a) => a.aspect === aspect && a.sentiment === 'negative')
      ).length;
      const total = Math.max(1, list.length);
      return {
        period: p,
        ratePct: Number(((negCount / total) * 100).toFixed(2)),
        negativeCount: negCount,
        totalReviews: list.length,
      };
    });
    const rates = series.map((s) => s.ratePct);
    const latest = series[series.length - 1];
    const baselineRates = rates.slice(0, -1);
    const bMean = mean(baselineRates);
    const bStd = stdDev(baselineRates);
    const zScore = bStd > 0 ? (latest.ratePct - bMean) / bStd : latest.ratePct > bMean ? 1.5 : 0;
    const iqrFence = iqrUpperFence(baselineRates);
    const iqrTriggered = latest.ratePct > iqrFence && latest.negativeCount >= 1;
    const delta = latest.ratePct - bMean;
    return { aspect, series, latest, bMean, zScore, iqrTriggered, delta };
  });

  // Multi-signal Isolation Forest across [latestRate, deltaRate, negCount]
  const featureMatrix = rawSeriesByAspect.map((x) => [
    x.latest.ratePct,
    x.delta,
    x.latest.negativeCount,
  ]);
  const isoScores = isolationForestScores(featureMatrix);

  const alerts: EmergingIssueAlert[] = [];
  rawSeriesByAspect.forEach((x, idx) => {
    const iso = isoScores[idx] ?? 0;
    const isSpiking =
      x.latest.negativeCount > 0 &&
      (x.zScore >= 1.2 || x.iqrTriggered || iso >= 0.58 || x.delta >= 12);
    if (!isSpiking) return;

    const severity: EmergingIssueAlert['severity'] =
      x.zScore >= 2.2 || iso >= 0.68 || x.delta >= 30
        ? 'Critical'
        : x.zScore >= 1.5 || x.iqrTriggered || x.delta >= 18
        ? 'High'
        : 'Watch';

    const pctChange =
      x.bMean > 0 ? Number((((x.latest.ratePct - x.bMean) / x.bMean) * 100).toFixed(1)) : null;

    const samples = dated
      .filter((r) => r.aspects.some((a) => a.aspect === x.aspect && a.sentiment === 'negative'))
      .sort((a, b) => (b.reviewDate || '').localeCompare(a.reviewDate || ''))
      .slice(0, 4)
      .map((r) => ({
        id: r.id,
        productName: r.productName,
        text: r.originalText,
        date: r.reviewDate,
        sentiment: r.overallSentiment,
      }));

    alerts.push({
      id: `em-${x.aspect.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      aspect: x.aspect,
      severity,
      currentRatePct: x.latest.ratePct,
      baselineRatePct: Number(x.bMean.toFixed(2)),
      pctChange,
      zScore: Number(x.zScore.toFixed(2)),
      iqrTriggered: x.iqrTriggered,
      isolationScore: iso,
      latestPeriod: x.latest.period,
      mentionsInLatest: x.latest.negativeCount,
      totalReviewsInLatest: x.latest.totalReviews,
      series: x.series,
      sampleReviews: samples,
    });
  });

  alerts.sort((a, b) => b.zScore + b.isolationScore * 2 - (a.zScore + a.isolationScore * 2));

  // Unusual emotion shifts
  const emotions = ['Anger', 'Frustration', 'Disappointment', 'Fear', 'Sadness'];
  const emotionShifts: EmotionShiftAlert[] = [];
  for (const emo of emotions) {
    const shares = periods.map((p) => {
      const list = byPeriod.get(p) ?? [];
      const cnt = list.filter((r) => r.primaryEmotion === emo).length;
      return (cnt / Math.max(1, list.length)) * 100;
    });
    const latestShare = shares[shares.length - 1];
    const baseShares = shares.slice(0, -1);
    const bMean = mean(baseShares);
    const bStd = stdDev(baseShares);
    const z = bStd > 0 ? (latestShare - bMean) / bStd : latestShare > bMean ? 1.5 : 0;
    if (latestShare > 0 && (z >= 1.2 || latestShare - bMean >= 12)) {
      emotionShifts.push({
        emotion: emo,
        severity: z >= 2.0 ? 'High' : 'Watch',
        currentSharePct: Number(latestShare.toFixed(1)),
        baselineSharePct: Number(bMean.toFixed(1)),
        zScore: Number(z.toFixed(2)),
        latestPeriod: periods[periods.length - 1],
      });
    }
  }

  return {
    hasTimestamps: true,
    granularity,
    periodsAnalyzed: periods.length,
    alerts: alerts.slice(0, 12),
    emotionShifts,
    note: null,
  };
}

// ---------------------------------------------------------------------------
// 3. Aspect Relationships (co-occurrence matrix, association rules, graph)
// ---------------------------------------------------------------------------
export function computeAspectRelationships(reviews: ReviewRecord[]) {
  const n = Math.max(1, reviews.length);
  const aspectCounts = new Map<string, number>();
  const aspectNegCounts = new Map<string, number>();
  const aspectPosCounts = new Map<string, number>();
  const pairCounts = new Map<string, number>();

  for (const r of reviews) {
    const uniqueAspects = Array.from(new Set(r.aspects.map((a) => a.aspect))).sort();
    for (const a of uniqueAspects) {
      aspectCounts.set(a, (aspectCounts.get(a) ?? 0) + 1);
      if (r.aspects.some((m) => m.aspect === a && m.sentiment === 'negative')) {
        aspectNegCounts.set(a, (aspectNegCounts.get(a) ?? 0) + 1);
      }
      if (r.aspects.some((m) => m.aspect === a && m.sentiment === 'positive')) {
        aspectPosCounts.set(a, (aspectPosCounts.get(a) ?? 0) + 1);
      }
    }
    for (let i = 0; i < uniqueAspects.length; i++) {
      for (let j = i + 1; j < uniqueAspects.length; j++) {
        const key = `${uniqueAspects[i]}||${uniqueAspects[j]}`;
        pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
      }
    }
  }

  const topAspects = Array.from(aspectCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name]) => name);

  const matrix = topAspects.map((rowAspect) => ({
    aspect: rowAspect,
    values: topAspects.map((colAspect) => {
      if (rowAspect === colAspect) return aspectCounts.get(rowAspect) ?? 0;
      const [a, b] = [rowAspect, colAspect].sort();
      return pairCounts.get(`${a}||${b}`) ?? 0;
    }),
  }));

  const rules: Array<{
    from: string;
    to: string;
    coCount: number;
    support: number;
    confidence: number;
    lift: number;
  }> = [];

  for (const [key, count] of pairCounts.entries()) {
    if (count < 1) continue;
    const [a, b] = key.split('||');
    const cA = aspectCounts.get(a) ?? 1;
    const cB = aspectCounts.get(b) ?? 1;
    const support = count / n;
    const confAB = count / cA;
    const lift = confAB / (cB / n);
    rules.push({
      from: a,
      to: b,
      coCount: count,
      support: Number(support.toFixed(3)),
      confidence: Number(confAB.toFixed(3)),
      lift: Number(lift.toFixed(2)),
    });
    const confBA = count / cB;
    rules.push({
      from: b,
      to: a,
      coCount: count,
      support: Number(support.toFixed(3)),
      confidence: Number(confBA.toFixed(3)),
      lift: Number((confBA / (cA / n)).toFixed(2)),
    });
  }
  rules.sort((a, b) => b.coCount - a.coCount || b.lift - a.lift);

  const nodes = topAspects.map((name) => {
    const total = aspectCounts.get(name) ?? 0;
    const pos = aspectPosCounts.get(name) ?? 0;
    const neg = aspectNegCounts.get(name) ?? 0;
    return {
      id: name,
      mentions: total,
      netScore: total > 0 ? Math.round(((pos - neg) / total) * 100) : 0,
    };
  });

  const edges = Array.from(pairCounts.entries())
    .map(([key, count]) => {
      const [source, target] = key.split('||');
      if (!topAspects.includes(source) || !topAspects.includes(target)) return null;
      const cA = aspectCounts.get(source) ?? 1;
      const cB = aspectCounts.get(target) ?? 1;
      const lift = (count / n) / ((cA / n) * (cB / n));
      return { source, target, weight: count, lift: Number(lift.toFixed(2)) };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 24);

  return {
    disclaimer: 'Correlation does not mean causation. Co-occurrence reflects aspects mentioned together in the same review.',
    aspects: topAspects,
    matrix,
    rules: rules.slice(0, 20),
    nodes,
    edges,
  };
}

// ---------------------------------------------------------------------------
// 4. Root Cause Investigation (TF-IDF cosine k-means clustering)
// ---------------------------------------------------------------------------
const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'are', 'was', 'were', 'have', 'has', 'had',
  'not', 'but', 'very', 'just', 'too', 'also', 'after', 'even', 'get', 'got', 'from', 'they',
  'their', 'them', 'there', 'here', 'what', 'when', 'while', 'phone', 'product', 'really',
  'only', 'all', 'one', 'two', 'more', 'much', 'like', 'some', 'very', 'bad', 'good', 'poor',
]);

function tokenizeForCluster(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}']{3,}/gu) ?? []).filter(
    (t) => !STOPWORDS.has(t)
  );
}

function cosineSim(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of a.entries()) {
    normA += v * v;
    const bv = b.get(k);
    if (bv !== undefined) dot += v * bv;
  }
  for (const v of b.values()) normB += v * v;
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function computeRootCauses(reviews: ReviewRecord[], targetAspect?: string) {
  const aspectList = Array.from(
    new Set(reviews.flatMap((r) => r.aspects.filter((a) => a.sentiment === 'negative').map((a) => a.aspect)))
  ).sort();

  const chosen =
    targetAspect && targetAspect !== 'all'
      ? targetAspect
      : aspectList[0] ?? null;

  if (!chosen) {
    return { aspect: null, availableAspects: [], totalNegative: 0, clusters: [] };
  }

  const negReviews = reviews.filter((r) =>
    r.aspects.some((a) => a.aspect.toLowerCase() === chosen.toLowerCase() && a.sentiment === 'negative')
  );

  if (negReviews.length === 0) {
    return { aspect: chosen, availableAspects: aspectList, totalNegative: 0, clusters: [] };
  }

  // Build TF-IDF vectors for negative clauses
  const docs = negReviews.map((r) => {
    const clause =
      r.aspects.find((a) => a.aspect.toLowerCase() === chosen.toLowerCase() && a.sentiment === 'negative')
        ?.clauseText || r.originalText;
    return { review: r, text: clause, tokens: tokenizeForCluster(clause) };
  });

  const df = new Map<string, number>();
  for (const d of docs) {
    for (const tok of new Set(d.tokens)) df.set(tok, (df.get(tok) ?? 0) + 1);
  }
  const idf = new Map<string, number>();
  for (const [tok, cnt] of df.entries()) {
    idf.set(tok, Math.log((1 + docs.length) / (1 + cnt)) + 1);
  }

  const vectors = docs.map((d) => {
    const tf = new Map<string, number>();
    for (const t of d.tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    const vec = new Map<string, number>();
    for (const [t, c] of tf.entries()) vec.set(t, (1 + Math.log(c)) * (idf.get(t) ?? 1));
    return vec;
  });

  const k = Math.min(4, Math.max(1, Math.floor(Math.sqrt(docs.length))));
  let centroids = Array.from({ length: k }, (_, i) => vectors[Math.floor((i * docs.length) / k)]);
  let assignments = new Array<number>(docs.length).fill(0);

  for (let iter = 0; iter < 8; iter++) {
    assignments = vectors.map((vec) => {
      let best = 0;
      let bestSim = -1;
      for (let c = 0; c < k; c++) {
        const sim = cosineSim(vec, centroids[c]);
        if (sim > bestSim) {
          bestSim = sim;
          best = c;
        }
      }
      return best;
    });
    const nextCentroids: Array<Map<string, number>> = Array.from({ length: k }, () => new Map());
    const counts = new Array<number>(k).fill(0);
    for (let i = 0; i < docs.length; i++) {
      const c = assignments[i];
      counts[c] += 1;
      for (const [t, v] of vectors[i].entries()) {
        nextCentroids[c].set(t, (nextCentroids[c].get(t) ?? 0) + v);
      }
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) continue;
      for (const [t, v] of nextCentroids[c].entries()) nextCentroids[c].set(t, v / counts[c]);
    }
    centroids = nextCentroids;
  }

  const clusterGroups = Array.from({ length: k }, (_, c) => ({
    centroid: centroids[c],
    items: docs.filter((_, i) => assignments[i] === c),
  })).filter((g) => g.items.length > 0);

  const clusters = clusterGroups
    .map((g, idx) => {
      const topTerms = Array.from(g.centroid.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([t]) => t);
      const label =
        topTerms.length >= 2
          ? `${topTerms[0].charAt(0).toUpperCase() + topTerms[0].slice(1)} & ${topTerms[1]} issues`
          : topTerms.length === 1
          ? `${topTerms[0].charAt(0).toUpperCase() + topTerms[0].slice(1)} complaints`
          : `${chosen} sub-issue ${idx + 1}`;
      return {
        id: `rc-${idx + 1}`,
        label,
        count: g.items.length,
        sharePct: Number(((g.items.length / docs.length) * 100).toFixed(1)),
        topTerms,
        quotes: g.items.slice(0, 3).map((d) => ({
          reviewId: d.review.id,
          productName: d.review.productName,
          text: d.review.originalText,
          date: d.review.reviewDate,
          confidence: d.review.overallConfidence,
        })),
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    aspect: chosen,
    availableAspects: aspectList,
    totalNegative: negReviews.length,
    clusters,
  };
}

// ---------------------------------------------------------------------------
// 1 & 5. Executive Intelligence Dashboard + 5 Management Questions + Briefing
// ---------------------------------------------------------------------------
export async function computeExecutiveIntelligence(
  reviews: ReviewRecord[],
  actions: ActionItem[],
  minMentions = 2
) {
  const sent = computeSentimentSummary(reviews);
  const aspects = computeAspectAggregates(reviews);
  const emerging = computeEmergingIssues(reviews);
  const trends = computeTrends(reviews, 'monthly');
  const recs = computeRecommendations(reviews, minMentions);

  // Equal-length previous period comparison (only when real dates exist)
  const dated = reviews
    .filter((r) => r.hasRealTimestamp && r.reviewDate)
    .sort((a, b) => a.reviewDate!.localeCompare(b.reviewDate!));

  let hasPreviousPeriod = false;
  let periodDeltas: {
    totalReviewsDelta: number | null;
    positivePctPp: number | null;
    negativePctPp: number | null;
    neutralPctPp: number | null;
  } = {
    totalReviewsDelta: null,
    positivePctPp: null,
    negativePctPp: null,
    neutralPctPp: null,
  };

  if (dated.length >= 4) {
    const mid = Math.floor(dated.length / 2);
    const prev = dated.slice(0, mid);
    const curr = dated.slice(mid);
    const pSent = computeSentimentSummary(prev);
    const cSent = computeSentimentSummary(curr);
    hasPreviousPeriod = true;
    periodDeltas = {
      totalReviewsDelta: curr.length - prev.length,
      positivePctPp: Number((cSent.percentages.positive - pSent.percentages.positive).toFixed(1)),
      negativePctPp: Number((cSent.percentages.negative - pSent.percentages.negative).toFixed(1)),
      neutralPctPp: Number((cSent.percentages.neutral - pSent.percentages.neutral).toFixed(1)),
    };
  }

  const criticalIssues = aspects.filter((a) => a.mentions >= 2 && a.negativePct >= 40).length;
  const improvingAspects = trends.aspectTrajectories.filter((a) => a.direction === 'improving').length;
  const decliningAspects = trends.aspectTrajectories.filter((a) => a.direction === 'worsening').length;

  // Simple linear forecast with 95% confidence band for next 2 periods
  const forecast: Array<{
    period: string;
    actual: number | null;
    predicted: number | null;
    lower: number | null;
    upper: number | null;
  }> = [];

  if (trends.series.length >= 2) {
    const y = trends.series.map((s) => s.netSentimentScore);
    const n = y.length;
    const xMean = (n - 1) / 2;
    const yMean = mean(y);
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (i - xMean) * (y[i] - yMean);
      den += (i - xMean) ** 2;
    }
    const slope = den > 0 ? num / den : 0;
    const intercept = yMean - slope * xMean;
    const residuals = y.map((val, i) => val - (intercept + slope * i));
    const se = n > 2 ? Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / (n - 2)) : Math.max(5, stdDev(y));

    for (const s of trends.series) {
      forecast.push({
        period: s.period,
        actual: s.netSentimentScore,
        predicted: null,
        lower: null,
        upper: null,
      });
    }
    for (let h = 1; h <= 2; h++) {
      const pred = Math.max(-100, Math.min(100, intercept + slope * (n - 1 + h)));
      const band = Math.min(40, Math.max(6, 1.96 * se * Math.sqrt(1 + h / n)));
      forecast.push({
        period: `Forecast +${h}`,
        actual: null,
        predicted: Number(pred.toFixed(1)),
        lower: Number(Math.max(-100, pred - band).toFixed(1)),
        upper: Number(Math.min(100, pred + band).toFixed(1)),
      });
    }
  }

  // Grounded Executive Briefing sentences with clickable evidence filters
  const topNegAspect = aspects.slice().sort((a, b) => b.negative - a.negative)[0];
  const topPosAspect = aspects.slice().sort((a, b) => b.positive - a.positive)[0];
  const briefingSentences: Array<{ text: string; filter: Partial<FilterParams>; label: string }> = [
    {
      text: `Across ${reviews.length.toLocaleString()} analyzed reviews, text sentiment is ${sent.percentages.positive}% positive, ${sent.percentages.neutral}% neutral, ${sent.percentages.mixed}% mixed, and ${sent.percentages.negative}% negative.`,
      filter: { sentiment: 'all' },
      label: 'View all reviews',
    },
  ];
  if (topNegAspect && topNegAspect.negative > 0) {
    briefingSentences.push({
      text: `${topNegAspect.aspect} drives the largest complaint volume with ${topNegAspect.negative} negative mentions (${topNegAspect.negativePct}% negative share).`,
      filter: { aspect: topNegAspect.aspect, sentiment: 'negative' },
      label: `Open negative ${topNegAspect.aspect} reviews`,
    });
  }
  if (topPosAspect && topPosAspect.positive > 0) {
    briefingSentences.push({
      text: `${topPosAspect.aspect} is the strongest aspect with ${topPosAspect.positive} positive mentions (${topPosAspect.positivePct}% positive share).`,
      filter: { aspect: topPosAspect.aspect, sentiment: 'positive' },
      label: `Open positive ${topPosAspect.aspect} reviews`,
    });
  }
  if (emerging.alerts.length > 0) {
    const a = emerging.alerts[0];
    briefingSentences.push({
      text: `An emerging complaint spike was flagged on ${a.aspect} (${a.severity} severity, ${a.currentRatePct}% complaint rate vs ${a.baselineRatePct}% baseline).`,
      filter: { aspect: a.aspect, sentiment: 'negative' },
      label: `Inspect ${a.aspect} spike`,
    });
  }

  // Optional Gemini phrasing strictly grounded to supplied statistics
  let briefingEngine: 'gemini' | 'deterministic' = 'deterministic';
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY' && reviews.length > 0) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const statsPayload = {
        totalReviews: reviews.length,
        positivePct: sent.percentages.positive,
        neutralPct: sent.percentages.neutral,
        negativePct: sent.percentages.negative,
        mixedPct: sent.percentages.mixed,
        criticalIssues,
        emergingAlerts: emerging.alerts.length,
        topNegativeAspect: topNegAspect
          ? { aspect: topNegAspect.aspect, negativeCount: topNegAspect.negative, negativePct: topNegAspect.negativePct }
          : null,
        topPositiveAspect: topPosAspect
          ? { aspect: topPosAspect.aspect, positiveCount: topPosAspect.positive, positivePct: topPosAspect.positivePct }
          : null,
      };
      const resp = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Rewrite these exact statistics into 2-3 crisp executive briefing sentences. Do NOT invent, round differently, or add any number not present in this JSON:\n${JSON.stringify(statsPayload)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      });
      const lines = JSON.parse((resp.text ?? '[]').trim()) as string[];
      if (Array.isArray(lines) && lines.length >= 2) {
        for (let i = 0; i < Math.min(lines.length, briefingSentences.length); i++) {
          briefingSentences[i].text = lines[i];
        }
        briefingEngine = 'gemini';
      }
    } catch {
      // Keep deterministic grounded briefing on error
    }
  }

  const resolvedActions = actions.filter((a) => a.status === 'resolved').length;
  const openActions = actions.filter((a) => a.status === 'open' || a.status === 'in_progress').length;

  return {
    kpis: {
      totalReviews: reviews.length,
      positivePct: sent.percentages.positive,
      neutralPct: sent.percentages.neutral,
      negativePct: sent.percentages.negative,
      criticalIssues,
      emergingComplaints: emerging.alerts.length,
      improvingAspects,
      decliningAspects,
      hasPreviousPeriod,
      deltas: periodDeltas,
    },
    briefing: {
      engine: briefingEngine,
      sentences: briefingSentences,
    },
    managementQuestions: {
      whatHappened:
        reviews.length > 0
          ? `${reviews.length} reviews analyzed (${sent.percentages.positive}% positive, ${sent.percentages.negative}% negative, ${sent.percentages.mixed}% mixed).${topNegAspect ? ` Top complaint driver: ${topNegAspect.aspect} (${topNegAspect.negativePct}% negative).` : ''}`
          : 'Upload a dataset to answer what happened.',
      whyItHappened:
        emerging.alerts.length > 0
          ? `${emerging.alerts[0].aspect} shows an anomalous complaint rate (${emerging.alerts[0].currentRatePct}% vs ${emerging.alerts[0].baselineRatePct}% baseline). Correlation does not mean causation — review linked negative quotes for root causes.`
          : 'No statistically significant complaint spike detected yet. Inspect Aspect Relationships for co-occurring issues (correlation does not mean causation).',
      whatNext:
        forecast.some((f) => f.predicted !== null)
          ? `Simple linear trend projects next-period net sentiment at ${forecast[forecast.length - 1].predicted} (95% band: ${forecast[forecast.length - 1].lower} to ${forecast[forecast.length - 1].upper}).`
          : 'Need at least 2 dated periods to project a forecast with a confidence band.',
      whatToDo:
        recs.length > 0
          ? `Prioritize ${recs[0].aspect} (priority score ${recs[0].priorityScore}/100): ${recs[0].possibleAction}`
          : 'No high-priority issues exceed the current mention threshold.',
      didItWork:
        actions.length > 0
          ? `${resolvedActions} resolved and ${openActions} active action(s) tracked in the database. Compare period-over-period sentiment after resolution dates to measure impact.`
          : 'No actions tracked yet. Save actions from Recommendations to measure impact over time.',
    },
    forecast,
  };
}
