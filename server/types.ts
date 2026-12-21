export type SentimentLabel = 'positive' | 'neutral' | 'negative' | 'mixed';

export type AspectSentimentLabel = 'positive' | 'neutral' | 'negative';

export type EmotionLabel =
  | 'Satisfaction'
  | 'Happiness'
  | 'Excitement'
  | 'Trust'
  | 'Frustration'
  | 'Anger'
  | 'Disappointment'
  | 'Sadness'
  | 'Confusion'
  | 'Fear'
  | 'Indifference'
  | 'Unknown';

export type TaxonomyDomain =
  | 'auto'
  | 'electronics'
  | 'ecommerce'
  | 'restaurants'
  | 'hotels'
  | 'healthcare'
  | 'automotive'
  | 'banking'
  | 'education'
  | 'general';

export type AnalysisEngine =
  | 'express_hybrid_clause_absa'
  | 'rule_based'
  | 'fastapi_transformer'
  | 'fastapi_hybrid'
  | 'gemini_hybrid';

export type NlpEngineMode = 'auto' | 'rule_based' | 'transformer' | 'gemini';

export interface NlpNuanceFlags {
  sarcasm: boolean;
  negation: boolean;
  comparison: boolean;
  priceDisappointment: boolean;
  mixedSentiment: boolean;
}

export interface EngineTraceEntry {
  provider: string;
  engine: AnalysisEngine;
  status: 'used' | 'escalated' | 'skipped' | 'unavailable';
  confidence: number | null;
  latencyMs: number;
  reason: string;
}

export interface LanguageResult {
  code: string;
  name: string;
  confidence: number;
  isCodeMixed: boolean;
  scriptDetected: string;
  /** false when the language has no native lexicon; such reviews are analysed with LLM assistance */
  nativeSupport?: boolean;
}

export interface OpinionMention {
  term: string;
  polarity: AspectSentimentLabel;
  score: number;
  start: number;
  end: number;
  negated: boolean;
  intensified: boolean;
}

export interface AspectMention {
  aspect: string;
  category: string;
  domain: string;
  matchedTerm: string;
  clauseText: string;
  sentiment: AspectSentimentLabel;
  score: number; // -1 to +1
  confidence: number; // 0 to 1
  evidenceStart: number;
  evidenceEnd: number;
  opinions: OpinionMention[];
  isDiscovered: boolean;
  method: string;
}

export type EmotionTaxonomyMode = '12-class' | '7-class';

export type EkmanEmotionLabel =
  | 'Joy'
  | 'Anger'
  | 'Sadness'
  | 'Fear'
  | 'Surprise'
  | 'Disgust'
  | 'Neutral';

export interface EmotionPrediction {
  primaryEmotion: EmotionLabel;
  secondaryEmotions: EmotionLabel[];
  scores: Record<EmotionLabel, number>;
  confidence: number;
  uncertain: boolean;
  evidenceTerms: string[];
  method: string;
  emotionLabelSet?: EmotionTaxonomyMode;
  ekmanEmotion?: EkmanEmotionLabel;
  ekmanScores?: Record<EkmanEmotionLabel, number>;
}

export interface TextAnalysisResult {
  originalText: string;
  normalizedText: string;
  cleanedText: string;
  transliteratedText?: string;
  language: LanguageResult;
  overallSentiment: SentimentLabel;
  overallScore: number; // -1 to +1
  overallConfidence: number;
  ratingMismatch: {
    hasMismatch: boolean;
    ratingProvided: number | null;
    ratingPolarity: AspectSentimentLabel | null;
    explanation: string | null;
  };
  aspects: AspectMention[];
  emotion: EmotionPrediction;
  engine: AnalysisEngine;
  modelVersion: string;
  processingMs: number;
  clauses: string[];
  aspectSentimentUsesRating: false; // Hard invariant: always false
  noOpinionFound?: boolean;
  lexiconCoverage?: number;
  nuances?: NlpNuanceFlags;
  engineTrace?: EngineTraceEntry[];
  routedFrom?: string | null;
  routingReason?: string | null;
}

export interface ReviewRecord {
  id: string;
  datasetId: string;
  externalId: string | null;
  productId: string;
  productName: string;
  category: string;
  brand: string | null;
  source: string;
  reviewDate: string | null; // ISO YYYY-MM-DD or null (never fabricated!)
  hasRealTimestamp: boolean;
  rating: number | null;
  originalText: string;
  normalizedText: string;
  languageCode: string;
  languageName: string;
  isCodeMixed: boolean;
  overallSentiment: SentimentLabel;
  overallScore: number;
  overallConfidence: number;
  primaryEmotion: EmotionLabel;
  emotionConfidence: number;
  emotionUncertain: boolean;
  emotionScores: Record<EmotionLabel, number>;
  aspects: AspectMention[];
  hasRatingMismatch: boolean;
  analysisEngine: AnalysisEngine;
  modelVersion: string;
  verifiedPurchase: boolean | null;
  location: string | null;
  isDuplicate: boolean;
}

export interface ProductRecord {
  id: string;
  datasetId: string;
  name: string;
  category: string;
  brand: string | null;
  reviewCount: number;
  avgRating: number | null;
  positiveCount: number;
  neutralCount: number;
  negativeCount: number;
  mixedCount: number;
  netSentimentScore: number; // -100 to +100
  topAspects: Array<{
    aspect: string;
    mentions: number;
    positivePct: number;
    neutralPct: number;
    negativePct: number;
    netScore: number;
  }>;
  dominantEmotion: EmotionLabel;
}

export interface DatasetRecord {
  id: string;
  workspaceId?: string;
  name: string;
  filename: string;
  isDemo: boolean;
  domain: TaxonomyDomain;
  uploadedAt: string;
  rowCount: number;
  validRowCount: number;
  invalidRowCount: number;
  duplicateRowCount: number;
  skippedUnchangedCount?: number;
  hasTimestamps: boolean;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  productCount: number;
  languages: string[];
  columnsDetected: string[];
  columnMapping: Record<string, string | null>;
  analysisEngine: AnalysisEngine;
  status: 'queued' | 'processing' | 'paused' | 'ready' | 'cancelled' | 'failed';
  notes: string;
}

export interface ProcessingJob {
  id: string;
  workspaceId?: string;
  datasetId: string;
  status: 'queued' | 'running' | 'paused' | 'completed' | 'cancelled' | 'failed';
  totalRows: number;
  processedRows: number;
  skippedUnchangedRows: number;
  errorCount: number;
  batchSize: number;
  lastOffset: number;
  rowsPerSec: number;
  etaSeconds: number | null;
  errorLog: string[];
  modelVersion: string;
  startedAt: string;
  updatedAt?: string;
  completedAt: string | null;
  message: string;
}

export interface ActionItem {
  id: string;
  workspaceId: string;
  datasetId: string | null;
  recommendationId: string | null;
  title: string;
  aspect: string | null;
  productName: string | null;
  department?: string | null;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  priorityScore?: number | null;
  status: 'open' | 'under_review' | 'in_progress' | 'resolved' | 'dismissed';
  owner: string | null;
  dueDate: string | null;
  notes: string | null;
  linkedReviewIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DbStatus {
  driver: 'mysql' | 'sqlite_fallback';
  driverLabel: string;
  requestedClient?: 'mysql' | 'sqlite' | 'auto';
  fallbackReason?: string | null;
  persistent: true;
  database: string;
  mysqlConfigured: boolean;
  tableCounts: {
    workspaces: number;
    datasets: number;
    reviews: number;
    review_analysis: number;
    processing_jobs: number;
    actions: number;
    model_evaluations: number;
  };
}

export interface RecommendationEvidence {
  reviewId: string;
  productName: string;
  excerpt: string;
  sentiment: AspectSentimentLabel;
  emotion: EmotionLabel;
  reviewDate: string | null;
  rating: number | null;
  language: string;
}

export interface BusinessRecommendation {
  id: string;
  productId: string | null;
  productName: string;
  aspect: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low' | 'Insufficient evidence';
  priorityScore: number; // 0 to 100
  scoreBreakdown: {
    negativeShareComponent: number;
    volumeComponent: number;
    emotionSeverityComponent: number;
    trendPenaltyComponent: number;
    confidenceFactor: number;
    formula: string;
  };
  mentions: number;
  negativeMentions: number;
  negativeSharePct: number;
  positiveSharePct: number;
  trendDeltaPctPoints: number | null;
  dominantEmotion: EmotionLabel;
  observation: string;
  possibleAction: string;
  limitations: string;
  evidence: RecommendationEvidence[];
}

export interface EvaluationMetrics {
  evaluated: boolean;
  statusMessage: string;
  evaluatedAt: string | null;
  datasetName: string | null;
  sampleCount: number;
  task: 'sentiment' | 'aspect_sentiment' | 'emotion' | null;
  labels: string[];
  accuracy: number | null;
  macroPrecision: number | null;
  macroRecall: number | null;
  macroF1: number | null;
  weightedF1: number | null;
  perClass: Array<{
    label: string;
    support: number;
    precision: number;
    recall: number;
    f1: number;
  }>;
  confusionMatrix: number[][];
  misclassifiedSamples: Array<{
    text: string;
    trueLabel: string;
    predictedLabel: string;
    confidence: number;
  }>;
  engineUsed: AnalysisEngine;
  modelVersion: string;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  defaultDomain: TaxonomyDomain;
  minMentionsForRecommendation: number;
  confidenceThreshold: number;
  fastApiUrl: string;
  fastApiConnected: boolean;
  activeEngine: AnalysisEngine;
  mysqlConfigured: boolean;
  dbDriver?: 'mysql' | 'sqlite_fallback';
  dbDriverLabel?: string;
  emotionLabelSet?: EmotionTaxonomyMode;
}

export interface FilterParams {
  datasetId?: string;
  productId?: string;
  category?: string;
  language?: string;
  sentiment?: string;
  emotion?: string;
  aspect?: string;
  ratingMin?: number;
  ratingMax?: number;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  mismatchOnly?: boolean;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}
