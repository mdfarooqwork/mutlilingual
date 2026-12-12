import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { analyzeReviewText, MODEL_VERSION } from './nlpEngine.ts';
import type {
  AppSettings,
  DatasetRecord,
  EvaluationMetrics,
  FilterParams,
  ProcessingJob,
  ReviewRecord,
  TaxonomyDomain,
} from './types.ts';

// ---------------------------------------------------------------------------
// Safe RFC-4180 CSV parser (no eval, handles quoted commas & newlines)
// ---------------------------------------------------------------------------
export function parseCsv(content: string): { headers: string[]; rows: Record<string, string>[] } {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = content.replace(/^\uFEFF/, ''); // strip BOM

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      current.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      current.push(field.trim());
      if (current.some((c) => c.length > 0)) rows.push(current);
      current = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      current.push(field.trim());
      if (current.some((c) => c.length > 0)) rows.push(current);
      current = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || current.length > 0) {
    current.push(field.trim());
    if (current.some((c) => c.length > 0)) rows.push(current);
  }

  if (rows.length === 0) return { headers: [], rows: [] };
  const headers = rows[0].map((h) => h.trim());
  const objects = rows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows: objects };
}

// Auto-detect semantic column mapping
const COLUMN_SYNONYMS: Record<string, string[]> = {
  reviewText: ['review', 'review_text', 'text', 'comment', 'feedback', 'body', 'content', 'message', 'remarks'],
  rating: ['rating', 'stars', 'star_rating', 'score', 'overall_rating'],
  productName: ['product', 'product_name', 'item', 'title', 'name', 'service', 'model'],
  category: ['category', 'domain', 'type', 'department', 'group'],
  brand: ['brand', 'manufacturer', 'vendor', 'company', 'seller'],
  reviewDate: ['date', 'review_date', 'created_at', 'timestamp', 'time', 'posted_at'],
  externalId: ['review_id', 'id', 'external_id', 'uid'],
  language: ['language', 'lang', 'locale'],
  location: ['location', 'city', 'country', 'region'],
  verifiedPurchase: ['verified', 'verified_purchase', 'is_verified'],
  source: ['source', 'platform', 'channel'],
};

export function autoDetectColumns(headers: string[]): Record<string, string | null> {
  const lowerMap = new Map(headers.map((h) => [h.toLowerCase().trim(), h]));
  const mapping: Record<string, string | null> = {};

  for (const [target, synonyms] of Object.entries(COLUMN_SYNONYMS)) {
    let found: string | null = null;
    for (const s of synonyms) {
      if (lowerMap.has(s)) {
        found = lowerMap.get(s)!;
        break;
      }
    }
    if (!found) {
      for (const h of headers) {
        const lh = h.toLowerCase();
        if (synonyms.some((s) => lh.includes(s))) {
          found = h;
          break;
        }
      }
    }
    mapping[target] = found;
  }

  return mapping;
}

function parseRealDate(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const s = raw.trim();
  // Match YYYY-MM-DD or ISO timestamps
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const d = new Date(s.slice(0, 10) + 'T00:00:00Z');
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 1995 && d.getUTCFullYear() <= 2100) {
    return d.toISOString().slice(0, 10);
  }
  return null;
}

function slugifyId(prefix: string, name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${prefix}-${slug || 'item'}`;
}

export class InsightLensStore {
  datasets = new Map<string, DatasetRecord>();
  reviewsByDataset = new Map<string, ReviewRecord[]>();
  jobs = new Map<string, ProcessingJob>();
  activeDatasetId: string | null = null;
  lastEvaluation: EvaluationMetrics = {
    evaluated: false,
    statusMessage: 'Not evaluated: upload a ground-truth labeled CSV or JSON dataset to compute real metrics.',
    evaluatedAt: null,
    datasetName: null,
    sampleCount: 0,
    task: null,
    labels: [],
    accuracy: null,
    macroPrecision: null,
    macroRecall: null,
    macroF1: null,
    weightedF1: null,
    perClass: [],
    confusionMatrix: [],
    misclassifiedSamples: [],
    engineUsed: 'express_hybrid_clause_absa',
    modelVersion: MODEL_VERSION,
  };

  settings: AppSettings = {
    theme: 'light',
    defaultDomain: 'auto',
    minMentionsForRecommendation: 3,
    confidenceThreshold: 0.45,
    fastApiUrl: process.env.FASTAPI_NLP_URL || 'http://localhost:8000',
    fastApiConnected: false,
    activeEngine: 'express_hybrid_clause_absa',
    mysqlConfigured: Boolean(process.env.MYSQL_HOST && process.env.MYSQL_PASSWORD),
  };

  ingestRows(params: {
    name: string;
    filename: string;
    isDemo: boolean;
    domain: TaxonomyDomain;
    headers: string[];
    rows: Record<string, string>[];
    columnMapping?: Record<string, string | null>;
    notes?: string;
  }): { dataset: DatasetRecord; job: ProcessingJob } {
    const maxRows = Number(process.env.DATASET_MAX_ROWS || 50000);
    const datasetId = `ds-${crypto.randomUUID().slice(0, 8)}`;
    const jobId = `job-${crypto.randomUUID().slice(0, 8)}`;
    const mapping = params.columnMapping ?? autoDetectColumns(params.headers);
    const textCol = mapping.reviewText;

    const job: ProcessingJob = {
      id: jobId,
      datasetId,
      status: 'running',
      totalRows: Math.min(params.rows.length, maxRows),
      processedRows: 0,
      skippedUnchangedRows: 0,
      errorCount: 0,
      batchSize: 250,
      lastOffset: 0,
      rowsPerSec: 0,
      etaSeconds: null,
      errorLog: [],
      modelVersion: MODEL_VERSION,
      startedAt: new Date().toISOString(),
      completedAt: null,
      message: 'Analyzing reviews with clause-level ABSA engine...',
    };
    this.jobs.set(jobId, job);

    const seenHashes = new Set<string>();
    const processed: ReviewRecord[] = [];
    const productSet = new Set<string>();
    const langSet = new Set<string>();
    let invalidRowCount = 0;
    let duplicateRowCount = 0;
    let dateMin: string | null = null;
    let dateMax: string | null = null;

    const limitedRows = params.rows.slice(0, maxRows);

    for (let i = 0; i < limitedRows.length; i++) {
      const row = limitedRows[i];
      const rawText = (textCol ? row[textCol] : '') || '';
      const trimmed = rawText.trim();
      if (!trimmed) {
        invalidRowCount += 1;
        job.errorCount += 1;
        continue;
      }

      const productName =
        ((mapping.productName ? row[mapping.productName] : '') || '').trim() || 'General Product';
      const category =
        ((mapping.category ? row[mapping.category] : '') || '').trim() || 'General';
      const brand = ((mapping.brand ? row[mapping.brand] : '') || '').trim() || null;
      const source =
        ((mapping.source ? row[mapping.source] : '') || '').trim() ||
        (params.isDemo ? 'Demo CSV' : 'CSV Upload');
      const externalId = ((mapping.externalId ? row[mapping.externalId] : '') || '').trim() || null;
      const location = ((mapping.location ? row[mapping.location] : '') || '').trim() || null;

      const rawRating = mapping.rating ? row[mapping.rating] : '';
      let rating: number | null = null;
      if (rawRating !== undefined && rawRating !== '') {
        const parsed = Number(rawRating);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 5) {
          rating = parsed;
        }
      }

      const realDate = parseRealDate(mapping.reviewDate ? row[mapping.reviewDate] : undefined);
      if (realDate) {
        if (!dateMin || realDate < dateMin) dateMin = realDate;
        if (!dateMax || realDate > dateMax) dateMax = realDate;
      }

      const dedupKey = crypto
        .createHash('sha1')
        .update(`${productName.toLowerCase()}::${trimmed.toLowerCase()}`)
        .digest('hex');
      const isDuplicate = seenHashes.has(dedupKey);
      if (isDuplicate) duplicateRowCount += 1;
      seenHashes.add(dedupKey);

      const rawVerified = ((mapping.verifiedPurchase ? row[mapping.verifiedPurchase] : '') || '')
        .trim()
        .toLowerCase();
      const verifiedPurchase =
        rawVerified === 'true' || rawVerified === '1' || rawVerified === 'yes'
          ? true
          : rawVerified === 'false' || rawVerified === '0' || rawVerified === 'no'
          ? false
          : null;

      // Run strictly text-based clause ABSA (rating never affects aspect sentiment!)
      const analysis = analyzeReviewText(trimmed, {
        rating,
        domain: params.domain,
      });

      const productId = slugifyId('prod', productName);
      productSet.add(productId);
      langSet.add(analysis.language.name);

      processed.push({
        id: `${datasetId}-r${i + 1}`,
        datasetId,
        externalId,
        productId,
        productName,
        category,
        brand,
        source,
        reviewDate: realDate,
        hasRealTimestamp: realDate !== null,
        rating,
        originalText: analysis.originalText,
        normalizedText: analysis.normalizedText,
        languageCode: analysis.language.code,
        languageName: analysis.language.name,
        isCodeMixed: analysis.language.isCodeMixed,
        overallSentiment: analysis.overallSentiment,
        overallScore: analysis.overallScore,
        overallConfidence: analysis.overallConfidence,
        primaryEmotion: analysis.emotion.primaryEmotion,
        emotionConfidence: analysis.emotion.confidence,
        emotionUncertain: analysis.emotion.uncertain,
        emotionScores: analysis.emotion.scores,
        aspects: analysis.aspects,
        hasRatingMismatch: analysis.ratingMismatch.hasMismatch,
        analysisEngine: analysis.engine,
        modelVersion: analysis.modelVersion,
        verifiedPurchase,
        location,
        isDuplicate,
      });

      job.processedRows += 1;
    }

    const dataset: DatasetRecord = {
      id: datasetId,
      name: params.name,
      filename: params.filename,
      isDemo: params.isDemo,
      domain: params.domain,
      uploadedAt: new Date().toISOString(),
      rowCount: params.rows.length,
      validRowCount: processed.length,
      invalidRowCount,
      duplicateRowCount,
      hasTimestamps: dateMin !== null,
      dateRangeStart: dateMin,
      dateRangeEnd: dateMax,
      productCount: productSet.size,
      languages: Array.from(langSet).sort(),
      columnsDetected: params.headers,
      columnMapping: mapping,
      analysisEngine: 'express_hybrid_clause_absa',
      status: 'ready',
      notes:
        params.notes ||
        (params.isDemo
          ? 'Demonstration dataset bundled from uploaded F55 multilingual sample_reviews.csv (200 reviews across 6 languages).'
          : 'User-uploaded dataset.'),
    };

    this.datasets.set(datasetId, dataset);
    this.reviewsByDataset.set(datasetId, processed);
    this.activeDatasetId = datasetId;

    job.status = 'completed';
    job.completedAt = new Date().toISOString();
    job.message = `Processed ${processed.length} valid reviews (${duplicateRowCount} duplicates, ${invalidRowCount} empty/invalid rows).`;

    return { dataset, job };
  }

  loadBundledDemoDataset(): { dataset: DatasetRecord; job: ProcessingJob } {
    // Prevent duplicating demo dataset if already loaded
    for (const ds of this.datasets.values()) {
      if (ds.isDemo) {
        this.activeDatasetId = ds.id;
        return {
          dataset: ds,
          job: {
            id: 'job-demo-existing',
            datasetId: ds.id,
            status: 'completed',
            totalRows: ds.rowCount,
            processedRows: ds.validRowCount,
            skippedUnchangedRows: 0,
            errorCount: ds.invalidRowCount,
            batchSize: 250,
            lastOffset: ds.rowCount,
            rowsPerSec: 0,
            etaSeconds: 0,
            errorLog: [],
            modelVersion: MODEL_VERSION,
            startedAt: ds.uploadedAt,
            completedAt: ds.uploadedAt,
            message: 'Demo dataset is already loaded and selected.',
          },
        };
      }
    }

    const candidates = [
      path.resolve(process.cwd(), 'datasets', 'sample', 'sample_reviews.csv'),
      path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'sample_reviews_29cd5cf6.csv'),
    ];

    let csvPath: string | null = null;
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        csvPath = c;
        break;
      }
    }

    if (!csvPath) {
      throw new Error('Bundled demonstration CSV (sample_reviews.csv) not found on disk.');
    }

    const content = fs.readFileSync(csvPath, 'utf-8');
    const { headers, rows } = parseCsv(content);
    return this.ingestRows({
      name: 'Demo: Multilingual Reviews (F55 Sample)',
      filename: 'sample_reviews.csv',
      isDemo: true,
      domain: 'auto',
      headers,
      rows,
    });
  }

  deleteDataset(datasetId: string): boolean {
    if (!this.datasets.has(datasetId)) return false;
    this.datasets.delete(datasetId);
    this.reviewsByDataset.delete(datasetId);
    if (this.activeDatasetId === datasetId) {
      const next = this.datasets.keys().next();
      this.activeDatasetId = next.done ? null : next.value;
    }
    return true;
  }

  getFilteredReviews(filters: FilterParams): ReviewRecord[] {
    const targetId = filters.datasetId || this.activeDatasetId;
    if (!targetId) return [];
    let list = this.reviewsByDataset.get(targetId) ?? [];

    if (filters.productId && filters.productId !== 'all') {
      list = list.filter((r) => r.productId === filters.productId || r.productName === filters.productId);
    }
    if (filters.category && filters.category !== 'all') {
      list = list.filter((r) => r.category.toLowerCase() === filters.category!.toLowerCase());
    }
    if (filters.language && filters.language !== 'all') {
      list = list.filter(
        (r) =>
          r.languageCode === filters.language ||
          r.languageName.toLowerCase() === filters.language!.toLowerCase()
      );
    }
    if (filters.sentiment && filters.sentiment !== 'all') {
      list = list.filter((r) => r.overallSentiment === filters.sentiment);
    }
    if (filters.emotion && filters.emotion !== 'all') {
      list = list.filter((r) => r.primaryEmotion.toLowerCase() === filters.emotion!.toLowerCase());
    }
    if (filters.aspect && filters.aspect !== 'all') {
      const target = filters.aspect.toLowerCase();
      list = list.filter((r) => r.aspects.some((a) => a.aspect.toLowerCase() === target));
    }
    if (filters.ratingMin !== undefined && !Number.isNaN(filters.ratingMin)) {
      list = list.filter((r) => r.rating !== null && r.rating >= filters.ratingMin!);
    }
    if (filters.ratingMax !== undefined && !Number.isNaN(filters.ratingMax)) {
      list = list.filter((r) => r.rating !== null && r.rating <= filters.ratingMax!);
    }
    if (filters.dateFrom) {
      list = list.filter((r) => r.reviewDate !== null && r.reviewDate >= filters.dateFrom!);
    }
    if (filters.dateTo) {
      list = list.filter((r) => r.reviewDate !== null && r.reviewDate <= filters.dateTo!);
    }
    if (filters.mismatchOnly) {
      list = list.filter((r) => r.hasRatingMismatch);
    }
    if (filters.search && filters.search.trim().length > 0) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.originalText.toLowerCase().includes(q) ||
          r.productName.toLowerCase().includes(q) ||
          r.aspects.some((a) => a.aspect.toLowerCase().includes(q) || a.matchedTerm.toLowerCase().includes(q))
      );
    }

    return list;
  }

  getActiveDataset(): DatasetRecord | null {
    if (!this.activeDatasetId) return null;
    return this.datasets.get(this.activeDatasetId) ?? null;
  }
}

export const store = new InsightLensStore();

// Helper to escape CSV cells safely (mitigates CSV formula injection)
export function toCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}
