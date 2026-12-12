import { performance } from 'node:perf_hooks';
import { analyzeReviewText, MODEL_VERSION } from './nlpEngine.ts';
import { PIPELINE_VERSION, RuleBasedProvider } from './nlpPipeline.ts';

export interface AspectKeyRow {
  reviewId: string;
  reviewText: string;
  aspect: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  language?: string;
  emotion?: string;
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

export interface ClassificationSummary {
  available: boolean;
  note: string | null;
  sampleCount: number;
  labels: string[];
  accuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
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
  trueLabel: string;
  predictedLabel: string;
  confidence: number;
  reason: string;
}

export interface ModelComparisonRow {
  modelKey: 'baseline_lexicon' | 'baseline_tfidf_svm' | 'proposed_hybrid';
  modelName: string;
  aspectSentimentAccuracy: number;
  aspectSentimentMacroF1: number;
  aspectSentimentWeightedF1: number;
  aspectExtractionF1: number;
  languageAccuracy: number | null;
  ece: number;
  reviewsPerSec: number;
  avgLatencyMs: number;
}

export interface PerLanguageMetric {
  language: string;
  sampleCount: number;
  aspectSentimentAccuracy: number;
  aspectSentimentMacroF1: number;
  aspectExtractionF1: number;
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
  calibration: {
    ece: number;
    bins: CalibrationBin[];
  };
  performance: PerformanceProfile;
  baselineLexiconSentiment: ClassificationSummary;
  baselineSvmSentiment: ClassificationSummary;
  errorAnalysis: ErrorAnalysisRow[];
}

// ---------------------------------------------------------------------------
// Classification metric helper
// ---------------------------------------------------------------------------
function computeClassification(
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
  const weightedF1 =
    perClass.reduce((s, c) => s + c.f1 * c.support, 0) / Math.max(1, pairs.length);

  return {
    available: true,
    note,
    sampleCount: pairs.length,
    labels,
    accuracy: Number((correct / pairs.length).toFixed(4)),
    macroPrecision: Number(macroPrecision.toFixed(4)),
    macroRecall: Number(macroRecall.toFixed(4)),
    macroF1: Number(macroF1.toFixed(4)),
    weightedF1: Number(weightedF1.toFixed(4)),
    perClass,
    confusionMatrix: matrix,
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
// Helpers: canonical aspect match + ECE calibration + error reason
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
  if (s === 'english' || s === 'en') return 'en';
  if (s === 'hindi' || s === 'hi') return 'hi';
  if (s === 'telugu' || s === 'te') return 'te';
  if (s === 'tamil' || s === 'ta') return 'ta';
  if (s === 'kannada' || s === 'kn') return 'kn';
  if (s === 'malayalam' || s === 'ml') return 'ml';
  if (s === 'marathi' || s === 'mr') return 'mr';
  if (s === 'bengali' || s === 'bn') return 'bn';
  if (s === 'urdu' || s === 'ur') return 'ur';
  return s || 'unknown';
}

function computeCalibration(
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
  if (/n't|\bnot\b|\bnever\b/i.test(text)) return 'Negation scope or double-negative nuance';
  if (language.includes('-en')) return `Code-mixed language (${language}) phrasing nuance`;
  if (confidence < 0.55) return 'Low model confidence (< 55%)';
  return 'Mixed-clause polarity or implicit sentiment expression';
}

function hashSplitKey(reviewId: string): number {
  let h = 0;
  for (let i = 0; i < reviewId.length; i++) {
    h = (h * 31 + reviewId.charCodeAt(i)) >>> 0;
  }
  return h % 10;
}

// ---------------------------------------------------------------------------
// Main Evaluation Entry Point
// ---------------------------------------------------------------------------
export async function runFullAspectEvaluation(params: {
  rows: AspectKeyRow[];
  datasetName: string;
  isSynthetic: boolean;
  ablation?: Partial<AblationConfig>;
}): Promise<FullAspectEvaluationReport> {
  const ablation: AblationConfig = {
    disableLanguageId: Boolean(params.ablation?.disableLanguageId),
    disableFallback: Boolean(params.ablation?.disableFallback),
    disableSarcasm: Boolean(params.ablation?.disableSarcasm),
  };

  const validRows = params.rows.filter(
    (r) => r.reviewText.trim().length > 0 && r.aspect.trim().length > 0
  );
  if (validRows.length === 0) {
    throw new Error('No valid aspect-level evaluation rows found. Map review_text, aspect, and sentiment columns.');
  }

  // Deterministic 70/30 split grouped by review_id
  const uniqueReviewIds = Array.from(new Set(validRows.map((r) => r.reviewId)));
  const testIdSet = new Set<string>();
  const trainIdSet = new Set<string>();
  for (const id of uniqueReviewIds) {
    if (hashSplitKey(id) < 3) testIdSet.add(id);
    else trainIdSet.add(id);
  }
  // Ensure neither split is empty on tiny datasets
  if (testIdSet.size === 0 || trainIdSet.size === 0) {
    testIdSet.clear();
    trainIdSet.clear();
    uniqueReviewIds.forEach((id, i) => {
      if (i % 3 === 0) testIdSet.add(id);
      else trainIdSet.add(id);
    });
  }

  const trainRows = validRows.filter((r) => trainIdSet.has(r.reviewId));
  const testRows = validRows.filter((r) => testIdSet.has(r.reviewId));

  const hasLanguageColumn = validRows.some((r) => Boolean(r.language && r.language.trim()));
  const hasEmotionColumn = validRows.some((r) => Boolean(r.emotion && r.emotion.trim()));

  // Fit Baseline 2: TF-IDF + Linear SVM on train split (text + aspect concatenated)
  const svmStart = performance.now();
  const svm = new TfIdfLinearSvm();
  svm.fit(
    trainRows.map((r) => ({
      text: `${r.reviewText} aspect_${normalizeAspectName(r.aspect)}`,
      label: normalizeSentiment(r.sentiment),
    }))
  );
  const svmPairs: Array<{ trueLabel: string; predLabel: string; conf: number }> = [];
  for (const r of testRows) {
    const p = svm.predict(`${r.reviewText} aspect_${normalizeAspectName(r.aspect)}`);
    svmPairs.push({ trueLabel: normalizeSentiment(r.sentiment), predLabel: p.label, conf: p.confidence });
  }
  const svmElapsedMs = Math.max(0.1, performance.now() - svmStart);

  // Run Baseline 1: Lexicon (existing server/nlpEngine.ts)
  const lexStart = performance.now();
  const lexPairs: Array<{ trueLabel: string; predLabel: string; conf: number }> = [];
  let lexTp = 0, lexFp = 0, lexFn = 0;
  const lexLangPairs: Array<{ trueLabel: string; predLabel: string }> = [];
  const lexCache = new Map<string, ReturnType<typeof analyzeReviewText>>();
  for (const r of testRows) {
    let res = lexCache.get(r.reviewId);
    if (!res) {
      res = analyzeReviewText(r.reviewText, { domain: 'auto' });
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

  // Group gold aspects by review_id for extraction P/R/F1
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

  // Run Proposed Hybrid Engine (respecting ablation toggles!)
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
        // Ablation: bypass sarcasm/nuance layer by calling base lexicon engine directly
        const base = analyzeReviewText(r.reviewText, { domain: 'auto' });
        res = { ...base, nuances: { sarcasm: false, negation: false, comparison: false, priceDisappointment: false, mixedSentiment: false } };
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

  // Aspect extraction P/R/F1 for Proposed Hybrid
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

  const lexExtPrec = lexTp + lexFp > 0 ? lexTp / (lexTp + lexFp) : 0;
  const lexExtRec = lexTp + lexFn > 0 ? lexTp / (lexTp + lexFn) : 0;
  const lexExtF1 = lexExtPrec + lexExtRec > 0 ? (2 * lexExtPrec * lexExtRec) / (lexExtPrec + lexExtRec) : 0;

  const sentLabels = ['negative', 'neutral', 'positive'];
  const lexSentiment = computeClassification(lexPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels);
  const svmSentiment = computeClassification(svmPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels);
  const propSentiment = computeClassification(propPairs.map((p) => ({ trueLabel: p.trueLabel, predLabel: p.predLabel })), sentLabels);

  const langDetection = computeClassification(
    hasLanguageColumn
      ? propPairs
          .filter((p) => p.row.language && p.row.language.trim())
          .map((p) => ({ trueLabel: normalizeLangCode(p.row.language!), predLabel: p.langPred }))
      : [],
    undefined,
    hasLanguageColumn ? null : 'No language column was mapped in Aspect_Key.csv.'
  );

  const lexLangAcc =
    lexLangPairs.length > 0
      ? computeClassification(lexLangPairs).accuracy
      : null;

  const emotionSummary = computeClassification(
    hasEmotionColumn
      ? propPairs
          .filter((p) => p.row.emotion && p.row.emotion.trim())
          .map((p) => ({ trueLabel: p.row.emotion!.trim(), predLabel: p.emotionPred }))
      : [],
    undefined,
    hasEmotionColumn ? null : 'No gold emotion column in Aspect_Key.csv. Emotion evaluation activates when an emotion label column is mapped.'
  );

  // Mixed-sentiment subset (reviews with ≥2 distinct gold aspect sentiments)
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

  // Per-language metrics
  const byLang = new Map<string, typeof propPairs>();
  for (const p of propPairs) {
    const key = hasLanguageColumn && p.row.language ? normalizeLangCode(p.row.language) : p.langPred;
    const list = byLang.get(key) ?? [];
    list.push(p);
    byLang.set(key, list);
  }
  const perLanguage: PerLanguageMetric[] = Array.from(byLang.entries()).map(([lang, list]) => {
    const cls = computeClassification(list.map((x) => ({ trueLabel: x.trueLabel, predLabel: x.predLabel })), sentLabels);
    const hitRate = list.filter((x) => x.aspectFound).length / Math.max(1, list.length);
    return {
      language: lang,
      sampleCount: list.length,
      aspectSentimentAccuracy: cls.accuracy,
      aspectSentimentMacroF1: cls.macroF1,
      aspectExtractionF1: Number(hitRate.toFixed(4)),
    };
  });

  // Calibration (ECE)
  const propCal = computeCalibration(propPairs.map((p) => ({ correct: p.trueLabel === p.predLabel, confidence: p.conf })));
  const lexCal = computeCalibration(lexPairs.map((p) => ({ correct: p.trueLabel === p.predLabel, confidence: p.conf })));
  const svmCal = computeCalibration(svmPairs.map((p) => ({ correct: p.trueLabel === p.predLabel, confidence: p.conf })));

  // Error analysis
  const errorAnalysis: ErrorAnalysisRow[] = propPairs
    .filter((p) => p.trueLabel !== p.predLabel)
    .slice(0, 60)
    .map((p) => ({
      reviewId: p.row.reviewId,
      reviewText: p.row.reviewText,
      aspect: p.row.aspect,
      language: hasLanguageColumn && p.row.language ? normalizeLangCode(p.row.language) : p.langPred,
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

  // Performance profile
  const sortedLat = [...latencies].sort((a, b) => a - b);
  const avgLat = sortedLat.length > 0 ? sortedLat.reduce((a, b) => a + b, 0) / sortedLat.length : 0;
  const p95Lat = sortedLat.length > 0 ? sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))] : 0;
  const performanceProfile: PerformanceProfile = {
    reviewsEvaluated: propCache.size,
    totalMs: Number(propElapsedMs.toFixed(2)),
    reviewsPerSec: Number(((propCache.size / propElapsedMs) * 1000).toFixed(1)),
    avgLatencyMs: Number(avgLat.toFixed(3)),
    p95LatencyMs: Number(p95Lat.toFixed(3)),
    heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
    rssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
    cpuUserMs: Number((cpuDiff.user / 1000).toFixed(1)),
    cpuSystemMs: Number((cpuDiff.system / 1000).toFixed(1)),
  };

  const comparison: ModelComparisonRow[] = [
    {
      modelKey: 'baseline_lexicon',
      modelName: 'Baseline 1: Lexicon (Existing Engine)',
      aspectSentimentAccuracy: lexSentiment.accuracy,
      aspectSentimentMacroF1: lexSentiment.macroF1,
      aspectSentimentWeightedF1: lexSentiment.weightedF1,
      aspectExtractionF1: Number(lexExtF1.toFixed(4)),
      languageAccuracy: lexLangAcc,
      ece: lexCal.ece,
      reviewsPerSec: Number(((lexCache.size / lexElapsedMs) * 1000).toFixed(1)),
      avgLatencyMs: Number((lexElapsedMs / Math.max(1, lexCache.size)).toFixed(3)),
    },
    {
      modelKey: 'baseline_tfidf_svm',
      modelName: 'Baseline 2: TF-IDF + Linear SVM',
      aspectSentimentAccuracy: svmSentiment.accuracy,
      aspectSentimentMacroF1: svmSentiment.macroF1,
      aspectSentimentWeightedF1: svmSentiment.weightedF1,
      aspectExtractionF1: 0,
      languageAccuracy: null,
      ece: svmCal.ece,
      reviewsPerSec: Number(((testRows.length / svmElapsedMs) * 1000).toFixed(1)),
      avgLatencyMs: Number((svmElapsedMs / Math.max(1, testRows.length)).toFixed(3)),
    },
    {
      modelKey: 'proposed_hybrid',
      modelName: `Proposed: Hybrid Pipeline${ablation.disableLanguageId || ablation.disableFallback || ablation.disableSarcasm ? ' (Ablated)' : ''}`,
      aspectSentimentAccuracy: propSentiment.accuracy,
      aspectSentimentMacroF1: propSentiment.macroF1,
      aspectSentimentWeightedF1: propSentiment.weightedF1,
      aspectExtractionF1: Number(extF1.toFixed(4)),
      languageAccuracy: langDetection.available ? langDetection.accuracy : null,
      ece: propCal.ece,
      reviewsPerSec: performanceProfile.reviewsPerSec,
      avgLatencyMs: performanceProfile.avgLatencyMs,
    },
  ];

  return {
    evaluated: true,
    datasetName: params.datasetName,
    isSynthetic: params.isSynthetic,
    modelVersion: `${PIPELINE_VERSION} (base: ${MODEL_VERSION})`,
    evaluatedAt: new Date().toISOString(),
    ablation,
    totalRows: validRows.length,
    trainRows: trainRows.length,
    testRows: testRows.length,
    trainReviewCount: trainIdSet.size,
    testReviewCount: testIdSet.size,
    hasLanguageColumn,
    hasEmotionColumn,
    comparison,
    languageDetection: langDetection,
    aspectExtraction: {
      sampleReviews: goldAspectsByReview.size,
      truePositives: propTp,
      falsePositives: propFp,
      falseNegatives: propFn,
      precision: Number(extPrec.toFixed(4)),
      recall: Number(extRec.toFixed(4)),
      f1: Number(extF1.toFixed(4)),
    },
    aspectSentiment: propSentiment,
    emotion: emotionSummary,
    mixedSentiment: {
      reviewCount: mixedReviewIds.size,
      sampleCount: mixedPairs.length,
      accuracy: mixedSummary.accuracy,
      macroF1: mixedSummary.macroF1,
    },
    perLanguage,
    calibration: propCal,
    performance: performanceProfile,
    baselineLexiconSentiment: lexSentiment,
    baselineSvmSentiment: svmSentiment,
    errorAnalysis,
  };
}
