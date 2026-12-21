import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  analyzeReviewText,
  EMOTION_12_TO_7_MAP,
  mapEmotionToEkman,
} from '../server/nlpEngine.ts';
import {
  detectLanguageEnhanced,
  hybridPipeline,
  RuleBasedProvider,
  transliterateRomanizedIndic,
} from '../server/nlpPipeline.ts';
import {
  clearAskCache,
  friendlyGeminiFallbackMessage,
  withGeminiRetry,
} from '../server/askEngine.ts';

const byAspect = (aspects: Array<{ aspect: string; sentiment: string }>) =>
  Object.fromEntries(aspects.map((a) => [a.aspect, a.sentiment]));

async function main() {
  const rule = new RuleBasedProvider();

  // Regression 1: "The battery drains too fast" -> Battery = negative, NO false Performance aspect
  const b1 = analyzeReviewText('The battery drains too fast');
  const b1Map = byAspect(b1.aspects);
  assert.equal(b1Map.Battery, 'negative', `Bug 1 failed: expected Battery=negative, got ${JSON.stringify(b1Map)}`);
  assert.equal(b1Map.Performance, undefined, `Bug 1 failed: unexpected false Performance aspect in ${JSON.stringify(b1Map)}`);
  assert.equal(b1.overallSentiment, 'negative');
  // Additional phrase checks
  assert.equal(byAspect(analyzeReviewText('Phone hangs a lot after update').aspects).Performance, 'negative');
  assert.equal(byAspect(analyzeReviewText('It heats up quickly while gaming').aspects).Heating, 'negative');
  assert.equal(byAspect(analyzeReviewText('The battery dies quickly').aspects).Battery, 'negative');

  // Regression 2: Hindi "बैटरी जल्दी खत्म हो जाती है" -> Battery = negative
  const b2 = analyzeReviewText('बैटरी जल्दी खत्म हो जाती है');
  const b2Map = byAspect(b2.aspects);
  assert.equal(b2.language.code, 'hi');
  assert.equal(b2Map.Battery, 'negative', `Bug 2 failed: expected Battery=negative, got ${JSON.stringify(b2Map)}`);
  assert.equal(b2.overallSentiment, 'negative');
  assert.equal(b2.noOpinionFound, false);

  // Regression 3: Telugu 1★ "కస్టమర్ సర్వీస్ చాలా చెడ్డగా ఉంది" -> Customer Service = negative (never driven by rating)
  const b3 = analyzeReviewText('కస్టమర్ సర్వీస్ చాలా చెడ్డగా ఉంది', { rating: 1 });
  const b3_5 = analyzeReviewText('కస్టమర్ సర్వీస్ చాలా చెడ్డగా ఉంది', { rating: 5 });
  const b3Map = byAspect(b3.aspects);
  assert.equal(b3.language.code, 'te');
  assert.equal(b3Map['Customer Service'], 'negative', `Bug 3 failed: expected Customer Service=negative, got ${JSON.stringify(b3Map)}`);
  assert.equal(b3.overallSentiment, 'negative');
  assert.deepEqual(b3Map, byAspect(b3_5.aspects), 'Bug 3 failed: rating leaked into aspect sentiment');

  // Regression 4: Kannada & Malayalam lexicons + low-confidence noOpinionFound escalation
  const kn = analyzeReviewText('ಗ್ರಾಹಕ ಸೇವೆ ತುಂಬಾ ಕಳಪೆಯಾಗಿದೆ.');
  assert.equal(kn.overallSentiment, 'negative', `Bug 4a (kn) failed: got ${kn.overallSentiment}`);
  assert.ok(kn.overallConfidence >= 0.55, `Bug 4a (kn) low conf: ${kn.overallConfidence}`);
  const ml = analyzeReviewText('ക്യാമറ മികച്ചതാണ് എന്നാൽ ബാറ്ററി വേഗത്തിൽ തീരുന്നു.');
  const mlMap = byAspect(ml.aspects);
  assert.equal(mlMap.Camera, 'positive', `Bug 4b (ml camera) failed: ${JSON.stringify(mlMap)}`);
  assert.equal(mlMap.Battery, 'negative', `Bug 4b (ml battery) failed: ${JSON.stringify(mlMap)}`);
  // Opinionless text -> noOpinionFound = true, confidence <= 0.32, triggers hybrid escalation trace
  const noOp = analyzeReviewText('Item arrived in a box.');
  assert.equal(noOp.noOpinionFound, true, 'Bug 4c failed: expected noOpinionFound=true');
  assert.ok(noOp.overallConfidence <= 0.32, `Bug 4c failed: expected low conf, got ${noOp.overallConfidence}`);
  const escalated = await hybridPipeline.analyze('Item arrived in a box.', {
    mode: 'auto',
    confidenceThreshold: 0.45,
  });
  assert.ok(
    escalated.engineTrace?.some((t) => t.reason.includes('No opinion cue found') || t.status === 'escalated' || t.reason.includes('confidence')),
    `Bug 4d failed: expected escalation attempt in trace: ${JSON.stringify(escalated.engineTrace)}`
  );

  // Regression 5: Emotion lexicon coverage & configurable 12-class vs 7-class Ekman mapping
  assert.equal(EMOTION_12_TO_7_MAP.Satisfaction, 'Joy');
  assert.equal(EMOTION_12_TO_7_MAP.Frustration, 'Anger');
  assert.equal(EMOTION_12_TO_7_MAP.Disappointment, 'Sadness');
  assert.equal(EMOTION_12_TO_7_MAP.Confusion, 'Surprise');
  assert.equal(EMOTION_12_TO_7_MAP.Unknown, 'Neutral');
  const e7 = analyzeReviewText('The battery drains too fast and the screen is great!', {
    emotionLabelSet: '7-class',
  });
  assert.equal(e7.emotion.emotionLabelSet, '7-class');
  assert.ok(['Joy', 'Anger', 'Sadness', 'Fear', 'Surprise', 'Disgust', 'Neutral'].includes(e7.emotion.ekmanEmotion || ''));
  const disgust = mapEmotionToEkman('Anger', {
    Satisfaction: 0, Happiness: 0, Excitement: 0, Trust: 0, Frustration: 0, Anger: 1,
    Disappointment: 0, Sadness: 0, Confusion: 0, Fear: 0, Indifference: 0, Unknown: 0,
  }, 'this is a total scam and garbage');
  assert.equal(disgust.ekmanEmotion, 'Disgust');

  // Verify Unknown emotion % dropped significantly on demo seed reviews
  const seed = JSON.parse(fs.readFileSync('seed/demo_seed.json', 'utf8'));
  let unkBefore = 0;
  let unkAfter = 0;
  const langStats: Record<string, { n: number; neu: number; confSum: number; unkEmo: number }> = {};
  for (const r of seed.reviews) {
    if (r.primaryEmotion === 'Unknown') unkBefore += 1;
    const res = await rule.analyze(r.originalText, { rating: r.rating });
    if (res.emotion.primaryEmotion === 'Unknown') unkAfter += 1;
    const l = r.languageCode || 'unknown';
    langStats[l] = langStats[l] || { n: 0, neu: 0, confSum: 0, unkEmo: 0 };
    langStats[l].n += 1;
    if (res.overallSentiment === 'neutral') langStats[l].neu += 1;
    langStats[l].confSum += res.overallConfidence;
    if (res.emotion.primaryEmotion === 'Unknown') langStats[l].unkEmo += 1;
  }
  const unkPctBefore = (unkBefore / seed.reviews.length) * 100;
  const unkPctAfter = (unkAfter / seed.reviews.length) * 100;
  assert.ok(unkPctAfter < 35, `Bug 5 failed: Unknown emotion % still too high (${unkPctAfter.toFixed(1)}%)`);

  // Regression 6: Gemini retry with exponential backoff & friendly fallback message
  clearAskCache();
  let calls = 0;
  const val = await withGeminiRetry(
    async () => {
      calls += 1;
      if (calls < 3) throw new Error('503 Service Unavailable: high demand');
      return 'recovered';
    },
    { maxRetries: 3, baseDelayMs: 10, timeoutMs: 2000 }
  );
  assert.equal(val, 'recovered', 'Bug 6 failed: retry did not recover');
  assert.equal(calls, 3, `Bug 6 failed: expected 3 attempts, got ${calls}`);
  const friendly = friendlyGeminiFallbackMessage(new Error('503 UNAVAILABLE {"error":{"code":503}}'));
  assert.ok(!friendly.includes('503') && !friendly.includes('{'), `Bug 6 failed: raw error leaked: ${friendly}`);

  // Regression 7: Romanised Indic detection & transliteration (Tanglish, Telugu, Kannada, Malayalam)
  const taLang = detectLanguageEnhanced('Phone nalla iruku aana battery romba seekiram mudiyudhu');
  assert.equal(taLang.code, 'ta-en', `Bug 7a failed: expected ta-en, got ${taLang.code}`);
  assert.equal(taLang.isCodeMixed, true);
  const taTrans = transliterateRomanizedIndic('Phone nalla iruku aana battery romba seekiram mudiyudhu', 'ta-en');
  assert.ok(/[\u0B80-\u0BFF]/.test(taTrans), `Bug 7b failed: expected Tamil script after transliteration, got ${taTrans}`);
  const taAnalysis = await rule.analyze('Phone nalla iruku aana battery romba seekiram mudiyudhu');
  assert.equal(byAspect(taAnalysis.aspects).Battery, 'negative', `Bug 7c failed: expected Battery=negative, got ${JSON.stringify(byAspect(taAnalysis.aspects))}`);
  assert.equal(detectLanguageEnhanced('Camera tumba chennagide aadare battery begane khaliyagutte').code, 'kn-en');
  assert.equal(detectLanguageEnhanced('Camera mikachathu ennaal battery vegathil theerunnu').code, 'ml-en');

  console.log('ALL TASK 1 REGRESSION TESTS PASSED');
  console.log(`Emotion Unknown % on demo seed: ${unkPctBefore.toFixed(1)}% -> ${unkPctAfter.toFixed(1)}%`);
  console.log('Demo seed BY LANG (after Task 1):', Object.fromEntries(
    Object.entries(langStats).map(([k, v]) => [k, {
      n: v.n,
      neuPct: +(v.neu / v.n * 100).toFixed(1),
      avgConf: +(v.confSum / v.n).toFixed(3),
      unkEmoPct: +(v.unkEmo / v.n * 100).toFixed(1),
    }])
  ));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
