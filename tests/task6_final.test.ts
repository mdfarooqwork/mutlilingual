import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { analyzeReviewText } from '../server/nlpEngine.ts';
import { HybridNlpPipeline, fuseRuleAndTransformer, shouldProbeFastApi } from '../server/nlpPipeline.ts';

const aspectsOf = (r: { aspects: Array<{ aspect: string; sentiment: string }> }) =>
  Object.fromEntries(r.aspects.map((a) => [a.aspect, a.sentiment]));

async function main() {
  // ---- 1. Short-review language detection (both directions) ----
  const foreign: Array<[string, string]> = [
    ['Les performances sont rapides et fluides.', 'fr'], ['Ótimo custo-benefício.', 'pt'], ['Muy bueno.', 'es'],
    ['Sehr gut!', 'de'], ['Bon produit.', 'fr'], ['Pantalla perfecta.', 'es'], ['Produto excelente, recomendo.', 'pt'],
  ];
  for (const [t, l] of foreign) assert.equal(analyzeReviewText(t).language.code, l, `language for "${t}"`);
  for (const t of ['Excellent service.', 'Great performance.', 'Normal product.', 'A good phone.', 'Super fast delivery.', 'Nice design.', 'Original product.', 'Sound is ok.']) {
    assert.equal(analyzeReviewText(t).language.code, 'en', `English short review misdetected: "${t}"`);
  }

  // ---- 2. Cross-language keyword clashes must not create aspects ----
  assert.equal(aspectsOf(analyzeReviewText('Not bad at all, the sound quality is decent.'))['Room & Amenities'], undefined);
  assert.equal(aspectsOf(analyzeReviewText('Superb summer sale discounts and delivery arrived two days early.')).Cleanliness, undefined);
  assert.equal(aspectsOf(analyzeReviewText('Ambiance is warm and cozy.')).Heating, undefined);
  assert.equal(aspectsOf(analyzeReviewText('Sleep tracking insights are accurate.'))['Delivery & Shipping'], undefined);
  assert.equal(analyzeReviewText('My son loves this tablet.').aspects.length, 0);

  // ---- 3. Hospitality aspects (English, Indic, international) ----
  const h1 = aspectsOf(analyzeReviewText('The room was spotless and the staff were very helpful.'));
  assert.equal(h1['Room & Amenities'], 'positive'); assert.equal(h1['Customer Service'], 'positive');
  const h2 = aspectsOf(analyzeReviewText('Food was cold and the waiter was rude.'));
  assert.equal(h2['Food & Taste'], 'negative'); assert.equal(h2['Customer Service'], 'negative');
  assert.equal(aspectsOf(analyzeReviewText('कमरा बहुत साफ था और खाना स्वादिष्ट था'))['Food & Taste'], 'positive');
  assert.equal(aspectsOf(analyzeReviewText('அறை மிகவும் சுத்தமாக இருந்தது'))['Room & Amenities'], 'positive');
  assert.equal(aspectsOf(analyzeReviewText('La habitación estaba sucia.'))['Room & Amenities'], 'negative');

  // ---- 4. English opinion coverage ----
  assert.equal(analyzeReviewText('Room hygiene was impeccable.').overallSentiment, 'positive');
  assert.equal(analyzeReviewText('Package arrived completely crushed and items were shattered.').overallSentiment, 'negative');

  // ---- 5. Sarcasm (pipeline, rule mode) ----
  const pipe = new HybridNlpPipeline();
  const sarc = async (t: string) => pipe.analyze(t, { engineMode: 'rule_based' } as never);
  const s1 = await sarc('Great, another phone that dies in two hours. Just perfect.');
  assert.equal(s1.overallSentiment, 'negative'); assert.equal(aspectsOf(s1).Battery, 'negative'); assert.equal(s1.nuances?.sarcasm, true);
  assert.equal((await sarc('Oh great, the update broke the camera again.')).overallSentiment, 'negative');
  assert.equal((await sarc('Yeah right, "fast delivery". It took three weeks.')).overallSentiment, 'negative');
  const notSarc = await sarc('Just what I needed, a great laptop for college.');
  assert.equal(notSarc.nuances?.sarcasm, false); assert.equal(notSarc.overallSentiment, 'positive');

  // ---- 6. Emotion: sentiment prior when no emotion word is present ----
  const e1 = analyzeReviewText('Package arrived completely crushed and items were shattered.');
  assert.notEqual(e1.emotion.primaryEmotion, 'Unknown');
  const e2 = analyzeReviewText('The camera sensor captures vivid colors.');
  if (e2.emotion.method === 'sentiment_prior') { assert.equal(e2.emotion.primaryEmotion, 'Satisfaction'); assert.equal(e2.emotion.uncertain, true); }

  // ---- 7. Transformer fusion (pure function) ----
  const rule = analyzeReviewText('The battery is okay and the camera is great.');
  const fused = fuseRuleAndTransformer(rule as never, rule.aspects.map((a) => ({ aspect: a.aspect, sentiment: a.aspect === 'Battery' ? 'negative' : 'positive', score: a.aspect === 'Battery' ? -0.9 : 0.9, confidence: 0.9 })) as never, { modelName: 'stub' });
  assert.equal(aspectsOf(fused).Camera, 'positive');
  assert.equal(fused.engine, 'fastapi_transformer');

  // ---- 8. Transformer service integration with a stub server (up, then down) ----
  assert.equal(shouldProbeFastApi('http://localhost:8000'), process.env.RENDER === 'true' ? false : true);
  assert.equal(shouldProbeFastApi('https://user-insightlens.hf.space'), true);
  let calls = 0;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/health') return res.end(JSON.stringify({ status: 'ok', service: 'InsightLens FastAPI NLP', model: 'stub', model_loaded: true }));
      if (req.url === '/api/nlp/clause-sentiment') {
        calls++;
        const items = JSON.parse(body).items as Array<{ aspect: string; text: string }>;
        return res.end(JSON.stringify({ model: 'stub-xlmr', results: items.map((i) => {
          const neg = /terrible|slow|bad|worst/i.test(i.text);
          return { aspect: i.aspect, sentiment: neg ? 'negative' : 'positive', score: neg ? -0.9 : 0.85, confidence: 0.92 };
        }) }));
      }
      res.statusCode = 404; res.end('{}');
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const hp = new HybridNlpPipeline();
  const up = await hp.analyze('The camera is great but the battery is terrible.', { fastApiUrl: url, confidenceThreshold: 0.45 } as never);
  assert.ok(calls >= 1, 'transformer clause endpoint should be called');
  assert.equal(up.engine, 'fastapi_transformer');
  assert.equal(aspectsOf(up).Battery, 'negative'); assert.equal(aspectsOf(up).Camera, 'positive');
  await new Promise<void>((r) => server.close(() => r()));
  // Service now down: health is cached for 60 s, so the clause call fails and the rule result is used
  const down = await hp.analyze('The camera is great but the battery is terrible.', { fastApiUrl: url, confidenceThreshold: 0.45 } as never);
  assert.equal(aspectsOf(down).Battery, 'negative');
  assert.notEqual(down.engine, 'fastapi_transformer');

  console.log('ALL TASK 6 FINAL TESTS PASSED (language ID, keyword clashes, hospitality, opinions, sarcasm, emotion prior, transformer fusion)');
}

main().catch((e) => { console.error(e); process.exit(1); });
