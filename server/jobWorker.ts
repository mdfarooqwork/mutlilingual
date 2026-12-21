import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { analyzeReviewText, MODEL_VERSION } from './nlpEngine.ts';
import { hybridPipeline } from './nlpPipeline.ts';

// Max reviews per upload job sent to the LLM because their language has no native lexicon
const LLM_ASSISTED_MAX_PER_JOB = Number(process.env.LLM_ASSISTED_MAX_PER_JOB || 100);
import { db, DEFAULT_WORKSPACE_ID, hashReviewText, STAGING_DIR } from './db.ts';
import type { AspectMention, DatasetRecord, EmotionLabel, ProcessingJob, TaxonomyDomain } from './types.ts';

function parseRealDate(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const s = raw.trim();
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
    .slice(0, 48);
  return `${prefix}-${slug || 'item'}`;
}

class JobWorkerManager {
  private activeLoops = new Set<string>();
  private controlFlags = new Map<string, 'pause' | 'cancel'>();

  async enqueueDatasetJob(params: {
    name: string;
    filename: string;
    isDemo: boolean;
    domain: TaxonomyDomain;
    headers: string[];
    rows: Record<string, string>[];
    columnMapping: Record<string, string | null>;
    batchSize?: number;
    notes?: string;
  }): Promise<{ dataset: DatasetRecord; job: ProcessingJob }> {
    const maxRows = Number(process.env.DATASET_MAX_ROWS || 100000);
    const limitedRows = params.rows.slice(0, maxRows);
    const datasetId = `ds-${crypto.randomUUID().slice(0, 8)}`;
    const jobId = `job-${crypto.randomUUID().slice(0, 8)}`;
    const batchSize = Math.max(25, Math.min(1000, params.batchSize || Number(process.env.BATCH_SIZE || 250)));

    // Write staged rows to disk so interrupted jobs can resume after server restart
    const stagingFilePath = path.join(STAGING_DIR, `${jobId}.json`);
    fs.writeFileSync(stagingFilePath, JSON.stringify(limitedRows), 'utf-8');

    const now = new Date().toISOString();
    const dataset: DatasetRecord = {
      id: datasetId,
      workspaceId: DEFAULT_WORKSPACE_ID,
      name: params.name,
      filename: params.filename,
      isDemo: params.isDemo,
      domain: params.domain,
      uploadedAt: now,
      rowCount: limitedRows.length,
      validRowCount: 0,
      invalidRowCount: 0,
      duplicateRowCount: 0,
      skippedUnchangedCount: 0,
      hasTimestamps: false,
      dateRangeStart: null,
      dateRangeEnd: null,
      productCount: 0,
      languages: [],
      columnsDetected: params.headers,
      columnMapping: params.columnMapping,
      analysisEngine: 'express_hybrid_clause_absa',
      status: 'queued',
      notes: params.notes || (params.isDemo ? 'Bundled F55 multilingual sample dataset (clearly labeled demo).' : 'User-uploaded dataset.'),
    };

    const job: ProcessingJob = {
      id: jobId,
      workspaceId: DEFAULT_WORKSPACE_ID,
      datasetId,
      status: 'queued',
      totalRows: limitedRows.length,
      processedRows: 0,
      skippedUnchangedRows: 0,
      errorCount: 0,
      batchSize,
      lastOffset: 0,
      rowsPerSec: 0,
      etaSeconds: null,
      errorLog: [],
      modelVersion: MODEL_VERSION,
      startedAt: now,
      completedAt: null,
      message: `Queued ${limitedRows.length.toLocaleString()} reviews in batches of ${batchSize}.`,
    };

    await db.insertDataset(dataset);
    await db.createJob({
      ...job,
      stagingFilePath,
      domain: params.domain,
      columnMapping: params.columnMapping,
    });
    await db.setActiveDatasetId(datasetId);

    // Kick off non-blocking background worker
    this.startLoop(jobId);

    return { dataset, job };
  }

  startLoop(jobId: string): void {
    if (this.activeLoops.has(jobId)) return;
    this.controlFlags.delete(jobId);
    this.activeLoops.add(jobId);

    setImmediate(() => {
      this.runJob(jobId)
        .catch((err) => {
          console.error(`[JobWorker] Job ${jobId} failed:`, err);
        })
        .finally(() => {
          this.activeLoops.delete(jobId);
        });
    });
  }

  async pauseJob(jobId: string): Promise<ProcessingJob | null> {
    const job = await db.getJob(jobId);
    if (!job) return null;
    if (job.status === 'running' || job.status === 'queued') {
      this.controlFlags.set(jobId, 'pause');
      await db.updateJobProgress(jobId, {
        status: 'paused',
        message: `Paused at row ${job.lastOffset.toLocaleString()} of ${job.totalRows.toLocaleString()}. Click Resume to continue.`,
      });
      await db.refreshDatasetStats(job.datasetId, 'paused');
    }
    return db.getJob(jobId);
  }

  async resumeJob(jobId: string): Promise<ProcessingJob | null> {
    const job = await db.getJob(jobId);
    if (!job) return null;
    if (job.status === 'paused' || job.status === 'queued' || job.status === 'failed') {
      await db.updateJobProgress(jobId, {
        status: 'running',
        message: `Resuming from row ${job.lastOffset.toLocaleString()}...`,
      });
      await db.refreshDatasetStats(job.datasetId, 'processing');
      this.startLoop(jobId);
    }
    return db.getJob(jobId);
  }

  async cancelJob(jobId: string): Promise<ProcessingJob | null> {
    const raw = await db.getJobRaw(jobId);
    if (!raw) return null;
    const job = await db.getJob(jobId);
    if (!job) return null;
    if (['queued', 'running', 'paused'].includes(job.status)) {
      this.controlFlags.set(jobId, 'cancel');
      const now = new Date().toISOString();
      await db.updateJobProgress(jobId, {
        status: 'cancelled',
        etaSeconds: null,
        completedAt: now,
        message: `Cancelled after processing ${job.processedRows.toLocaleString()} of ${job.totalRows.toLocaleString()} reviews.`,
      });
      await db.refreshDatasetStats(job.datasetId, 'cancelled');
      this.cleanupStagingFile(raw.staging_file_path ? String(raw.staging_file_path) : null);
    }
    return db.getJob(jobId);
  }

  async resumeInterruptedJobs(): Promise<void> {
    const rows = await db.query<{ id: string }>(
      "SELECT id FROM processing_jobs WHERE status IN ('running', 'queued') ORDER BY started_at ASC"
    );
    for (const r of rows) {
      console.log(`[JobWorker] Auto-resuming interrupted job ${r.id}`);
      this.startLoop(r.id);
    }
  }

  private cleanupStagingFile(filePath: string | null): void {
    if (!filePath) return;
    try {
      const resolved = path.resolve(filePath);
      if (resolved.startsWith(STAGING_DIR) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    } catch {
      // non-fatal cleanup error
    }
  }

  private async runJob(jobId: string): Promise<void> {
    const raw = await db.getJobRaw(jobId);
    if (!raw) return;
    let llmAssistedUsed = 0;

    const stagingFilePath = raw.staging_file_path ? String(raw.staging_file_path) : null;
    if (!stagingFilePath || !fs.existsSync(stagingFilePath)) {
      await db.updateJobProgress(jobId, {
        status: 'failed',
        message: 'Staging payload missing on disk; cannot resume job.',
        completedAt: new Date().toISOString(),
      });
      return;
    }

    const datasetId = String(raw.dataset_id);
    const domain = (String(raw.domain || 'auto') as TaxonomyDomain);
    const mapping = JSON.parse(String(raw.column_mapping_json || '{}')) as Record<string, string | null>;
    const batchSize = Math.max(25, Number(raw.batch_size || 250));
    const totalRows = Number(raw.total_rows || 0);
    let offset = Number(raw.last_offset || 0);
    let processedRows = Number(raw.processed_rows || 0);
    let skippedUnchangedRows = Number(raw.skipped_unchanged_rows || 0);
    let errorCount = Number(raw.error_count || 0);
    const errorLog: string[] = JSON.parse(String(raw.error_log_json || '[]'));

    const allRows = JSON.parse(fs.readFileSync(stagingFilePath, 'utf-8')) as Record<string, string>[];
    const textCol = mapping.reviewText;

    // Seed seen hashes for duplicate flagging within this dataset
    const existingHashes = await db.query<{ text_hash: string }>(
      'SELECT text_hash FROM reviews WHERE dataset_id = ?',
      [datasetId]
    );
    const seenInDataset = new Set(existingHashes.map((h) => h.text_hash));

    await db.updateJobProgress(jobId, {
      status: 'running',
      message: `Processing batch starting at row ${offset.toLocaleString()}...`,
    });
    await db.refreshDatasetStats(datasetId, 'processing');

    const runStarted = performance.now();
    let processedThisRun = 0;

    while (offset < allRows.length) {
      const flag = this.controlFlags.get(jobId);
      if (flag === 'pause') {
        await db.updateJobProgress(jobId, {
          status: 'paused',
          lastOffset: offset,
          processedRows,
          skippedUnchangedRows,
          errorCount,
          errorLog,
          etaSeconds: null,
          message: `Paused at row ${offset.toLocaleString()} of ${totalRows.toLocaleString()}.`,
        });
        await db.refreshDatasetStats(datasetId, 'paused');
        return;
      }
      if (flag === 'cancel') {
        this.cleanupStagingFile(stagingFilePath);
        return;
      }

      const end = Math.min(allRows.length, offset + batchSize);
      for (let i = offset; i < end; i++) {
        try {
          const row = allRows[i];
          const rawText = (textCol ? row[textCol] : '') || '';
          const trimmed = rawText.trim();
          if (!trimmed) {
            errorCount += 1;
            if (errorLog.length < 50) errorLog.push(`Row ${i + 1}: empty review text`);
            continue;
          }

          const productName =
            ((mapping.productName ? row[mapping.productName] : '') || '').trim() || 'General Product';
          const category =
            ((mapping.category ? row[mapping.category] : '') || '').trim() || 'General';
          const brand = ((mapping.brand ? row[mapping.brand] : '') || '').trim() || null;
          const source =
            ((mapping.source ? row[mapping.source] : '') || '').trim() || 'CSV Upload';
          const externalId = ((mapping.externalId ? row[mapping.externalId] : '') || '').trim() || null;
          const location = ((mapping.location ? row[mapping.location] : '') || '').trim() || null;

          const rawRating = mapping.rating ? row[mapping.rating] : '';
          let rating: number | null = null;
          if (rawRating !== undefined && rawRating !== '') {
            const parsed = Number(rawRating);
            if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 5) rating = parsed;
          }

          const realDate = parseRealDate(mapping.reviewDate ? row[mapping.reviewDate] : undefined);
          const rawVerified = ((mapping.verifiedPurchase ? row[mapping.verifiedPurchase] : '') || '')
            .trim()
            .toLowerCase();
          const verifiedPurchase =
            rawVerified === 'true' || rawVerified === '1' || rawVerified === 'yes'
              ? true
              : rawVerified === 'false' || rawVerified === '0' || rawVerified === 'no'
              ? false
              : null;

          const textHash = hashReviewText(productName, trimmed);
          const isDuplicate = seenInDataset.has(textHash);
          seenInDataset.add(textHash);

          const productId = slugifyId('prod', productName);
          const reviewId = `${datasetId}-r${i + 1}`;

          // INCREMENTAL PROCESSING: reuse cached DB prediction when text_hash + model_version match
          const cached = await db.findCachedAnalysisByHash(textHash, MODEL_VERSION);
          if (cached) {
            const cr = cached.review;
            const cachedAspects: AspectMention[] = cached.analyses.map((a) => ({
              aspect: String(a.aspect),
              category: String(a.category),
              domain: String(a.domain),
              matchedTerm: String(a.matched_term),
              clauseText: String(a.clause_text),
              sentiment: a.sentiment as AspectMention['sentiment'],
              score: Number(a.score ?? 0),
              confidence: Number(a.confidence ?? 0),
              evidenceStart: Number(a.evidence_start ?? 0),
              evidenceEnd: Number(a.evidence_end ?? 0),
              opinions: JSON.parse(String(a.opinions_json || '[]')),
              isDiscovered: Boolean(a.is_discovered),
              method: String(a.method),
            }));

            await db.insertReviewWithAnalysis({
              id: reviewId,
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
              originalText: trimmed,
              normalizedText: String(cr.normalized_text || trimmed),
              languageCode: String(cr.language_code),
              languageName: String(cr.language_name),
              isCodeMixed: Boolean(cr.is_code_mixed),
              overallSentiment: cr.overall_sentiment as 'positive' | 'neutral' | 'negative' | 'mixed',
              overallScore: Number(cr.overall_score ?? 0),
              overallConfidence: Number(cr.overall_confidence ?? 0),
              primaryEmotion: (cr.primary_emotion as EmotionLabel) || 'Unknown',
              emotionConfidence: Number(cr.emotion_confidence ?? 0),
              emotionUncertain: Boolean(cr.emotion_uncertain),
              emotionScores: JSON.parse(String(cr.emotion_scores_json || '{}')),
              aspects: cachedAspects,
              hasRatingMismatch: Boolean(cr.has_rating_mismatch),
              mismatchExplanation: cr.mismatch_explanation ? String(cr.mismatch_explanation) : null,
              analysisEngine: 'express_hybrid_clause_absa',
              modelVersion: MODEL_VERSION,
              verifiedPurchase,
              location,
              isDuplicate,
              textHash,
            });
            skippedUnchangedRows += 1;
            processedRows += 1;
            processedThisRun += 1;
            continue;
          }

          // New or changed review: run clause-level ABSA strictly on text (zero rating leakage)
          let analysis = analyzeReviewText(trimmed, { rating, domain });
          // Languages without a native lexicon: LLM-assisted analysis, capped per job to protect the API quota
          if (analysis.language.nativeSupport === false && llmAssistedUsed < LLM_ASSISTED_MAX_PER_JOB) {
            try {
              const assisted = await hybridPipeline.analyze(trimmed, { rating, domain });
              if (assisted.engine === 'gemini_hybrid') {
                analysis = assisted;
                llmAssistedUsed += 1;
              }
            } catch {
              // keep the rule-engine result; the language stays flagged as not natively supported
            }
          }
          await db.insertReviewWithAnalysis({
            id: reviewId,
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
            mismatchExplanation: analysis.ratingMismatch.explanation,
            analysisEngine: analysis.engine,
            modelVersion: analysis.modelVersion,
            verifiedPurchase,
            location,
            isDuplicate,
            textHash,
          });
          processedRows += 1;
          processedThisRun += 1;
        } catch (rowErr) {
          errorCount += 1;
          if (errorLog.length < 50) {
            errorLog.push(`Row ${i + 1}: ${rowErr instanceof Error ? rowErr.message : 'Unknown error'}`);
          }
        }
      }

      offset = end;
      const elapsedSec = Math.max(0.05, (performance.now() - runStarted) / 1000);
      const rowsPerSec = Number((processedThisRun / elapsedSec).toFixed(1));
      const remaining = Math.max(0, totalRows - offset);
      const etaSeconds = rowsPerSec > 0 ? Math.ceil(remaining / rowsPerSec) : null;

      await db.updateJobProgress(jobId, {
        status: 'running',
        lastOffset: offset,
        processedRows,
        skippedUnchangedRows,
        errorCount,
        rowsPerSec,
        etaSeconds,
        errorLog,
        message: `Processed ${processedRows.toLocaleString()} / ${totalRows.toLocaleString()} (${skippedUnchangedRows.toLocaleString()} unchanged reused).`,
      });

      // Yield control so HTTP requests & UI remain responsive between batches!
      await new Promise((resolve) => setImmediate(resolve));
    }

    // Completed
    const completedAt = new Date().toISOString();
    await db.refreshDatasetStats(datasetId, 'ready');
    await db.execute(
      'UPDATE datasets SET invalid_row_count = ?, skipped_unchanged_count = ? WHERE id = ?',
      [errorCount, skippedUnchangedRows, datasetId]
    );
    await db.updateJobProgress(jobId, {
      status: 'completed',
      lastOffset: allRows.length,
      processedRows,
      skippedUnchangedRows,
      errorCount,
      etaSeconds: 0,
      errorLog,
      completedAt,
      message: `Completed: ${processedRows.toLocaleString()} reviews saved (${skippedUnchangedRows.toLocaleString()} unchanged reused, ${errorCount} errors).`,
    });
    this.cleanupStagingFile(stagingFilePath);
  }
}

export const jobWorker = new JobWorkerManager();
