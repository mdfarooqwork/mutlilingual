import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeAspectAggregates,
  computeEmotionSummary,
  computeProductSummaries,
  computeRecommendations,
  computeSentimentSummary,
  computeTrends,
  runEvaluation,
} from './server/analytics.ts';
import * as XLSX from 'xlsx';
import {
  runFullAspectEvaluation,
  type AblationConfig,
  type AspectKeyRow,
  type FullAspectEvaluationReport,
} from './server/evaluationEngine.ts';
import {
  computeAspectRelationships,
  computeEmergingIssues,
  computeExecutiveIntelligence,
  computeRootCauses,
} from './server/intelligence.ts';
import {
  computeMultilingualIntelligence,
  computeProductComparison,
  computeReviewIntegrity,
} from './server/advancedAnalytics.ts';
import { askInsightLens } from './server/askEngine.ts';
import { db, DEFAULT_WORKSPACE_ID } from './server/db.ts';
import { jobWorker } from './server/jobWorker.ts';
import {
  listTaxonomyDomains,
  MODEL_VERSION,
} from './server/nlpEngine.ts';
import { hybridPipeline } from './server/nlpPipeline.ts';
import { autoDetectColumns, parseCsv, toCsvCell } from './server/store.ts';
import type { ActionItem, AppSettings, FilterParams, NlpEngineMode, TaxonomyDomain } from './server/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

function parseFilters(req: Request): FilterParams {
  const q = req.query;
  const num = (v: unknown): number | undefined => {
    if (typeof v !== 'string' || v.trim() === '') return undefined;
    const n = Number(v);
    return Number.isNaN(n) ? undefined : n;
  };
  return {
    datasetId: typeof q.datasetId === 'string' && q.datasetId ? q.datasetId : undefined,
    productId: typeof q.productId === 'string' && q.productId ? q.productId : undefined,
    category: typeof q.category === 'string' && q.category ? q.category : undefined,
    language: typeof q.language === 'string' && q.language ? q.language : undefined,
    sentiment: typeof q.sentiment === 'string' && q.sentiment ? q.sentiment : undefined,
    emotion: typeof q.emotion === 'string' && q.emotion ? q.emotion : undefined,
    aspect: typeof q.aspect === 'string' && q.aspect ? q.aspect : undefined,
    ratingMin: num(q.ratingMin),
    ratingMax: num(q.ratingMax),
    dateFrom: typeof q.dateFrom === 'string' && q.dateFrom ? q.dateFrom : undefined,
    dateTo: typeof q.dateTo === 'string' && q.dateTo ? q.dateTo : undefined,
    search: typeof q.search === 'string' ? q.search : undefined,
    mismatchOnly: q.mismatchOnly === 'true',
    page: num(q.page) ?? 1,
    pageSize: Math.min(200, Math.max(5, num(q.pageSize) ?? 25)),
    sortBy: typeof q.sortBy === 'string' ? q.sortBy : undefined,
    sortDir: q.sortDir === 'asc' ? 'asc' : 'desc',
  };
}

async function checkFastApiHealth(url: string): Promise<boolean> {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const resp = await fetch(`${url.replace(/\/$/, '')}/health`, { signal: controller.signal });
    return resp.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function loadPrecomputedSeed(): Promise<{ datasetId: string; count: number; ms: number } | null> {
  const seedPath = path.resolve(process.cwd(), 'seed', 'demo_seed.json');
  if (!fs.existsSync(seedPath)) return null;
  const started = Date.now();
  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8')) as {
    dataset: import('./server/types.ts').DatasetRecord;
    reviews: Array<import('./server/types.ts').ReviewRecord & { textHash: string; mismatchExplanation?: string | null }>;
  };
  await db.insertDataset(raw.dataset);
  for (const rev of raw.reviews) {
    await db.insertReviewWithAnalysis(rev);
  }
  await db.setActiveDatasetId(raw.dataset.id);
  const ms = Date.now() - started;
  console.log(`[Seed] Loaded ${raw.reviews.length} pre-computed demo reviews into DB in ${ms}ms (0 Gemini calls).`);
  return { datasetId: raw.dataset.id, count: raw.reviews.length, ms };
}

const IS_DEMO_MODE = process.env.DEMO_MODE === 'true';

async function startServer() {
  // Initialize persistent SQL database (MySQL 8 primary, disk-persisted SQLite fallback)
  await db.init();
  // Fast pre-computed demo seed on startup when DEMO_MODE=true and DB is empty (no Gemini API calls)
  if (IS_DEMO_MODE) {
    const existing = await db.listDatasets();
    if (existing.length === 0) {
      await loadPrecomputedSeed();
    }
  }
  // Auto-resume any interrupted background ingestion jobs from previous run
  await jobWorker.resumeInterruptedJobs();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50mb' }));

  // Basic security headers & CORS
  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.includes(origin) || origin.includes('localhost'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // -------------------------------------------------------------------------
  // Health & Meta
  // -------------------------------------------------------------------------
  app.get('/api/health', async (_req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const fastApiOk = process.env.RENDER === 'true' ? false : await checkFastApiHealth(settings.fastApiUrl);
    const hasGemini = Boolean(process.env.GEMINI_API_KEY);
    const activeEngine = fastApiOk
      ? 'fastapi_transformer'
      : hasGemini
      ? 'gemini_hybrid'
      : 'rule_based';
    const activeEngineLabel = fastApiOk
      ? 'FastAPI Transformer + Rule-based fallback'
      : hasGemini
      ? 'Rule-based ABSA + Gemini fallback'
      : 'Rule-based ABSA (local, zero ML model load)';
    const dbStatus = await db.getStatus();
    const activeDatasetId = await db.getActiveDatasetId();
    res.json({
      status: 'ok',
      service: 'InsightLens API Gateway',
      demoMode: IS_DEMO_MODE,
      modelVersion: MODEL_VERSION,
      activeEngine,
      activeEngineLabel,
      fastApiConnected: fastApiOk,
      fastApiUrl: settings.fastApiUrl,
      mysqlConfigured: dbStatus.mysqlConfigured,
      dbStatus,
      activeDatasetId,
      datasetCount: dbStatus.tableCounts.datasets,
      domains: listTaxonomyDomains(),
    });
  });

  // -------------------------------------------------------------------------
  // Database Status, Backup & Restore
  // -------------------------------------------------------------------------
  app.get('/api/db/status', async (_req: Request, res: Response) => {
    try {
      const status = await db.getStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to inspect database status.',
      });
    }
  });

  app.get('/api/db/backup', async (_req: Request, res: Response) => {
    try {
      const snapshot = await db.exportBackup();
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="insightlens_backup_${stamp}.json"`);
      res.send(JSON.stringify(snapshot, null, 2));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to export database backup.',
      });
    }
  });

  app.post('/api/db/restore', async (req: Request, res: Response) => {
    try {
      const payload = req.body as Record<string, unknown>;
      if (!payload || typeof payload !== 'object') {
        res.status(400).json({ error: 'Backup JSON payload is required.' });
        return;
      }
      const restoredCounts = await db.restoreBackup(payload);
      const status = await db.getStatus();
      res.json({ restored: true, restoredCounts, status });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to restore database backup.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Dataset Management
  // -------------------------------------------------------------------------
  app.get('/api/datasets', async (_req: Request, res: Response) => {
    const [activeDatasetId, datasets] = await Promise.all([
      db.getActiveDatasetId(),
      db.listDatasets(),
    ]);
    res.json({ activeDatasetId, datasets });
  });

  app.post('/api/datasets/preview', (req: Request, res: Response) => {
    try {
      const { content, format } = req.body as { content?: string; format?: 'csv' | 'json' };
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'File content is required.' });
        return;
      }
      let headers: string[] = [];
      let rows: Record<string, string>[] = [];
      let totalRows = 0;

      if (format === 'json') {
        const parsed = JSON.parse(content);
        if (!Array.isArray(parsed)) {
          res.status(400).json({ error: 'JSON dataset must be an array of review objects.' });
          return;
        }
        totalRows = parsed.length;
        headers = Array.from(
          new Set(parsed.flatMap((obj) => (obj && typeof obj === 'object' ? Object.keys(obj) : [])))
        );
        rows = parsed.slice(0, 50).map((obj) => {
          const r: Record<string, string> = {};
          for (const h of headers) r[h] = obj[h] !== undefined && obj[h] !== null ? String(obj[h]) : '';
          return r;
        });
      } else {
        const parsed = parseCsv(content);
        headers = parsed.headers;
        totalRows = parsed.rows.length;
        rows = parsed.rows.slice(0, 50);
      }
      res.json({
        headers,
        suggestedMapping: autoDetectColumns(headers),
        previewRows: rows.slice(0, 8),
        estimatedTotalRows: totalRows,
      });
    } catch (err) {
      res.status(400).json({
        error: `Failed to parse file: ${err instanceof Error ? err.message : 'Invalid format'}`,
      });
    }
  });

  app.post('/api/datasets/upload', async (req: Request, res: Response) => {
    try {
      const { name, filename, content, format, columnMapping, domain } = req.body as {
        name?: string;
        filename?: string;
        content?: string;
        format?: 'csv' | 'json';
        columnMapping?: Record<string, string | null>;
        domain?: TaxonomyDomain;
      };
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'Dataset content is required.' });
        return;
      }
      const safeName = (name || filename || 'Uploaded Dataset').trim().slice(0, 120);
      const safeFilename = path.basename(filename || 'dataset.csv').slice(0, 120);

      let headers: string[] = [];
      let rows: Record<string, string>[] = [];
      if (format === 'json' || safeFilename.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(content);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          res.status(400).json({ error: 'JSON file must contain a non-empty array of review objects.' });
          return;
        }
        headers = Array.from(
          new Set(parsed.flatMap((obj) => (obj && typeof obj === 'object' ? Object.keys(obj) : [])))
        );
        rows = parsed.map((obj) => {
          const r: Record<string, string> = {};
          for (const h of headers) r[h] = obj[h] !== undefined && obj[h] !== null ? String(obj[h]) : '';
          return r;
        });
      } else {
        const parsed = parseCsv(content);
        headers = parsed.headers;
        rows = parsed.rows;
      }

      if (rows.length === 0) {
        res.status(400).json({ error: 'No rows found in uploaded dataset.' });
        return;
      }

      const effectiveMapping = columnMapping ?? autoDetectColumns(headers);
      if (!effectiveMapping.reviewText) {
        res.status(400).json({
          error: 'Could not identify the review text column. Please map it explicitly before uploading.',
          headers,
        });
        return;
      }

      const settings = await db.getAppSettings();
      const result = await jobWorker.enqueueDatasetJob({
        name: safeName,
        filename: safeFilename,
        isDemo: false,
        domain: domain || settings.defaultDomain,
        headers,
        rows,
        columnMapping: effectiveMapping,
      });

      res.status(202).json(result);
    } catch (err) {
      res.status(400).json({
        error: `Dataset ingestion failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      });
    }
  });

  app.post('/api/datasets/load-demo', async (_req: Request, res: Response) => {
    try {
      const existing = (await db.listDatasets()).find((d) => d.isDemo);
      if (existing) {
        await db.setActiveDatasetId(existing.id);
        res.json({ dataset: existing, job: null, alreadyLoaded: true });
        return;
      }
      // Fast path: load pre-computed /seed/demo_seed.json directly into DB
      const seeded = await loadPrecomputedSeed();
      if (seeded) {
        const ds = await db.getDataset(seeded.datasetId);
        res.json({ dataset: ds, job: null, precomputed: true, loadMs: seeded.ms });
        return;
      }
      const candidates = [
        path.resolve(process.cwd(), 'datasets', 'sample', 'sample_reviews.csv'),
        path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'sample_reviews_29cd5cf6.csv'),
        path.resolve(process.cwd(), 'data', 'sample_reviews.csv'),
      ];
      const demoPath = candidates.find((p) => fs.existsSync(p));
      if (!demoPath) {
        res.status(404).json({ error: 'Bundled sample_reviews.csv not found.' });
        return;
      }
      const content = fs.readFileSync(demoPath, 'utf-8');
      const { headers, rows } = parseCsv(content);
      const result = await jobWorker.enqueueDatasetJob({
        name: 'F55 Multilingual Electronics (Demo Dataset)',
        filename: 'sample_reviews.csv',
        isDemo: true,
        domain: 'electronics',
        headers,
        rows,
        columnMapping: autoDetectColumns(headers),
        notes: 'Bundled F55 multilingual sample dataset (clearly labeled demo).',
      });
      res.status(202).json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load demo dataset.',
      });
    }
  });

  app.post('/api/datasets/:id/select', async (req: Request, res: Response) => {
    const { id } = req.params;
    const ds = await db.getDataset(id);
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    await db.setActiveDatasetId(id);
    res.json({ activeDatasetId: id, dataset: ds });
  });

  app.delete('/api/datasets/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const deleted = await db.deleteDataset(id);
    if (!deleted) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    const activeDatasetId = await db.getActiveDatasetId();
    res.json({ deleted: true, activeDatasetId });
  });

  // -------------------------------------------------------------------------
  // Background Processing Jobs (Pause / Resume / Cancel / Status)
  // -------------------------------------------------------------------------
  app.get('/api/jobs', async (req: Request, res: Response) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const jobs = await db.listJobs(limit);
    res.json({ jobs });
  });

  app.get('/api/jobs/:id', async (req: Request, res: Response) => {
    const job = await db.getJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json(job);
  });

  app.post('/api/jobs/:id/pause', async (req: Request, res: Response) => {
    const job = await jobWorker.pauseJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json(job);
  });

  app.post('/api/jobs/:id/resume', async (req: Request, res: Response) => {
    const job = await jobWorker.resumeJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json(job);
  });

  app.post('/api/jobs/:id/cancel', async (req: Request, res: Response) => {
    const job = await jobWorker.cancelJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json(job);
  });

  // -------------------------------------------------------------------------
  // Overview & Filter Options
  // -------------------------------------------------------------------------
  app.get('/api/overview', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const activeDatasetId = filters.datasetId || (await db.getActiveDatasetId());
    const dataset = activeDatasetId ? await db.getDataset(activeDatasetId) : null;
    const settings = await db.getAppSettings();

    const [reviews, allDatasetReviews] = await Promise.all([
      db.getFilteredReviews(filters),
      activeDatasetId ? db.getFilteredReviews({ datasetId: activeDatasetId }) : Promise.resolve([]),
    ]);

    const sentiment = computeSentimentSummary(reviews);
    const aspects = computeAspectAggregates(reviews);
    const emotions = computeEmotionSummary(reviews);
    const trends = computeTrends(reviews, 'monthly');
    const recommendations = computeRecommendations(reviews, settings.minMentionsForRecommendation);

    const filterOptions = {
      products: Array.from(
        new Map(allDatasetReviews.map((r) => [r.productId, { id: r.productId, name: r.productName }])).values()
      ).sort((a, b) => a.name.localeCompare(b.name)),
      categories: Array.from(new Set(allDatasetReviews.map((r) => r.category))).sort(),
      languages: Array.from(
        new Map(allDatasetReviews.map((r) => [r.languageCode, { code: r.languageCode, name: r.languageName }])).values()
      ).sort((a, b) => a.name.localeCompare(b.name)),
      aspects: Array.from(new Set(allDatasetReviews.flatMap((r) => r.aspects.map((a) => a.aspect)))).sort(),
      emotions: Array.from(new Set(allDatasetReviews.map((r) => r.primaryEmotion))).sort(),
    };

    const aspectMentionCount = reviews.reduce((sum, r) => sum + r.aspects.length, 0);

    res.json({
      dataset,
      filterOptions,
      kpis: {
        totalReviews: reviews.length,
        productCount: new Set(reviews.map((r) => r.productId)).size,
        languageCount: new Set(reviews.map((r) => r.languageCode)).size,
        aspectMentionCount,
        avgRating: sentiment.avgRating,
        positivePct: sentiment.percentages.positive,
        neutralPct: sentiment.percentages.neutral,
        negativePct: sentiment.percentages.negative,
        mixedPct: sentiment.percentages.mixed,
        netSentimentScore: Number((sentiment.percentages.positive - sentiment.percentages.negative).toFixed(1)),
        ratingMismatchCount: sentiment.mismatchCount,
        ratingMismatchPct: sentiment.mismatchPct,
        dominantEmotion: emotions.distribution[0]?.emotion ?? 'Unknown',
      },
      sentiment,
      topAspects: aspects.slice(0, 10),
      emotions: emotions.distribution.slice(0, 8),
      trends,
      topRecommendations: recommendations.slice(0, 5),
    });
  });

  // -------------------------------------------------------------------------
  // Products & Comparison
  // -------------------------------------------------------------------------
  app.get('/api/products', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    res.json({ products: computeProductSummaries(reviews) });
  });

  app.get('/api/products/:id', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const settings = await db.getAppSettings();
    const reviews = await db.getFilteredReviews({ ...filters, productId: req.params.id });
    if (reviews.length === 0) {
      res.status(404).json({ error: 'Product not found in active dataset.' });
      return;
    }
    const products = computeProductSummaries(reviews);
    res.json({
      product: products[0],
      sentiment: computeSentimentSummary(reviews),
      aspects: computeAspectAggregates(reviews),
      emotions: computeEmotionSummary(reviews),
      trends: computeTrends(reviews, 'monthly'),
      recommendations: computeRecommendations(reviews, settings.minMentionsForRecommendation),
      recentReviews: reviews.slice(0, 20),
    });
  });

  app.get('/api/analytics/compare', async (req: Request, res: Response) => {
    try {
      const idsParam = typeof req.query.productIds === 'string' ? req.query.productIds : '';
      const ids = idsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5);
      const minMentions = Math.max(1, Math.min(20, Number(req.query.minMentions || 3)));
      const allReviews = await db.getFilteredReviews({ datasetId: parseFilters(req).datasetId });
      res.json(computeProductComparison(allReviews, ids, minMentions));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute product comparison.',
      });
    }
  });

  app.get('/api/analytics/multilingual', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      res.json(computeMultilingualIntelligence(reviews));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute multilingual intelligence.',
      });
    }
  });

  app.get('/api/analytics/integrity', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      res.json(computeReviewIntegrity(reviews));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute review integrity analysis.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Reviews Explorer
  // -------------------------------------------------------------------------
  app.get('/api/reviews', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const filtered = await db.getFilteredReviews(filters);

    const sortDir = filters.sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      switch (filters.sortBy) {
        case 'rating':
          return ((a.rating ?? -1) - (b.rating ?? -1)) * sortDir;
        case 'score':
          return (a.overallScore - b.overallScore) * sortDir;
        case 'confidence':
          return (a.overallConfidence - b.overallConfidence) * sortDir;
        case 'product':
          return a.productName.localeCompare(b.productName) * sortDir;
        case 'date':
        default:
          return (a.reviewDate || '').localeCompare(b.reviewDate || '') * sortDir;
      }
    });

    const page = Math.max(1, filters.page ?? 1);
    const pageSize = filters.pageSize ?? 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const offset = (page - 1) * pageSize;
    const items = filtered.slice(offset, offset + pageSize);

    res.json({ items, total, page, pageSize, totalPages });
  });

  // -------------------------------------------------------------------------
  // Live Review Analyzer (Single & Bulk)
  // -------------------------------------------------------------------------
  app.post('/api/analyze/single', async (req: Request, res: Response) => {
    const { text, rating, domain, engineMode } = req.body as {
      text?: string;
      rating?: number | null;
      domain?: TaxonomyDomain;
      engineMode?: NlpEngineMode;
    };
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Review text is required.' });
      return;
    }
    const settings = await db.getAppSettings();
    const allowedModes: NlpEngineMode[] = ['auto', 'rule_based', 'transformer', 'gemini'];
    const mode: NlpEngineMode = engineMode && allowedModes.includes(engineMode) ? engineMode : 'auto';
    const result = await hybridPipeline.analyze(text, {
      rating: rating !== undefined && rating !== null ? Number(rating) : null,
      domain: domain || settings.defaultDomain,
      fastApiUrl: settings.fastApiUrl,
      confidenceThreshold: settings.confidenceThreshold,
      mode,
    });
    res.json(result);
  });

  app.post('/api/analyze/bulk', async (req: Request, res: Response) => {
    const { reviews, domain, engineMode } = req.body as {
      reviews?: Array<{ text: string; rating?: number | null }>;
      domain?: TaxonomyDomain;
      engineMode?: NlpEngineMode;
    };
    if (!Array.isArray(reviews) || reviews.length === 0) {
      res.status(400).json({ error: 'Provide a non-empty array of reviews.' });
      return;
    }
    const settings = await db.getAppSettings();
    const allowedModes: NlpEngineMode[] = ['auto', 'rule_based', 'transformer', 'gemini'];
    const mode: NlpEngineMode = engineMode && allowedModes.includes(engineMode) ? engineMode : 'auto';
    const results = [];
    for (const r of reviews.slice(0, 100)) {
      if (!r?.text || typeof r.text !== 'string') continue;
      results.push(
        await hybridPipeline.analyze(r.text, {
          rating: r.rating ?? null,
          domain: domain || settings.defaultDomain,
          fastApiUrl: settings.fastApiUrl,
          confidenceThreshold: settings.confidenceThreshold,
          mode,
        })
      );
    }
    res.json({ count: results.length, results });
  });

  // -------------------------------------------------------------------------
  // Dedicated Analytics Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/analytics/aspects', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    res.json({
      totalReviews: reviews.length,
      aspects: computeAspectAggregates(reviews),
    });
  });

  app.get('/api/analytics/sentiment', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    const summary = computeSentimentSummary(reviews);
    const mismatchExamples = reviews
      .filter((r) => r.hasRatingMismatch)
      .slice(0, 8)
      .map((r) => ({
        id: r.id,
        productName: r.productName,
        rating: r.rating,
        overallSentiment: r.overallSentiment,
        originalText: r.originalText,
        aspects: r.aspects.map((a) => ({ aspect: a.aspect, sentiment: a.sentiment, score: a.score })),
      }));
    res.json({ ...summary, mismatchExamples });
  });

  app.get('/api/analytics/emotions', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    res.json(computeEmotionSummary(reviews));
  });

  app.get('/api/analytics/trends', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const reviews = await db.getFilteredReviews(filters);
    const rawGran = typeof req.query.granularity === 'string' ? req.query.granularity : 'monthly';
    const granularity = (['daily', 'weekly', 'monthly', 'yearly'].includes(rawGran)
      ? rawGran
      : 'monthly') as 'daily' | 'weekly' | 'monthly' | 'yearly';
    res.json(computeTrends(reviews, granularity, filters.aspect));
  });

  // -------------------------------------------------------------------------
  // Intelligence Layer (Executive Briefing, Emerging Issues, Relationships, Root Causes)
  // -------------------------------------------------------------------------
  app.get('/api/intelligence/executive', async (req: Request, res: Response) => {
    try {
      const filters = parseFilters(req);
      const [reviews, actions, settings] = await Promise.all([
        db.getFilteredReviews(filters),
        db.listActions(filters.datasetId),
        db.getAppSettings(),
      ]);
      const data = await computeExecutiveIntelligence(
        reviews,
        actions,
        settings.minMentionsForRecommendation
      );
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute executive intelligence.',
      });
    }
  });

  app.get('/api/intelligence/emerging', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      res.json(computeEmergingIssues(reviews));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to detect emerging issues.',
      });
    }
  });

  app.get('/api/intelligence/relationships', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      res.json(computeAspectRelationships(reviews));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute aspect relationships.',
      });
    }
  });

  app.get('/api/intelligence/root-causes', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      const aspect = typeof req.query.aspect === 'string' && req.query.aspect.trim()
        ? req.query.aspect.trim()
        : undefined;
      res.json(computeRootCauses(reviews, aspect));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute root causes.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Business Recommendations & Actions Tracker
  // -------------------------------------------------------------------------
  app.get('/api/recommendations', async (req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const reviews = await db.getFilteredReviews(parseFilters(req));
    const minMentions = Number(req.query.minMentions || settings.minMentionsForRecommendation);
    res.json({
      formula:
        '(45*negShare + 25*logVol + 15*emotionSeverity + 15*trendPenalty) * (0.7 + 0.3*confidence)',
      minMentions,
      recommendations: computeRecommendations(reviews, minMentions),
    });
  });

  // -------------------------------------------------------------------------
  // Ask InsightLens (Gemini Tool Calling over Real SQL Data)
  // -------------------------------------------------------------------------
  app.post('/api/ask', async (req: Request, res: Response) => {
    try {
      const { question, datasetId } = (req.body ?? {}) as { question?: string; datasetId?: string };
      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }
      const reviews = await db.getFilteredReviews({ datasetId: datasetId || undefined });
      const answer = await askInsightLens(question.trim(), reviews);
      res.json(answer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to answer question.',
      });
    }
  });

  app.get('/api/actions', async (req: Request, res: Response) => {
    try {
      const datasetId = typeof req.query.datasetId === 'string' && req.query.datasetId ? req.query.datasetId : undefined;
      const [actions, reviews] = await Promise.all([
        db.listActions(datasetId),
        db.getFilteredReviews({ datasetId }),
      ]);

      const enriched = actions.map((action) => {
        const actionDate = (action.createdAt || '').slice(0, 10);
        const matching = reviews.filter((r) => {
          if (action.productName && r.productName.toLowerCase() !== action.productName.toLowerCase()) {
            return false;
          }
          if (action.aspect && !r.aspects.some((a) => a.aspect.toLowerCase() === action.aspect!.toLowerCase())) {
            return false;
          }
          return Boolean(r.reviewDate);
        });

        const before = matching.filter((r) => (r.reviewDate || '') < actionDate);
        const after = matching.filter((r) => (r.reviewDate || '') >= actionDate);

        const calcNet = (list: typeof reviews) => {
          if (list.length === 0) return null;
          let pos = 0;
          let neg = 0;
          for (const r of list) {
            const aspHit = action.aspect
              ? r.aspects.find((a) => a.aspect.toLowerCase() === action.aspect!.toLowerCase())
              : null;
            const pol = aspHit ? aspHit.sentiment : r.overallSentiment;
            if (pol === 'positive') pos++;
            else if (pol === 'negative') neg++;
          }
          return Number((((pos - neg) / list.length) * 100).toFixed(1));
        };

        const beforeNet = calcNet(before);
        const afterNet = calcNet(after);
        const deltaPp = beforeNet !== null && afterNet !== null ? Number((afterNet - beforeNet).toFixed(1)) : null;

        let meaningfulness = 'Insufficient post-action data yet.';
        if (before.length >= 10 && after.length >= 10) {
          meaningfulness = 'Meaningful sample volume in both before and after windows.';
        } else if (before.length >= 3 && after.length >= 3) {
          meaningfulness = 'Directional signal only (small review volume — collect more reviews to confirm).';
        } else if (after.length === 0) {
          meaningfulness = `No dated reviews recorded on or after ${actionDate} yet.`;
        }

        return {
          ...action,
          impact: {
            actionDate,
            beforeCount: before.length,
            afterCount: after.length,
            beforeNetScore: beforeNet,
            afterNetScore: afterNet,
            deltaPp,
            meaningfulness,
            isMeaningful: before.length >= 10 && after.length >= 10,
          },
        };
      });

      res.json({ actions: enriched });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load actions.',
      });
    }
  });

  app.post('/api/actions', async (req: Request, res: Response) => {
    try {
      const body = req.body as Partial<ActionItem>;
      if (!body.title || typeof body.title !== 'string' || !body.title.trim()) {
        res.status(400).json({ error: 'Action title is required.' });
        return;
      }
      const allowedPriorities: ActionItem['priority'][] = ['Critical', 'High', 'Medium', 'Low'];
      const allowedStatuses: ActionItem['status'][] = ['open', 'under_review', 'in_progress', 'resolved', 'dismissed'];
      const priority = body.priority && allowedPriorities.includes(body.priority) ? body.priority : 'Medium';
      const status = body.status && allowedStatuses.includes(body.status) ? body.status : 'open';

      const created = await db.createAction({
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        workspaceId: DEFAULT_WORKSPACE_ID,
        datasetId: body.datasetId ?? (await db.getActiveDatasetId()),
        recommendationId: body.recommendationId ?? null,
        title: body.title.trim().slice(0, 255),
        aspect: body.aspect ?? null,
        productName: body.productName ?? null,
        department: body.department ?? null,
        priority,
        priorityScore: typeof body.priorityScore === 'number' ? body.priorityScore : null,
        status,
        owner: body.owner ?? null,
        dueDate: body.dueDate ?? null,
        notes: body.notes ?? null,
        linkedReviewIds: Array.isArray(body.linkedReviewIds) ? body.linkedReviewIds.map(String) : [],
      });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to create action.',
      });
    }
  });

  app.patch('/api/actions/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<ActionItem>;
      const allowedPriorities: ActionItem['priority'][] = ['Critical', 'High', 'Medium', 'Low'];
      const allowedStatuses: ActionItem['status'][] = ['open', 'under_review', 'in_progress', 'resolved', 'dismissed'];
      const patch: Parameters<typeof db.updateAction>[1] = {};
      if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim().slice(0, 255);
      if (body.status && allowedStatuses.includes(body.status)) patch.status = body.status;
      if (body.priority && allowedPriorities.includes(body.priority)) patch.priority = body.priority;
      if (typeof body.priorityScore === 'number' || body.priorityScore === null) patch.priorityScore = body.priorityScore;
      if (body.owner !== undefined) patch.owner = body.owner;
      if (body.department !== undefined) patch.department = body.department;
      if (body.dueDate !== undefined) patch.dueDate = body.dueDate;
      if (body.notes !== undefined) patch.notes = body.notes;
      if (body.aspect !== undefined) patch.aspect = body.aspect;
      if (body.productName !== undefined) patch.productName = body.productName;
      if (Array.isArray(body.linkedReviewIds)) patch.linkedReviewIds = body.linkedReviewIds.map(String);

      const updated = await db.updateAction(req.params.id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Action not found.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to update action.',
      });
    }
  });

  app.delete('/api/actions/:id', async (req: Request, res: Response) => {
    try {
      const ok = await db.deleteAction(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Action not found.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete action.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Genuine Model Evaluation (persisted in model_evaluations table)
  // -------------------------------------------------------------------------
  app.get('/api/evaluation', async (_req: Request, res: Response) => {
    const metrics = await db.getLatestEvaluation();
    res.json(metrics);
  });

  // Auto-detect Aspect_Key.csv columns for mapping UI
  app.post('/api/evaluation/aspect-preview', (req: Request, res: Response) => {
    try {
      const { content } = req.body as { content?: string };
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'CSV content is required.' });
        return;
      }
      const { headers, rows } = parseCsv(content);
      const findCol = (re: RegExp) => headers.find((h) => re.test(h)) || '';
      res.json({
        headers,
        totalRows: rows.length,
        previewRows: rows.slice(0, 5),
        suggestedMapping: {
          reviewId: findCol(/review_?id|^id$/i),
          reviewText: findCol(/review_?text|text|review|comment|sentence/i),
          aspect: findCol(/aspect|target|feature|category/i),
          sentiment: findCol(/sentiment|label|polarity|true/i),
          language: findCol(/lang|language/i),
          emotion: findCol(/emotion/i),
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse CSV.' });
    }
  });

  // Run full Aspect-Level Evaluation Suite & persist to model_evaluations
  app.post('/api/evaluation/aspect-run', async (req: Request, res: Response) => {
    try {
      const { content, datasetName, mapping, ablation, isSynthetic } = req.body as {
        content?: string;
        datasetName?: string;
        mapping?: {
          reviewId?: string;
          reviewText?: string;
          aspect?: string;
          sentiment?: string;
          language?: string;
          emotion?: string;
        };
        ablation?: Partial<AblationConfig>;
        isSynthetic?: boolean;
      };
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'CSV content is required.' });
        return;
      }
      const { headers, rows } = parseCsv(content);
      const m = {
        reviewId: mapping?.reviewId || headers.find((h) => /review_?id|^id$/i.test(h)) || '',
        reviewText: mapping?.reviewText || headers.find((h) => /review_?text|text|review/i.test(h)) || headers[0],
        aspect: mapping?.aspect || headers.find((h) => /aspect|target|feature/i.test(h)) || '',
        sentiment: mapping?.sentiment || headers.find((h) => /sentiment|label|polarity/i.test(h)) || '',
        language: mapping?.language || headers.find((h) => /lang|language/i.test(h)) || '',
        emotion: mapping?.emotion || headers.find((h) => /emotion/i.test(h)) || '',
      };
      if (!m.reviewText || !m.aspect || !m.sentiment) {
        res.status(400).json({ error: 'Please map review_text, aspect, and sentiment columns.' });
        return;
      }
      const parsedRows: AspectKeyRow[] = rows.map((r, i) => {
        const s = (r[m.sentiment] || '').trim().toLowerCase();
        const sentiment: AspectKeyRow['sentiment'] = s.startsWith('pos')
          ? 'positive'
          : s.startsWith('neg')
          ? 'negative'
          : 'neutral';
        return {
          reviewId: m.reviewId && r[m.reviewId] ? String(r[m.reviewId]) : `row-${i + 1}`,
          reviewText: String(r[m.reviewText] || ''),
          aspect: String(r[m.aspect] || ''),
          sentiment,
          language: m.language ? String(r[m.language] || '') : undefined,
          emotion: m.emotion ? String(r[m.emotion] || '') : undefined,
        };
      });

      const report = await runFullAspectEvaluation({
        rows: parsedRows,
        datasetName: (datasetName || 'Aspect_Key.csv').trim().slice(0, 120),
        isSynthetic: Boolean(isSynthetic),
        ablation,
      });
      const id = await db.saveAspectEvaluation(report as unknown as Record<string, unknown>);
      res.json({ ...report, id });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Evaluation failed.' });
    }
  });

  // Explicitly labeled Synthetic Benchmark runner (for quick testing across all tabs)
  app.post('/api/evaluation/run-synthetic', async (req: Request, res: Response) => {
    try {
      const { ablation } = (req.body ?? {}) as { ablation?: Partial<AblationConfig> };
      const syntheticRows: AspectKeyRow[] = [
        { reviewId: 's1', reviewText: 'The display is amazing, but the battery is horrible and the camera is average.', aspect: 'Display', sentiment: 'positive', language: 'en' },
        { reviewId: 's1', reviewText: 'The display is amazing, but the battery is horrible and the camera is average.', aspect: 'Battery', sentiment: 'negative', language: 'en' },
        { reviewId: 's1', reviewText: 'The display is amazing, but the battery is horrible and the camera is average.', aspect: 'Camera', sentiment: 'neutral', language: 'en' },
        { reviewId: 's2', reviewText: 'Amazing battery! Dies in just two hours.', aspect: 'Battery', sentiment: 'negative', language: 'en' },
        { reviewId: 's3', reviewText: "The camera isn't bad at all.", aspect: 'Camera', sentiment: 'positive', language: 'en' },
        { reviewId: 's4', reviewText: 'Expected better for ₹50,000.', aspect: 'Price & Value', sentiment: 'negative', language: 'en' },
        { reviewId: 's5', reviewText: 'Battery champesthundi bro, full day vasthundi.', aspect: 'Battery', sentiment: 'positive', language: 'te-en' },
        { reviewId: 's6', reviewText: 'Phone bagundi kani heating ekkuva.', aspect: 'Overall', sentiment: 'positive', language: 'te-en' },
        { reviewId: 's6', reviewText: 'Phone bagundi kani heating ekkuva.', aspect: 'Heating', sentiment: 'negative', language: 'te-en' },
        { reviewId: 's7', reviewText: 'Another update, another problem.', aspect: 'Software & UI', sentiment: 'negative', language: 'en' },
        { reviewId: 's8', reviewText: 'कैमरा बहुत शानदार है लेकिन बैटरी बहुत खराब है।', aspect: 'Camera', sentiment: 'positive', language: 'hi' },
        { reviewId: 's8', reviewText: 'कैमरा बहुत शानदार है लेकिन बैटरी बहुत खराब है।', aspect: 'Battery', sentiment: 'negative', language: 'hi' },
        { reviewId: 's9', reviewText: 'Product quality bahut accha hai par delivery bahut late thi.', aspect: 'Quality', sentiment: 'positive', language: 'hi-en' },
        { reviewId: 's9', reviewText: 'Product quality bahut accha hai par delivery bahut late thi.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'hi-en' },
        { reviewId: 's10', reviewText: 'My previous phone was better than this one.', aspect: 'Overall', sentiment: 'negative', language: 'en' },
        { reviewId: 's11', reviewText: 'Great build quality and super smooth performance.', aspect: 'Build & Design', sentiment: 'positive', language: 'en' },
        { reviewId: 's11', reviewText: 'Great build quality and super smooth performance.', aspect: 'Performance', sentiment: 'positive', language: 'en' },
        { reviewId: 's12', reviewText: 'Speaker sound is average, nothing special.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'en' },
        { reviewId: 's13', reviewText: 'Fast charging is awesome and saves so much time.', aspect: 'Charging', sentiment: 'positive', language: 'en' },
        { reviewId: 's14', reviewText: 'Display chala bagundi kaani battery backup baledu.', aspect: 'Display', sentiment: 'positive', language: 'te-en' },
        { reviewId: 's14', reviewText: 'Display chala bagundi kaani battery backup baledu.', aspect: 'Battery', sentiment: 'negative', language: 'te-en' },
        { reviewId: 's15', reviewText: 'Customer service was rude and unhelpful.', aspect: 'Customer Service', sentiment: 'negative', language: 'en' },
        { reviewId: 's16', reviewText: 'The screen is crisp and bright, great value for money.', aspect: 'Display', sentiment: 'positive', language: 'en' },
        { reviewId: 's16', reviewText: 'The screen is crisp and bright, great value for money.', aspect: 'Price & Value', sentiment: 'positive', language: 'en' },
        { reviewId: 's17', reviewText: 'Heating issue is terrible during gaming.', aspect: 'Heating', sentiment: 'negative', language: 'en' },
        { reviewId: 's18', reviewText: 'Camera quality is okay, acceptable for the price.', aspect: 'Camera', sentiment: 'neutral', language: 'en' },
      ];
      const report = await runFullAspectEvaluation({
        rows: syntheticRows,
        datasetName: 'Synthetic Benchmark (Multilingual Edge-Cases)',
        isSynthetic: true,
        ablation,
      });
      const id = await db.saveAspectEvaluation(report as unknown as Record<string, unknown>);
      res.json({ ...report, id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Synthetic benchmark failed.' });
    }
  });

  app.get('/api/evaluation/latest', async (_req: Request, res: Response) => {
    const latest = await db.getLatestAspectEvaluation();
    res.json(latest);
  });

  app.get('/api/evaluation/history', async (_req: Request, res: Response) => {
    const runs = await db.listAspectEvaluations(25);
    res.json({ runs });
  });

  app.get('/api/evaluation/run/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid evaluation run ID.' });
      return;
    }
    const report = await db.getAspectEvaluationById(id);
    if (!report) {
      res.status(404).json({ error: 'Evaluation run not found.' });
      return;
    }
    res.json(report);
  });

  app.get('/api/evaluation/export/xlsx', async (req: Request, res: Response) => {
    try {
      const idParam = req.query.id ? Number(req.query.id) : null;
      const raw = idParam ? await db.getAspectEvaluationById(idParam) : await db.getLatestAspectEvaluation();
      if (!raw) {
        res.status(404).json({ error: 'No evaluation run available to export.' });
        return;
      }
      const r = raw as unknown as FullAspectEvaluationReport;
      const wb = XLSX.utils.book_new();

      const summarySheet = XLSX.utils.json_to_sheet([
        { Metric: 'Dataset', Value: r.datasetName },
        { Metric: 'Benchmark Type', Value: r.isSynthetic ? 'Synthetic benchmark' : 'Uploaded Aspect_Key.csv' },
        { Metric: 'Model Version', Value: r.modelVersion },
        { Metric: 'Evaluated At', Value: r.evaluatedAt },
        { Metric: 'Total Rows / Train / Test', Value: `${r.totalRows} / ${r.trainRows} / ${r.testRows}` },
        { Metric: 'Aspect Sentiment Accuracy', Value: r.aspectSentiment.accuracy },
        { Metric: 'Aspect Sentiment Macro F1', Value: r.aspectSentiment.macroF1 },
        { Metric: 'Aspect Extraction Precision', Value: r.aspectExtraction.precision },
        { Metric: 'Aspect Extraction Recall', Value: r.aspectExtraction.recall },
        { Metric: 'Aspect Extraction F1', Value: r.aspectExtraction.f1 },
        { Metric: 'Language Detection Accuracy', Value: r.languageDetection.available ? r.languageDetection.accuracy : 'N/A' },
        { Metric: 'ECE (Calibration Error)', Value: r.calibration.ece },
        { Metric: 'Throughput (reviews/sec)', Value: r.performance.reviewsPerSec },
        { Metric: 'Avg Latency (ms)', Value: r.performance.avgLatencyMs },
        { Metric: 'Heap Used (MB)', Value: r.performance.heapUsedMb },
      ]);
      XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.comparison), 'Model Comparison');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.aspectSentiment.perClass), 'Aspect Sentiment');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.perLanguage), 'Per-Language');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.calibration.bins), 'Calibration ECE');
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          r.errorAnalysis.map((e) => ({
            review_id: toCsvCell(e.reviewId),
            aspect: e.aspect,
            language: e.language,
            true_label: e.trueLabel,
            predicted_label: e.predictedLabel,
            confidence: e.confidence,
            reason: e.reason,
            review_text: toCsvCell(e.reviewText),
          }))
        ),
        'Error Analysis'
      );

      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="insightlens_evaluation_report.xlsx"');
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Excel export failed.' });
    }
  });

  app.post('/api/evaluation/run', async (req: Request, res: Response) => {
    try {
      const { content, format, task, datasetName, textColumn, labelColumn, aspectColumn } =
        req.body as {
          content?: string;
          format?: 'csv' | 'json';
          task?: 'sentiment' | 'aspect_sentiment' | 'emotion';
          datasetName?: string;
          textColumn?: string;
          labelColumn?: string;
          aspectColumn?: string;
        };

      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'Labeled dataset content is required.' });
        return;
      }

      const evalTask = task || 'sentiment';
      let rows: Record<string, string>[] = [];
      let headers: string[] = [];

      if (format === 'json') {
        const parsed = JSON.parse(content);
        if (!Array.isArray(parsed)) {
          res.status(400).json({ error: 'JSON must be an array of labeled objects.' });
          return;
        }
        headers = Array.from(new Set(parsed.flatMap((o) => Object.keys(o || {}))));
        rows = parsed.map((o) => {
          const r: Record<string, string> = {};
          for (const h of headers) r[h] = o[h] !== undefined && o[h] !== null ? String(o[h]) : '';
          return r;
        });
      } else {
        const parsed = parseCsv(content);
        headers = parsed.headers;
        rows = parsed.rows;
      }

      const tCol =
        textColumn || headers.find((h) => /text|review|comment|sentence/i.test(h)) || headers[0];
      const lCol =
        labelColumn ||
        headers.find((h) => /label|sentiment|emotion|true|expected|gold/i.test(h)) ||
        headers[1];
      const aCol = aspectColumn || headers.find((h) => /aspect|target|feature/i.test(h));

      const samples = rows.map((r) => ({
        text: r[tCol] || '',
        trueLabel: r[lCol] || '',
        aspect: aCol ? r[aCol] : undefined,
      }));

      const settings = await db.getAppSettings();
      const fastApiOk = await checkFastApiHealth(settings.fastApiUrl);
      const engine = fastApiOk ? 'fastapi_transformer' : 'express_hybrid_clause_absa';

      const metrics = runEvaluation(
        samples,
        evalTask,
        datasetName || 'Uploaded Evaluation Set',
        engine
      );
      await db.saveEvaluation(metrics);
      res.json(metrics);
    } catch (err) {
      res.status(400).json({
        error: `Evaluation failed: ${err instanceof Error ? err.message : 'Invalid file'}`,
      });
    }
  });

  // -------------------------------------------------------------------------
  // Exports (CSV with formula-injection protection & JSON report)
  // -------------------------------------------------------------------------
  app.get('/api/export/reviews', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    const header = [
      'review_id',
      'product',
      'category',
      'date',
      'rating',
      'language',
      'overall_sentiment',
      'overall_score',
      'primary_emotion',
      'emotion_confidence',
      'rating_mismatch',
      'model_version',
      'aspects',
      'review_text',
    ].join(',');
    const lines = reviews.map((r) =>
      [
        r.id,
        r.productName,
        r.category,
        r.reviewDate ?? '',
        r.rating ?? '',
        r.languageName,
        r.overallSentiment,
        r.overallScore,
        r.primaryEmotion,
        r.emotionConfidence,
        r.hasRatingMismatch,
        r.modelVersion,
        r.aspects.map((a) => `${a.aspect}:${a.sentiment}(${a.score})`).join(' | '),
        r.originalText,
      ]
        .map(toCsvCell)
        .join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="insightlens_reviews.csv"');
    res.send([header, ...lines].join('\n'));
  });

  app.get('/api/export/aspects', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    const aspects = computeAspectAggregates(reviews);
    const header = [
      'aspect',
      'domain',
      'mentions',
      'positive',
      'neutral',
      'negative',
      'positive_pct',
      'neutral_pct',
      'negative_pct',
      'net_score',
      'avg_confidence',
      'dominant_emotion',
    ].join(',');
    const lines = aspects.map((a) =>
      [
        a.aspect,
        a.category,
        a.mentions,
        a.positive,
        a.neutral,
        a.negative,
        a.positivePct,
        a.neutralPct,
        a.negativePct,
        a.netScore,
        a.avgConfidence,
        a.dominantEmotion,
      ]
        .map(toCsvCell)
        .join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="insightlens_aspects.csv"');
    res.send([header, ...lines].join('\n'));
  });

  app.get('/api/export/report', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const activeDatasetId = filters.datasetId || (await db.getActiveDatasetId());
    const [reviews, dataset, settings] = await Promise.all([
      db.getFilteredReviews(filters),
      activeDatasetId ? db.getDataset(activeDatasetId) : Promise.resolve(null),
      db.getAppSettings(),
    ]);
    const report = {
      generatedAt: new Date().toISOString(),
      modelVersion: MODEL_VERSION,
      dataset,
      sentiment: computeSentimentSummary(reviews),
      aspects: computeAspectAggregates(reviews),
      emotions: computeEmotionSummary(reviews),
      trends: computeTrends(reviews, 'monthly'),
      recommendations: computeRecommendations(reviews, settings.minMentionsForRecommendation),
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="insightlens_executive_report.json"');
    res.send(JSON.stringify(report, null, 2));
  });

  // -------------------------------------------------------------------------
  // Settings (persisted in app_settings table)
  // -------------------------------------------------------------------------
  app.get('/api/settings', async (_req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const fastApiOk = process.env.RENDER === 'true' ? false : await checkFastApiHealth(settings.fastApiUrl);
    const hasGemini = Boolean(process.env.GEMINI_API_KEY);
    settings.fastApiConnected = fastApiOk;
    settings.activeEngine = fastApiOk
      ? 'fastapi_transformer'
      : hasGemini
      ? 'gemini_hybrid'
      : 'rule_based';
    const activeEngineLabel = fastApiOk
      ? 'FastAPI Transformer + Rule-based fallback'
      : hasGemini
      ? 'Rule-based ABSA + Gemini fallback'
      : 'Rule-based ABSA (local, zero ML model load)';
    const dbStatus = await db.getStatus();
    res.json({
      settings,
      dbStatus,
      demoMode: IS_DEMO_MODE,
      activeEngineLabel,
      domains: listTaxonomyDomains(),
    });
  });

  app.put('/api/settings', async (req: Request, res: Response) => {
    const current = await db.getAppSettings();
    const body = req.body as Partial<AppSettings>;
    const updated: Partial<AppSettings> = {
      theme: body.theme === 'light' || body.theme === 'dark' ? body.theme : current.theme,
      defaultDomain: body.defaultDomain || current.defaultDomain,
      minMentionsForRecommendation:
        typeof body.minMentionsForRecommendation === 'number' && body.minMentionsForRecommendation >= 1
          ? Math.round(body.minMentionsForRecommendation)
          : current.minMentionsForRecommendation,
      confidenceThreshold:
        typeof body.confidenceThreshold === 'number' &&
        body.confidenceThreshold >= 0 &&
        body.confidenceThreshold <= 1
          ? Number(body.confidenceThreshold.toFixed(2))
          : current.confidenceThreshold,
      fastApiUrl:
        typeof body.fastApiUrl === 'string' && /^https?:\/\//i.test(body.fastApiUrl.trim())
          ? body.fastApiUrl.trim()
          : current.fastApiUrl,
    };

    await db.setSetting('app_settings', updated);
    const settings = await db.getAppSettings();
    const fastApiOk = await checkFastApiHealth(settings.fastApiUrl);
    settings.fastApiConnected = fastApiOk;
    settings.activeEngine = fastApiOk ? 'fastapi_transformer' : 'express_hybrid_clause_absa';
    res.json({ settings });
  });

  // -------------------------------------------------------------------------
  // Frontend Serving (Vite Dev Middleware or Static Production Build)
  // -------------------------------------------------------------------------
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InsightLens API & App listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start InsightLens server:', err);
  process.exit(1);
});
