import { computeAspectAggregates, computeEmotionSummary, computeProductSummaries, computeSentimentSummary } from './analytics.ts';
import { computeEmergingIssues } from './intelligence.ts';
import type { EmotionLabel, ReviewRecord } from './types.ts';

function round1(n: number): number {
  return Number(n.toFixed(1));
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

// ===========================================================================
// 1. PRODUCT COMPARISON (2-5 Products)
// ===========================================================================
export interface ComparisonInsightEvidence {
  reviewId: string;
  productName: string;
  excerpt: string;
  date: string | null;
  sentiment: string;
  confidence: number;
}

export interface ComparisonInsight {
  id: string;
  type: 'best_aspect' | 'biggest_gap' | 'strength' | 'weakness' | 'fastest_improving' | 'most_consistent';
  title: string;
  detail: string;
  productName: string | null;
  aspect: string | null;
  reviewCount: number;
  evidence: ComparisonInsightEvidence[];
}

export function computeProductComparison(
  allReviews: ReviewRecord[],
  requestedIds: string[],
  minMentions = 3
) {
  const summaries = computeProductSummaries(allReviews);
  const availableProducts = summaries.map((s) => ({
    id: s.id,
    name: s.name,
    reviewCount: s.reviewCount,
  }));

  const selectedIds =
    requestedIds.length > 0
      ? requestedIds.slice(0, 5)
      : summaries.slice(0, Math.min(3, summaries.length)).map((p) => p.id);

  const productReviewsMap = new Map<string, ReviewRecord[]>();
  const comparison = selectedIds
    .map((pid) => {
      const list = allReviews.filter((r) => r.productId === pid || r.productName === pid);
      if (list.length === 0) return null;
      const productId = list[0].productId;
      productReviewsMap.set(productId, list);

      const sent = computeSentimentSummary(list);
      const aspects = computeAspectAggregates(list);
      const emo = computeEmotionSummary(list);
      const avgConfidence =
        list.length > 0
          ? round2(list.reduce((s, r) => s + r.overallConfidence, 0) / list.length)
          : 0;

      const aspectRecord: Record<
        string,
        {
          netScore: number;
          mentions: number;
          positivePct: number;
          neutralPct: number;
          negativePct: number;
          lowSample: boolean;
        }
      > = {};
      for (const a of aspects) {
        aspectRecord[a.aspect] = {
          netScore: a.netScore,
          mentions: a.mentions,
          positivePct: a.positivePct,
          neutralPct: a.neutralPct,
          negativePct: a.negativePct,
          lowSample: a.mentions < minMentions,
        };
      }

      return {
        productId,
        name: list[0].productName,
        reviewCount: list.length,
        avgRating: sent.avgRating,
        positivePct: sent.percentages.positive,
        neutralPct: sent.percentages.neutral,
        negativePct: sent.percentages.negative,
        mixedPct: sent.percentages.mixed,
        netSentimentScore: round1(sent.percentages.positive - sent.percentages.negative),
        avgConfidence,
        dominantEmotion: emo.distribution[0]?.emotion ?? 'Unknown',
        aspects: aspectRecord,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const allAspectCounts = new Map<string, number>();
  for (const c of comparison) {
    for (const [asp, val] of Object.entries(c.aspects)) {
      allAspectCounts.set(asp, (allAspectCounts.get(asp) ?? 0) + val.mentions);
    }
  }
  const sharedAspects = Array.from(allAspectCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([asp]) => asp);

  // Radar chart data (0-100 scale so all values are positive on radial axis)
  const radarAspects = sharedAspects.slice(0, 7);
  const radarData = radarAspects.map((aspect) => {
    const row: Record<string, string | number> = { aspect };
    for (const c of comparison) {
      const a = c.aspects[aspect];
      row[c.productId] = a ? round1((a.netScore + 100) / 2) : 0;
    }
    return row;
  });

  const pickEvidence = (
    productId: string,
    aspect: string | null,
    targetSentiment?: 'positive' | 'negative'
  ): ComparisonInsightEvidence[] => {
    const list = productReviewsMap.get(productId) ?? [];
    const matched = list.filter((r) => {
      if (!aspect) {
        return targetSentiment ? r.overallSentiment === targetSentiment : true;
      }
      return r.aspects.some(
        (a) => a.aspect === aspect && (!targetSentiment || a.sentiment === targetSentiment)
      );
    });
    return matched.slice(0, 3).map((r) => {
      const aspHit = aspect ? r.aspects.find((a) => a.aspect === aspect) : null;
      return {
        reviewId: r.id,
        productName: r.productName,
        excerpt: (aspHit?.clauseText || r.originalText).slice(0, 180),
        date: r.reviewDate,
        sentiment: aspHit?.sentiment || r.overallSentiment,
        confidence: round2(aspHit?.confidence ?? r.overallConfidence),
      };
    });
  };

  const insights: ComparisonInsight[] = [];

  // Best per aspect (require >= minMentions)
  for (const aspect of sharedAspects.slice(0, 8)) {
    const eligible = comparison
      .filter((c) => c.aspects[aspect] && c.aspects[aspect].mentions >= minMentions)
      .sort((a, b) => b.aspects[aspect].netScore - a.aspects[aspect].netScore);
    if (eligible.length >= 2) {
      const best = eligible[0];
      const val = best.aspects[aspect];
      insights.push({
        id: `best-${aspect}`,
        type: 'best_aspect',
        title: `Best for ${aspect}`,
        detail: `${best.name} leads with net score ${val.netScore > 0 ? '+' : ''}${val.netScore} across ${val.mentions} mentions (${val.positivePct}% positive).`,
        productName: best.name,
        aspect,
        reviewCount: val.mentions,
        evidence: pickEvidence(best.productId, aspect, 'positive'),
      });
    }
  }

  // Biggest gap across selected products
  let biggestGap: { aspect: string; spread: number; high: (typeof comparison)[0]; low: (typeof comparison)[0] } | null = null;
  for (const aspect of sharedAspects) {
    const eligible = comparison
      .filter((c) => c.aspects[aspect] && c.aspects[aspect].mentions >= minMentions)
      .sort((a, b) => b.aspects[aspect].netScore - a.aspects[aspect].netScore);
    if (eligible.length >= 2) {
      const high = eligible[0];
      const low = eligible[eligible.length - 1];
      const spread = round1(high.aspects[aspect].netScore - low.aspects[aspect].netScore);
      if (!biggestGap || spread > biggestGap.spread) {
        biggestGap = { aspect, spread, high, low };
      }
    }
  }
  if (biggestGap && biggestGap.spread > 0) {
    const hVal = biggestGap.high.aspects[biggestGap.aspect];
    const lVal = biggestGap.low.aspects[biggestGap.aspect];
    insights.push({
      id: `gap-${biggestGap.aspect}`,
      type: 'biggest_gap',
      title: `Biggest gap: ${biggestGap.aspect}`,
      detail: `${biggestGap.spread}-point spread between ${biggestGap.high.name} (${hVal.netScore > 0 ? '+' : ''}${hVal.netScore}, n=${hVal.mentions}) and ${biggestGap.low.name} (${lVal.netScore > 0 ? '+' : ''}${lVal.netScore}, n=${lVal.mentions}).`,
      productName: biggestGap.low.name,
      aspect: biggestGap.aspect,
      reviewCount: hVal.mentions + lVal.mentions,
      evidence: [
        ...pickEvidence(biggestGap.high.productId, biggestGap.aspect, 'positive').slice(0, 1),
        ...pickEvidence(biggestGap.low.productId, biggestGap.aspect, 'negative').slice(0, 2),
      ],
    });
  }

  // Strengths & weaknesses per product
  for (const c of comparison) {
    const eligible = Object.entries(c.aspects).filter(([, v]) => v.mentions >= minMentions);
    if (eligible.length === 0) continue;
    eligible.sort((a, b) => b[1].netScore - a[1].netScore);
    const [topAspect, topVal] = eligible[0];
    if (topVal.netScore > 0) {
      insights.push({
        id: `str-${c.productId}`,
        type: 'strength',
        title: `${c.name} strength: ${topAspect}`,
        detail: `Highest aspect net score at +${topVal.netScore} (${topVal.positivePct}% positive, n=${topVal.mentions}).`,
        productName: c.name,
        aspect: topAspect,
        reviewCount: topVal.mentions,
        evidence: pickEvidence(c.productId, topAspect, 'positive'),
      });
    }
    const [weakAspect, weakVal] = eligible[eligible.length - 1];
    if (weakAspect !== topAspect && weakVal.netScore < 20) {
      insights.push({
        id: `wk-${c.productId}`,
        type: 'weakness',
        title: `${c.name} weakness: ${weakAspect}`,
        detail: `Lowest aspect net score at ${weakVal.netScore > 0 ? '+' : ''}${weakVal.netScore} (${weakVal.negativePct}% negative, n=${weakVal.mentions}).`,
        productName: c.name,
        aspect: weakAspect,
        reviewCount: weakVal.mentions,
        evidence: pickEvidence(c.productId, weakAspect, 'negative'),
      });
    }
  }

  // Fastest improving (compare first half vs second half of dated reviews)
  let fastest: { product: (typeof comparison)[0]; delta: number; datedCount: number } | null = null;
  for (const c of comparison) {
    const dated = (productReviewsMap.get(c.productId) ?? [])
      .filter((r) => Boolean(r.reviewDate))
      .sort((a, b) => (a.reviewDate || '').localeCompare(b.reviewDate || ''));
    if (dated.length < 4) continue;
    const mid = Math.floor(dated.length / 2);
    const first = dated.slice(0, mid);
    const second = dated.slice(mid);
    const net = (arr: ReviewRecord[]) => {
      const pos = arr.filter((r) => r.overallSentiment === 'positive').length;
      const neg = arr.filter((r) => r.overallSentiment === 'negative').length;
      return ((pos - neg) / Math.max(1, arr.length)) * 100;
    };
    const delta = round1(net(second) - net(first));
    if (!fastest || delta > fastest.delta) {
      fastest = { product: c, delta, datedCount: dated.length };
    }
  }
  if (fastest && fastest.delta > 0) {
    insights.push({
      id: `imp-${fastest.product.productId}`,
      type: 'fastest_improving',
      title: `Fastest improving: ${fastest.product.name}`,
      detail: `Net sentiment shifted by +${fastest.delta} pts from the earlier half to the later half of ${fastest.datedCount} dated reviews.`,
      productName: fastest.product.name,
      aspect: null,
      reviewCount: fastest.datedCount,
      evidence: pickEvidence(fastest.product.productId, null, 'positive'),
    });
  }

  // Most consistent (lowest std dev across aspect net scores)
  let mostConsistent: { product: (typeof comparison)[0]; stdDev: number; count: number } | null = null;
  for (const c of comparison) {
    const vals = Object.values(c.aspects)
      .filter((v) => v.mentions >= minMentions)
      .map((v) => v.netScore);
    if (vals.length < 2) continue;
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    const variance = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length;
    const stdDev = round1(Math.sqrt(variance));
    if (!mostConsistent || stdDev < mostConsistent.stdDev) {
      mostConsistent = { product: c, stdDev, count: vals.length };
    }
  }
  if (mostConsistent) {
    insights.push({
      id: `cons-${mostConsistent.product.productId}`,
      type: 'most_consistent',
      title: `Most consistent: ${mostConsistent.product.name}`,
      detail: `Lowest score spread (σ=${mostConsistent.stdDev}) across ${mostConsistent.count} well-sampled aspects.`,
      productName: mostConsistent.product.name,
      aspect: null,
      reviewCount: mostConsistent.product.reviewCount,
      evidence: pickEvidence(mostConsistent.product.productId, null),
    });
  }

  return {
    minMentionsThreshold: minMentions,
    availableProducts,
    comparison,
    sharedAspects,
    radarData,
    insights,
  };
}

// ===========================================================================
// 2. MULTILINGUAL INTELLIGENCE CENTRE
// ===========================================================================
export function computeMultilingualIntelligence(reviews: ReviewRecord[]) {
  const byLang = new Map<string, { code: string; name: string; items: ReviewRecord[] }>();
  for (const r of reviews) {
    const key = r.languageCode || 'unknown';
    const existing = byLang.get(key);
    if (existing) {
      existing.items.push(r);
    } else {
      byLang.set(key, { code: key, name: r.languageName || key, items: [r] });
    }
  }

  const languageTable = Array.from(byLang.values())
    .map(({ code, name, items }) => {
      const sent = computeSentimentSummary(items);
      const emo = computeEmotionSummary(items);
      const negAspects = new Map<string, number>();
      const totalAspects = new Map<string, number>();
      for (const r of items) {
        for (const a of r.aspects) {
          totalAspects.set(a.aspect, (totalAspects.get(a.aspect) ?? 0) + 1);
          if (a.sentiment === 'negative') {
            negAspects.set(a.aspect, (negAspects.get(a.aspect) ?? 0) + 1);
          }
        }
      }
      const topNegEntry = Array.from(negAspects.entries()).sort((a, b) => b[1] - a[1])[0];
      const topComplaint = topNegEntry
        ? {
            aspect: topNegEntry[0],
            negativeCount: topNegEntry[1],
            negativePct: round1(
              (topNegEntry[1] / Math.max(1, totalAspects.get(topNegEntry[0]) ?? 1)) * 100
            ),
          }
        : null;
      const codeMixedCount = items.filter((r) => r.isCodeMixed).length;
      const avgConfidence = round2(
        items.reduce((s, r) => s + r.overallConfidence, 0) / Math.max(1, items.length)
      );
      const avgEmotionConfidence = round2(
        items.reduce((s, r) => s + r.emotionConfidence, 0) / Math.max(1, items.length)
      );
      const lowConfidenceCount = items.filter((r) => r.overallConfidence < 0.65).length;

      return {
        languageCode: code,
        languageName: name,
        reviewCount: items.length,
        positivePct: sent.percentages.positive,
        neutralPct: sent.percentages.neutral,
        negativePct: sent.percentages.negative,
        mixedPct: sent.percentages.mixed,
        avgConfidence,
        avgEmotionConfidence,
        lowConfidenceCount,
        codeMixedCount,
        codeMixedPct: round1((codeMixedCount / Math.max(1, items.length)) * 100),
        dominantEmotion: emo.distribution[0]?.emotion ?? ('Unknown' as EmotionLabel),
        topComplaint,
      };
    })
    .sort((a, b) => b.reviewCount - a.reviewCount);

  // Emotion distribution by language (top 6 emotions across dataset)
  const globalEmotions = computeEmotionSummary(reviews).distribution.slice(0, 6).map((e) => e.emotion);
  const emotionByLanguage = languageTable.map((lang) => {
    const items = byLang.get(lang.languageCode)?.items ?? [];
    const row: Record<string, string | number> = {
      language: lang.languageName,
      total: items.length,
    };
    for (const emo of globalEmotions) {
      row[emo] = items.filter((r) => r.primaryEmotion === emo).length;
    }
    return row;
  });

  // Code-mixed analysis
  const codeMixedItems = reviews.filter((r) => r.isCodeMixed);
  const cmSent = computeSentimentSummary(codeMixedItems);
  const cmByLang = new Map<string, number>();
  for (const r of codeMixedItems) {
    cmByLang.set(r.languageName, (cmByLang.get(r.languageName) ?? 0) + 1);
  }
  const codeMixedAnalysis = {
    totalCodeMixed: codeMixedItems.length,
    sharePct: reviews.length > 0 ? round1((codeMixedItems.length / reviews.length) * 100) : 0,
    sentimentBreakdown: cmSent.percentages,
    byLanguage: Array.from(cmByLang.entries())
      .map(([language, count]) => ({ language, count }))
      .sort((a, b) => b.count - a.count),
    samples: codeMixedItems.slice(0, 8).map((r) => ({
      id: r.id,
      productName: r.productName,
      languageName: r.languageName,
      originalText: r.originalText,
      normalizedText: r.normalizedText,
      overallSentiment: r.overallSentiment,
      confidence: round2(r.overallConfidence),
      aspects: r.aspects.map((a) => ({ aspect: a.aspect, sentiment: a.sentiment })),
    })),
  };

  // Original vs normalized/transliterated view (non-English, code-mixed, or normalized != original)
  const originalVsNormalized = reviews
    .filter(
      (r) =>
        r.languageCode !== 'en' ||
        r.isCodeMixed ||
        r.originalText.trim().toLowerCase() !== r.normalizedText.trim().toLowerCase()
    )
    .slice(0, 20)
    .map((r) => ({
      id: r.id,
      productName: r.productName,
      languageName: r.languageName,
      languageCode: r.languageCode,
      isCodeMixed: r.isCodeMixed,
      originalText: r.originalText,
      normalizedText: r.normalizedText,
      hasDifference:
        r.originalText.trim().toLowerCase() !== r.normalizedText.trim().toLowerCase(),
      overallSentiment: r.overallSentiment,
      confidence: round2(r.overallConfidence),
      aspects: r.aspects.map((a) => ({ aspect: a.aspect, sentiment: a.sentiment })),
    }));

  // Language-specific emerging issues
  const languageEmergingIssues = languageTable.flatMap((lang) => {
    const items = byLang.get(lang.languageCode)?.items ?? [];
    if (items.length < 3) return [];
    const emerging = computeEmergingIssues(items);
    if (!emerging.hasTimestamps) return [];
    return emerging.alerts.slice(0, 3).map((a) => ({
      languageCode: lang.languageCode,
      languageName: lang.languageName,
      aspect: a.aspect,
      severity: a.severity,
      currentRatePct: a.currentRatePct,
      baselineRatePct: a.baselineRatePct,
      pctChange: a.pctChange,
      zScore: a.zScore,
      latestPeriod: a.latestPeriod,
    }));
  });

  // Model confidence by language
  const confidenceByLanguage = languageTable.map((l) => ({
    languageCode: l.languageCode,
    languageName: l.languageName,
    reviewCount: l.reviewCount,
    avgOverallConfidence: round1(l.avgConfidence * 100),
    avgEmotionConfidence: round1(l.avgEmotionConfidence * 100),
    lowConfidenceCount: l.lowConfidenceCount,
    lowConfidencePct: round1((l.lowConfidenceCount / Math.max(1, l.reviewCount)) * 100),
  }));

  return {
    locationNote:
      'Language is detected strictly from review text. Customer geographic location is never inferred from language.',
    totalReviews: reviews.length,
    languageCount: languageTable.length,
    languageTable,
    emotionKeys: globalEmotions,
    emotionByLanguage,
    codeMixedAnalysis,
    originalVsNormalized,
    languageEmergingIssues,
    confidenceByLanguage,
  };
}

// ===========================================================================
// 3. REVIEW INTEGRITY ANALYSIS ("Flagged for investigation", never "fake")
// ===========================================================================
const PROMO_PHRASES = [
  '100% genuine',
  'best product ever',
  'must buy',
  'highly recommend everyone',
  'use code',
  'promo code',
  'discount code',
  'free gift',
  'paid review',
  'sponsored',
  'buy now',
  "don't hesitate",
  'worth every penny',
  'value for money guaranteed',
  'link in bio',
  'official store',
  '10/10 recommend',
  'five stars',
  '5 stars',
];

const STOPWORDS = new Set([
  'the', 'is', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'for', 'it', 'this', 'that',
  'on', 'with', 'as', 'at', 'by', 'from', 'was', 'are', 'be', 'my', 'i', 'very', 'so',
  'but', 'not', 'have', 'has', 'had', 'they', 'we', 'you', 'your', 'its', 'also',
]);

function tokenizeForSim(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const tokens = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  for (const t of tokens) {
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return counts;
}

function cosineSim(a: Map<string, number>, b: Map<string, number>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, va] of a.entries()) {
    normA += va * va;
    const vb = b.get(k);
    if (vb) dot += va * vb;
  }
  for (const vb of b.values()) normB += vb * vb;
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function computeReviewIntegrity(reviews: ReviewRecord[]) {
  if (reviews.length === 0) {
    return {
      disclaimer:
        'Automated integrity signals highlight reviews flagged for investigation. They never prove a review is fabricated or invalid.',
      summary: {
        totalAnalyzed: 0,
        flaggedCount: 0,
        needsReviewCount: 0,
        normalCount: 0,
        mismatchCount: 0,
        exactDuplicateCount: 0,
        nearDuplicateCount: 0,
        burstCount: 0,
        promoPhraseCount: 0,
      },
      topPromoPhrases: [] as Array<{ phrase: string; count: number }>,
      bursts: [] as Array<{
        productName: string;
        date: string;
        reviewCount: number;
        baselineDailyAvg: number;
      }>,
      reviews: [] as Array<{
        id: string;
        productName: string;
        date: string | null;
        rating: number | null;
        overallSentiment: string;
        languageName: string;
        originalText: string;
        riskScore: number;
        status: 'Flagged for investigation' | 'Needs review' | 'Normal';
        confidence: number;
        reasons: string[];
        nearDuplicateOf: { id: string; similarityPct: number } | null;
      }>,
    };
  }

  // 1. Exact duplicate map (normalized text hash/string)
  const textGroups = new Map<string, string[]>();
  for (const r of reviews) {
    const key = r.normalizedText.trim().toLowerCase().replace(/\s+/g, ' ');
    if (key.length < 10) continue;
    const list = textGroups.get(key) ?? [];
    list.push(r.id);
    textGroups.set(key, list);
  }

  // 2. Near-duplicate detection (embedding-style token cosine similarity)
  const maxForPairwise = Math.min(reviews.length, 400);
  const vectors = reviews.slice(0, maxForPairwise).map((r) => tokenizeForSim(r.normalizedText));
  const nearDupMap = new Map<string, { id: string; similarityPct: number }>();

  for (let i = 0; i < maxForPairwise; i++) {
    if (vectors[i].size < 3) continue;
    const keyI = reviews[i].normalizedText.trim().toLowerCase().replace(/\s+/g, ' ');
    for (let j = i + 1; j < maxForPairwise; j++) {
      if (vectors[j].size < 3) continue;
      const keyJ = reviews[j].normalizedText.trim().toLowerCase().replace(/\s+/g, ' ');
      if (keyI === keyJ) continue; // handled by exact duplicate
      const sim = cosineSim(vectors[i], vectors[j]);
      if (sim >= 0.8) {
        const pct = round1(sim * 100);
        const curI = nearDupMap.get(reviews[i].id);
        if (!curI || pct > curI.similarityPct) {
          nearDupMap.set(reviews[i].id, { id: reviews[j].id, similarityPct: pct });
        }
        const curJ = nearDupMap.get(reviews[j].id);
        if (!curJ || pct > curJ.similarityPct) {
          nearDupMap.set(reviews[j].id, { id: reviews[i].id, similarityPct: pct });
        }
      }
    }
  }

  // 3. Review bursts (product + date)
  const dayCounts = new Map<string, number>();
  const productDays = new Map<string, Map<string, number>>();
  for (const r of reviews) {
    if (!r.reviewDate) continue;
    const dayKey = `${r.productId}::${r.reviewDate}`;
    dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1);
    const pMap = productDays.get(r.productId) ?? new Map<string, number>();
    pMap.set(r.reviewDate, (pMap.get(r.reviewDate) ?? 0) + 1);
    productDays.set(r.productId, pMap);
  }

  const burstKeys = new Set<string>();
  const bursts: Array<{
    productName: string;
    date: string;
    reviewCount: number;
    baselineDailyAvg: number;
  }> = [];

  for (const [productId, pMap] of productDays.entries()) {
    const counts = Array.from(pMap.values());
    const avg = counts.reduce((s, c) => s + c, 0) / Math.max(1, counts.length);
    const productName = reviews.find((r) => r.productId === productId)?.productName ?? productId;
    for (const [date, cnt] of pMap.entries()) {
      const isBurst = (counts.length >= 2 && cnt >= 5 && cnt >= avg * 2.5) || cnt >= 10;
      if (isBurst) {
        burstKeys.add(`${productId}::${date}`);
        bursts.push({
          productName,
          date,
          reviewCount: cnt,
          baselineDailyAvg: round1(avg),
        });
      }
    }
  }
  bursts.sort((a, b) => b.reviewCount - a.reviewCount);

  // 4. Repeated promotional phrases
  const promoCounts = new Map<string, number>();
  const reviewPromoHits = new Map<string, string[]>();
  for (const r of reviews) {
    const lower = r.originalText.toLowerCase();
    const hits: string[] = [];
    for (const phrase of PROMO_PHRASES) {
      if (lower.includes(phrase)) {
        hits.push(phrase);
        promoCounts.set(phrase, (promoCounts.get(phrase) ?? 0) + 1);
      }
    }
    if (hits.length > 0) reviewPromoHits.set(r.id, hits);
  }
  const topPromoPhrases = Array.from(promoCounts.entries())
    .map(([phrase, count]) => ({ phrase, count }))
    .sort((a, b) => b.count - a.count);

  // Score every review
  let mismatchCount = 0;
  let exactDuplicateCount = 0;
  let nearDuplicateCount = 0;
  let burstCount = 0;
  let promoPhraseCount = 0;
  let flaggedCount = 0;
  let needsReviewCount = 0;
  let normalCount = 0;

  const scoredReviews = reviews.map((r) => {
    let riskScore = 0;
    const reasons: string[] = [];

    if (r.hasRatingMismatch) {
      riskScore += 35;
      mismatchCount++;
      reasons.push(
        `Rating (${r.rating ?? 'N/A'}★) contradicts text sentiment (${r.overallSentiment})`
      );
    }

    const key = r.normalizedText.trim().toLowerCase().replace(/\s+/g, ' ');
    const dupGroup = key.length >= 10 ? textGroups.get(key) : undefined;
    if (dupGroup && dupGroup.length > 1) {
      riskScore += 40;
      exactDuplicateCount++;
      reasons.push(`Exact duplicate text (${dupGroup.length} matching reviews)`);
    }

    const nearDup = nearDupMap.get(r.id) ?? null;
    if (nearDup) {
      riskScore += 30;
      nearDuplicateCount++;
      reasons.push(`Near-duplicate similarity (${nearDup.similarityPct}%) with review ${nearDup.id}`);
    }

    if (r.reviewDate && burstKeys.has(`${r.productId}::${r.reviewDate}`)) {
      riskScore += 25;
      burstCount++;
      const cnt = dayCounts.get(`${r.productId}::${r.reviewDate}`) ?? 0;
      reasons.push(`Submitted during a review burst (${cnt} reviews on ${r.reviewDate})`);
    }

    const promos = reviewPromoHits.get(r.id);
    if (promos && promos.length > 0) {
      const repeated = promos.some((p) => (promoCounts.get(p) ?? 0) >= 2);
      if (repeated || promos.length >= 2) {
        riskScore += 20;
        promoPhraseCount++;
        reasons.push(`Repeated promotional phrase(s): ${promos.join(', ')}`);
      }
    }

    riskScore = Math.min(100, riskScore);
    const status: 'Flagged for investigation' | 'Needs review' | 'Normal' =
      riskScore >= 50
        ? 'Flagged for investigation'
        : riskScore >= 25
        ? 'Needs review'
        : 'Normal';

    if (status === 'Flagged for investigation') flaggedCount++;
    else if (status === 'Needs review') needsReviewCount++;
    else normalCount++;

    return {
      id: r.id,
      productName: r.productName,
      date: r.reviewDate,
      rating: r.rating,
      overallSentiment: r.overallSentiment,
      languageName: r.languageName,
      originalText: r.originalText,
      riskScore,
      status,
      confidence: round2(r.overallConfidence),
      reasons,
      nearDuplicateOf: nearDup,
    };
  });

  scoredReviews.sort((a, b) => b.riskScore - a.riskScore);

  return {
    disclaimer:
      'Automated integrity signals highlight reviews flagged for investigation. They never prove a review is fabricated or invalid.',
    summary: {
      totalAnalyzed: reviews.length,
      flaggedCount,
      needsReviewCount,
      normalCount,
      mismatchCount,
      exactDuplicateCount,
      nearDuplicateCount,
      burstCount,
      promoPhraseCount,
    },
    topPromoPhrases,
    bursts: bursts.slice(0, 15),
    reviews: scoredReviews.slice(0, 150),
  };
}
