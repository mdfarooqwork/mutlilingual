import assert from 'node:assert/strict';
import { analyzeReviewText } from '../server/nlpEngine.ts';
import { computeTrends } from '../server/analytics.ts';
import { parseCsv } from '../server/store.ts';

// TEST 1: Core audit regression — 4-star mixed smartphone review
const mixedText = 'The display is amazing, but the battery is horrible and the camera is average.';
const res4 = analyzeReviewText(mixedText, { rating: 4 });
const res1 = analyzeReviewText(mixedText, { rating: 1 });
const res5 = analyzeReviewText(mixedText, { rating: 5 });

const byAspect = (r: typeof res4) =>
  Object.fromEntries(r.aspects.map((a) => [a.aspect, a.sentiment]));

const a4 = byAspect(res4);
assert.equal(a4.Display, 'positive', `Expected Display positive, got ${a4.Display}`);
assert.equal(a4.Battery, 'negative', `Expected Battery negative, got ${a4.Battery}`);
assert.equal(a4.Camera, 'neutral', `Expected Camera neutral, got ${a4.Camera}`);
assert.equal(res4.aspectSentimentUsesRating, false, 'Must never use star rating for aspect sentiment');
assert.equal(res4.ratingMismatch.hasMismatch, true, '4-star review with horrible battery must flag mismatch');

// TEST 2: Star-rating invariance (identical text with 1★ vs 5★ produces identical aspect sentiment)
assert.deepEqual(byAspect(res1), byAspect(res5), 'Aspect sentiment must be identical for 1-star and 5-star ratings');
assert.equal(res1.overallSentiment, res5.overallSentiment, 'Overall text sentiment must not depend on rating');
assert.equal(res1.emotion.primaryEmotion, res5.emotion.primaryEmotion, 'Emotion must not depend on rating');

// TEST 3: Negation handling
const negRes = analyzeReviewText('The battery is not good and the charging is not fast.');
const negAspects = byAspect(negRes);
assert.equal(negAspects.Battery, 'negative', 'Negated positive ("not good") must be negative');
assert.equal(negAspects.Charging, 'negative', 'Negated positive ("not fast") must be negative');

// TEST 4: Multilingual & code-mixed detection
const hiRes = analyzeReviewText('कैमरा बहुत शानदार है लेकिन बैटरी बहुत खराब है।', { rating: 3 });
assert.equal(hiRes.language.code, 'hi');
assert.equal(byAspect(hiRes).Camera, 'positive');
assert.equal(byAspect(hiRes).Battery, 'negative');

const teEnRes = analyzeReviewText('Phone display chala bagundi kaani battery backup baledu.', { rating: 4 });
assert.equal(teEnRes.language.code, 'te-en');
assert.equal(byAspect(teEnRes).Display, 'positive');
assert.equal(byAspect(teEnRes).Battery, 'negative');

// TEST 5: Trend analyzer must NOT fabricate dates when timestamps are missing
const trendNoDates = computeTrends([
  {
    id: 'r1',
    datasetId: 'd1',
    externalId: null,
    productId: 'p1',
    productName: 'Test',
    category: 'General',
    brand: null,
    source: 'CSV',
    reviewDate: null,
    hasRealTimestamp: false,
    rating: 4,
    originalText: 'Good display',
    normalizedText: 'Good display',
    languageCode: 'en',
    languageName: 'English',
    isCodeMixed: false,
    overallSentiment: 'positive',
    overallScore: 0.6,
    overallConfidence: 0.8,
    primaryEmotion: 'Satisfaction',
    emotionConfidence: 0.7,
    emotionUncertain: false,
    emotionScores: {
      Satisfaction: 1, Happiness: 0, Excitement: 0, Trust: 0,
      Frustration: 0, Anger: 0, Disappointment: 0, Sadness: 0,
      Confusion: 0, Fear: 0, Indifference: 0, Unknown: 0,
    },
    aspects: [],
    hasRatingMismatch: false,
    analysisEngine: 'express_hybrid_clause_absa',
    modelVersion: 'test',
    verifiedPurchase: null,
    location: null,
    isDuplicate: false,
  },
]);
assert.equal(trendNoDates.insufficientData, true, 'Missing timestamps must report insufficientData=true');
assert.equal(trendNoDates.series.length, 0, 'Must never fabricate trend periods');

// TEST 6: RFC-4180 CSV parser handles quoted commas
const parsed = parseCsv('product,rating,review\n"Phone X",4,"Great display, bad battery"');
assert.equal(parsed.rows.length, 1);
assert.equal(parsed.rows[0].review, 'Great display, bad battery');

console.log('ALL 6 INSIGHTLENS NLP REGRESSION TESTS PASSED');
