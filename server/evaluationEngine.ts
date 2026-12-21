import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { analyzeReviewText, MODEL_VERSION } from './nlpEngine.ts';
import { PIPELINE_VERSION, RuleBasedProvider, TransformerProvider } from './nlpPipeline.ts';

export interface AspectKeyRow {
  reviewId: string;
  reviewText: string;
  aspect: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  language?: string;
  emotion?: string;
  product?: string;
}

export interface AblationConfig {
  disableLanguageId: boolean;
  disableFallback: boolean;
  disableSarcasm: boolean;
}

export interface ClassMetric {
  label: string;
  support: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface ConfidenceInterval {
  low: number;
  high: number;
  resamples: number;
  level: number;
}

export interface McNemarResult {
  comparatorKey: string;
  comparatorName: string;
  b: number; // proposed correct, baseline wrong
  c: number; // proposed wrong, baseline correct
  statistic: number;
  pValue: number;
  method: 'exact_binomial' | 'edwards_chi_square';
  significantAt05: boolean;
}

export interface ClassificationSummary {
  available: boolean;
  note: string | null;
  sampleCount: number;
  labels: string[];
  accuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  weightedPrecision: number;
  weightedRecall: number;
  weightedF1: number;
  perClass: ClassMetric[];
  confusionMatrix: number[][];
}

export interface CalibrationBin {
  binLabel: string;
  binMid: number;
  avgConfidence: number;
  accuracy: number;
  count: number;
}

export interface PerformanceProfile {
  reviewsEvaluated: number;
  totalMs: number;
  reviewsPerSec: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  heapUsedMb: number;
  rssMb: number;
  cpuUserMs: number;
  cpuSystemMs: number;
}

export interface ErrorAnalysisRow {
  reviewId: string;
  reviewText: string;
  aspect: string;
  language: string;
  product?: string;
  trueLabel: string;
  predictedLabel: string;
  confidence: number;
  reason: string;
}

export interface ModelComparisonRow {
  modelKey: 'baseline_lexicon' | 'baseline_tfidf_svm' | 'proposed_hybrid' | 'transformer_xlmr';
  modelName: string;
  available?: boolean;
  statusMessage?: string | null;
  aspectSentimentAccuracy: number | null;
  aspectSentimentMacroF1: number | null;
  aspectSentimentWeightedF1: number | null;
  aspectExtractionF1: number | null;
  languageAccuracy: number | null;
  ece: number | null;
  reviewsPerSec: number | null;
  avgLatencyMs: number | null;
  p95LatencyMs?: number | null;
  accuracyCI95?: ConfidenceInterval | null;
  macroF1CI95?: ConfidenceInterval | null;
}

export interface SliceMetric {
  key: string;
  sampleCount: number;
  insufficientSample: boolean;
  note: string | null;
  aspectSentimentAccuracy: number;
  aspectSentimentMacroF1: number;
  aspectSentimentWeightedF1: number;
  macroPrecision: number;
  macroRecall: number;
  aspectExtractionPrecision: number;
  aspectExtractionRecall: number;
  aspectExtractionF1: number;
  ece: number;
  accuracyCI95: ConfidenceInterval | null;
  macroF1CI95: ConfidenceInterval | null;
}

export interface PerLanguageMetric {
  language: string;
  sampleCount: number;
  insufficientSample: boolean;
  note: string | null;
  aspectSentimentAccuracy: number;
  aspectSentimentMacroF1: number;
  aspectSentimentWeightedF1: number;
  macroPrecision: number;
  macroRecall: number;
  aspectExtractionF1: number;
  ece: number;
  accuracyCI95: ConfidenceInterval | null;
  macroF1CI95: ConfidenceInterval | null;
}

export interface PerProductMetric {
  product: string;
  sampleCount: number;
  insufficientSample: boolean;
  note: string | null;
  aspectSentimentAccuracy: number;
  aspectSentimentMacroF1: number;
  aspectSentimentWeightedF1: number;
  macroPrecision: number;
  macroRecall: number;
  aspectExtractionF1: number;
  ece: number;
  accuracyCI95: ConfidenceInterval | null;
  macroF1CI95: ConfidenceInterval | null;
}

export interface AblationMatrixRow {
  variantKey: 'full' | 'no_language_id' | 'no_fallback' | 'no_sarcasm';
  variantLabel: string;
  ablation: AblationConfig;
  accuracy: number;
  macroF1: number;
  weightedF1: number;
  aspectExtractionF1: number;
  languageAccuracy: number | null;
  ece: number;
  deltaAccuracyVsFull: number;
  deltaMacroF1VsFull: number;
}

export interface CvFoldSummary {
  folds: number;
  seed: number;
  accuracyMean: number;
  accuracyStd: number;
  macroF1Mean: number;
  macroF1Std: number;
  perFold: Array<{ fold: number; testRows: number; accuracy: number; macroF1: number }>;
}

export interface EvaluationConfigMeta {
  splitSeed: number;
  confidenceThreshold: number;
  datasetHash: string;
  productFilter: string | null;
  cvFolds: number | null;
  bootstrapResamples: number;
  minSliceSampleSize: number;
  modelVersions: {
    pipeline: string;
    ruleEngine: string;
    transformerStatus: string;
  };
  evaluatedAt: string;
}

export interface FullAspectEvaluationReport {
  id?: number;
  evaluated: true;
  datasetName: string;
  isSynthetic: boolean;
  modelVersion: string;
  evaluatedAt: string;
  ablation: AblationConfig;
  totalRows: number;
  trainRows: number;
  testRows: number;
  trainReviewCount: number;
  testReviewCount: number;
  hasLanguageColumn: boolean;
  hasEmotionColumn: boolean;
  hasProductColumn: boolean;
  availableProducts: string[];
  config: EvaluationConfigMeta;
  insufficientSampleOverall: boolean;
  sampleNote: string | null;
  comparison: ModelComparisonRow[];
  languageDetection: ClassificationSummary;
  aspectExtraction: {
    sampleReviews: number;
    truePositives: number;
    falsePositives: number;
    falseNegatives: number;
    precision: number;
    recall: number;
    f1: number;
  };
  aspectSentiment: ClassificationSummary;
  emotion: ClassificationSummary;
  mixedSentiment: {
    reviewCount: number;
    sampleCount: number;
    accuracy: number;
    macroF1: number;
  };
  perLanguage: PerLanguageMetric[];
  perProduct: PerProductMetric[];
  calibration: {
    ece: number;
    bins: CalibrationBin[];
  };
  performance: PerformanceProfile;
  baselineLexiconSentiment: ClassificationSummary;
  baselineSvmSentiment: ClassificationSummary;
  statisticalTests: {
    mcnemarVsLexicon: McNemarResult | null;
    mcnemarVsSvm: McNemarResult | null;
    proposedAccuracyCI95: ConfidenceInterval | null;
    proposedMacroF1CI95: ConfidenceInterval | null;
  };
  crossValidation: CvFoldSummary | null;
  ablationMatrix: AblationMatrixRow[] | null;
  transformerStatus: {
    available: boolean;
    message: string;
  };
  errorAnalysis: ErrorAnalysisRow[];
}

export const MIN_SLICE_SAMPLE = 30;
export const DEFAULT_SPLIT_SEED = 42;
export const DEFAULT_BOOTSTRAP_RESAMPLES = 1000;

// ---------------------------------------------------------------------------
// Deterministic seeded PRNG (mulberry32) & dataset hash
// ---------------------------------------------------------------------------
export function createSeededRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeDatasetHash(rows: AspectKeyRow[]): string {
  const h = crypto.createHash('sha256');
  const sorted = [...rows]
    .map((r) => `${r.reviewId}|${r.product ?? ''}|${r.language ?? ''}|${r.aspect}|${r.sentiment}|${r.reviewText}`)
    .sort();
  for (const line of sorted) h.update(line + '\n');
  return h.digest('hex').slice(0, 16);
}

// ---------------------------------------------------------------------------
// Classification metric helper
// ---------------------------------------------------------------------------
export function computeClassification(
  pairs: Array<{ trueLabel: string; predLabel: string }>,
  fixedLabels?: string[],
  note: string | null = null
): ClassificationSummary {
  if (pairs.length === 0) {
    return {
      available: false,
      note: note ?? 'No labeled samples available.',
      sampleCount: 0,
      labels: [],
      accuracy: 0,
      macroPrecision: 0,
      macroRecall: 0,
      macroF1: 0,
      weightedPrecision: 0,
      weightedRecall: 0,
      weightedF1: 0,
      perClass: [],
      confusionMatrix: [],
    };
  }
  const labels =
    fixedLabels && fixedLabels.length > 0
      ? fixedLabels
      : Array.from(new Set(pairs.flatMap((p) => [p.trueLabel, p.predLabel]))).sort();

  const idx = new Map(labels.map((l, i) => [l, i]));
  const matrix = labels.map(() => labels.map(() => 0));
  let correct = 0;

  for (const p of pairs) {
    const ti = idx.get(p.trueLabel);
    const pi = idx.get(p.predLabel);
    if (ti !== undefined && pi !== undefined) {
      matrix[ti][pi] += 1;
      if (ti === pi) correct += 1;
    }
  }

  const perClass: ClassMetric[] = labels.map((label, i) => {
    const tp = matrix[i][i];
    const support = matrix[i].reduce((a, b) => a + b, 0);
    const predTotal = matrix.reduce((sum, row) => sum + row[i], 0);
    const precision = predTotal > 0 ? tp / predTotal : 0;
    const recall = support > 0 ? tp / support : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    return {
      label,
      support,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
    };
  });

  const active = perClass.filter((c) => c.support > 0);
  const denom = Math.max(1, active.length);
  const macroPrecision = active.reduce((s, c) => s + c.precision, 0) / denom;
  const macroRecall = active.reduce((s, c) => s + c.recall, 0) / denom;
  const macroF1 = active.reduce((s, c) => s + c.f1, 0) / denom;
  const totalSupport = Math.max(1, pairs.length);
  const weightedPrecision = perClass.reduce((s, c) => s + c.precision * c.support, 0) / totalSupport;
  const weightedRecall = perClass.reduce((s, c) => s + c.recall * c.support, 0) / totalSupport;
  const weightedF1 = perClass.reduce((s, c) => s + c.f1 * c.support, 0) / totalSupport;

  return {
    available: true,
    note,
    sampleCount: pairs.length,
    labels,
    accuracy: Number((correct / pairs.length).toFixed(4)),
    macroPrecision: Number(macroPrecision.toFixed(4)),
    macroRecall: Number(macroRecall.toFixed(4)),
    macroF1: Number(macroF1.toFixed(4)),
    weightedPrecision: Number(weightedPrecision.toFixed(4)),
    weightedRecall: Number(weightedRecall.toFixed(4)),
    weightedF1: Number(weightedF1.toFixed(4)),
    perClass,
    confusionMatrix: matrix,
  };
}

// ---------------------------------------------------------------------------
// Bootstrap 95% Confidence Intervals (1,000 resamples, seeded)
// ---------------------------------------------------------------------------
function fastMacroF1(pairs: Array<{ trueLabel: string; predLabel: string }>, labels: string[]): number {
  const n = pairs.length;
  if (n === 0) return 0;
  let activeCount = 0;
  let f1Sum = 0;
  for (const l of labels) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (let i = 0; i < n; i++) {
      const t = pairs[i].trueLabel === l;
      const p = pairs[i].predLabel === l;
      if (t && p) tp++;
      else if (!t && p) fp++;
      else if (t && !p) fn++;
    }
    const support = tp + fn;
    if (support === 0) continue;
    activeCount++;
    const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
    const rec = tp / support;
    f1Sum += prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
  }
  return activeCount > 0 ? f1Sum / activeCount : 0;
}

export function computeBootstrapCIs(
  pairs: Array<{ trueLabel: string; predLabel: string }>,
  labels: string[],
  resamples = DEFAULT_BOOTSTRAP_RESAMPLES,
  seed = DEFAULT_SPLIT_SEED
): { accuracyCI95: ConfidenceInterval | null; macroF1CI95: ConfidenceInterval | null } {
  const n = pairs.length;
  if (n < 2) return { accuracyCI95: null, macroF1CI95: null };
  const rng = createSeededRng(seed);
  const accSamples: number[] = new Array(resamples);
  const f1Samples: number[] = new Array(resamples);
  const sample: Array<{ trueLabel: string; predLabel: string }> = new Array(n);

  for (let r = 0; r < resamples; r++) {
    let correct = 0;
    for (let i = 0; i < n; i++) {
      const p = pairs[Math.floor(rng() * n)];
      sample[i] = p;
      if (p.trueLabel === p.predLabel) correct++;
    }
    accSamples[r] = correct / n;
    f1Samples[r] = fastMacroF1(sample, labels);
  }

  accSamples.sort((a, b) => a - b);
  f1Samples.sort((a, b) => a - b);
  const loIdx = Math.max(0, Math.floor(0.025 * (resamples - 1)));
  const hiIdx = Math.min(resamples - 1, Math.ceil(0.975 * (resamples - 1)));

  return {
    accuracyCI95: {
      low: Number(accSamples[loIdx].toFixed(4)),
      high: Number(accSamples[hiIdx].toFixed(4)),
      resamples,
      level: 0.95,
    },
    macroF1CI95: {
      low: Number(f1Samples[loIdx].toFixed(4)),
      high: Number(f1Samples[hiIdx].toFixed(4)),
      resamples,
      level: 0.95,
    },
  };
}

// ---------------------------------------------------------------------------
// McNemar's test (exact binomial for b+c < 25, Edwards chi-square otherwise)
// ---------------------------------------------------------------------------
function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function logBinomProbHalf(k: number, n: number): number {
  return logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1) - n * Math.LN2;
}

// erfc approximation (Abramowitz & Stegun 7.1.26) for chi-square(df=1) survival function
function erfcApprox(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? ans : 2 - ans;
}

export function computeMcNemarTest(
  proposedCorrect: boolean[],
  baselineCorrect: boolean[],
  comparatorKey: string,
  comparatorName: string
): McNemarResult {
  const n = Math.min(proposedCorrect.length, baselineCorrect.length);
  let b = 0; // proposed right, baseline wrong
  let c = 0; // proposed wrong, baseline right
  for (let i = 0; i < n; i++) {
    if (proposedCorrect[i] && !baselineCorrect[i]) b++;
    else if (!proposedCorrect[i] && baselineCorrect[i]) c++;
  }
  const discordant = b + c;
  if (discordant === 0) {
    return {
      comparatorKey,
      comparatorName,
      b,
      c,
      statistic: 0,
      pValue: 1,
      method: 'exact_binomial',
      significantAt05: false,
    };
  }
  if (discordant < 25) {
    const kMin = Math.min(b, c);
    let tail = 0;
    for (let k = 0; k <= kMin; k++) tail += Math.exp(logBinomProbHalf(k, discordant));
    const pValue = Math.min(1, 2 * tail);
    return {
      comparatorKey,
      comparatorName,
      b,
      c,
      statistic: kMin,
      pValue: Number(pValue.toFixed(6)),
      method: 'exact_binomial',
      significantAt05: pValue < 0.05,
    };
  }
  const chi2 = Math.pow(Math.abs(b - c) - 1, 2) / discordant;
  const pValue = erfcApprox(Math.sqrt(chi2 / 2));
  return {
    comparatorKey,
    comparatorName,
    b,
    c,
    statistic: Number(chi2.toFixed(4)),
    pValue: Number(Math.min(1, Math.max(0, pValue)).toFixed(6)),
    method: 'edwards_chi_square',
    significantAt05: pValue < 0.05,
  };
}

// ---------------------------------------------------------------------------
// Real TF-IDF + Linear SVM (multiclass One-vs-Rest hinge-loss SGD)
// ---------------------------------------------------------------------------
class TfIdfLinearSvm {
  private vocab = new Map<string, number>();
  private idf: number[] = [];
  private classes: string[] = [];
  private weights: number[][] = [];
  private bias: number[] = [];

  private tokenize(text: string): string[] {
    return (text.toLowerCase().match(/[\p{L}\p{M}\p{N}']+/gu) ?? []).filter((t) => t.length >= 2);
  }

  private vectorize(text: string): Array<[number, number]> {
    const tokens = this.tokenize(text);
    const tf = new Map<number, number>();
    for (const t of tokens) {
      const id = this.vocab.get(t);
      if (id !== undefined) tf.set(id, (tf.get(id) ?? 0) + 1);
    }
    const vec: Array<[number, number]> = [];
    let normSq = 0;
    for (const [id, count] of tf.entries()) {
      const val = (1 + Math.log(count)) * (this.idf[id] ?? 1);
      vec.push([id, val]);
      normSq += val * val;
    }
    const norm = Math.sqrt(normSq) || 1;
    return vec.map(([id, val]) => [id, val / norm]);
  }

  fit(docs: Array<{ text: string; label: string }>): void {
    const df = new Map<string, number>();
    for (const d of docs) {
      const unique = new Set(this.tokenize(d.text));
      for (const tok of unique) df.set(tok, (df.get(tok) ?? 0) + 1);
    }
    let idx = 0;
    const nDocs = Math.max(1, docs.length);
    for (const [tok, count] of df.entries()) {
      this.vocab.set(tok, idx);
      this.idf.push(Math.log((1 + nDocs) / (1 + count)) + 1);
      idx += 1;
    }

    this.classes = Array.from(new Set(docs.map((d) => d.label))).sort();
    const dim = this.vocab.size;
    this.weights = this.classes.map(() => new Array<number>(dim).fill(0));
    this.bias = this.classes.map(() => 0);

    const vecs = docs.map((d) => ({ x: this.vectorize(d.text), y: d.label }));
    const lr = 0.08;
    const reg = 0.001;
    const epochs = 18;

    for (let ep = 0; ep < epochs; ep++) {
      for (const sample of vecs) {
        for (let c = 0; c < this.classes.length; c++) {
          const target = sample.y === this.classes[c] ? 1 : -1;
          const w = this.weights[c];
          let score = this.bias[c];
          for (const [fid, val] of sample.x) score += w[fid] * val;
          if (target * score < 1) {
            for (const [fid, val] of sample.x) {
              w[fid] = w[fid] * (1 - lr * reg) + lr * target * val;
            }
            this.bias[c] += lr * target;
          } else {
            for (const [fid] of sample.x) {
              w[fid] *= 1 - lr * reg;
            }
          }
        }
      }
    }
  }

  predict(text: string): { label: string; confidence: number } {
    if (this.classes.length === 0) return { label: 'neutral', confidence: 0.33 };
    const x = this.vectorize(text);
    const margins = this.classes.map((_, c) => {
      let score = this.bias[c];
      const w = this.weights[c];
      for (const [fid, val] of x) score += w[fid] * val;
      return score;
    });
    const maxM = Math.max(...margins);
    const exps = margins.map((m) => Math.exp(Math.max(-10, Math.min(10, m - maxM))));
    const sumE = exps.reduce((a, b) => a + b, 0) || 1;
    let bestIdx = 0;
    for (let i = 1; i < margins.length; i++) {
      if (margins[i] > margins[bestIdx]) bestIdx = i;
    }
    return {
      label: this.classes[bestIdx],
      confidence: Number((exps[bestIdx] / sumE).toFixed(4)),
    };
  }
}

// ---------------------------------------------------------------------------
// Helpers: canonical aspect match + ECE calibration + error reason + split
// ---------------------------------------------------------------------------
function normalizeAspectName(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (/battery|backup|drain/.test(s)) return 'battery';
  if (/camera|photo|video|selfie/.test(s)) return 'camera';
  if (/display|screen|amoled|brightness/.test(s)) return 'display';
  if (/heat|thermal/.test(s)) return 'heating';
  if (/charg/.test(s)) return 'charging';
  if (/price|value|cost|money/.test(s)) return 'price & value';
  if (/software|ui|os|update|bug/.test(s)) return 'software & ui';
  if (/sound|audio|speaker|mic/.test(s)) return 'audio & sound';
  if (/perf|speed|lag|gaming/.test(s)) return 'performance';
  if (/build|design|look|durab/.test(s)) return 'build & design';
  if (/deliv|ship/.test(s)) return 'delivery & shipping';
  if (/servic|support|staff/.test(s)) return 'customer service';
  if (/overall|phone|general|product/.test(s)) return 'overall';
  return s;
}

function normalizeSentiment(raw: string): 'positive' | 'neutral' | 'negative' {
  const s = raw.trim().toLowerCase();
  if (s.startsWith('pos')) return 'positive';
  if (s.startsWith('neg')) return 'negative';
  return 'neutral';
}

function normalizeLangCode(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (s === 'telugu-english' || s === 'tenglish' || s === 'te_en' || s === 'te-en') return 'te-en';
  if (s === 'hindi-english' || s === 'hinglish' || s === 'hi_en' || s === 'hi-en') return 'hi-en';
  if (s === 'tamil-english' || s === 'tanglish' || s === 'ta_en' || s === 'ta-en') return 'ta-en';
  if (s === 'kannada-english' || s === 'kn_en' || s === 'kn-en') return 'kn-en';
  if (s === 'malayalam-english' || s === 'ml_en' || s === 'ml-en') return 'ml-en';
  if (s === 'english' || s === 'en') return 'en';
  if (s === 'hindi' || s === 'hi') return 'hi';
  if (s === 'telugu' || s === 'te') return 'te';
  if (s === 'tamil' || s === 'ta') return 'ta';
  if (s === 'kannada' || s === 'kn') return 'kn';
  if (s === 'malayalam' || s === 'ml') return 'ml';
  if (s === 'spanish' || s === 'es') return 'es';
  if (s === 'french' || s === 'fr') return 'fr';
  if (s === 'german' || s === 'de') return 'de';
  if (s === 'portuguese' || s === 'pt') return 'pt';
  if (s === 'arabic' || s === 'ar') return 'ar';
  if (s === 'chinese' || s === 'mandarin' || s === 'zh') return 'zh';
  if (s === 'japanese' || s === 'ja') return 'ja';
  if (s === 'marathi' || s === 'mr') return 'mr';
  if (s === 'bengali' || s === 'bn') return 'bn';
  if (s === 'urdu' || s === 'ur') return 'ur';
  return s || 'unknown';
}

export function computeCalibration(
  items: Array<{ correct: boolean; confidence: number }>
): { ece: number; bins: CalibrationBin[] } {
  const binCount = 10;
  const buckets = Array.from({ length: binCount }, (_, i) => ({
    label: `${(i * 10).toString()}–${((i + 1) * 10).toString()}%`,
    mid: Number(((i + 0.5) / binCount).toFixed(2)),
    confs: [] as number[],
    corrects: [] as number[],
  }));
  for (const item of items) {
    const c = Math.max(0, Math.min(0.9999, item.confidence));
    const idx = Math.floor(c * binCount);
    buckets[idx].confs.push(c);
    buckets[idx].corrects.push(item.correct ? 1 : 0);
  }
  const n = Math.max(1, items.length);
  let ece = 0;
  const bins: CalibrationBin[] = buckets.map((b) => {
    if (b.confs.length === 0) {
      return { binLabel: b.label, binMid: b.mid, avgConfidence: 0, accuracy: 0, count: 0 };
    }
    const avgConf = b.confs.reduce((a, x) => a + x, 0) / b.confs.length;
    const acc = b.corrects.reduce((a, x) => a + x, 0) / b.corrects.length;
    ece += (b.confs.length / n) * Math.abs(acc - avgConf);
    return {
      binLabel: b.label,
      binMid: b.mid,
      avgConfidence: Number(avgConf.toFixed(4)),
      accuracy: Number(acc.toFixed(4)),
      count: b.confs.length,
    };
  });
  return { ece: Number(ece.toFixed(4)), bins };
}

function diagnoseErrorReason(
  text: string,
  language: string,
  aspectFound: boolean,
  confidence: number
): string {
  if (!aspectFound) return 'Aspect not explicitly extracted; fell back to overall review sentiment';
  if (/amazing|great|love|best/i.test(text) && /dies|broke|freeze|crash|bad|worst/i.test(text)) {
    return 'Likely sarcasm or sharp contrast within review';
  }
  if (/n't|\bnot\b|\bnever\b|\bno\b/i.test(text)) return 'Negation scope or double-negative nuance';
  if (language.includes('-en')) return `Code-mixed language (${language}) phrasing nuance`;
  if (confidence < 0.55) return 'Low model confidence (< 55%)';
  return 'Mixed-clause polarity or implicit sentiment expression';
}

/**
 * Seeded stratified train/test split grouped by review_id, stratified by (language, product).
 */
export function stratifiedReviewSplit(
  rows: AspectKeyRow[],
  testRatio = 0.3,
  seed = DEFAULT_SPLIT_SEED
): { trainIdSet: Set<string>; testIdSet: Set<string> } {
  const rng = createSeededRng(seed);
  const strata = new Map<string, string[]>();
  const seen = new Set<string>();

  for (const r of rows) {
    if (seen.has(r.reviewId)) continue;
    seen.add(r.reviewId);
    const lang = r.language ? normalizeLangCode(r.language) : 'unknown';
    const prod = r.product ? r.product.trim().toLowerCase() : 'all';
    const key = `${lang}::${prod}`;
    const list = strata.get(key) ?? [];
    list.push(r.reviewId);
    strata.set(key, list);
  }

  const testIdSet = new Set<string>();
  const trainIdSet = new Set<string>();

  for (const [, ids] of Array.from(strata.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const shuffled = [...ids];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.length === 1) {
      if (rng() < testRatio) testIdSet.add(shuffled[0]);
      else trainIdSet.add(shuffled[0]);
    } else {
      const nTest = Math.max(1, Math.min(shuffled.length - 1, Math.round(shuffled.length * testRatio)));
      for (let i = 0; i < shuffled.length; i++) {
        if (i < nTest) testIdSet.add(shuffled[i]);
        else trainIdSet.add(shuffled[i]);
      }
    }
  }

  if (testIdSet.size === 0 || trainIdSet.size === 0) {
    testIdSet.clear();
    trainIdSet.clear();
    const allIds = Array.from(seen).sort();
    allIds.forEach((id, i) => {
      if (i % 3 === 0) testIdSet.add(id);
      else trainIdSet.add(id);
    });
  }

  return { trainIdSet, testIdSet };
}

function makeFoldAssignments(rows: AspectKeyRow[], folds: number, seed: number): Map<string, number> {
  const rng = createSeededRng(seed);
  const strata = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.reviewId)) continue;
    seen.add(r.reviewId);
    const key = `${r.language ? normalizeLangCode(r.language) : 'unknown'}::${r.product?.trim().toLowerCase() ?? 'all'}`;
    const list = strata.get(key) ?? [];
    list.push(r.reviewId);
    strata.set(key, list);
  }
  const assignment = new Map<string, number>();
  let cursor = 0;
  for (const [, ids] of Array.from(strata.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const shuffled = [...ids];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    for (const id of shuffled) {
      assignment.set(id, cursor % folds);
      cursor++;
    }
  }
  return assignment;
}

function computePercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx];
}

// ---------------------------------------------------------------------------
// Core single-split evaluator for Proposed Hybrid (reused by ablations)
// ---------------------------------------------------------------------------
async function evalProposedOnRows(
  testRows: AspectKeyRow[],
  ablation: AblationConfig,
  hasLanguageColumn: boolean,
  hasProductColumn: boolean
) {
  const provider = new RuleBasedProvider();
  const cpuStart = process.cpuUsage();
  const propStart = performance.now();
  const latencies: number[] = [];
  const propCache = new Map<string, Awaited<ReturnType<RuleBasedProvider['analyze']>>>();

  const propPairs: Array<{
    row: AspectKeyRow;
    trueLabel: string;
    predLabel: string;
    conf: number;
    aspectFound: boolean;
    langPred: string;
    emotionPred: string;
  }> = [];

  for (const r of testRows) {
    let res = propCache.get(r.reviewId);
    if (!res) {
      const t0 = performance.now();
      if (ablation.disableSarcasm) {
        const base = analyzeReviewText(r.reviewText, { domain: 'auto' });
        res = {
          ...base,
          nuances: { sarcasm: false, negation: false, comparison: false, priceDisappointment: false, mixedSentiment: false },
        };
      } else {
        res = await provider.analyze(r.reviewText, { domain: 'auto' });
      }
      latencies.push(performance.now() - t0);
      propCache.set(r.reviewId, res);
    }

    const targetAsp = normalizeAspectName(r.aspect);
    const match = res.aspects.find((a) => normalizeAspectName(a.aspect) === targetAsp);
    const aspectFound = Boolean(match);
    const predSent = match
      ? match.sentiment
      : ablation.disableFallback
      ? 'neutral'
      : res.overallSentiment === 'mixed'
      ? 'neutral'
      : res.overallSentiment;
    const conf = match ? match.confidence : ablation.disableFallback ? 0.3 : res.overallConfidence;
    const langPred = ablation.disableLanguageId ? 'en' : normalizeLangCode(res.language.code);

    propPairs.push({
      row: r,
      trueLabel: normalizeSentiment(r.sentiment),
      predLabel: predSent,
      conf,
      aspectFound,
      langPred,
      emotionPred: res.emotion.primaryEmotion,
    });
  }

  const propElapsedMs = Math.max(0.1, performance.now() - propStart);
  const cpuDiff = process.cpuUsage(cpuStart);
  const mem = process.memoryUsage();

  const goldAspectsByReview = new Map<string, Set<string>>();
  for (const r of testRows) {
    const set = goldAspectsByReview.get(r.reviewId) ?? new Set<string>();
    set.add(normalizeAspectName(r.aspect));
    goldAspectsByReview.set(r.reviewId, set);
  }
  let propTp = 0, propFp = 0, propFn = 0;
  for (const [revId, goldSet] of goldAspectsByReview.entries()) {
    const res = propCache.get(revId);
    const predSet = new Set((res?.aspects ?? []).map((a) => normalizeAspectName(a.aspect)));
    for (const g of goldSet) {
      if (predSet.has(g)) propTp += 1;
      else propFn += 1;
    }
    for (const p of predSet) {
      if (!goldSet.has(p)) propFp += 1;
    }
  }
  const extPrec = propTp + propFp > 0 ? propTp / (propTp + propFp) : 0;
  const extRec = propTp + propFn > 0 ? propTp / (propTp + propFn) : 0;
  const extF1 = extPrec + extRec > 0 ? (2 * extPrec * extRec) / (extPrec + extRec) : 0;

  const sentLabels = ['negative', 'neutral', 'positive'];
  const sentiment = computeClassification(
    propPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })),
    sentLabels
  );
  const langDetection = computeClassification(
    hasLanguageColumn
      ? propPairs
          .filter((p) => p.row.language && p.row.language.trim())
          .map((p) => ({ trueLabel: normalizeLangCode(p.row.language!), predLabel: p.langPred }))
      : [],
    undefined,
    hasLanguageColumn ? null : 'No language column was mapped in Aspect_Key.csv.'
  );
  const cal = computeCalibration(propPairs.map((p) => ({ correct: p.trueLabel === p.predLabel, confidence: p.conf })));
  const sortedLat = [...latencies].sort((a, b) => a - b);
  const avgLat = sortedLat.length > 0 ? sortedLat.reduce((a, b) => a + b, 0) / sortedLat.length : 0;
  const p95Lat = computePercentile(sortedLat, 0.95);

  return {
    propPairs,
    propCache,
    goldAspectsByReview,
    sentiment,
    langDetection,
    cal,
    extraction: {
      sampleReviews: goldAspectsByReview.size,
      truePositives: propTp,
      falsePositives: propFp,
      falseNegatives: propFn,
      precision: Number(extPrec.toFixed(4)),
      recall: Number(extRec.toFixed(4)),
      f1: Number(extF1.toFixed(4)),
    },
    performance: {
      reviewsEvaluated: propCache.size,
      totalMs: Number(propElapsedMs.toFixed(2)),
      reviewsPerSec: Number(((propCache.size / propElapsedMs) * 1000).toFixed(1)),
      avgLatencyMs: Number(avgLat.toFixed(3)),
      p95LatencyMs: Number(p95Lat.toFixed(3)),
      heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
      rssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
      cpuUserMs: Number((cpuDiff.user / 1000).toFixed(1)),
      cpuSystemMs: Number((cpuDiff.system / 1000).toFixed(1)),
    } as PerformanceProfile,
    hasProductColumn,
  };
}

// ---------------------------------------------------------------------------
// One-click All-Ablations Matrix (full, no_language_id, no_fallback, no_sarcasm)
// ---------------------------------------------------------------------------
export async function runAblationMatrix(params: {
  testRows: AspectKeyRow[];
  hasLanguageColumn: boolean;
  hasProductColumn: boolean;
}): Promise<AblationMatrixRow[]> {
  const variants: Array<{ key: AblationMatrixRow['variantKey']; label: string; ablation: AblationConfig }> = [
    { key: 'full', label: 'Full Hybrid Pipeline', ablation: { disableLanguageId: false, disableFallback: false, disableSarcasm: false } },
    { key: 'no_language_id', label: 'Without Language ID', ablation: { disableLanguageId: true, disableFallback: false, disableSarcasm: false } },
    { key: 'no_fallback', label: 'Without Overall Fallback', ablation: { disableLanguageId: false, disableFallback: true, disableSarcasm: false } },
    { key: 'no_sarcasm', label: 'Without Sarcasm/Nuance Layer', ablation: { disableLanguageId: false, disableFallback: false, disableSarcasm: true } },
  ];

  const results: AblationMatrixRow[] = [];
  let fullAcc = 0;
  let fullF1 = 0;
  for (const v of variants) {
    const out = await evalProposedOnRows(params.testRows, v.ablation, params.hasLanguageColumn, params.hasProductColumn);
    if (v.key === 'full') {
      fullAcc = out.sentiment.accuracy;
      fullF1 = out.sentiment.macroF1;
    }
    results.push({
      variantKey: v.key,
      variantLabel: v.label,
      ablation: v.ablation,
      accuracy: out.sentiment.accuracy,
      macroF1: out.sentiment.macroF1,
      weightedF1: out.sentiment.weightedF1,
      aspectExtractionF1: out.extraction.f1,
      languageAccuracy: out.langDetection.available ? out.langDetection.accuracy : null,
      ece: out.cal.ece,
      deltaAccuracyVsFull: Number((out.sentiment.accuracy - fullAcc).toFixed(4)),
      deltaMacroF1VsFull: Number((out.sentiment.macroF1 - fullF1).toFixed(4)),
    });
  }
  return results;
}

// ---------------------------------------------------------------------------
// Main Evaluation Entry Point
// ---------------------------------------------------------------------------
export async function runFullAspectEvaluation(params: {
  rows: AspectKeyRow[];
  datasetName: string;
  isSynthetic: boolean;
  ablation?: Partial<AblationConfig>;
  productFilter?: string | null;
  seed?: number;
  cvFolds?: number | null;
  confidenceThreshold?: number;
  runAllAblations?: boolean;
  fastApiUrl?: string;
  bootstrapResamples?: number;
}): Promise<FullAspectEvaluationReport> {
  const ablation: AblationConfig = {
    disableLanguageId: Boolean(params.ablation?.disableLanguageId),
    disableFallback: Boolean(params.ablation?.disableFallback),
    disableSarcasm: Boolean(params.ablation?.disableSarcasm),
  };
  const splitSeed = typeof params.seed === 'number' && Number.isFinite(params.seed) ? Math.floor(params.seed) : DEFAULT_SPLIT_SEED;
  const bootstrapResamples = params.bootstrapResamples ?? DEFAULT_BOOTSTRAP_RESAMPLES;
  const confidenceThreshold = params.confidenceThreshold ?? 0.45;
  const productFilterClean = params.productFilter && params.productFilter !== 'all' ? params.productFilter.trim() : null;

  const allValid = params.rows.filter(
    (r) => r.reviewText.trim().length > 0 && r.aspect.trim().length > 0
  );
  if (allValid.length === 0) {
    throw new Error('No valid aspect-level evaluation rows found. Map review_text, aspect, and sentiment columns.');
  }

  const availableProducts = Array.from(
    new Set(allValid.map((r) => (r.product || '').trim()).filter(Boolean))
  ).sort();

  const validRows = productFilterClean
    ? allValid.filter((r) => (r.product || '').trim().toLowerCase() === productFilterClean.toLowerCase())
    : allValid;

  if (validRows.length === 0) {
    throw new Error(`No evaluation rows match product "${productFilterClean}".`);
  }

  const datasetHash = computeDatasetHash(validRows);
  const { trainIdSet, testIdSet } = stratifiedReviewSplit(validRows, 0.3, splitSeed);
  const trainRows = validRows.filter((r) => trainIdSet.has(r.reviewId));
  const testRows = validRows.filter((r) => testIdSet.has(r.reviewId));

  const hasLanguageColumn = validRows.some((r) => Boolean(r.language && r.language.trim()));
  const hasEmotionColumn = validRows.some((r) => Boolean(r.emotion && r.emotion.trim()));
  const hasProductColumn = validRows.some((r) => Boolean(r.product && r.product.trim()));
  const sentLabels = ['negative', 'neutral', 'positive'];

  // Baseline 2: TF-IDF + Linear SVM on train split
  const svmStart = performance.now();
  const svmLatencies: number[] = [];
  const svm = new TfIdfLinearSvm();
  svm.fit(
    trainRows.map((r) => ({
      text: `${r.reviewText} aspect_${normalizeAspectName(r.aspect)}`,
      label: normalizeSentiment(r.sentiment),
    }))
  );
  const svmPairs: Array<{ trueLabel: string; predLabel: string; conf: number }> = [];
  for (const r of testRows) {
    const t0 = performance.now();
    const p = svm.predict(`${r.reviewText} aspect_${normalizeAspectName(r.aspect)}`);
    svmLatencies.push(performance.now() - t0);
    svmPairs.push({ trueLabel: normalizeSentiment(r.sentiment), predLabel: p.label, conf: p.confidence });
  }
  const svmElapsedMs = Math.max(0.1, performance.now() - svmStart);
  const svmSortedLat = [...svmLatencies].sort((a, b) => a - b);

  // Baseline 1: Lexicon (existing server/nlpEngine.ts)
  const lexStart = performance.now();
  const lexLatencies: number[] = [];
  const lexPairs: Array<{ trueLabel: string; predLabel: string; conf: number }> = [];
  let lexTp = 0, lexFp = 0, lexFn = 0;
  const lexLangPairs: Array<{ trueLabel: string; predLabel: string }> = [];
  const lexCache = new Map<string, ReturnType<typeof analyzeReviewText>>();
  for (const r of testRows) {
    let res = lexCache.get(r.reviewId);
    if (!res) {
      const t0 = performance.now();
      res = analyzeReviewText(r.reviewText, { domain: 'auto' });
      lexLatencies.push(performance.now() - t0);
      lexCache.set(r.reviewId, res);
    }
    const targetAsp = normalizeAspectName(r.aspect);
    const match = res.aspects.find((a) => normalizeAspectName(a.aspect) === targetAsp);
    const predSent = match
      ? match.sentiment
      : res.overallSentiment === 'mixed'
      ? 'neutral'
      : res.overallSentiment;
    const conf = match ? match.confidence : res.overallConfidence;
    lexPairs.push({ trueLabel: normalizeSentiment(r.sentiment), predLabel: predSent, conf });
    if (hasLanguageColumn && r.language) {
      lexLangPairs.push({
        trueLabel: normalizeLangCode(r.language),
        predLabel: normalizeLangCode(res.language.code),
      });
    }
  }
  const lexElapsedMs = Math.max(0.1, performance.now() - lexStart);
  const lexSortedLat = [...lexLatencies].sort((a, b) => a - b);

  const goldAspectsByReview = new Map<string, Set<string>>();
  for (const r of testRows) {
    const set = goldAspectsByReview.get(r.reviewId) ?? new Set<string>();
    set.add(normalizeAspectName(r.aspect));
    goldAspectsByReview.set(r.reviewId, set);
  }
  for (const [revId, goldSet] of goldAspectsByReview.entries()) {
    const res = lexCache.get(revId);
    const predSet = new Set((res?.aspects ?? []).map((a) => normalizeAspectName(a.aspect)));
    for (const g of goldSet) {
      if (predSet.has(g)) lexTp += 1;
      else lexFn += 1;
    }
    for (const p of predSet) {
      if (!goldSet.has(p)) lexFp += 1;
    }
  }
  const lexExtPrec = lexTp + lexFp > 0 ? lexTp / (lexTp + lexFp) : 0;
  const lexExtRec = lexTp + lexFn > 0 ? lexTp / (lexTp + lexFn) : 0;
  const lexExtF1 = lexExtPrec + lexExtRec > 0 ? (2 * lexExtPrec * lexExtRec) / (lexExtPrec + lexExtRec) : 0;

  // Proposed Hybrid Engine
  const propOut = await evalProposedOnRows(testRows, ablation, hasLanguageColumn, hasProductColumn);
  const { propPairs, sentiment: propSentiment, langDetection, cal: propCal, extraction: propExt, performance: performanceProfile } = propOut;

  // 4th model: FastAPI Transformer (honestly check availability)
  const transformerProvider = new TransformerProvider(params.fastApiUrl);
  const transformerAvailable = process.env.RENDER === 'true' ? false : await transformerProvider.isAvailable();
  let transformerRow: ModelComparisonRow = {
    modelKey: 'transformer_xlmr',
    modelName: 'Transformer (XLM-R / MuRIL / mDeBERTa)',
    available: false,
    statusMessage: 'not evaluated (FastAPI transformer service unavailable on this host)',
    aspectSentimentAccuracy: null,
    aspectSentimentMacroF1: null,
    aspectSentimentWeightedF1: null,
    aspectExtractionF1: null,
    languageAccuracy: null,
    ece: null,
    reviewsPerSec: null,
    avgLatencyMs: null,
    p95LatencyMs: null,
    accuracyCI95: null,
    macroF1CI95: null,
  };
  if (transformerAvailable) {
    try {
      const trStart = performance.now();
      const trLat: number[] = [];
      const trCache = new Map<string, Awaited<ReturnType<TransformerProvider['analyze']>>>();
      const trPairs: Array<{ trueLabel: string; predLabel: string; conf: number }> = [];
      for (const r of testRows) {
        let res = trCache.get(r.reviewId);
        if (!res) {
          const t0 = performance.now();
          res = await transformerProvider.analyze(r.reviewText, { domain: 'auto', fastApiUrl: params.fastApiUrl });
          trLat.push(performance.now() - t0);
          trCache.set(r.reviewId, res);
        }
        const targetAsp = normalizeAspectName(r.aspect);
        const match = res.aspects.find((a) => normalizeAspectName(a.aspect) === targetAsp);
        const predSent = match ? match.sentiment : res.overallSentiment === 'mixed' ? 'neutral' : res.overallSentiment;
        trPairs.push({ trueLabel: normalizeSentiment(r.sentiment), predLabel: predSent, conf: match ? match.confidence : res.overallConfidence });
      }
      const trElapsedMs = Math.max(0.1, performance.now() - trStart);
      const trSorted = [...trLat].sort((a, b) => a - b);
      const trCls = computeClassification(trPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels);
      const trCal = computeCalibration(trPairs.map((p) => ({ correct: p.trueLabel === p.predLabel, confidence: p.conf })));
      const trCI = computeBootstrapCIs(trPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels, bootstrapResamples, splitSeed + 3);
      let trTp = 0, trFp = 0, trFn = 0;
      for (const [revId, goldSet] of goldAspectsByReview.entries()) {
        const res = trCache.get(revId);
        const predSet = new Set((res?.aspects ?? []).map((a) => normalizeAspectName(a.aspect)));
        for (const g of goldSet) {
          if (predSet.has(g)) trTp++; else trFn++;
        }
        for (const p of predSet) {
          if (!goldSet.has(p)) trFp++;
        }
      }
      const tpP = trTp + trFp > 0 ? trTp / (trTp + trFp) : 0;
      const tpR = trTp + trFn > 0 ? trTp / (trTp + trFn) : 0;
      const tpF1 = tpP + tpR > 0 ? (2 * tpP * tpR) / (tpP + tpR) : 0;
      transformerRow = {
        modelKey: 'transformer_xlmr',
        modelName: 'Transformer (FastAPI Multilingual)',
        available: true,
        statusMessage: 'Evaluated via live FastAPI service',
        aspectSentimentAccuracy: trCls.accuracy,
        aspectSentimentMacroF1: trCls.macroF1,
        aspectSentimentWeightedF1: trCls.weightedF1,
        aspectExtractionF1: Number(tpF1.toFixed(4)),
        languageAccuracy: null,
        ece: trCal.ece,
        reviewsPerSec: Number(((trCache.size / trElapsedMs) * 1000).toFixed(1)),
        avgLatencyMs: Number((trElapsedMs / Math.max(1, trCache.size)).toFixed(3)),
        p95LatencyMs: Number(computePercentile(trSorted, 0.95).toFixed(3)),
        accuracyCI95: trCI.accuracyCI95,
        macroF1CI95: trCI.macroF1CI95,
      };
    } catch (err) {
      transformerRow.statusMessage = `not evaluated (FastAPI error: ${err instanceof Error ? err.message : 'unavailable'})`;
    }
  }

  const lexSentiment = computeClassification(lexPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels);
  const svmSentiment = computeClassification(svmPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels);
  const lexLangAcc = lexLangPairs.length > 0 ? computeClassification(lexLangPairs).accuracy : null;

  const emotionSummary = computeClassification(
    hasEmotionColumn
      ? propPairs
          .filter((p) => p.row.emotion && p.row.emotion.trim())
          .map((p) => ({ trueLabel: p.row.emotion!.trim(), predLabel: p.emotionPred }))
      : [],
    undefined,
    hasEmotionColumn ? null : 'No gold emotion column in Aspect_Key.csv. Emotion evaluation activates when an emotion label column is mapped.'
  );

  // Mixed-sentiment subset
  const mixedReviewIds = new Set<string>();
  const sentsByReview = new Map<string, Set<string>>();
  for (const r of testRows) {
    const s = sentsByReview.get(r.reviewId) ?? new Set<string>();
    s.add(normalizeSentiment(r.sentiment));
    sentsByReview.set(r.reviewId, s);
  }
  for (const [id, set] of sentsByReview.entries()) {
    if (set.size >= 2) mixedReviewIds.add(id);
  }
  const mixedPairs = propPairs.filter((p) => mixedReviewIds.has(p.row.reviewId));
  const mixedSummary = computeClassification(
    mixedPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })),
    sentLabels
  );

  // Bootstrap 95% CIs & McNemar tests
  const lexCI = computeBootstrapCIs(lexPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels, bootstrapResamples, splitSeed + 1);
  const svmCI = computeBootstrapCIs(svmPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels, bootstrapResamples, splitSeed + 2);
  const propCI = computeBootstrapCIs(propPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels, bootstrapResamples, splitSeed);

  const propCorrectArr = propPairs.map((p) => p.trueLabel === p.predLabel);
  const lexCorrectArr = lexPairs.map((p) => p.trueLabel === p.predLabel);
  const svmCorrectArr = svmPairs.map((p) => p.trueLabel === p.predLabel);
  const mcnemarVsLexicon = computeMcNemarTest(propCorrectArr, lexCorrectArr, 'baseline_lexicon', 'Baseline 1: Lexicon');
  const mcnemarVsSvm = computeMcNemarTest(propCorrectArr, svmCorrectArr, 'baseline_tfidf_svm', 'Baseline 2: TF-IDF + SVM');

  // Per-language metrics with < 30 guard & CIs
  const byLang = new Map<string, typeof propPairs>();
  for (const p of propPairs) {
    const key = hasLanguageColumn && p.row.language ? normalizeLangCode(p.row.language) : p.langPred;
    const list = byLang.get(key) ?? [];
    list.push(p);
    byLang.set(key, list);
  }
  const perLanguage: PerLanguageMetric[] = Array.from(byLang.entries()).map(([lang, list]) => {
    const pairs = list.map((x) => ({ trueLabel: x.trueLabel, predLabel: x.predLabel }));
    const cls = computeClassification(pairs, sentLabels);
    const hitRate = list.filter((x) => x.aspectFound).length / Math.max(1, list.length);
    const sliceCal = computeCalibration(list.map((x) => ({ correct: x.trueLabel === x.predLabel, confidence: x.conf })));
    const sliceCI = computeBootstrapCIs(pairs, sentLabels, Math.min(bootstrapResamples, 500), splitSeed + 10);
    const insufficient = list.length < MIN_SLICE_SAMPLE;
    return {
      language: lang,
      sampleCount: list.length,
      insufficientSample: insufficient,
      note: insufficient ? `insufficient sample (n=${list.length})` : null,
      aspectSentimentAccuracy: cls.accuracy,
      aspectSentimentMacroF1: cls.macroF1,
      aspectSentimentWeightedF1: cls.weightedF1,
      macroPrecision: cls.macroPrecision,
      macroRecall: cls.macroRecall,
      aspectExtractionF1: Number(hitRate.toFixed(4)),
      ece: sliceCal.ece,
      accuracyCI95: sliceCI.accuracyCI95,
      macroF1CI95: sliceCI.macroF1CI95,
    };
  });

  // Per-product metrics with < 30 guard & CIs
  const byProduct = new Map<string, typeof propPairs>();
  for (const p of propPairs) {
    const key = hasProductColumn && p.row.product?.trim() ? p.row.product.trim() : 'Unspecified Product';
    const list = byProduct.get(key) ?? [];
    list.push(p);
    byProduct.set(key, list);
  }
  const perProduct: PerProductMetric[] = Array.from(byProduct.entries()).map(([product, list]) => {
    const pairs = list.map((x) => ({ trueLabel: x.trueLabel, predLabel: x.predLabel }));
    const cls = computeClassification(pairs, sentLabels);
    const hitRate = list.filter((x) => x.aspectFound).length / Math.max(1, list.length);
    const sliceCal = computeCalibration(list.map((x) => ({ correct: x.trueLabel === x.predLabel, confidence: x.conf })));
    const sliceCI = computeBootstrapCIs(pairs, sentLabels, Math.min(bootstrapResamples, 500), splitSeed + 20);
    const insufficient = list.length < MIN_SLICE_SAMPLE;
    return {
      product,
      sampleCount: list.length,
      insufficientSample: insufficient,
      note: insufficient ? `insufficient sample (n=${list.length})` : null,
      aspectSentimentAccuracy: cls.accuracy,
      aspectSentimentMacroF1: cls.macroF1,
      aspectSentimentWeightedF1: cls.weightedF1,
      macroPrecision: cls.macroPrecision,
      macroRecall: cls.macroRecall,
      aspectExtractionF1: Number(hitRate.toFixed(4)),
      ece: sliceCal.ece,
      accuracyCI95: sliceCI.accuracyCI95,
      macroF1CI95: sliceCI.macroF1CI95,
    };
  });

  // Calibration
  const lexCal = computeCalibration(lexPairs.map((p) => ({ correct: p.trueLabel === p.predLabel, confidence: p.conf })));
  const svmCal = computeCalibration(svmPairs.map((p) => ({ correct: p.trueLabel === p.predLabel, confidence: p.conf })));

  // Optional k-fold stratified cross-validation
  let crossValidation: CvFoldSummary | null = null;
  const requestedFolds = params.cvFolds && params.cvFolds >= 2 ? Math.min(10, Math.floor(params.cvFolds)) : null;
  if (requestedFolds) {
    const uniqueCount = new Set(validRows.map((r) => r.reviewId)).size;
    const effectiveFolds = Math.min(requestedFolds, Math.max(2, uniqueCount));
    const assignments = makeFoldAssignments(validRows, effectiveFolds, splitSeed);
    const perFold: CvFoldSummary['perFold'] = [];
    for (let f = 0; f < effectiveFolds; f++) {
      const fTest = validRows.filter((r) => assignments.get(r.reviewId) === f);
      if (fTest.length === 0) continue;
      const out = await evalProposedOnRows(fTest, ablation, hasLanguageColumn, hasProductColumn);
      perFold.push({
        fold: f + 1,
        testRows: fTest.length,
        accuracy: out.sentiment.accuracy,
        macroF1: out.sentiment.macroF1,
      });
    }
    const mean = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
    const std = (arr: number[], m: number) =>
      Math.sqrt(arr.reduce((s, x) => s + Math.pow(x - m, 2), 0) / Math.max(1, arr.length));
    const accs = perFold.map((x) => x.accuracy);
    const f1s = perFold.map((x) => x.macroF1);
    const accM = mean(accs);
    const f1M = mean(f1s);
    crossValidation = {
      folds: perFold.length,
      seed: splitSeed,
      accuracyMean: Number(accM.toFixed(4)),
      accuracyStd: Number(std(accs, accM).toFixed(4)),
      macroF1Mean: Number(f1M.toFixed(4)),
      macroF1Std: Number(std(f1s, f1M).toFixed(4)),
      perFold,
    };
  }

  // Optional one-click ablation matrix
  const ablationMatrix = params.runAllAblations
    ? await runAblationMatrix({ testRows, hasLanguageColumn, hasProductColumn })
    : null;

  // Error analysis
  const errorAnalysis: ErrorAnalysisRow[] = propPairs
    .filter((p) => p.trueLabel !== p.predLabel)
    .slice(0, 60)
    .map((p) => ({
      reviewId: p.row.reviewId,
      reviewText: p.row.reviewText,
      aspect: p.row.aspect,
      language: hasLanguageColumn && p.row.language ? normalizeLangCode(p.row.language) : p.langPred,
      product: p.row.product || undefined,
      trueLabel: p.trueLabel,
      predictedLabel: p.predLabel,
      confidence: Number(p.conf.toFixed(3)),
      reason: diagnoseErrorReason(
        p.row.reviewText,
        hasLanguageColumn && p.row.language ? normalizeLangCode(p.row.language) : p.langPred,
        p.aspectFound,
        p.conf
      ),
    }));

  const comparison: ModelComparisonRow[] = [
    {
      modelKey: 'baseline_lexicon',
      modelName: 'Baseline 1: Lexicon (Existing Engine)',
      available: true,
      statusMessage: null,
      aspectSentimentAccuracy: lexSentiment.accuracy,
      aspectSentimentMacroF1: lexSentiment.macroF1,
      aspectSentimentWeightedF1: lexSentiment.weightedF1,
      aspectExtractionF1: Number(lexExtF1.toFixed(4)),
      languageAccuracy: lexLangAcc,
      ece: lexCal.ece,
      reviewsPerSec: Number(((lexCache.size / lexElapsedMs) * 1000).toFixed(1)),
      avgLatencyMs: Number((lexElapsedMs / Math.max(1, lexCache.size)).toFixed(3)),
      p95LatencyMs: Number(computePercentile(lexSortedLat, 0.95).toFixed(3)),
      accuracyCI95: lexCI.accuracyCI95,
      macroF1CI95: lexCI.macroF1CI95,
    },
    {
      modelKey: 'baseline_tfidf_svm',
      modelName: 'Baseline 2: TF-IDF + Linear SVM',
      available: true,
      statusMessage: null,
      aspectSentimentAccuracy: svmSentiment.accuracy,
      aspectSentimentMacroF1: svmSentiment.macroF1,
      aspectSentimentWeightedF1: svmSentiment.weightedF1,
      aspectExtractionF1: 0,
      languageAccuracy: null,
      ece: svmCal.ece,
      reviewsPerSec: Number(((testRows.length / svmElapsedMs) * 1000).toFixed(1)),
      avgLatencyMs: Number((svmElapsedMs / Math.max(1, testRows.length)).toFixed(3)),
      p95LatencyMs: Number(computePercentile(svmSortedLat, 0.95).toFixed(3)),
      accuracyCI95: svmCI.accuracyCI95,
      macroF1CI95: svmCI.macroF1CI95,
    },
    {
      modelKey: 'proposed_hybrid',
      modelName: `Proposed: Hybrid Pipeline${ablation.disableLanguageId || ablation.disableFallback || ablation.disableSarcasm ? ' (Ablated)' : ''}`,
      available: true,
      statusMessage: null,
      aspectSentimentAccuracy: propSentiment.accuracy,
      aspectSentimentMacroF1: propSentiment.macroF1,
      aspectSentimentWeightedF1: propSentiment.weightedF1,
      aspectExtractionF1: propExt.f1,
      languageAccuracy: langDetection.available ? langDetection.accuracy : null,
      ece: propCal.ece,
      reviewsPerSec: performanceProfile.reviewsPerSec,
      avgLatencyMs: performanceProfile.avgLatencyMs,
      p95LatencyMs: performanceProfile.p95LatencyMs,
      accuracyCI95: propCI.accuracyCI95,
      macroF1CI95: propCI.macroF1CI95,
    },
    transformerRow,
  ];

  const evaluatedAt = new Date().toISOString();
  const insufficientSampleOverall = testRows.length < MIN_SLICE_SAMPLE;

  return {
    evaluated: true,
    datasetName: params.datasetName,
    isSynthetic: params.isSynthetic,
    modelVersion: `${PIPELINE_VERSION} (base: ${MODEL_VERSION})`,
    evaluatedAt,
    ablation,
    totalRows: validRows.length,
    trainRows: trainRows.length,
    testRows: testRows.length,
    trainReviewCount: trainIdSet.size,
    testReviewCount: testIdSet.size,
    hasLanguageColumn,
    hasEmotionColumn,
    hasProductColumn,
    availableProducts,
    config: {
      splitSeed,
      confidenceThreshold,
      datasetHash,
      productFilter: productFilterClean,
      cvFolds: crossValidation ? crossValidation.folds : null,
      bootstrapResamples,
      minSliceSampleSize: MIN_SLICE_SAMPLE,
      modelVersions: {
        pipeline: PIPELINE_VERSION,
        ruleEngine: MODEL_VERSION,
        transformerStatus: transformerRow.statusMessage || 'available',
      },
      evaluatedAt,
    },
    insufficientSampleOverall,
    sampleNote: insufficientSampleOverall ? `insufficient sample (n=${testRows.length})` : null,
    comparison,
    languageDetection: langDetection,
    aspectExtraction: propExt,
    aspectSentiment: propSentiment,
    emotion: emotionSummary,
    mixedSentiment: {
      reviewCount: mixedReviewIds.size,
      sampleCount: mixedPairs.length,
      accuracy: mixedSummary.accuracy,
      macroF1: mixedSummary.macroF1,
    },
    perLanguage,
    perProduct,
    calibration: propCal,
    performance: performanceProfile,
    baselineLexiconSentiment: lexSentiment,
    baselineSvmSentiment: svmSentiment,
    statisticalTests: {
      mcnemarVsLexicon,
      mcnemarVsSvm,
      proposedAccuracyCI95: propCI.accuracyCI95,
      proposedMacroF1CI95: propCI.macroF1CI95,
    },
    crossValidation,
    ablationMatrix,
    transformerStatus: {
      available: Boolean(transformerRow.available),
      message: transformerRow.statusMessage || (transformerRow.available ? 'Available' : 'Not evaluated'),
    },
    errorAnalysis,
  };
}
