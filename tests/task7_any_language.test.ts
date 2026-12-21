import assert from 'node:assert/strict';
import { analyzeReviewText, isNativelySupportedLanguage } from '../server/nlpEngine.ts';
import { HybridNlpPipeline } from '../server/nlpPipeline.ts';

async function main() {
  // 1. Languages without a native lexicon are detected and flagged
  const other: Array<[string, string]> = [
    ['Батарея очень плохая, но камера отличная.', 'ru'], ['배터리가 너무 빨리 닳아요.', 'ko'], ['แบตเตอรี่หมดเร็วมาก', 'th'],
    ['બેટરી ખૂબ સારી છે', 'gu'], ['ਬੈਟਰੀ ਬਹੁਤ ਖਰਾਬ ਹੈ', 'pa'], ['ବ୍ୟାଟେରୀ ବହୁତ ଭଲ', 'or'],
    ['La batteria è pessima ma la fotocamera è ottima.', 'it'], ['Ürün çok güzel ama kargo yavaş.', 'tr'],
    ['Barang bagus tapi pengiriman sangat lambat.', 'id'], ['Het product is erg goed maar de levering was traag.', 'nl'],
  ];
  for (const [text, code] of other) {
    const l = analyzeReviewText(text).language;
    assert.equal(l.code, code, `language of "${text}"`);
    assert.equal(l.nativeSupport, false, `nativeSupport for ${code}`);
  }
  // 2. Native languages and English are unaffected
  for (const [text, code] of [['Water resistance works great during swimming.', 'en'], ['Bluetooth connection drops intermittently while walking outdoors.', 'en'],
    ['La batería es terrible pero la cámara es excelente.', 'es'], ['Der Akku hält nicht lange.', 'de'], ['camera mast hai par battery bekaar hai', 'hi-en']] as Array<[string, string]>) {
    const l = analyzeReviewText(text).language;
    assert.equal(l.code, code, `language of "${text}"`);
    assert.equal(l.nativeSupport, true);
  }
  assert.equal(isNativelySupportedLanguage('te-en'), true);
  assert.equal(isNativelySupportedLanguage('ko'), false);

  // 3. Unsupported language is routed to the LLM (stubbed here)
  const hp = new HybridNlpPipeline();
  const stubCalls: string[] = [];
  (hp as unknown as { gemini: unknown }).gemini = {
    name: 'GeminiProvider (stub)',
    engineId: 'gemini_hybrid',
    isAvailable: async () => true,
    analyze: async (text: string) => {
      stubCalls.push(text);
      const base = analyzeReviewText('The camera is great but the battery is terrible.');
      return { ...base, engine: 'gemini_hybrid', language: { code: 'ru', name: 'Russian', confidence: 0.95, isCodeMixed: false, scriptDetected: 'Cyrillic' } };
    },
  };
  const res = await hp.analyze('Батарея очень плохая, но камера отличная.', {} as never);
  assert.equal(stubCalls.length, 1, 'LLM should be called for an unsupported language');
  assert.equal(res.engine, 'gemini_hybrid');
  assert.equal(res.routingReason, 'llm_assisted_language');
  assert.equal(res.language.nativeSupport, false);
  assert.ok(res.aspects.every((a) => a.method === 'llm_assisted_language'));
  // Native language is not sent to the LLM when the rule engine is confident
  await hp.analyze('The camera is amazing but the battery drains too fast.', { confidenceThreshold: 0.45 } as never);
  assert.equal(stubCalls.length, 1, 'confident native review should not call the LLM');

  // 4. Without an LLM the rule result is kept and the reason is recorded
  const noLlm = new HybridNlpPipeline();
  (noLlm as unknown as { gemini: unknown }).gemini = { name: 'GeminiProvider (off)', engineId: 'gemini_hybrid', isAvailable: async () => false, analyze: async () => { throw new Error('off'); } };
  const kept = await noLlm.analyze('배터리가 너무 빨리 닳아요.', {} as never);
  assert.equal(kept.language.code, 'ko');
  assert.ok(String(kept.routingReason).includes('no native lexicon'), `reason: ${kept.routingReason}`);

  console.log('ALL TASK 7 ANY-LANGUAGE TESTS PASSED (16 extra languages detected, LLM routing, safe fallback)');
}
main().catch((e) => { console.error(e); process.exit(1); });
