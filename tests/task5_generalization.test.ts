import assert from 'node:assert/strict';
import { analyzeReviewText } from '../server/nlpEngine.ts';

// Held-out sentences that were NOT used to write the Task 1-3 lexicon fixes.
// They check that overall sentiment agrees with aspect sentiment, and that common
// phrasings in each language generalise beyond the original regression cases.
const byAspect = (text: string) => {
  const r = analyzeReviewText(text);
  return { overall: r.overallSentiment, lang: r.language.code, aspects: Object.fromEntries(r.aspects.map((a) => [a.aspect, a.sentiment])) };
};

const cases: Array<{ text: string; lang?: string; overall: string; aspects: Record<string, string> }> = [
  { text: 'Battery life is short and the screen is very bright and clear.', overall: 'mixed', aspects: { Battery: 'negative', Display: 'positive' } },
  { text: 'डिलीवरी बहुत देर से हुई', lang: 'hi', overall: 'negative', aspects: { 'Delivery & Shipping': 'negative' } },
  { text: 'camera mast hai par battery bekaar hai', overall: 'mixed', aspects: { Camera: 'positive', Battery: 'negative' } },
  { text: 'కెమెరా చాలా బాగుంది కానీ బ్యాటరీ త్వరగా అయిపోతుంది', lang: 'te', overall: 'mixed', aspects: { Camera: 'positive', Battery: 'negative' } },
  { text: 'டெலிவரி மிகவும் தாமதமாக வந்தது', lang: 'ta', overall: 'negative', aspects: { 'Delivery & Shipping': 'negative' } },
  { text: 'ಬ್ಯಾಟರಿ ಚೆನ್ನಾಗಿಲ್ಲ', lang: 'kn', overall: 'negative', aspects: { Battery: 'negative' } },
  { text: 'Der Akku hält nicht lange.', lang: 'de', overall: 'negative', aspects: { Battery: 'negative' } },
  { text: 'La entrega fue muy lenta y el precio es caro.', lang: 'es', overall: 'negative', aspects: { 'Delivery & Shipping': 'negative', 'Price & Value': 'negative' } },
  { text: '电池续航很差，但是屏幕很好。', lang: 'zh', overall: 'mixed', aspects: { Battery: 'negative', Display: 'positive' } },
];

let failures = 0;
for (const c of cases) {
  const got = byAspect(c.text);
  try {
    if (c.lang) assert.equal(got.lang, c.lang, 'language');
    assert.equal(got.overall, c.overall, 'overall');
    for (const [k, v] of Object.entries(c.aspects)) assert.equal(got.aspects[k], v, `aspect ${k}`);
  } catch (e) {
    failures++;
    console.error(`FAIL: ${c.text}\n  expected ${JSON.stringify(c)}\n  got ${JSON.stringify(got)}\n  ${(e as Error).message}`);
  }
}

// Hinglish "par" must only split as "but" after a verb, not when it means "on"
const onCase = analyzeReviewText('screen par scratch aa gaya, bahut kharab');
assert.ok(onCase.aspects.some((a) => a.aspect === 'Display'), 'Display aspect expected for "screen par ..."');

assert.equal(failures, 0, `${failures} generalization case(s) failed`);
console.log(`ALL ${cases.length + 1} TASK 5 GENERALIZATION TESTS PASSED`);
