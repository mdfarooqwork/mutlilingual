import assert from 'node:assert/strict';
import {
  isRtlLanguageCode,
  isRtlText,
  listSupportedLanguages,
  segmentNoSpaceText,
} from '../server/languageRegistry.ts';
import { analyzeReviewText } from '../server/nlpEngine.ts';

interface Case {
  reviewId: string;
  reviewText: string;
  aspect: string;
  sentiment: 'positive' | 'negative' | 'neutral';
  language: string;
}

const I18N_CASES: Case[] = [
  // Spanish (es)
  { reviewId: 'es1', reviewText: 'La batería dura todo el día y es excelente.', aspect: 'Battery', sentiment: 'positive', language: 'es' },
  { reviewId: 'es2', reviewText: 'La batería se descarga demasiado rápido.', aspect: 'Battery', sentiment: 'negative', language: 'es' },
  { reviewId: 'es3', reviewText: 'La pantalla es brillante pero la cámara es mala.', aspect: 'Display', sentiment: 'positive', language: 'es' },
  { reviewId: 'es3', reviewText: 'La pantalla es brillante pero la cámara es mala.', aspect: 'Camera', sentiment: 'negative', language: 'es' },
  { reviewId: 'es4', reviewText: 'La cámara no está mal.', aspect: 'Camera', sentiment: 'positive', language: 'es' },
  { reviewId: 'es5', reviewText: 'El servicio al cliente fue pésimo y grosero.', aspect: 'Customer Service', sentiment: 'negative', language: 'es' },
  { reviewId: 'es6', reviewText: 'Muy buena calidad y entrega rápida.', aspect: 'Quality', sentiment: 'positive', language: 'es' },
  { reviewId: 'es7', reviewText: 'El teléfono se calienta mucho durante juegos.', aspect: 'Heating', sentiment: 'negative', language: 'es' },
  { reviewId: 'es8', reviewText: 'El precio es caro y no vale la pena.', aspect: 'Price & Value', sentiment: 'negative', language: 'es' },
  { reviewId: 'es9', reviewText: 'El sonido es promedio, nada especial.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'es' },
  { reviewId: 'es10', reviewText: 'El rendimiento es rápido pero la entrega llegó tarde.', aspect: 'Performance', sentiment: 'positive', language: 'es' },
  { reviewId: 'es10', reviewText: 'El rendimiento es rápido pero la entrega llegó tarde.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'es' },
  // French (fr)
  { reviewId: 'fr1', reviewText: 'La batterie tient toute la journée, excellente autonomie.', aspect: 'Battery', sentiment: 'positive', language: 'fr' },
  { reviewId: 'fr2', reviewText: 'La batterie se décharge trop vite.', aspect: 'Battery', sentiment: 'negative', language: 'fr' },
  { reviewId: 'fr3', reviewText: "L'écran est magnifique mais la caméra est mauvaise.", aspect: 'Display', sentiment: 'positive', language: 'fr' },
  { reviewId: 'fr3', reviewText: "L'écran est magnifique mais la caméra est mauvaise.", aspect: 'Camera', sentiment: 'negative', language: 'fr' },
  { reviewId: 'fr4', reviewText: "La caméra n'est pas mal du tout.", aspect: 'Camera', sentiment: 'positive', language: 'fr' },
  { reviewId: 'fr5', reviewText: 'Le service client est horrible et impoli.', aspect: 'Customer Service', sentiment: 'negative', language: 'fr' },
  { reviewId: 'fr6', reviewText: 'Très bon rapport qualité prix, livraison rapide.', aspect: 'Price & Value', sentiment: 'positive', language: 'fr' },
  { reviewId: 'fr7', reviewText: 'Le téléphone surchauffe vraiment beaucoup.', aspect: 'Heating', sentiment: 'negative', language: 'fr' },
  { reviewId: 'fr8', reviewText: "Ce produit n'est pas bon et ne fonctionne pas.", aspect: 'Quality', sentiment: 'negative', language: 'fr' },
  { reviewId: 'fr9', reviewText: 'Le son est moyen et standard.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'fr' },
  { reviewId: 'fr10', reviewText: 'La performance est fluide mais la livraison est en retard.', aspect: 'Performance', sentiment: 'positive', language: 'fr' },
  { reviewId: 'fr10', reviewText: 'La performance est fluide mais la livraison est en retard.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'fr' },
  // German (de)
  { reviewId: 'de1', reviewText: 'Der Akku hält den ganzen Tag und ist ausgezeichnet.', aspect: 'Battery', sentiment: 'positive', language: 'de' },
  { reviewId: 'de2', reviewText: 'Der Akku entlädt sich zu schnell.', aspect: 'Battery', sentiment: 'negative', language: 'de' },
  { reviewId: 'de3', reviewText: 'Das Display ist scharf aber die Kamera ist schlecht.', aspect: 'Display', sentiment: 'positive', language: 'de' },
  { reviewId: 'de3', reviewText: 'Das Display ist scharf aber die Kamera ist schlecht.', aspect: 'Camera', sentiment: 'negative', language: 'de' },
  { reviewId: 'de4', reviewText: 'Die Kamera ist nicht schlecht.', aspect: 'Camera', sentiment: 'positive', language: 'de' },
  { reviewId: 'de5', reviewText: 'Der Kundenservice war schrecklich und unhöflich.', aspect: 'Customer Service', sentiment: 'negative', language: 'de' },
  { reviewId: 'de6', reviewText: 'Sehr gute Qualität und schnelle Lieferung.', aspect: 'Quality', sentiment: 'positive', language: 'de' },
  { reviewId: 'de7', reviewText: 'Das Handy überhitzt und ruckelt beim Gaming.', aspect: 'Heating', sentiment: 'negative', language: 'de' },
  { reviewId: 'de8', reviewText: 'Der Preis ist zu teuer und das Geld nicht wert.', aspect: 'Price & Value', sentiment: 'negative', language: 'de' },
  { reviewId: 'de9', reviewText: 'Der Ton ist durchschnittlich und okay.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'de' },
  { reviewId: 'de10', reviewText: 'Die Leistung ist super aber die Lieferung war verspätet.', aspect: 'Performance', sentiment: 'positive', language: 'de' },
  { reviewId: 'de10', reviewText: 'Die Leistung ist super aber die Lieferung war verspätet.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'de' },
  // Portuguese (pt)
  { reviewId: 'pt1', reviewText: 'A bateria dura o dia inteiro, excelente.', aspect: 'Battery', sentiment: 'positive', language: 'pt' },
  { reviewId: 'pt2', reviewText: 'A bateria descarrega rápido demais.', aspect: 'Battery', sentiment: 'negative', language: 'pt' },
  { reviewId: 'pt3', reviewText: 'A tela é brilhante mas a câmera é ruim.', aspect: 'Display', sentiment: 'positive', language: 'pt' },
  { reviewId: 'pt3', reviewText: 'A tela é brilhante mas a câmera é ruim.', aspect: 'Camera', sentiment: 'negative', language: 'pt' },
  { reviewId: 'pt4', reviewText: 'A câmera não é ruim.', aspect: 'Camera', sentiment: 'positive', language: 'pt' },
  { reviewId: 'pt5', reviewText: 'O atendimento foi péssimo e grosseiro.', aspect: 'Customer Service', sentiment: 'negative', language: 'pt' },
  { reviewId: 'pt6', reviewText: 'Ótima qualidade e entrega muito rápida.', aspect: 'Quality', sentiment: 'positive', language: 'pt' },
  { reviewId: 'pt7', reviewText: 'O celular esquenta muito e trava.', aspect: 'Heating', sentiment: 'negative', language: 'pt' },
  { reviewId: 'pt8', reviewText: 'O preço é caro e não vale a pena.', aspect: 'Price & Value', sentiment: 'negative', language: 'pt' },
  { reviewId: 'pt9', reviewText: 'O som é regular e normal.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'pt' },
  { reviewId: 'pt10', reviewText: 'O desempenho é rápido porém o frete atrasou.', aspect: 'Performance', sentiment: 'positive', language: 'pt' },
  // Arabic (ar)
  { reviewId: 'ar1', reviewText: 'البطارية ممتازة وتدوم طوال اليوم.', aspect: 'Battery', sentiment: 'positive', language: 'ar' },
  { reviewId: 'ar2', reviewText: 'البطارية تفرغ بسرعة جداً.', aspect: 'Battery', sentiment: 'negative', language: 'ar' },
  { reviewId: 'ar3', reviewText: 'الشاشة رائعة لكن الكاميرا سيئة.', aspect: 'Display', sentiment: 'positive', language: 'ar' },
  { reviewId: 'ar3', reviewText: 'الشاشة رائعة لكن الكاميرا سيئة.', aspect: 'Camera', sentiment: 'negative', language: 'ar' },
  { reviewId: 'ar4', reviewText: 'الكاميرا ليست سيئة.', aspect: 'Camera', sentiment: 'positive', language: 'ar' },
  { reviewId: 'ar5', reviewText: 'خدمة العملاء سيئة جداً وفظيعة.', aspect: 'Customer Service', sentiment: 'negative', language: 'ar' },
  { reviewId: 'ar6', reviewText: 'الجودة ممتازة والتوصيل سريع.', aspect: 'Quality', sentiment: 'positive', language: 'ar' },
  { reviewId: 'ar7', reviewText: 'الهاتف يسخن بسرعة والأداء بطيء.', aspect: 'Heating', sentiment: 'negative', language: 'ar' },
  { reviewId: 'ar8', reviewText: 'السعر غالي ولا يستحق السعر.', aspect: 'Price & Value', sentiment: 'negative', language: 'ar' },
  { reviewId: 'ar9', reviewText: 'الصوت عادي ومقبول.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'ar' },
  { reviewId: 'ar10', reviewText: 'الأداء سلس لكن التوصيل متأخر.', aspect: 'Performance', sentiment: 'positive', language: 'ar' },
  { reviewId: 'ar10', reviewText: 'الأداء سلس لكن التوصيل متأخر.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'ar' },
  // Chinese (zh)
  { reviewId: 'zh1', reviewText: '电池很耐用，可以用一整天。', aspect: 'Battery', sentiment: 'positive', language: 'zh' },
  { reviewId: 'zh2', reviewText: '电池掉电太快了。', aspect: 'Battery', sentiment: 'negative', language: 'zh' },
  { reviewId: 'zh3', reviewText: '屏幕很清晰，但是相机很差。', aspect: 'Display', sentiment: 'positive', language: 'zh' },
  { reviewId: 'zh3', reviewText: '屏幕很清晰，但是相机很差。', aspect: 'Camera', sentiment: 'negative', language: 'zh' },
  { reviewId: 'zh4', reviewText: '相机还不错。', aspect: 'Camera', sentiment: 'positive', language: 'zh' },
  { reviewId: 'zh5', reviewText: '客服非常糟糕，太敷衍了。', aspect: 'Customer Service', sentiment: 'negative', language: 'zh' },
  { reviewId: 'zh6', reviewText: '质量优秀，发货很快。', aspect: 'Quality', sentiment: 'positive', language: 'zh' },
  { reviewId: 'zh7', reviewText: '手机发热严重，玩游戏卡顿。', aspect: 'Heating', sentiment: 'negative', language: 'zh' },
  { reviewId: 'zh8', reviewText: '价格太贵，不值得买。', aspect: 'Price & Value', sentiment: 'negative', language: 'zh' },
  { reviewId: 'zh9', reviewText: '音质一般，比较普通。', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'zh' },
  { reviewId: 'zh10', reviewText: '性能流畅，不过物流延迟。', aspect: 'Performance', sentiment: 'positive', language: 'zh' },
  { reviewId: 'zh10', reviewText: '性能流畅，不过物流延迟。', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'zh' },
  // Japanese (ja)
  { reviewId: 'ja1', reviewText: 'バッテリーは一日中持つので満足です。', aspect: 'Battery', sentiment: 'positive', language: 'ja' },
  { reviewId: 'ja2', reviewText: 'バッテリーの減りが早すぎる。', aspect: 'Battery', sentiment: 'negative', language: 'ja' },
  { reviewId: 'ja3', reviewText: '画面は綺麗ですけどカメラは悪いです。', aspect: 'Display', sentiment: 'positive', language: 'ja' },
  { reviewId: 'ja3', reviewText: '画面は綺麗ですけどカメラは悪いです。', aspect: 'Camera', sentiment: 'negative', language: 'ja' },
  { reviewId: 'ja4', reviewText: 'カメラは悪くないです。', aspect: 'Camera', sentiment: 'positive', language: 'ja' },
  { reviewId: 'ja5', reviewText: 'サポートの対応が最悪でした。', aspect: 'Customer Service', sentiment: 'negative', language: 'ja' },
  { reviewId: 'ja6', reviewText: '品質が素晴らしく配送が早いです。', aspect: 'Quality', sentiment: 'positive', language: 'ja' },
  { reviewId: 'ja7', reviewText: '発熱がひどくて動作が遅いです。', aspect: 'Heating', sentiment: 'negative', language: 'ja' },
  { reviewId: 'ja8', reviewText: '価格が高くて価値がないと思います。', aspect: 'Price & Value', sentiment: 'negative', language: 'ja' },
  { reviewId: 'ja9', reviewText: '音質は普通でまあまあです。', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'ja' },
  { reviewId: 'ja10', reviewText: '性能はサクサクですが配送に遅延がありました。', aspect: 'Performance', sentiment: 'positive', language: 'ja' },
  { reviewId: 'ja10', reviewText: '性能はサクサクですが配送に遅延がありました。', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'ja' },
];

// 1. Supported language registry completeness
const codes = new Set(listSupportedLanguages().map((l) => l.code));
for (const expected of [
  'en', 'hi', 'te', 'ta', 'kn', 'ml', 'mr', 'bn', 'ur',
  'hi-en', 'te-en', 'ta-en', 'kn-en', 'ml-en',
  'es', 'fr', 'de', 'pt', 'ar', 'zh', 'ja',
]) {
  assert.ok(codes.has(expected), `Missing language code ${expected} in listSupportedLanguages()`);
}

// 2. RTL helpers
assert.equal(isRtlLanguageCode('ar'), true);
assert.equal(isRtlLanguageCode('ur'), true);
assert.equal(isRtlLanguageCode('en'), false);
assert.equal(isRtlLanguageCode('zh'), false);
assert.equal(isRtlText('البطارية ممتازة'), true);
assert.equal(isRtlText('This phone is great'), false);

// 3. Arabic vs Urdu disambiguation
const urRes = analyzeReviewText('یہ فون بہت اچھا ہے لیکن بیٹری خراب ہے');
assert.equal(urRes.language.code, 'ur', `Expected ur, got ${urRes.language.code}`);
const arRes = analyzeReviewText('البطارية ممتازة وتدوم طوال اليوم');
assert.equal(arRes.language.code, 'ar', `Expected ar, got ${arRes.language.code}`);

// 4. Chinese vs Japanese segmentation
const zhTokens = segmentNoSpaceText('屏幕很清晰但是相机很差', 'zh');
assert.ok(zhTokens.length >= 3, `Expected Chinese segmentation tokens >= 3, got ${JSON.stringify(zhTokens)}`);
const jaTokens = segmentNoSpaceText('カメラは悪くないです', 'ja');
assert.ok(jaTokens.length >= 2, `Expected Japanese segmentation tokens >= 2, got ${JSON.stringify(jaTokens)}`);

// 5. Evaluate all 70 international reviews (83 aspect-level assertions)
const stats: Record<string, { langOk: number; aspOk: number; sentOk: number; total: number }> = {};
const failures: string[] = [];

for (const c of I18N_CASES) {
  const res = analyzeReviewText(c.reviewText);
  const bucket = (stats[c.language] ||= { langOk: 0, aspOk: 0, sentOk: 0, total: 0 });
  bucket.total += 1;

  const langMatch = res.language.code === c.language;
  if (langMatch) bucket.langOk += 1;
  else failures.push(`[LANG] ${c.reviewId} (${c.language}): got "${res.language.code}" for "${c.reviewText}"`);

  const aspMatch = res.aspects.find((a) => a.aspect === c.aspect);
  if (aspMatch) {
    bucket.aspOk += 1;
    if (aspMatch.sentiment === c.sentiment) {
      bucket.sentOk += 1;
    } else {
      failures.push(
        `[SENT] ${c.reviewId} (${c.language}) ${c.aspect}: expected ${c.sentiment}, got ${aspMatch.sentiment} (score=${aspMatch.score}, clause="${aspMatch.clauseText}", ops=${JSON.stringify(aspMatch.opinions.map((o) => `${o.term}:${o.score}${o.negated ? '!neg' : ''}`))})`
      );
    }
  } else {
    failures.push(
      `[ASP] ${c.reviewId} (${c.language}): missing "${c.aspect}", got [${res.aspects.map((a) => `${a.aspect}:${a.sentiment}`).join(', ')}] for "${c.reviewText}"`
    );
  }
}

console.log('=== Task 3 i18n Per-Language Accuracy ===');
console.log(JSON.stringify(stats, null, 2));

if (failures.length > 0) {
  console.error(`\n${failures.length} FAILURES:\n` + failures.join('\n'));
  process.exit(1);
}

console.log(`\nALL TASK 3 I18N TESTS PASSED (${I18N_CASES.length} aspect assertions across 7 international languages)`);
