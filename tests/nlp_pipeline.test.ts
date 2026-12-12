import assert from 'node:assert/strict';
import { hybridPipeline, RuleBasedProvider } from '../server/nlpPipeline.ts';

const byAspect = (aspects: Array<{ aspect: string; sentiment: string }>) =>
  Object.fromEntries(aspects.map((a) => [a.aspect, a.sentiment]));

async function main() {
  const rule = new RuleBasedProvider();

  // 1. Sarcasm
  const sarcasm = await rule.analyze('Amazing battery! Dies in just two hours.', { rating: 5 });
  const sarcasmAspects = byAspect(sarcasm.aspects);
  assert.equal(sarcasmAspects.Battery, 'negative', `Expected Battery negative, got ${sarcasmAspects.Battery}`);
  assert.equal(sarcasm.nuances?.sarcasm, true, 'Expected sarcasm nuance flag');
  assert.equal(sarcasm.aspectSentimentUsesRating, false);
  assert.equal(sarcasm.overallSentiment, 'negative');

  // 2. Contraction negation
  const neg = await rule.analyze("The camera isn't bad at all.");
  const negAspects = byAspect(neg.aspects);
  assert.equal(negAspects.Camera, 'positive', `Expected Camera positive, got ${negAspects.Camera}`);
  assert.equal(neg.nuances?.negation, true, 'Expected negation nuance flag');
  assert.equal(neg.overallSentiment, 'positive');

  // 3. Disappointment relative to price
  const price = await rule.analyze('Expected better for ₹50,000.');
  const priceAspects = byAspect(price.aspects);
  assert.equal(priceAspects['Price & Value'], 'negative', `Expected Price & Value negative, got ${priceAspects['Price & Value']}`);
  assert.equal(price.nuances?.priceDisappointment, true, 'Expected priceDisappointment nuance flag');
  assert.equal(price.emotion.primaryEmotion, 'Disappointment', `Expected Disappointment, got ${price.emotion.primaryEmotion}`);

  // 4. Telugu-English positive
  const tePos = await rule.analyze('Battery champesthundi bro, full day vasthundi.');
  const tePosAspects = byAspect(tePos.aspects);
  assert.equal(tePos.language.code, 'te-en', `Expected te-en, got ${tePos.language.code}`);
  assert.equal(tePos.language.isCodeMixed, true);
  assert.equal(tePosAspects.Battery, 'positive', `Expected Battery positive, got ${tePosAspects.Battery}`);
  assert.equal(tePos.overallSentiment, 'positive');

  // 5. Telugu-English mixed sentiment
  const teMix = await rule.analyze('Phone bagundi kani heating ekkuva.');
  const teMixAspects = byAspect(teMix.aspects);
  assert.equal(teMix.language.code, 'te-en', `Expected te-en, got ${teMix.language.code}`);
  assert.equal(teMixAspects.Overall, 'positive', `Expected Overall positive, got ${teMixAspects.Overall}`);
  assert.equal(teMixAspects.Heating, 'negative', `Expected Heating negative, got ${teMixAspects.Heating}`);
  assert.equal(teMix.overallSentiment, 'mixed', `Expected mixed sentiment, got ${teMix.overallSentiment}`);
  assert.equal(teMix.nuances?.mixedSentiment, true);

  // 6. Software frustration idiom
  const sw = await rule.analyze('Another update, another problem.');
  const swAspects = byAspect(sw.aspects);
  assert.equal(swAspects['Software & UI'], 'negative', `Expected Software & UI negative, got ${swAspects['Software & UI']}`);
  assert.equal(sw.emotion.primaryEmotion, 'Frustration', `Expected Frustration, got ${sw.emotion.primaryEmotion}`);

  // 7. Comparison detection
  const comp = await rule.analyze('My previous phone was better than this one.');
  assert.equal(comp.nuances?.comparison, true, 'Expected comparison nuance flag');
  assert.equal(comp.overallSentiment, 'negative', 'Expected negative sentiment on negative comparison');

  // 8. Hybrid router records engineTrace with speed & confidence
  const routed = await hybridPipeline.analyze("The camera isn't bad at all.", {
    mode: 'rule_based',
    confidenceThreshold: 0.6,
  });
  assert.ok(Array.isArray(routed.engineTrace) && routed.engineTrace.length >= 1, 'Expected non-empty engineTrace');
  assert.equal(routed.engineTrace![0].status, 'used');
  assert.equal(typeof routed.engineTrace![0].latencyMs, 'number');
  assert.equal(typeof routed.engineTrace![0].confidence, 'number');

  // 9. Star-rating invariance
  const r1 = await rule.analyze('Amazing battery! Dies in just two hours.', { rating: 1 });
  const r5 = await rule.analyze('Amazing battery! Dies in just two hours.', { rating: 5 });
  assert.deepEqual(byAspect(r1.aspects), byAspect(r5.aspects));
  assert.equal(r1.overallSentiment, r5.overallSentiment);

  console.log('ALL 9 HYBRID NLP PIPELINE UNIT TESTS PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
