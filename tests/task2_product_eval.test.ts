import assert from 'node:assert/strict';
import {
  computeBootstrapCIs,
  computeCalibration,
  computeClassification,
  computeMcNemarTest,
  runFullAspectEvaluation,
  stratifiedReviewSplit,
  type AspectKeyRow,
} from '../server/evaluationEngine.ts';

async function runTests() {
  // 1. Metric math vs hand-computed analytical ground truth
  const cls = computeClassification(
    [
      { trueLabel: 'positive', predLabel: 'positive' },
      { trueLabel: 'positive', predLabel: 'positive' },
      { trueLabel: 'positive', predLabel: 'negative' },
      { trueLabel: 'negative', predLabel: 'negative' },
      { trueLabel: 'negative', predLabel: 'neutral' },
      { trueLabel: 'neutral', predLabel: 'neutral' },
    ],
    ['negative', 'neutral', 'positive']
  );
  // 4/6 = 0.6667 accuracy
  assert.equal(cls.accuracy, 0.6667, `Expected accuracy 0.6667, got ${cls.accuracy}`);
  // positive: TP=2, FP=0, FN=1 => P=1, R=2/3, F1=0.8
  const pos = cls.perClass.find((c) => c.label === 'positive')!;
  assert.equal(pos.precision, 1);
  assert.equal(pos.recall, 0.6667);
  assert.equal(pos.f1, 0.8);
  // negative: TP=1, FP=1, FN=1 => P=0.5, R=0.5, F1=0.5
  const neg = cls.perClass.find((c) => c.label === 'negative')!;
  assert.equal(neg.f1, 0.5);
  // neutral: TP=1, FP=1, FN=0 => P=0.5, R=1, F1=0.6667
  const neu = cls.perClass.find((c) => c.label === 'neutral')!;
  assert.equal(neu.f1, 0.6667);

  // 2. ECE exact analytical test: 2 bins, both perfectly miscalibrated by 0.2
  const cal = computeCalibration([
    { correct: true, confidence: 0.8 },
    { correct: false, confidence: 0.8 }, // bin 80-90%: acc=0.5, avgConf=0.8, diff=0.3
  ]);
  assert.equal(cal.ece, 0.3, `Expected ECE 0.3, got ${cal.ece}`);

  // 3. McNemar exact binomial test (b=8, c=0 => two-sided p = 2 * 0.5^8 = 0.0078125)
  const propOk = [true, true, true, true, true, true, true, true, false, false];
  const baseOk = [false, false, false, false, false, false, false, false, false, false];
  const mcn = computeMcNemarTest(propOk, baseOk, 'base', 'Baseline');
  assert.equal(mcn.method, 'exact_binomial');
  assert.equal(mcn.b, 8);
  assert.equal(mcn.c, 0);
  assert.ok(Math.abs(mcn.pValue - 0.007813) < 1e-4, `Expected p≈0.007813, got ${mcn.pValue}`);
  assert.equal(mcn.significantAt05, true);

  // 4. Bootstrap 95% CI sanity
  const pairs = Array.from({ length: 40 }, (_, i) => ({
    trueLabel: i % 2 === 0 ? 'positive' : 'negative',
    predLabel: i < 36 ? (i % 2 === 0 ? 'positive' : 'negative') : i % 2 === 0 ? 'negative' : 'positive',
  }));
  const ci = computeBootstrapCIs(pairs, ['negative', 'positive'], 1000, 42);
  assert.ok(ci.accuracyCI95 && ci.accuracyCI95.low <= 0.9 && ci.accuracyCI95.high >= 0.9);
  assert.equal(ci.accuracyCI95!.resamples, 1000);

  // 5. Stratified split determinism (same seed -> identical split)
  const rows: AspectKeyRow[] = [
    { reviewId: 'r1', reviewText: 'Great battery life', aspect: 'Battery', sentiment: 'positive', language: 'en', product: 'P1' },
    { reviewId: 'r2', reviewText: 'Poor camera quality', aspect: 'Camera', sentiment: 'negative', language: 'en', product: 'P1' },
    { reviewId: 'r3', reviewText: 'Average display', aspect: 'Display', sentiment: 'neutral', language: 'en', product: 'P1' },
    { reviewId: 'r4', reviewText: 'बैटरी जल्दी खत्म हो जाती है', aspect: 'Battery', sentiment: 'negative', language: 'hi', product: 'P2' },
    { reviewId: 'r5', reviewText: 'कैमरा शानदार है', aspect: 'Camera', sentiment: 'positive', language: 'hi', product: 'P2' },
    { reviewId: 'r6', reviewText: 'Phone heating issue terrible', aspect: 'Heating', sentiment: 'negative', language: 'en', product: 'P2' },
    { reviewId: 'r7', reviewText: 'Amazing screen and fast charging', aspect: 'Display', sentiment: 'positive', language: 'en', product: 'P1' },
    { reviewId: 'r8', reviewText: 'Expected better for ₹50,000.', aspect: 'Price & Value', sentiment: 'negative', language: 'en', product: 'P2' },
  ];
  const s1 = stratifiedReviewSplit(rows, 0.3, 123);
  const s2 = stratifiedReviewSplit(rows, 0.3, 123);
  assert.deepEqual(Array.from(s1.testIdSet).sort(), Array.from(s2.testIdSet).sort(), 'Stratified split must be deterministic for fixed seed');

  // 6. Full evaluation report: perProduct, perLanguage <30 guard, ablation matrix, 5-fold CV, transformer offline notice
  const report = await runFullAspectEvaluation({
    rows,
    datasetName: 'UnitTestSet',
    isSynthetic: true,
    seed: 42,
    cvFolds: 3,
    runAllAblations: true,
    bootstrapResamples: 300,
    fastApiUrl: 'http://127.0.0.1:59999', // guaranteed offline
  });
  assert.equal(report.insufficientSampleOverall, true);
  assert.ok(report.sampleNote?.includes('insufficient sample'));
  assert.ok(report.perProduct.length >= 1);
  assert.ok(report.perProduct.every((p) => p.insufficientSample && p.note?.includes('insufficient sample')));
  assert.ok(report.ablationMatrix && report.ablationMatrix.length === 4);
  assert.ok(report.crossValidation && report.crossValidation.folds === 3);
  assert.equal(report.transformerStatus.available, false);
  assert.ok(report.transformerStatus.message.includes('not evaluated'));
  assert.ok(report.config.datasetHash.length === 16);

  // 7. Strict product-scoped evaluation
  const scoped = await runFullAspectEvaluation({
    rows,
    datasetName: 'ScopedP1',
    isSynthetic: true,
    productFilter: 'P1',
    seed: 42,
    bootstrapResamples: 200,
    fastApiUrl: 'http://127.0.0.1:59999',
  });
  assert.equal(scoped.totalRows, 4, `Expected 4 rows for P1, got ${scoped.totalRows}`);
  assert.equal(scoped.perProduct.length, 1);
  assert.equal(scoped.perProduct[0].product, 'P1');

  console.log('ALL TASK 2 PRODUCT-SCOPED & EVALUATION TESTS PASSED');
  console.log(
    JSON.stringify({
      accuracy: cls.accuracy,
      ece: cal.ece,
      mcnemarP: mcn.pValue,
      cvMeanAcc: report.crossValidation?.accuracyMean,
      ablationVariants: report.ablationMatrix?.map((a) => ({ key: a.variantKey, f1: a.macroF1 })),
      transformerStatus: report.transformerStatus.message,
    })
  );
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
