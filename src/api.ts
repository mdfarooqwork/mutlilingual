import type {
  ActionItem,
  AppSettings,
  BusinessRecommendation,
  DatasetRecord,
  DbStatus,
  EmotionLabel,
  EngineTraceEntry,
  EvaluationMetrics,
  FilterParams,
  NlpEngineMode,
  NlpNuanceFlags,
  ProcessingJob,
  ProductRecord,
  ReviewRecord,
  TaxonomyDomain,
  TextAnalysisResult,
} from '../server/types.ts';

export type {
  ActionItem,
  AppSettings,
  BusinessRecommendation,
  DatasetRecord,
  DbStatus,
  EmotionLabel,
  EngineTraceEntry,
  EvaluationMetrics,
  FilterParams,
  NlpEngineMode,
  NlpNuanceFlags,
  ProcessingJob,
  ProductRecord,
  ReviewRecord,
  TaxonomyDomain,
  TextAnalysisResult,
};

function toQuery(params: Record<string, string | number | boolean | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '' && v !== 'all') {
      qs.set(k, String(v));
    }
  }
  const s = qs.toString();
  return s ? `?${s}` : '';
}

// Render's free tier sleeps; the first requests after waking can return 502/503/504.
// Retry idempotent GETs with backoff and broadcast a "waking up" event for the UI banner.
const WAKE_RETRY_DELAYS_MS = [2000, 4000, 8000, 12000, 15000];
function emitServerWaking(waking: boolean) {
  try {
    window.dispatchEvent(new CustomEvent('insightlens:server-waking', { detail: { waking } }));
  } catch {
    // non-browser context
  }
}
async function fetchWithWakeRetry(url: string, init?: RequestInit): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const retryable = method === 'GET';
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, init);
      if (retryable && [502, 503, 504].includes(res.status) && attempt < WAKE_RETRY_DELAYS_MS.length) {
        emitServerWaking(true);
        await new Promise((r) => setTimeout(r, WAKE_RETRY_DELAYS_MS[attempt]));
        continue;
      }
      if (attempt > 0) emitServerWaking(false);
      return res;
    } catch (err) {
      if (!retryable || attempt >= WAKE_RETRY_DELAYS_MS.length) {
        emitServerWaking(false);
        throw err;
      }
      emitServerWaking(true);
      await new Promise((r) => setTimeout(r, WAKE_RETRY_DELAYS_MS[attempt]));
    }
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithWakeRetry(url, init);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.error) msg = err.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export interface OverviewResponse {
  dataset: DatasetRecord | null;
  filterOptions: {
    products: Array<{ id: string; name: string }>;
    categories: string[];
    languages: Array<{ code: string; name: string }>;
    aspects: string[];
    emotions: string[];
  };
  kpis: {
    totalReviews: number;
    productCount: number;
    languageCount: number;
    aspectMentionCount: number;
    avgRating: number | null;
    positivePct: number;
    neutralPct: number;
    negativePct: number;
    mixedPct: number;
    netSentimentScore: number;
    ratingMismatchCount: number;
    ratingMismatchPct: number;
    dominantEmotion: EmotionLabel;
  };
  sentiment: {
    totalReviews: number;
    counts: { positive: number; neutral: number; negative: number; mixed: number };
    percentages: { positive: number; neutral: number; negative: number; mixed: number };
    avgTextScore: number;
    avgRating: number | null;
    ratedCount: number;
    mismatchCount: number;
    mismatchPct: number;
    ratingVsText: Array<{
      rating: number;
      positive: number;
      neutral: number;
      negative: number;
      mixed: number;
      total: number;
    }>;
  };
  topAspects: AspectAggregate[];
  emotions: Array<{ emotion: EmotionLabel; count: number; percentage: number }>;
  trends: TrendsResponse;
  topRecommendations: BusinessRecommendation[];
  engineRouting?: EngineRoutingStats;
}

export interface EngineRoutingStats {
  totalReviews: number;
  ruleBased: { count: number; pct: number; avgConfidence: number | null };
  transformer: { count: number; pct: number; avgConfidence: number | null };
  gemini: { count: number; pct: number; avgConfidence: number | null };
}

export interface AspectAggregate {
  aspect: string;
  category: string;
  mentions: number;
  positive: number;
  neutral: number;
  negative: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  avgScore: number;
  avgConfidence: number;
  netScore: number;
  dominantEmotion: EmotionLabel;
  topPositiveOpinions: Array<{ term: string; count: number }>;
  topNegativeOpinions: Array<{ term: string; count: number }>;
  sampleQuotes: Array<{
    reviewId: string;
    productName: string;
    excerpt: string;
    sentiment: 'positive' | 'neutral' | 'negative';
    emotion: EmotionLabel;
    reviewDate: string | null;
    rating: number | null;
    language: string;
  }>;
  isDiscovered: boolean;
}

export interface TrendsResponse {
  hasRealTimestamps: boolean;
  insufficientData: boolean;
  message: string | null;
  granularity: 'daily' | 'weekly' | 'monthly' | 'yearly';
  datedReviewCount: number;
  undatedReviewCount: number;
  series: Array<{
    period: string;
    total: number;
    positive: number;
    neutral: number;
    negative: number;
    mixed: number;
    positivePct: number;
    neutralPct: number;
    negativePct: number;
    mixedPct: number;
    netSentimentScore: number;
    avgRating: number | null;
  }>;
  summaryChange: {
    fromPeriod: string;
    toPeriod: string;
    positiveSharePpChange: number;
    negativeSharePpChange: number;
    volumeRelativePctChange: number | null;
    netScorePpChange: number;
  } | null;
  aspectTrajectories: Array<{
    aspect: string;
    totalMentions: number;
    direction: 'worsening' | 'improving' | 'stable' | 'insufficient_history';
    negSharePpChange: number | null;
    periods: number;
  }>;
}

export function isRtlReviewText(text?: string | null, langCode?: string | null): boolean {
  if (langCode) {
    const base = langCode.toLowerCase().split('-')[0];
    if (base === 'ar' || base === 'ur' || base === 'he' || base === 'fa') return true;
  }
  if (!text) return false;
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

export const api = {
  getLanguages: () =>
    fetchJson<{
      languages: Array<{
        code: string;
        name: string;
        nativeName: string;
        script: string;
        rtl: boolean;
        group: 'core' | 'indic' | 'international' | 'code_mixed';
      }>;
    }>('/api/languages'),

  health: () =>
    fetchJson<{
      status: string;
      demoMode?: boolean;
      modelVersion: string;
      activeEngine: string;
      activeEngineLabel?: string;
      fastApiConnected: boolean;
      fastApiUrl: string;
      mysqlConfigured: boolean;
      domains: Array<{ domain: TaxonomyDomain; label: string; aspectCount: number }>;
    }>('/api/health'),

  getDatasets: () =>
    fetchJson<{ activeDatasetId: string | null; datasets: DatasetRecord[] }>('/api/datasets'),

  previewDataset: (content: string, format: 'csv' | 'json') =>
    fetchJson<{
      headers: string[];
      suggestedMapping: Record<string, string | null>;
      previewRows: Record<string, string>[];
      estimatedTotalRows: number;
    }>('/api/datasets/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, format }),
    }),

  uploadDataset: (payload: {
    name: string;
    filename: string;
    content: string;
    format: 'csv' | 'json';
    columnMapping?: Record<string, string | null>;
    domain?: TaxonomyDomain;
  }) =>
    fetchJson<{ dataset: DatasetRecord; job: ProcessingJob }>('/api/datasets/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  loadDemoDataset: () =>
    fetchJson<{ dataset: DatasetRecord; job: ProcessingJob | null; alreadyLoaded?: boolean }>('/api/datasets/load-demo', {
      method: 'POST',
    }),

  selectDataset: (id: string) =>
    fetchJson(`/api/datasets/${encodeURIComponent(id)}/select`, { method: 'POST' }),

  deleteDataset: (id: string) =>
    fetchJson(`/api/datasets/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getOverview: (filters: FilterParams) =>
    fetchJson<OverviewResponse>(`/api/overview${toQuery(filters as Record<string, string | number | boolean | undefined>)}`),

  getProducts: (filters: FilterParams) =>
    fetchJson<{ products: ProductRecord[] }>(
      `/api/products${toQuery(filters as Record<string, string | number | boolean | undefined>)}`
    ),

  getProductDetail: (id: string, filters: FilterParams) =>
    fetchJson<{
      product: ProductRecord;
      sentiment: OverviewResponse['sentiment'];
      aspects: AspectAggregate[];
      emotions: { distribution: Array<{ emotion: EmotionLabel; count: number; percentage: number }> };
      trends: TrendsResponse;
      recommendations: BusinessRecommendation[];
      recentReviews: ReviewRecord[];
      engineRouting?: EngineRoutingStats;
    }>(`/api/products/${encodeURIComponent(id)}${toQuery(filters as Record<string, string | number | boolean | undefined>)}`),

  getReviews: (filters: FilterParams) =>
    fetchJson<{ items: ReviewRecord[]; total: number; page: number; pageSize: number; totalPages: number }>(
      `/api/reviews${toQuery(filters as Record<string, string | number | boolean | undefined>)}`
    ),

  getAspects: (filters: FilterParams) =>
    fetchJson<{ totalReviews: number; aspects: AspectAggregate[] }>(
      `/api/analytics/aspects${toQuery(filters as Record<string, string | number | boolean | undefined>)}`
    ),

  getSentiment: (filters: FilterParams) =>
    fetchJson<
      OverviewResponse['sentiment'] & {
        mismatchExamples: Array<{
          id: string;
          productName: string;
          rating: number | null;
          overallSentiment: string;
          originalText: string;
          aspects: Array<{ aspect: string; sentiment: string; score: number }>;
        }>;
      }
    >(`/api/analytics/sentiment${toQuery(filters as Record<string, string | number | boolean | undefined>)}`),

  getEmotions: (filters: FilterParams) =>
    fetchJson<{
      totalReviews: number;
      uncertainCount: number;
      uncertainPct: number;
      distribution: Array<{ emotion: EmotionLabel; count: number; percentage: number }>;
      aspectEmotionMatrix: Array<Record<string, string | number>>;
      byLanguage: Array<{
        language: string;
        total: number;
        dominantEmotion: EmotionLabel;
        breakdown: Array<{ emotion: EmotionLabel; count: number }>;
      }>;
    }>(`/api/analytics/emotions${toQuery(filters as Record<string, string | number | boolean | undefined>)}`),

  getTrends: (filters: FilterParams, granularity: 'daily' | 'weekly' | 'monthly' | 'yearly') =>
    fetchJson<TrendsResponse>(
      `/api/analytics/trends${toQuery({
        ...(filters as Record<string, string | number | boolean | undefined>),
        granularity,
      })}`
    ),

  getCompare: (productIds: string[], minMentions = 3) =>
    fetchJson<{
      minMentionsThreshold: number;
      availableProducts: Array<{ id: string; name: string; reviewCount: number }>;
      comparison: Array<{
        productId: string;
        name: string;
        reviewCount: number;
        avgRating: number | null;
        positivePct: number;
        neutralPct: number;
        negativePct: number;
        mixedPct: number;
        netSentimentScore: number;
        avgConfidence: number;
        dominantEmotion: EmotionLabel;
        aspects: Record<
          string,
          {
            netScore: number;
            mentions: number;
            positivePct: number;
            neutralPct: number;
            negativePct: number;
            lowSample: boolean;
          }
        >;
      }>;
      sharedAspects: string[];
      radarData: Array<Record<string, string | number>>;
      insights: Array<{
        id: string;
        type: 'best_aspect' | 'biggest_gap' | 'strength' | 'weakness' | 'fastest_improving' | 'most_consistent';
        title: string;
        detail: string;
        productName: string | null;
        aspect: string | null;
        reviewCount: number;
        evidence: Array<{
          reviewId: string;
          productName: string;
          excerpt: string;
          date: string | null;
          sentiment: string;
          confidence: number;
        }>;
      }>;
    }>(`/api/analytics/compare${toQuery({ productIds: productIds.join(','), minMentions })}`),

  getMultilingualIntelligence: (filters: FilterParams) =>
    fetchJson<{
      locationNote: string;
      totalReviews: number;
      languageCount: number;
      languageTable: Array<{
        languageCode: string;
        languageName: string;
        reviewCount: number;
        positivePct: number;
        neutralPct: number;
        negativePct: number;
        mixedPct: number;
        avgConfidence: number;
        avgEmotionConfidence: number;
        lowConfidenceCount: number;
        codeMixedCount: number;
        codeMixedPct: number;
        dominantEmotion: EmotionLabel;
        topComplaint: { aspect: string; negativeCount: number; negativePct: number } | null;
      }>;
      emotionKeys: EmotionLabel[];
      emotionByLanguage: Array<Record<string, string | number>>;
      codeMixedAnalysis: {
        totalCodeMixed: number;
        sharePct: number;
        sentimentBreakdown: { positive: number; neutral: number; negative: number; mixed: number };
        byLanguage: Array<{ language: string; count: number }>;
        samples: Array<{
          id: string;
          productName: string;
          languageName: string;
          originalText: string;
          normalizedText: string;
          overallSentiment: string;
          confidence: number;
          aspects: Array<{ aspect: string; sentiment: string }>;
        }>;
      };
      originalVsNormalized: Array<{
        id: string;
        productName: string;
        languageName: string;
        languageCode: string;
        isCodeMixed: boolean;
        originalText: string;
        normalizedText: string;
        hasDifference: boolean;
        overallSentiment: string;
        confidence: number;
        aspects: Array<{ aspect: string; sentiment: string }>;
      }>;
      languageEmergingIssues: Array<{
        languageCode: string;
        languageName: string;
        aspect: string;
        severity: 'Critical' | 'High' | 'Watch';
        currentRatePct: number;
        baselineRatePct: number;
        pctChange: number | null;
        zScore: number;
        latestPeriod: string;
      }>;
      confidenceByLanguage: Array<{
        languageCode: string;
        languageName: string;
        reviewCount: number;
        avgOverallConfidence: number;
        avgEmotionConfidence: number;
        lowConfidenceCount: number;
        lowConfidencePct: number;
      }>;
    }>(`/api/analytics/multilingual${toQuery(filters as Record<string, string | number | boolean | undefined>)}`),

  getReviewIntegrity: (filters: FilterParams) =>
    fetchJson<{
      disclaimer: string;
      summary: {
        totalAnalyzed: number;
        flaggedCount: number;
        needsReviewCount: number;
        normalCount: number;
        mismatchCount: number;
        exactDuplicateCount: number;
        nearDuplicateCount: number;
        burstCount: number;
        promoPhraseCount: number;
      };
      topPromoPhrases: Array<{ phrase: string; count: number }>;
      bursts: Array<{
        productName: string;
        date: string;
        reviewCount: number;
        baselineDailyAvg: number;
      }>;
      reviews: Array<{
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
      }>;
    }>(`/api/analytics/integrity${toQuery(filters as Record<string, string | number | boolean | undefined>)}`),

  getRecommendations: (filters: FilterParams, minMentions?: number) =>
    fetchJson<{ formula: string; minMentions: number; recommendations: BusinessRecommendation[] }>(
      `/api/recommendations${toQuery({
        ...(filters as Record<string, string | number | boolean | undefined>),
        minMentions,
      })}`
    ),

  analyzeSingle: (
    text: string,
    rating: number | null,
    domain: TaxonomyDomain = 'auto',
    engineMode: NlpEngineMode = 'auto'
  ) =>
    fetchJson<TextAnalysisResult>('/api/analyze/single', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, rating, domain, engineMode }),
    }),

  getEvaluation: () => fetchJson<EvaluationMetrics>('/api/evaluation'),

  previewAspectEval: (content: string) =>
    fetchJson<{
      headers: string[];
      totalRows: number;
      previewRows: Record<string, string>[];
      suggestedMapping: {
        reviewId: string;
        reviewText: string;
        aspect: string;
        sentiment: string;
        language: string;
        emotion: string;
        product?: string;
      };
    }>('/api/evaluation/aspect-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    }),

  runAspectEval: (payload: {
    content: string;
    datasetName: string;
    mapping: Record<string, string>;
    ablation: { disableLanguageId: boolean; disableFallback: boolean; disableSarcasm: boolean };
    isSynthetic?: boolean;
    productFilter?: string | null;
    seed?: number;
    cvFolds?: number | null;
    runAllAblations?: boolean;
  }) =>
    fetchJson<Record<string, unknown>>('/api/evaluation/aspect-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  runSyntheticEval: (
    ablation: {
      disableLanguageId: boolean;
      disableFallback: boolean;
      disableSarcasm: boolean;
    },
    options?: { productFilter?: string | null; seed?: number; cvFolds?: number | null; runAllAblations?: boolean }
  ) =>
    fetchJson<Record<string, unknown>>('/api/evaluation/run-synthetic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ablation, ...options }),
    }),

  runAblationMatrix: (payload: {
    content?: string;
    mapping?: Record<string, string>;
    isSynthetic?: boolean;
    productFilter?: string | null;
    seed?: number;
  }) =>
    fetchJson<{
      ablationMatrix: Array<{
        variantKey: string;
        variantLabel: string;
        accuracy: number;
        macroF1: number;
        weightedF1: number;
        aspectExtractionF1: number;
        languageAccuracy: number | null;
        ece: number;
        deltaAccuracyVsFull: number;
        deltaMacroF1VsFull: number;
      }>;
      testRows: number;
    }>('/api/evaluation/run-ablations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getLatestAspectEval: () => fetchJson<Record<string, unknown> | null>('/api/evaluation/latest'),

  getAspectEvalHistory: () =>
    fetchJson<{
      runs: Array<{
        id: number;
        datasetName: string;
        isSynthetic: boolean;
        modelVersion: string;
        evaluatedAt: string;
        sampleCount: number;
        accuracy: number;
        macroF1: number;
      }>;
    }>('/api/evaluation/history'),

  getAspectEvalById: (id: number) =>
    fetchJson<Record<string, unknown>>(`/api/evaluation/run/${id}`),

  exportEvalXlsxUrl: (id?: number) =>
    `/api/evaluation/export/xlsx${id ? `?id=${id}` : ''}`,

  runEvaluation: (payload: {
    content: string;
    format: 'csv' | 'json';
    task: 'sentiment' | 'aspect_sentiment' | 'emotion';
    datasetName: string;
    textColumn?: string;
    labelColumn?: string;
    aspectColumn?: string;
  }) =>
    fetchJson<EvaluationMetrics>('/api/evaluation/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getSettings: () =>
    fetchJson<{
      settings: AppSettings;
      dbStatus: DbStatus;
      demoMode?: boolean;
      activeEngineLabel?: string;
      domains: Array<{ domain: TaxonomyDomain; label: string; aspectCount: number }>;
    }>('/api/settings'),

  saveSettings: (patch: Partial<AppSettings>) =>
    fetchJson<{ settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),

  getJobs: () => fetchJson<{ jobs: ProcessingJob[] }>('/api/jobs'),
  getJob: (id: string) => fetchJson<ProcessingJob>(`/api/jobs/${encodeURIComponent(id)}`),
  pauseJob: (id: string) =>
    fetchJson<ProcessingJob>(`/api/jobs/${encodeURIComponent(id)}/pause`, { method: 'POST' }),
  resumeJob: (id: string) =>
    fetchJson<ProcessingJob>(`/api/jobs/${encodeURIComponent(id)}/resume`, { method: 'POST' }),
  cancelJob: (id: string) =>
    fetchJson<ProcessingJob>(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),

  getActions: (datasetId?: string, productId?: string) =>
    fetchJson<{
      actions: Array<
        ActionItem & {
          impact: {
            actionDate: string;
            beforeCount: number;
            afterCount: number;
            beforeNetScore: number | null;
            afterNetScore: number | null;
            deltaPp: number | null;
            meaningfulness: string;
            isMeaningful: boolean;
          };
        }
      >;
    }>(`/api/actions${toQuery({ datasetId, productId })}`),

  createAction: (payload: Partial<ActionItem> & { title: string }) =>
    fetchJson<ActionItem>('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateAction: (id: string, patch: Partial<ActionItem>) =>
    fetchJson<ActionItem>(`/api/actions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),

  deleteAction: (id: string) =>
    fetchJson<{ deleted: boolean }>(`/api/actions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  askInsightLens: (question: string, datasetId?: string, productId?: string) =>
    fetchJson<{
      question: string;
      engine: string;
      insufficientData: boolean;
      directAnswer: string;
      stats: Array<{ label: string; value: string }>;
      chart: {
        type: 'bar' | 'line';
        title: string;
        data: Array<{
          name: string;
          positive?: number;
          neutral?: number;
          negative?: number;
          value?: number;
        }>;
      } | null;
      quotes: Array<{
        reviewId: string;
        productName: string;
        rating: number | null;
        sentiment: string;
        date: string | null;
        text: string;
        confidence: number;
      }>;
      sourceReviewIds: string[];
      recommendedActions: Array<{
        title: string;
        aspect: string | null;
        productName: string | null;
        priority: 'Critical' | 'High' | 'Medium' | 'Low';
      }>;
      toolsCalled: Array<{ name: string; args: Record<string, unknown> }>;
    }>('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, datasetId, productId }),
    }),

  getDbStatus: () => fetchJson<DbStatus>('/api/db/status'),

  backupDbUrl: '/api/db/backup',

  restoreDb: (payload: Record<string, unknown>) =>
    fetchJson<{ restored: boolean; restoredCounts: Record<string, number>; status: DbStatus }>(
      '/api/db/restore',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  getExecutiveIntelligence: (filters: FilterParams) =>
    fetchJson<{
      kpis: {
        totalReviews: number;
        positivePct: number;
        neutralPct: number;
        negativePct: number;
        criticalIssues: number;
        emergingComplaints: number;
        improvingAspects: number;
        decliningAspects: number;
        hasPreviousPeriod: boolean;
        deltas: {
          totalReviewsDelta: number | null;
          positivePctPp: number | null;
          negativePctPp: number | null;
          neutralPctPp: number | null;
        };
      };
      briefing: {
        engine: string;
        sentences: Array<{ text: string; filter: Partial<FilterParams>; label: string }>;
      };
      managementQuestions: {
        whatHappened: string;
        whyItHappened: string;
        whatNext: string;
        whatToDo: string;
        didItWork: string;
      };
      forecast: Array<{
        period: string;
        actual: number | null;
        predicted: number | null;
        lower: number | null;
        upper: number | null;
      }>;
    }>(`/api/intelligence/executive${toQuery(filters as Record<string, string | number | boolean | undefined>)}`),

  getEmergingIssues: (filters: FilterParams) =>
    fetchJson<{
      hasTimestamps: boolean;
      granularity: 'weekly' | 'monthly';
      periodsAnalyzed: number;
      alerts: Array<{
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
      }>;
      emotionShifts: Array<{
        emotion: string;
        severity: 'High' | 'Watch';
        currentSharePct: number;
        baselineSharePct: number;
        zScore: number;
        latestPeriod: string;
      }>;
      note: string | null;
    }>(`/api/intelligence/emerging${toQuery(filters as Record<string, string | number | boolean | undefined>)}`),

  getAspectRelationships: (filters: FilterParams) =>
    fetchJson<{
      disclaimer: string;
      aspects: string[];
      matrix: Array<{ aspect: string; values: number[] }>;
      rules: Array<{
        from: string;
        to: string;
        coCount: number;
        support: number;
        confidence: number;
        lift: number;
      }>;
      nodes: Array<{ id: string; mentions: number; netScore: number }>;
      edges: Array<{ source: string; target: string; weight: number; lift: number }>;
    }>(`/api/intelligence/relationships${toQuery(filters as Record<string, string | number | boolean | undefined>)}`),

  getRootCauses: (filters: FilterParams, aspect?: string) =>
    fetchJson<{
      aspect: string | null;
      availableAspects: string[];
      totalNegative: number;
      clusters: Array<{
        id: string;
        label: string;
        count: number;
        sharePct: number;
        topTerms: string[];
        quotes: Array<{
          reviewId: string;
          productName: string;
          text: string;
          date: string | null;
          confidence: number;
        }>;
      }>;
    }>(
      `/api/intelligence/root-causes${toQuery({
        ...(filters as Record<string, string | number | boolean | undefined>),
        aspect,
      })}`
    ),

  exportUrl: (kind: 'reviews' | 'aspects' | 'report', filters: FilterParams) =>
    `/api/export/${kind}${toQuery(filters as Record<string, string | number | boolean | undefined>)}`,

  productReportUrl: (productId: string, format: 'xlsx' | 'html', filters?: FilterParams) =>
    `/api/export/product-report${toQuery({
      ...(filters as Record<string, string | number | boolean | undefined> | undefined),
      productId,
      format,
    })}`,
};
