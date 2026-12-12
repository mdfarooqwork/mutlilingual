import fs from 'node:fs';
import path from 'node:path';
import { hashReviewText } from '../server/db.ts';
import { analyzeReviewText, MODEL_VERSION } from '../server/nlpEngine.ts';
import { parseCsv } from '../server/store.ts';
import type { DatasetRecord, ReviewRecord } from '../server/types.ts';

const csvPath = path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'sample_reviews_29cd5cf6.csv');
const outDir = path.resolve(process.cwd(), 'seed');
const outPath = path.join(outDir, 'demo_seed.json');

if (!fs.existsSync(csvPath)) {
  throw new Error(`Sample CSV not found at ${csvPath}`);
}
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const content = fs.readFileSync(csvPath, 'utf-8');
const { headers, rows } = parseCsv(content);

const datasetId = 'ds-demo-seed';
const seenHashes = new Set<string>();
const reviews: Array<ReviewRecord & { textHash: string; mismatchExplanation: string | null }> = [];
const products = new Set<string>();
const languages = new Set<string>();
let minDate: string | null = null;
let maxDate: string | null = null;
let dupCount = 0;

for (let i = 0; i < rows.length; i++) {
  const row = rows[i];
  const rawText = (row.review || '').trim();
  if (!rawText) continue;
  const productName = (row.product || 'Unknown Product').trim();
  const productId = productName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
  const reviewDate = (row.date || '').trim() || null;
  const rating = row.rating ? Number(row.rating) : null;

  const analysis = analyzeReviewText(rawText, {
    rating: rating !== null && !Number.isNaN(rating) ? rating : null,
    domain: 'electronics',
  });

  const textHash = hashReviewText(productName, analysis.normalizedText);
  const isDuplicate = seenHashes.has(textHash);
  if (isDuplicate) dupCount++;
  seenHashes.add(textHash);

  products.add(productId);
  languages.add(analysis.language.name);
  if (reviewDate) {
    if (!minDate || reviewDate < minDate) minDate = reviewDate;
    if (!maxDate || reviewDate > maxDate) maxDate = reviewDate;
  }

  reviews.push({
    id: `seed-${row.review_id || i + 1}`,
    datasetId,
    externalId: row.review_id || null,
    productId,
    productName,
    category: 'Electronics',
    brand: null,
    source: 'Demo Seed',
    reviewDate,
    hasRealTimestamp: Boolean(reviewDate),
    rating: rating !== null && !Number.isNaN(rating) ? rating : null,
    originalText: rawText,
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
    analysisEngine: 'rule_based',
    modelVersion: MODEL_VERSION,
    verifiedPurchase: null,
    location: null,
    isDuplicate,
    textHash,
  });
}

const dataset: DatasetRecord = {
  id: datasetId,
  workspaceId: 'ws-default',
  name: 'F55 Multilingual Electronics (Pre-computed Demo)',
  filename: 'demo_seed.json',
  isDemo: true,
  domain: 'electronics',
  uploadedAt: new Date().toISOString(),
  rowCount: rows.length,
  validRowCount: reviews.length,
  invalidRowCount: rows.length - reviews.length,
  duplicateRowCount: dupCount,
  skippedUnchangedCount: 0,
  hasTimestamps: Boolean(minDate),
  dateRangeStart: minDate,
  dateRangeEnd: maxDate,
  productCount: products.size,
  languages: Array.from(languages).sort(),
  columnsDetected: headers,
  columnMapping: {
    reviewId: 'review_id',
    reviewText: 'review',
    productName: 'product',
    reviewDate: 'date',
    rating: 'rating',
    language: 'language',
  },
  analysisEngine: 'rule_based',
  status: 'ready',
  notes: 'Pre-computed rule-based ABSA seed loaded directly into the database with zero Gemini calls.',
};

fs.writeFileSync(outPath, JSON.stringify({ dataset, reviews }, null, 2), 'utf-8');
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`Generated ${outPath}: ${reviews.length} pre-analyzed reviews (${kb} KB)`);
