import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeAspectAggregates,
  computeEmotionSummary,
  computeProductSummaries,
  computeRecommendations,
  computeSentimentSummary,
  computeTrends,
  runEvaluation,
} from './server/analytics.ts';
import * as XLSX from 'xlsx';
import {
  DEFAULT_SPLIT_SEED,
  runAblationMatrix,
  runFullAspectEvaluation,
  stratifiedReviewSplit,
  type AblationConfig,
  type AspectKeyRow,
  type FullAspectEvaluationReport,
} from './server/evaluationEngine.ts';
import {
  computeAspectRelationships,
  computeEmergingIssues,
  computeExecutiveIntelligence,
  computeRootCauses,
} from './server/intelligence.ts';
import {
  computeMultilingualIntelligence,
  computeProductComparison,
  computeReviewIntegrity,
} from './server/advancedAnalytics.ts';
import { askInsightLens } from './server/askEngine.ts';
import { db, DEFAULT_WORKSPACE_ID } from './server/db.ts';
import { jobWorker } from './server/jobWorker.ts';
import {
  listTaxonomyDomains,
  MODEL_VERSION,
} from './server/nlpEngine.ts';
import { hybridPipeline } from './server/nlpPipeline.ts';
import { listSupportedLanguages } from './server/languageRegistry.ts';
import { BUILD_INFO, GEMINI_MODEL, createRateLimiter } from './server/runtimeConfig.ts';
import { buildSeedFromCsv, SEED_CSV_PATH } from './server/seedBuilder.ts';
import { PIPELINE_VERSION, shouldProbeFastApi } from './server/nlpPipeline.ts';
import { autoDetectColumns, parseCsv, toCsvCell } from './server/store.ts';
import type { ActionItem, AppSettings, FilterParams, NlpEngineMode, TaxonomyDomain } from './server/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

function parseFilters(req: Request): FilterParams {
  const q = req.query;
  const num = (v: unknown): number | undefined => {
    if (typeof v !== 'string' || v.trim() === '') return undefined;
    const n = Number(v);
    return Number.isNaN(n) ? undefined : n;
  };
  return {
    datasetId: typeof q.datasetId === 'string' && q.datasetId ? q.datasetId : undefined,
    productId: typeof q.productId === 'string' && q.productId ? q.productId : undefined,
    category: typeof q.category === 'string' && q.category ? q.category : undefined,
    language: typeof q.language === 'string' && q.language ? q.language : undefined,
    sentiment: typeof q.sentiment === 'string' && q.sentiment ? q.sentiment : undefined,
    emotion: typeof q.emotion === 'string' && q.emotion ? q.emotion : undefined,
    aspect: typeof q.aspect === 'string' && q.aspect ? q.aspect : undefined,
    ratingMin: num(q.ratingMin),
    ratingMax: num(q.ratingMax),
    dateFrom: typeof q.dateFrom === 'string' && q.dateFrom ? q.dateFrom : undefined,
    dateTo: typeof q.dateTo === 'string' && q.dateTo ? q.dateTo : undefined,
    search: typeof q.search === 'string' ? q.search : undefined,
    mismatchOnly: q.mismatchOnly === 'true',
    page: num(q.page) ?? 1,
    pageSize: Math.min(200, Math.max(5, num(q.pageSize) ?? 25)),
    sortBy: typeof q.sortBy === 'string' ? q.sortBy : undefined,
    sortDir: q.sortDir === 'asc' ? 'asc' : 'desc',
  };
}

async function checkFastApiHealth(url: string): Promise<boolean> {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(process.env.NLP_HEALTH_TIMEOUT_MS || 2500));
  try {
    const resp = await fetch(`${url.replace(/\/$/, '')}/health`, { signal: controller.signal });
    if (!resp.ok) return false;
    const text = await resp.text();
    try {
      const data = JSON.parse(text) as { service?: string; status?: string; model?: string };
      return data?.service === 'InsightLens FastAPI NLP' || (data?.status === 'ok' && Boolean(data?.model || data?.service));
    } catch {
      return false;
    }
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeSheetName(raw: string, used: Set<string>): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Product';
  let name = cleaned;
  let counter = 2;
  while (used.has(name.toLowerCase())) {
    const suffix = ` (${counter})`;
    name = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter++;
  }
  used.add(name.toLowerCase());
  return name;
}

export function computeEngineRoutingStats(
  reviews: Array<{ modelVersion?: string; overallConfidence?: number; analysisEngine?: string }>
) {
  const total = reviews.length;
  const buckets = {
    rule_based: { count: 0, confSum: 0 },
    transformer: { count: 0, confSum: 0 },
    gemini: { count: 0, confSum: 0 },
  };
  for (const r of reviews) {
    const tag = `${r.analysisEngine || ''} ${r.modelVersion || ''}`.toLowerCase();
    const conf = typeof r.overallConfidence === 'number' ? r.overallConfidence : 0;
    if (tag.includes('gemini')) {
      buckets.gemini.count++;
      buckets.gemini.confSum += conf;
    } else if (tag.includes('transformer') || tag.includes('fastapi') || tag.includes('xlmr') || tag.includes('xlm-r') || tag.includes('muril') || tag.includes('deberta')) {
      buckets.transformer.count++;
      buckets.transformer.confSum += conf;
    } else {
      buckets.rule_based.count++;
      buckets.rule_based.confSum += conf;
    }
  }
  const pct = (c: number) => (total > 0 ? Number(((c / total) * 100).toFixed(1)) : 0);
  const avg = (b: { count: number; confSum: number }) =>
    b.count > 0 ? Number((b.confSum / b.count).toFixed(3)) : null;
  return {
    totalReviews: total,
    ruleBased: { count: buckets.rule_based.count, pct: pct(buckets.rule_based.count), avgConfidence: avg(buckets.rule_based) },
    transformer: { count: buckets.transformer.count, pct: pct(buckets.transformer.count), avgConfidence: avg(buckets.transformer) },
    gemini: { count: buckets.gemini.count, pct: pct(buckets.gemini.count), avgConfidence: avg(buckets.gemini) },
  };
}

function getSyntheticBenchmarkRows(): AspectKeyRow[] {
  return [
    { reviewId: 's1', reviewText: 'The display is amazing, but the battery is horrible and the camera is average.', aspect: 'Display', sentiment: 'positive', language: 'en', product: 'Velora S12' },
    { reviewId: 's1', reviewText: 'The display is amazing, but the battery is horrible and the camera is average.', aspect: 'Battery', sentiment: 'negative', language: 'en', product: 'Velora S12' },
    { reviewId: 's1', reviewText: 'The display is amazing, but the battery is horrible and the camera is average.', aspect: 'Camera', sentiment: 'neutral', language: 'en', product: 'Velora S12' },
    { reviewId: 's2', reviewText: 'Amazing battery! Dies in just two hours.', aspect: 'Battery', sentiment: 'negative', language: 'en', product: 'Velora S12' },
    { reviewId: 's3', reviewText: "The camera isn't bad at all.", aspect: 'Camera', sentiment: 'positive', language: 'en', product: 'Velora S12' },
    { reviewId: 's4', reviewText: 'Expected better for ₹50,000.', aspect: 'Price & Value', sentiment: 'negative', language: 'en', product: 'Aurelia Pro' },
    { reviewId: 's5', reviewText: 'Battery champesthundi bro, full day vasthundi.', aspect: 'Battery', sentiment: 'positive', language: 'te-en', product: 'Velora S12' },
    { reviewId: 's6', reviewText: 'Phone bagundi kani heating ekkuva.', aspect: 'Overall', sentiment: 'positive', language: 'te-en', product: 'Aurelia Pro' },
    { reviewId: 's6', reviewText: 'Phone bagundi kani heating ekkuva.', aspect: 'Heating', sentiment: 'negative', language: 'te-en', product: 'Aurelia Pro' },
    { reviewId: 's7', reviewText: 'Another update, another problem.', aspect: 'Software & UI', sentiment: 'negative', language: 'en', product: 'Nimbus X5' },
    { reviewId: 's8', reviewText: 'कैमरा बहुत शानदार है लेकिन बैटरी बहुत खराब है।', aspect: 'Camera', sentiment: 'positive', language: 'hi', product: 'Velora S12' },
    { reviewId: 's8', reviewText: 'कैमरा बहुत शानदार है लेकिन बैटरी बहुत खराब है।', aspect: 'Battery', sentiment: 'negative', language: 'hi', product: 'Velora S12' },
    { reviewId: 's9', reviewText: 'Product quality bahut accha hai par delivery bahut late thi.', aspect: 'Quality', sentiment: 'positive', language: 'hi-en', product: 'Nimbus X5' },
    { reviewId: 's9', reviewText: 'Product quality bahut accha hai par delivery bahut late thi.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'hi-en', product: 'Nimbus X5' },
    { reviewId: 's10', reviewText: 'My previous phone was better than this one.', aspect: 'Overall', sentiment: 'negative', language: 'en', product: 'Aurelia Pro' },
    { reviewId: 's11', reviewText: 'Great build quality and super smooth performance.', aspect: 'Build & Design', sentiment: 'positive', language: 'en', product: 'Velora S12' },
    { reviewId: 's11', reviewText: 'Great build quality and super smooth performance.', aspect: 'Performance', sentiment: 'positive', language: 'en', product: 'Velora S12' },
    { reviewId: 's12', reviewText: 'Speaker sound is average, nothing special.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'en', product: 'Nimbus X5' },
    { reviewId: 's13', reviewText: 'Fast charging is awesome and saves so much time.', aspect: 'Charging', sentiment: 'positive', language: 'en', product: 'Velora S12' },
    { reviewId: 's14', reviewText: 'Display chala bagundi kaani battery backup baledu.', aspect: 'Display', sentiment: 'positive', language: 'te-en', product: 'Aurelia Pro' },
    { reviewId: 's14', reviewText: 'Display chala bagundi kaani battery backup baledu.', aspect: 'Battery', sentiment: 'negative', language: 'te-en', product: 'Aurelia Pro' },
    { reviewId: 's15', reviewText: 'Customer service was rude and unhelpful.', aspect: 'Customer Service', sentiment: 'negative', language: 'en', product: 'Nimbus X5' },
    { reviewId: 's16', reviewText: 'The screen is crisp and bright, great value for money.', aspect: 'Display', sentiment: 'positive', language: 'en', product: 'Aurelia Pro' },
    { reviewId: 's16', reviewText: 'The screen is crisp and bright, great value for money.', aspect: 'Price & Value', sentiment: 'positive', language: 'en', product: 'Aurelia Pro' },
    { reviewId: 's17', reviewText: 'Heating issue is terrible during gaming.', aspect: 'Heating', sentiment: 'negative', language: 'en', product: 'Velora S12' },
    { reviewId: 's18', reviewText: 'Camera quality is okay, acceptable for the price.', aspect: 'Camera', sentiment: 'neutral', language: 'en', product: 'Nimbus X5' },
    // --- Spanish (es) — 10 reviews ---
    { reviewId: 'es1', reviewText: 'La batería dura todo el día y es excelente.', aspect: 'Battery', sentiment: 'positive', language: 'es', product: 'Velora S12' },
    { reviewId: 'es2', reviewText: 'La batería se descarga demasiado rápido.', aspect: 'Battery', sentiment: 'negative', language: 'es', product: 'Velora S12' },
    { reviewId: 'es3', reviewText: 'La pantalla es brillante pero la cámara es mala.', aspect: 'Display', sentiment: 'positive', language: 'es', product: 'Aurelia Pro' },
    { reviewId: 'es3', reviewText: 'La pantalla es brillante pero la cámara es mala.', aspect: 'Camera', sentiment: 'negative', language: 'es', product: 'Aurelia Pro' },
    { reviewId: 'es4', reviewText: 'La cámara no está mal.', aspect: 'Camera', sentiment: 'positive', language: 'es', product: 'Nimbus X5' },
    { reviewId: 'es5', reviewText: 'El servicio al cliente fue pésimo y grosero.', aspect: 'Customer Service', sentiment: 'negative', language: 'es', product: 'Nimbus X5' },
    { reviewId: 'es6', reviewText: 'Muy buena calidad y entrega rápida.', aspect: 'Quality', sentiment: 'positive', language: 'es', product: 'Velora S12' },
    { reviewId: 'es7', reviewText: 'El teléfono se calienta mucho durante juegos.', aspect: 'Heating', sentiment: 'negative', language: 'es', product: 'Aurelia Pro' },
    { reviewId: 'es8', reviewText: 'El precio es caro y no vale la pena.', aspect: 'Price & Value', sentiment: 'negative', language: 'es', product: 'Aurelia Pro' },
    { reviewId: 'es9', reviewText: 'El sonido es promedio, nada especial.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'es', product: 'Nimbus X5' },
    { reviewId: 'es10', reviewText: 'El rendimiento es rápido pero la entrega llegó tarde.', aspect: 'Performance', sentiment: 'positive', language: 'es', product: 'Velora S12' },
    { reviewId: 'es10', reviewText: 'El rendimiento es rápido pero la entrega llegó tarde.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'es', product: 'Velora S12' },
    // --- French (fr) — 10 reviews ---
    { reviewId: 'fr1', reviewText: 'La batterie tient toute la journée, excellente autonomie.', aspect: 'Battery', sentiment: 'positive', language: 'fr', product: 'Velora S12' },
    { reviewId: 'fr2', reviewText: 'La batterie se décharge trop vite.', aspect: 'Battery', sentiment: 'negative', language: 'fr', product: 'Velora S12' },
    { reviewId: 'fr3', reviewText: "L'écran est magnifique mais la caméra est mauvaise.", aspect: 'Display', sentiment: 'positive', language: 'fr', product: 'Aurelia Pro' },
    { reviewId: 'fr3', reviewText: "L'écran est magnifique mais la caméra est mauvaise.", aspect: 'Camera', sentiment: 'negative', language: 'fr', product: 'Aurelia Pro' },
    { reviewId: 'fr4', reviewText: "La caméra n'est pas mal du tout.", aspect: 'Camera', sentiment: 'positive', language: 'fr', product: 'Nimbus X5' },
    { reviewId: 'fr5', reviewText: 'Le service client est horrible et impoli.', aspect: 'Customer Service', sentiment: 'negative', language: 'fr', product: 'Nimbus X5' },
    { reviewId: 'fr6', reviewText: 'Très bon rapport qualité prix, livraison rapide.', aspect: 'Price & Value', sentiment: 'positive', language: 'fr', product: 'Velora S12' },
    { reviewId: 'fr7', reviewText: 'Le téléphone surchauffe vraiment beaucoup.', aspect: 'Heating', sentiment: 'negative', language: 'fr', product: 'Aurelia Pro' },
    { reviewId: 'fr8', reviewText: "Ce produit n'est pas bon et ne fonctionne pas.", aspect: 'Quality', sentiment: 'negative', language: 'fr', product: 'Aurelia Pro' },
    { reviewId: 'fr9', reviewText: 'Le son est moyen et standard.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'fr', product: 'Nimbus X5' },
    { reviewId: 'fr10', reviewText: 'La performance est fluide mais la livraison est en retard.', aspect: 'Performance', sentiment: 'positive', language: 'fr', product: 'Velora S12' },
    { reviewId: 'fr10', reviewText: 'La performance est fluide mais la livraison est en retard.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'fr', product: 'Velora S12' },
    // --- German (de) — 10 reviews ---
    { reviewId: 'de1', reviewText: 'Der Akku hält den ganzen Tag und ist ausgezeichnet.', aspect: 'Battery', sentiment: 'positive', language: 'de', product: 'Velora S12' },
    { reviewId: 'de2', reviewText: 'Der Akku entlädt sich zu schnell.', aspect: 'Battery', sentiment: 'negative', language: 'de', product: 'Velora S12' },
    { reviewId: 'de3', reviewText: 'Das Display ist scharf aber die Kamera ist schlecht.', aspect: 'Display', sentiment: 'positive', language: 'de', product: 'Aurelia Pro' },
    { reviewId: 'de3', reviewText: 'Das Display ist scharf aber die Kamera ist schlecht.', aspect: 'Camera', sentiment: 'negative', language: 'de', product: 'Aurelia Pro' },
    { reviewId: 'de4', reviewText: 'Die Kamera ist nicht schlecht.', aspect: 'Camera', sentiment: 'positive', language: 'de', product: 'Nimbus X5' },
    { reviewId: 'de5', reviewText: 'Der Kundenservice war schrecklich und unhöflich.', aspect: 'Customer Service', sentiment: 'negative', language: 'de', product: 'Nimbus X5' },
    { reviewId: 'de6', reviewText: 'Sehr gute Qualität und schnelle Lieferung.', aspect: 'Quality', sentiment: 'positive', language: 'de', product: 'Velora S12' },
    { reviewId: 'de7', reviewText: 'Das Handy überhitzt und ruckelt beim Gaming.', aspect: 'Heating', sentiment: 'negative', language: 'de', product: 'Aurelia Pro' },
    { reviewId: 'de8', reviewText: 'Der Preis ist zu teuer und das Geld nicht wert.', aspect: 'Price & Value', sentiment: 'negative', language: 'de', product: 'Aurelia Pro' },
    { reviewId: 'de9', reviewText: 'Der Ton ist durchschnittlich und okay.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'de', product: 'Nimbus X5' },
    { reviewId: 'de10', reviewText: 'Die Leistung ist super aber die Lieferung war verspätet.', aspect: 'Performance', sentiment: 'positive', language: 'de', product: 'Velora S12' },
    { reviewId: 'de10', reviewText: 'Die Leistung ist super aber die Lieferung war verspätet.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'de', product: 'Velora S12' },
    // --- Portuguese (pt) — 10 reviews ---
    { reviewId: 'pt1', reviewText: 'A bateria dura o dia inteiro, excelente.', aspect: 'Battery', sentiment: 'positive', language: 'pt', product: 'Velora S12' },
    { reviewId: 'pt2', reviewText: 'A bateria descarrega rápido demais.', aspect: 'Battery', sentiment: 'negative', language: 'pt', product: 'Velora S12' },
    { reviewId: 'pt3', reviewText: 'A tela é brilhante mas a câmera é ruim.', aspect: 'Display', sentiment: 'positive', language: 'pt', product: 'Aurelia Pro' },
    { reviewId: 'pt3', reviewText: 'A tela é brilhante mas a câmera é ruim.', aspect: 'Camera', sentiment: 'negative', language: 'pt', product: 'Aurelia Pro' },
    { reviewId: 'pt4', reviewText: 'A câmera não é ruim.', aspect: 'Camera', sentiment: 'positive', language: 'pt', product: 'Nimbus X5' },
    { reviewId: 'pt5', reviewText: 'O atendimento foi péssimo e grosseiro.', aspect: 'Customer Service', sentiment: 'negative', language: 'pt', product: 'Nimbus X5' },
    { reviewId: 'pt6', reviewText: 'Ótima qualidade e entrega muito rápida.', aspect: 'Quality', sentiment: 'positive', language: 'pt', product: 'Velora S12' },
    { reviewId: 'pt7', reviewText: 'O celular esquenta muito e trava.', aspect: 'Heating', sentiment: 'negative', language: 'pt', product: 'Aurelia Pro' },
    { reviewId: 'pt8', reviewText: 'O preço é caro e não vale a pena.', aspect: 'Price & Value', sentiment: 'negative', language: 'pt', product: 'Aurelia Pro' },
    { reviewId: 'pt9', reviewText: 'O som é regular e normal.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'pt', product: 'Nimbus X5' },
    { reviewId: 'pt10', reviewText: 'O desempenho é rápido porém o frete atrasou.', aspect: 'Performance', sentiment: 'positive', language: 'pt', product: 'Velora S12' },
    // --- Arabic (ar) — 10 reviews ---
    { reviewId: 'ar1', reviewText: 'البطارية ممتازة وتدوم طوال اليوم.', aspect: 'Battery', sentiment: 'positive', language: 'ar', product: 'Velora S12' },
    { reviewId: 'ar2', reviewText: 'البطارية تفرغ بسرعة جداً.', aspect: 'Battery', sentiment: 'negative', language: 'ar', product: 'Velora S12' },
    { reviewId: 'ar3', reviewText: 'الشاشة رائعة لكن الكاميرا سيئة.', aspect: 'Display', sentiment: 'positive', language: 'ar', product: 'Aurelia Pro' },
    { reviewId: 'ar3', reviewText: 'الشاشة رائعة لكن الكاميرا سيئة.', aspect: 'Camera', sentiment: 'negative', language: 'ar', product: 'Aurelia Pro' },
    { reviewId: 'ar4', reviewText: 'الكاميرا ليست سيئة.', aspect: 'Camera', sentiment: 'positive', language: 'ar', product: 'Nimbus X5' },
    { reviewId: 'ar5', reviewText: 'خدمة العملاء سيئة جداً وفظيعة.', aspect: 'Customer Service', sentiment: 'negative', language: 'ar', product: 'Nimbus X5' },
    { reviewId: 'ar6', reviewText: 'الجودة ممتازة والتوصيل سريع.', aspect: 'Quality', sentiment: 'positive', language: 'ar', product: 'Velora S12' },
    { reviewId: 'ar7', reviewText: 'الهاتف يسخن بسرعة والأداء بطيء.', aspect: 'Heating', sentiment: 'negative', language: 'ar', product: 'Aurelia Pro' },
    { reviewId: 'ar8', reviewText: 'السعر غالي ولا يستحق السعر.', aspect: 'Price & Value', sentiment: 'negative', language: 'ar', product: 'Aurelia Pro' },
    { reviewId: 'ar9', reviewText: 'الصوت عادي ومقبول.', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'ar', product: 'Nimbus X5' },
    { reviewId: 'ar10', reviewText: 'الأداء سلس لكن التوصيل متأخر.', aspect: 'Performance', sentiment: 'positive', language: 'ar', product: 'Velora S12' },
    { reviewId: 'ar10', reviewText: 'الأداء سلس لكن التوصيل متأخر.', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'ar', product: 'Velora S12' },
    // --- Chinese (zh) — 10 reviews ---
    { reviewId: 'zh1', reviewText: '电池很耐用，可以用一整天。', aspect: 'Battery', sentiment: 'positive', language: 'zh', product: 'Velora S12' },
    { reviewId: 'zh2', reviewText: '电池掉电太快了。', aspect: 'Battery', sentiment: 'negative', language: 'zh', product: 'Velora S12' },
    { reviewId: 'zh3', reviewText: '屏幕很清晰，但是相机很差。', aspect: 'Display', sentiment: 'positive', language: 'zh', product: 'Aurelia Pro' },
    { reviewId: 'zh3', reviewText: '屏幕很清晰，但是相机很差。', aspect: 'Camera', sentiment: 'negative', language: 'zh', product: 'Aurelia Pro' },
    { reviewId: 'zh4', reviewText: '相机还不错。', aspect: 'Camera', sentiment: 'positive', language: 'zh', product: 'Nimbus X5' },
    { reviewId: 'zh5', reviewText: '客服非常糟糕，太敷衍了。', aspect: 'Customer Service', sentiment: 'negative', language: 'zh', product: 'Nimbus X5' },
    { reviewId: 'zh6', reviewText: '质量优秀，发货很快。', aspect: 'Quality', sentiment: 'positive', language: 'zh', product: 'Velora S12' },
    { reviewId: 'zh7', reviewText: '手机发热严重，玩游戏卡顿。', aspect: 'Heating', sentiment: 'negative', language: 'zh', product: 'Aurelia Pro' },
    { reviewId: 'zh8', reviewText: '价格太贵，不值得买。', aspect: 'Price & Value', sentiment: 'negative', language: 'zh', product: 'Aurelia Pro' },
    { reviewId: 'zh9', reviewText: '音质一般，比较普通。', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'zh', product: 'Nimbus X5' },
    { reviewId: 'zh10', reviewText: '性能流畅，不过物流延迟。', aspect: 'Performance', sentiment: 'positive', language: 'zh', product: 'Velora S12' },
    { reviewId: 'zh10', reviewText: '性能流畅，不过物流延迟。', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'zh', product: 'Velora S12' },
    // --- Japanese (ja) — 10 reviews ---
    { reviewId: 'ja1', reviewText: 'バッテリーは一日中持つので満足です。', aspect: 'Battery', sentiment: 'positive', language: 'ja', product: 'Velora S12' },
    { reviewId: 'ja2', reviewText: 'バッテリーの減りが早すぎる。', aspect: 'Battery', sentiment: 'negative', language: 'ja', product: 'Velora S12' },
    { reviewId: 'ja3', reviewText: '画面は綺麗ですけどカメラは悪いです。', aspect: 'Display', sentiment: 'positive', language: 'ja', product: 'Aurelia Pro' },
    { reviewId: 'ja3', reviewText: '画面は綺麗ですけどカメラは悪いです。', aspect: 'Camera', sentiment: 'negative', language: 'ja', product: 'Aurelia Pro' },
    { reviewId: 'ja4', reviewText: 'カメラは悪くないです。', aspect: 'Camera', sentiment: 'positive', language: 'ja', product: 'Nimbus X5' },
    { reviewId: 'ja5', reviewText: 'サポートの対応が最悪でした。', aspect: 'Customer Service', sentiment: 'negative', language: 'ja', product: 'Nimbus X5' },
    { reviewId: 'ja6', reviewText: '品質が素晴らしく配送が早いです。', aspect: 'Quality', sentiment: 'positive', language: 'ja', product: 'Velora S12' },
    { reviewId: 'ja7', reviewText: '発熱がひどくて動作が遅いです。', aspect: 'Heating', sentiment: 'negative', language: 'ja', product: 'Aurelia Pro' },
    { reviewId: 'ja8', reviewText: '価格が高くて価値がないと思います。', aspect: 'Price & Value', sentiment: 'negative', language: 'ja', product: 'Aurelia Pro' },
    { reviewId: 'ja9', reviewText: '音質は普通でまあまあです。', aspect: 'Audio & Sound', sentiment: 'neutral', language: 'ja', product: 'Nimbus X5' },
    { reviewId: 'ja10', reviewText: '性能はサクサクですが配送に遅延がありました。', aspect: 'Performance', sentiment: 'positive', language: 'ja', product: 'Velora S12' },
    { reviewId: 'ja10', reviewText: '性能はサクサクですが配送に遅延がありました。', aspect: 'Delivery & Shipping', sentiment: 'negative', language: 'ja', product: 'Velora S12' },
  ];
}

async function loadPrecomputedSeed(): Promise<{ datasetId: string; count: number; ms: number } | null> {
  const seedPath = path.resolve(process.cwd(), 'seed', 'demo_seed.json');
  const started = Date.now();
  type SeedFile = {
    dataset: import('./server/types.ts').DatasetRecord;
    reviews: Array<import('./server/types.ts').ReviewRecord & { textHash: string; mismatchExplanation?: string | null }>;
  };
  let raw: SeedFile | null = null;
  let source = 'pre-computed seed/demo_seed.json';
  if (fs.existsSync(seedPath)) {
    raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8')) as SeedFile;
  }
  // Self-healing: if the JSON is missing, was produced by an older engine version, or has fewer
  // reviews than the demo CSV, re-analyse the CSV with the current engine (local rules, 0 Gemini calls).
  let csvRowCount = 0;
  try {
    csvRowCount = Math.max(0, fs.readFileSync(SEED_CSV_PATH, 'utf-8').split(/\r?\n/).filter((l) => l.trim()).length - 1);
  } catch {
    csvRowCount = 0;
  }
  const stale =
    !raw ||
    raw.reviews.some((r) => r.modelVersion !== MODEL_VERSION) ||
    (csvRowCount > 0 && raw.reviews.length < csvRowCount);
  if (stale && fs.existsSync(SEED_CSV_PATH)) {
    raw = buildSeedFromCsv(SEED_CSV_PATH) as SeedFile;
    source = `demo CSV re-analysed with engine ${MODEL_VERSION}`;
  }
  if (!raw) return null;
  await db.insertDataset(raw.dataset);
  for (const rev of raw.reviews) {
    await db.insertReviewWithAnalysis(rev);
  }
  await db.setActiveDatasetId(raw.dataset.id);
  const ms = Date.now() - started;
  console.log(`[Seed] Loaded ${raw.reviews.length} demo reviews (${source}) into DB in ${ms}ms (0 Gemini calls).`);
  return { datasetId: raw.dataset.id, count: raw.reviews.length, ms };
}

const IS_DEMO_MODE = process.env.DEMO_MODE === 'true';

async function startServer() {
  // Initialize persistent SQL database (MySQL 8 primary, disk-persisted SQLite fallback)
  await db.init();
  // Fast pre-computed demo seed on startup when DEMO_MODE=true and DB is empty (no Gemini API calls)
  if (IS_DEMO_MODE) {
    const existing = await db.listDatasets();
    if (existing.length === 0) {
      await loadPrecomputedSeed();
    }
  }
  // Auto-resume any interrupted background ingestion jobs from previous run
  await jobWorker.resumeInterruptedJobs();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50mb' }));
  app.set('trust proxy', 1);

  // Public, quota-consuming endpoints: per-IP rate limits
  const analyzeLimiter = createRateLimiter({ windowMs: 60_000, max: Number(process.env.ANALYZE_RATE_LIMIT || 20) });
  const askLimiter = createRateLimiter({ windowMs: 60_000, max: Number(process.env.ASK_RATE_LIMIT || 10) });
  const MAX_SINGLE_TEXT_CHARS = Number(process.env.MAX_SINGLE_TEXT_CHARS || 2000);
  const MAX_QUESTION_CHARS = 500;

  // Basic security headers & CORS
  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.includes(origin) || origin.includes('localhost'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Config-driven supported languages registry
  app.get('/api/languages', (_req: Request, res: Response) => {
    res.json({ languages: listSupportedLanguages() });
  });

  // -------------------------------------------------------------------------
  // Health & Meta
  // -------------------------------------------------------------------------
  app.get('/api/health', async (_req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const fastApiOk = shouldProbeFastApi(settings.fastApiUrl) ? await checkFastApiHealth(settings.fastApiUrl) : false;
    const hasGemini = Boolean(process.env.GEMINI_API_KEY);
    const activeEngine = fastApiOk
      ? 'fastapi_transformer'
      : hasGemini
      ? 'gemini_hybrid'
      : 'rule_based';
    const activeEngineLabel = fastApiOk
      ? 'FastAPI Transformer + Rule-based fallback'
      : hasGemini
      ? 'Rule-based ABSA + Gemini fallback'
      : 'Rule-based ABSA (local, zero ML model load)';
    const dbStatus = await db.getStatus();
    const activeDatasetId = await db.getActiveDatasetId();
    res.json({
      status: 'ok',
      service: 'InsightLens API Gateway',
      demoMode: IS_DEMO_MODE,
      modelVersion: MODEL_VERSION,
      pipelineVersion: PIPELINE_VERSION,
      build: {
        gitCommit: BUILD_INFO.gitCommit,
        serverStartedAt: BUILD_INFO.startedAt,
      },
      supportedLanguages: listSupportedLanguages().map((l: { code: string }) => l.code),
      geminiModel: hasGemini ? GEMINI_MODEL : null,
      transformerStatus: fastApiOk ? 'connected' : 'not deployed',
      // Languages without native lexicons are analysed by the LLM when it is configured
      llmAssistedLanguages: hasGemini ? 'enabled' : 'disabled (GEMINI_API_KEY not set)',
      activeEngine,
      activeEngineLabel,
      fastApiConnected: fastApiOk,
      fastApiUrl: settings.fastApiUrl,
      mysqlConfigured: dbStatus.mysqlConfigured,
      dbStatus,
      activeDatasetId,
      datasetCount: dbStatus.tableCounts.datasets,
      domains: listTaxonomyDomains(),
    });
  });

  // -------------------------------------------------------------------------
  // Database Status, Backup & Restore
  // -------------------------------------------------------------------------
  app.get('/api/db/status', async (_req: Request, res: Response) => {
    try {
      const status = await db.getStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to inspect database status.',
      });
    }
  });

  app.get('/api/db/backup', async (_req: Request, res: Response) => {
    try {
      const snapshot = await db.exportBackup();
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="insightlens_backup_${stamp}.json"`);
      res.send(JSON.stringify(snapshot, null, 2));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to export database backup.',
      });
    }
  });

  app.post('/api/db/restore', async (req: Request, res: Response) => {
    try {
      const payload = req.body as Record<string, unknown>;
      if (!payload || typeof payload !== 'object') {
        res.status(400).json({ error: 'Backup JSON payload is required.' });
        return;
      }
      const restoredCounts = await db.restoreBackup(payload);
      const status = await db.getStatus();
      res.json({ restored: true, restoredCounts, status });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to restore database backup.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Dataset Management
  // -------------------------------------------------------------------------
  app.get('/api/datasets', async (_req: Request, res: Response) => {
    const [activeDatasetId, datasets] = await Promise.all([
      db.getActiveDatasetId(),
      db.listDatasets(),
    ]);
    res.json({ activeDatasetId, datasets });
  });

  app.post('/api/datasets/preview', (req: Request, res: Response) => {
    try {
      const { content, format } = req.body as { content?: string; format?: 'csv' | 'json' };
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'File content is required.' });
        return;
      }
      let headers: string[] = [];
      let rows: Record<string, string>[] = [];
      let totalRows = 0;

      if (format === 'json') {
        const parsed = JSON.parse(content);
        if (!Array.isArray(parsed)) {
          res.status(400).json({ error: 'JSON dataset must be an array of review objects.' });
          return;
        }
        totalRows = parsed.length;
        headers = Array.from(
          new Set(parsed.flatMap((obj) => (obj && typeof obj === 'object' ? Object.keys(obj) : [])))
        );
        rows = parsed.slice(0, 50).map((obj) => {
          const r: Record<string, string> = {};
          for (const h of headers) r[h] = obj[h] !== undefined && obj[h] !== null ? String(obj[h]) : '';
          return r;
        });
      } else {
        const parsed = parseCsv(content);
        headers = parsed.headers;
        totalRows = parsed.rows.length;
        rows = parsed.rows.slice(0, 50);
      }
      res.json({
        headers,
        suggestedMapping: autoDetectColumns(headers),
        previewRows: rows.slice(0, 8),
        estimatedTotalRows: totalRows,
      });
    } catch (err) {
      res.status(400).json({
        error: `Failed to parse file: ${err instanceof Error ? err.message : 'Invalid format'}`,
      });
    }
  });

  app.post('/api/datasets/upload', async (req: Request, res: Response) => {
    try {
      const { name, filename, content, format, columnMapping, domain } = req.body as {
        name?: string;
        filename?: string;
        content?: string;
        format?: 'csv' | 'json';
        columnMapping?: Record<string, string | null>;
        domain?: TaxonomyDomain;
      };
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'Dataset content is required.' });
        return;
      }
      const safeName = (name || filename || 'Uploaded Dataset').trim().slice(0, 120);
      const safeFilename = path.basename(filename || 'dataset.csv').slice(0, 120);

      let headers: string[] = [];
      let rows: Record<string, string>[] = [];
      if (format === 'json' || safeFilename.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(content);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          res.status(400).json({ error: 'JSON file must contain a non-empty array of review objects.' });
          return;
        }
        headers = Array.from(
          new Set(parsed.flatMap((obj) => (obj && typeof obj === 'object' ? Object.keys(obj) : [])))
        );
        rows = parsed.map((obj) => {
          const r: Record<string, string> = {};
          for (const h of headers) r[h] = obj[h] !== undefined && obj[h] !== null ? String(obj[h]) : '';
          return r;
        });
      } else {
        const parsed = parseCsv(content);
        headers = parsed.headers;
        rows = parsed.rows;
      }

      if (rows.length === 0) {
        res.status(400).json({ error: 'No rows found in uploaded dataset.' });
        return;
      }

      const effectiveMapping = columnMapping ?? autoDetectColumns(headers);
      if (!effectiveMapping.reviewText) {
        res.status(400).json({
          error: 'Could not identify the review text column. Please map it explicitly before uploading.',
          headers,
        });
        return;
      }

      const settings = await db.getAppSettings();
      const result = await jobWorker.enqueueDatasetJob({
        name: safeName,
        filename: safeFilename,
        isDemo: false,
        domain: domain || settings.defaultDomain,
        headers,
        rows,
        columnMapping: effectiveMapping,
      });

      res.status(202).json(result);
    } catch (err) {
      res.status(400).json({
        error: `Dataset ingestion failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      });
    }
  });

  app.post('/api/datasets/load-demo', async (_req: Request, res: Response) => {
    try {
      const existing = (await db.listDatasets()).find((d) => d.isDemo);
      if (existing) {
        await db.setActiveDatasetId(existing.id);
        res.json({ dataset: existing, job: null, alreadyLoaded: true });
        return;
      }
      // Fast path: load pre-computed /seed/demo_seed.json directly into DB
      const seeded = await loadPrecomputedSeed();
      if (seeded) {
        const ds = await db.getDataset(seeded.datasetId);
        res.json({ dataset: ds, job: null, precomputed: true, loadMs: seeded.ms });
        return;
      }
      const candidates = [
        path.resolve(process.cwd(), 'datasets', 'sample', 'sample_reviews.csv'),
        path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'sample_reviews_29cd5cf6.csv'),
        path.resolve(process.cwd(), 'data', 'sample_reviews.csv'),
      ];
      const demoPath = candidates.find((p) => fs.existsSync(p));
      if (!demoPath) {
        res.status(404).json({ error: 'Bundled sample_reviews.csv not found.' });
        return;
      }
      const content = fs.readFileSync(demoPath, 'utf-8');
      const { headers, rows } = parseCsv(content);
      const result = await jobWorker.enqueueDatasetJob({
        name: 'F55 Multilingual Electronics (Demo Dataset)',
        filename: 'sample_reviews.csv',
        isDemo: true,
        domain: 'electronics',
        headers,
        rows,
        columnMapping: autoDetectColumns(headers),
        notes: 'Bundled F55 multilingual sample dataset (clearly labeled demo).',
      });
      res.status(202).json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load demo dataset.',
      });
    }
  });

  app.post('/api/datasets/:id/select', async (req: Request, res: Response) => {
    const { id } = req.params;
    const ds = await db.getDataset(id);
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    await db.setActiveDatasetId(id);
    res.json({ activeDatasetId: id, dataset: ds });
  });

  app.delete('/api/datasets/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const deleted = await db.deleteDataset(id);
    if (!deleted) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    const activeDatasetId = await db.getActiveDatasetId();
    res.json({ deleted: true, activeDatasetId });
  });

  // -------------------------------------------------------------------------
  // Background Processing Jobs (Pause / Resume / Cancel / Status)
  // -------------------------------------------------------------------------
  app.get('/api/jobs', async (req: Request, res: Response) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const jobs = await db.listJobs(limit);
    res.json({ jobs });
  });

  app.get('/api/jobs/:id', async (req: Request, res: Response) => {
    const job = await db.getJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json(job);
  });

  app.post('/api/jobs/:id/pause', async (req: Request, res: Response) => {
    const job = await jobWorker.pauseJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json(job);
  });

  app.post('/api/jobs/:id/resume', async (req: Request, res: Response) => {
    const job = await jobWorker.resumeJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json(job);
  });

  app.post('/api/jobs/:id/cancel', async (req: Request, res: Response) => {
    const job = await jobWorker.cancelJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json(job);
  });

  // -------------------------------------------------------------------------
  // Overview & Filter Options
  // -------------------------------------------------------------------------
  app.get('/api/overview', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const activeDatasetId = filters.datasetId || (await db.getActiveDatasetId());
    const dataset = activeDatasetId ? await db.getDataset(activeDatasetId) : null;
    const settings = await db.getAppSettings();

    const [reviews, allDatasetReviews] = await Promise.all([
      db.getFilteredReviews(filters),
      activeDatasetId ? db.getFilteredReviews({ datasetId: activeDatasetId }) : Promise.resolve([]),
    ]);

    const sentiment = computeSentimentSummary(reviews);
    const aspects = computeAspectAggregates(reviews);
    const emotions = computeEmotionSummary(reviews);
    const trends = computeTrends(reviews, 'monthly');
    const recommendations = computeRecommendations(reviews, settings.minMentionsForRecommendation);

    const filterOptions = {
      products: Array.from(
        new Map(allDatasetReviews.map((r) => [r.productId, { id: r.productId, name: r.productName }])).values()
      ).sort((a, b) => a.name.localeCompare(b.name)),
      categories: Array.from(new Set(allDatasetReviews.map((r) => r.category))).sort(),
      languages: Array.from(
        new Map(allDatasetReviews.map((r) => [r.languageCode, { code: r.languageCode, name: r.languageName }])).values()
      ).sort((a, b) => a.name.localeCompare(b.name)),
      aspects: Array.from(new Set(allDatasetReviews.flatMap((r) => r.aspects.map((a) => a.aspect)))).sort(),
      emotions: Array.from(new Set(allDatasetReviews.map((r) => r.primaryEmotion))).sort(),
    };

    const aspectMentionCount = reviews.reduce((sum, r) => sum + r.aspects.length, 0);

    res.json({
      dataset,
      filterOptions,
      kpis: {
        totalReviews: reviews.length,
        productCount: new Set(reviews.map((r) => r.productId)).size,
        languageCount: new Set(reviews.map((r) => r.languageCode)).size,
        aspectMentionCount,
        avgRating: sentiment.avgRating,
        positivePct: sentiment.percentages.positive,
        neutralPct: sentiment.percentages.neutral,
        negativePct: sentiment.percentages.negative,
        mixedPct: sentiment.percentages.mixed,
        netSentimentScore: Number((sentiment.percentages.positive - sentiment.percentages.negative).toFixed(1)),
        ratingMismatchCount: sentiment.mismatchCount,
        ratingMismatchPct: sentiment.mismatchPct,
        dominantEmotion: emotions.distribution[0]?.emotion ?? 'Unknown',
      },
      sentiment,
      topAspects: aspects.slice(0, 10),
      emotions: emotions.distribution.slice(0, 8),
      trends,
      topRecommendations: recommendations.slice(0, 5),
      engineRouting: computeEngineRoutingStats(reviews),
    });
  });

  // -------------------------------------------------------------------------
  // Products & Comparison
  // -------------------------------------------------------------------------
  app.get('/api/products', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    res.json({ products: computeProductSummaries(reviews) });
  });

  app.get('/api/products/:id', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const settings = await db.getAppSettings();
    const reviews = await db.getFilteredReviews({ ...filters, productId: req.params.id });
    if (reviews.length === 0) {
      res.status(404).json({ error: 'Product not found in active dataset.' });
      return;
    }
    const products = computeProductSummaries(reviews);
    res.json({
      product: products[0],
      sentiment: computeSentimentSummary(reviews),
      aspects: computeAspectAggregates(reviews),
      emotions: computeEmotionSummary(reviews),
      trends: computeTrends(reviews, 'monthly'),
      recommendations: computeRecommendations(reviews, settings.minMentionsForRecommendation),
      recentReviews: reviews.slice(0, 20),
      engineRouting: computeEngineRoutingStats(reviews),
    });
  });

  app.get('/api/analytics/compare', async (req: Request, res: Response) => {
    try {
      const idsParam = typeof req.query.productIds === 'string' ? req.query.productIds : '';
      const ids = idsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5);
      const minMentions = Math.max(1, Math.min(20, Number(req.query.minMentions || 3)));
      const allReviews = await db.getFilteredReviews({ datasetId: parseFilters(req).datasetId });
      res.json(computeProductComparison(allReviews, ids, minMentions));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute product comparison.',
      });
    }
  });

  app.get('/api/analytics/multilingual', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      res.json(computeMultilingualIntelligence(reviews));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute multilingual intelligence.',
      });
    }
  });

  app.get('/api/analytics/integrity', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      res.json(computeReviewIntegrity(reviews));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute review integrity analysis.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Reviews Explorer
  // -------------------------------------------------------------------------
  app.get('/api/reviews', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const filtered = await db.getFilteredReviews(filters);

    const sortDir = filters.sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      switch (filters.sortBy) {
        case 'rating':
          return ((a.rating ?? -1) - (b.rating ?? -1)) * sortDir;
        case 'score':
          return (a.overallScore - b.overallScore) * sortDir;
        case 'confidence':
          return (a.overallConfidence - b.overallConfidence) * sortDir;
        case 'product':
          return a.productName.localeCompare(b.productName) * sortDir;
        case 'date':
        default:
          return (a.reviewDate || '').localeCompare(b.reviewDate || '') * sortDir;
      }
    });

    const page = Math.max(1, filters.page ?? 1);
    const pageSize = filters.pageSize ?? 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const offset = (page - 1) * pageSize;
    const items = filtered.slice(offset, offset + pageSize);

    res.json({ items, total, page, pageSize, totalPages });
  });

  // -------------------------------------------------------------------------
  // Live Review Analyzer (Single & Bulk)
  // -------------------------------------------------------------------------
  app.post('/api/analyze/single', analyzeLimiter, async (req: Request, res: Response) => {
    const { text, rating, domain, engineMode } = req.body as {
      text?: string;
      rating?: number | null;
      domain?: TaxonomyDomain;
      engineMode?: NlpEngineMode;
    };
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Review text is required.' });
      return;
    }
    if (text.length > MAX_SINGLE_TEXT_CHARS) {
      res.status(413).json({ error: `Review text is too long (max ${MAX_SINGLE_TEXT_CHARS} characters).` });
      return;
    }
    const settings = await db.getAppSettings();
    const allowedModes: NlpEngineMode[] = ['auto', 'rule_based', 'transformer', 'gemini'];
    const mode: NlpEngineMode = engineMode && allowedModes.includes(engineMode) ? engineMode : 'auto';
    const result = await hybridPipeline.analyze(text, {
      rating: rating !== undefined && rating !== null ? Number(rating) : null,
      domain: domain || settings.defaultDomain,
      fastApiUrl: settings.fastApiUrl,
      confidenceThreshold: settings.confidenceThreshold,
      mode,
    });
    res.json(result);
  });

  app.post('/api/analyze/bulk', async (req: Request, res: Response) => {
    const { reviews, domain, engineMode } = req.body as {
      reviews?: Array<{ text: string; rating?: number | null }>;
      domain?: TaxonomyDomain;
      engineMode?: NlpEngineMode;
    };
    if (!Array.isArray(reviews) || reviews.length === 0) {
      res.status(400).json({ error: 'Provide a non-empty array of reviews.' });
      return;
    }
    const settings = await db.getAppSettings();
    const allowedModes: NlpEngineMode[] = ['auto', 'rule_based', 'transformer', 'gemini'];
    const mode: NlpEngineMode = engineMode && allowedModes.includes(engineMode) ? engineMode : 'auto';
    const results = [];
    for (const r of reviews.slice(0, 100)) {
      if (!r?.text || typeof r.text !== 'string') continue;
      results.push(
        await hybridPipeline.analyze(r.text, {
          rating: r.rating ?? null,
          domain: domain || settings.defaultDomain,
          fastApiUrl: settings.fastApiUrl,
          confidenceThreshold: settings.confidenceThreshold,
          mode,
        })
      );
    }
    res.json({ count: results.length, results });
  });

  // -------------------------------------------------------------------------
  // Dedicated Analytics Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/analytics/aspects', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    res.json({
      totalReviews: reviews.length,
      aspects: computeAspectAggregates(reviews),
    });
  });

  app.get('/api/analytics/sentiment', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    const summary = computeSentimentSummary(reviews);
    const mismatchExamples = reviews
      .filter((r) => r.hasRatingMismatch)
      .slice(0, 8)
      .map((r) => ({
        id: r.id,
        productName: r.productName,
        rating: r.rating,
        overallSentiment: r.overallSentiment,
        originalText: r.originalText,
        aspects: r.aspects.map((a) => ({ aspect: a.aspect, sentiment: a.sentiment, score: a.score })),
      }));
    res.json({ ...summary, mismatchExamples });
  });

  app.get('/api/analytics/emotions', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    res.json(computeEmotionSummary(reviews));
  });

  app.get('/api/analytics/trends', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const reviews = await db.getFilteredReviews(filters);
    const rawGran = typeof req.query.granularity === 'string' ? req.query.granularity : 'monthly';
    const granularity = (['daily', 'weekly', 'monthly', 'yearly'].includes(rawGran)
      ? rawGran
      : 'monthly') as 'daily' | 'weekly' | 'monthly' | 'yearly';
    res.json(computeTrends(reviews, granularity, filters.aspect));
  });

  // -------------------------------------------------------------------------
  // Intelligence Layer (Executive Briefing, Emerging Issues, Relationships, Root Causes)
  // -------------------------------------------------------------------------
  app.get('/api/intelligence/executive', async (req: Request, res: Response) => {
    try {
      const filters = parseFilters(req);
      const [reviews, allActions, settings] = await Promise.all([
        db.getFilteredReviews(filters),
        db.listActions(filters.datasetId),
        db.getAppSettings(),
      ]);
      const activeProductName =
        filters.productId && filters.productId !== 'all' && reviews.length > 0
          ? reviews[0].productName.toLowerCase()
          : null;
      const actions = activeProductName
        ? allActions.filter((a) => !a.productName || a.productName.toLowerCase() === activeProductName)
        : allActions;
      const data = await computeExecutiveIntelligence(
        reviews,
        actions,
        settings.minMentionsForRecommendation
      );
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute executive intelligence.',
      });
    }
  });

  app.get('/api/intelligence/emerging', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      res.json(computeEmergingIssues(reviews));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to detect emerging issues.',
      });
    }
  });

  app.get('/api/intelligence/relationships', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      res.json(computeAspectRelationships(reviews));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute aspect relationships.',
      });
    }
  });

  app.get('/api/intelligence/root-causes', async (req: Request, res: Response) => {
    try {
      const reviews = await db.getFilteredReviews(parseFilters(req));
      const aspect = typeof req.query.aspect === 'string' && req.query.aspect.trim()
        ? req.query.aspect.trim()
        : undefined;
      res.json(computeRootCauses(reviews, aspect));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute root causes.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Business Recommendations & Actions Tracker
  // -------------------------------------------------------------------------
  app.get('/api/recommendations', async (req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const reviews = await db.getFilteredReviews(parseFilters(req));
    const minMentions = Number(req.query.minMentions || settings.minMentionsForRecommendation);
    res.json({
      formula:
        '(45*negShare + 25*logVol + 15*emotionSeverity + 15*trendPenalty) * (0.7 + 0.3*confidence)',
      minMentions,
      recommendations: computeRecommendations(reviews, minMentions),
    });
  });

  // -------------------------------------------------------------------------
  // Ask InsightLens (Gemini Tool Calling over Real SQL Data)
  // -------------------------------------------------------------------------
  app.post('/api/ask', askLimiter, async (req: Request, res: Response) => {
    try {
      const { question, datasetId, productId } = (req.body ?? {}) as {
        question?: string;
        datasetId?: string;
        productId?: string;
      };
      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }
      if (question.length > MAX_QUESTION_CHARS) {
        res.status(413).json({ error: `Question is too long (max ${MAX_QUESTION_CHARS} characters).` });
        return;
      }
      const effectiveProductId = productId && productId !== 'all' ? productId : undefined;
      const reviews = await db.getFilteredReviews({
        datasetId: datasetId || undefined,
        productId: effectiveProductId,
      });
      const answer = await askInsightLens(question.trim(), reviews);
      res.json(answer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to answer question.',
      });
    }
  });

  app.get('/api/actions', async (req: Request, res: Response) => {
    try {
      const datasetId = typeof req.query.datasetId === 'string' && req.query.datasetId ? req.query.datasetId : undefined;
      const productId = typeof req.query.productId === 'string' && req.query.productId && req.query.productId !== 'all' ? req.query.productId : undefined;
      const [allActions, reviews] = await Promise.all([
        db.listActions(datasetId),
        db.getFilteredReviews({ datasetId, productId }),
      ]);
      const activeProductName = productId && reviews.length > 0 ? reviews[0].productName.toLowerCase() : null;
      const actions = activeProductName
        ? allActions.filter((a) => !a.productName || a.productName.toLowerCase() === activeProductName)
        : allActions;

      const enriched = actions.map((action) => {
        const actionDate = (action.createdAt || '').slice(0, 10);
        const matching = reviews.filter((r) => {
          if (action.productName && r.productName.toLowerCase() !== action.productName.toLowerCase()) {
            return false;
          }
          if (action.aspect && !r.aspects.some((a) => a.aspect.toLowerCase() === action.aspect!.toLowerCase())) {
            return false;
          }
          return Boolean(r.reviewDate);
        });

        const before = matching.filter((r) => (r.reviewDate || '') < actionDate);
        const after = matching.filter((r) => (r.reviewDate || '') >= actionDate);

        const calcNet = (list: typeof reviews) => {
          if (list.length === 0) return null;
          let pos = 0;
          let neg = 0;
          for (const r of list) {
            const aspHit = action.aspect
              ? r.aspects.find((a) => a.aspect.toLowerCase() === action.aspect!.toLowerCase())
              : null;
            const pol = aspHit ? aspHit.sentiment : r.overallSentiment;
            if (pol === 'positive') pos++;
            else if (pol === 'negative') neg++;
          }
          return Number((((pos - neg) / list.length) * 100).toFixed(1));
        };

        const beforeNet = calcNet(before);
        const afterNet = calcNet(after);
        const deltaPp = beforeNet !== null && afterNet !== null ? Number((afterNet - beforeNet).toFixed(1)) : null;

        let meaningfulness = 'Insufficient post-action data yet.';
        if (before.length >= 10 && after.length >= 10) {
          meaningfulness = 'Meaningful sample volume in both before and after windows.';
        } else if (before.length >= 3 && after.length >= 3) {
          meaningfulness = 'Directional signal only (small review volume — collect more reviews to confirm).';
        } else if (after.length === 0) {
          meaningfulness = `No dated reviews recorded on or after ${actionDate} yet.`;
        }

        return {
          ...action,
          impact: {
            actionDate,
            beforeCount: before.length,
            afterCount: after.length,
            beforeNetScore: beforeNet,
            afterNetScore: afterNet,
            deltaPp,
            meaningfulness,
            isMeaningful: before.length >= 10 && after.length >= 10,
          },
        };
      });

      res.json({ actions: enriched });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load actions.',
      });
    }
  });

  app.post('/api/actions', async (req: Request, res: Response) => {
    try {
      const body = req.body as Partial<ActionItem>;
      if (!body.title || typeof body.title !== 'string' || !body.title.trim()) {
        res.status(400).json({ error: 'Action title is required.' });
        return;
      }
      const allowedPriorities: ActionItem['priority'][] = ['Critical', 'High', 'Medium', 'Low'];
      const allowedStatuses: ActionItem['status'][] = ['open', 'under_review', 'in_progress', 'resolved', 'dismissed'];
      const priority = body.priority && allowedPriorities.includes(body.priority) ? body.priority : 'Medium';
      const status = body.status && allowedStatuses.includes(body.status) ? body.status : 'open';

      const created = await db.createAction({
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        workspaceId: DEFAULT_WORKSPACE_ID,
        datasetId: body.datasetId ?? (await db.getActiveDatasetId()),
        recommendationId: body.recommendationId ?? null,
        title: body.title.trim().slice(0, 255),
        aspect: body.aspect ?? null,
        productName: body.productName ?? null,
        department: body.department ?? null,
        priority,
        priorityScore: typeof body.priorityScore === 'number' ? body.priorityScore : null,
        status,
        owner: body.owner ?? null,
        dueDate: body.dueDate ?? null,
        notes: body.notes ?? null,
        linkedReviewIds: Array.isArray(body.linkedReviewIds) ? body.linkedReviewIds.map(String) : [],
      });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to create action.',
      });
    }
  });

  app.patch('/api/actions/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<ActionItem>;
      const allowedPriorities: ActionItem['priority'][] = ['Critical', 'High', 'Medium', 'Low'];
      const allowedStatuses: ActionItem['status'][] = ['open', 'under_review', 'in_progress', 'resolved', 'dismissed'];
      const patch: Parameters<typeof db.updateAction>[1] = {};
      if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim().slice(0, 255);
      if (body.status && allowedStatuses.includes(body.status)) patch.status = body.status;
      if (body.priority && allowedPriorities.includes(body.priority)) patch.priority = body.priority;
      if (typeof body.priorityScore === 'number' || body.priorityScore === null) patch.priorityScore = body.priorityScore;
      if (body.owner !== undefined) patch.owner = body.owner;
      if (body.department !== undefined) patch.department = body.department;
      if (body.dueDate !== undefined) patch.dueDate = body.dueDate;
      if (body.notes !== undefined) patch.notes = body.notes;
      if (body.aspect !== undefined) patch.aspect = body.aspect;
      if (body.productName !== undefined) patch.productName = body.productName;
      if (Array.isArray(body.linkedReviewIds)) patch.linkedReviewIds = body.linkedReviewIds.map(String);

      const updated = await db.updateAction(req.params.id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Action not found.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to update action.',
      });
    }
  });

  app.delete('/api/actions/:id', async (req: Request, res: Response) => {
    try {
      const ok = await db.deleteAction(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Action not found.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete action.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Genuine Model Evaluation (persisted in model_evaluations table)
  // -------------------------------------------------------------------------
  app.get('/api/evaluation', async (_req: Request, res: Response) => {
    const metrics = await db.getLatestEvaluation();
    res.json(metrics);
  });

  // Auto-detect Aspect_Key.csv columns for mapping UI
  app.post('/api/evaluation/aspect-preview', (req: Request, res: Response) => {
    try {
      const { content } = req.body as { content?: string };
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'CSV content is required.' });
        return;
      }
      const { headers, rows } = parseCsv(content);
      const findCol = (re: RegExp) => headers.find((h) => re.test(h)) || '';
      res.json({
        headers,
        totalRows: rows.length,
        previewRows: rows.slice(0, 5),
        suggestedMapping: {
          reviewId: findCol(/review_?id|^id$/i),
          reviewText: findCol(/review_?text|text|review|comment|sentence/i),
          aspect: findCol(/aspect|target|feature|category/i),
          sentiment: findCol(/sentiment|label|polarity|true/i),
          language: findCol(/lang|language/i),
          emotion: findCol(/emotion/i),
          product: findCol(/product|item|model|brand|sku/i),
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse CSV.' });
    }
  });

  // Run full Aspect-Level Evaluation Suite & persist to model_evaluations
  app.post('/api/evaluation/aspect-run', async (req: Request, res: Response) => {
    try {
      const { content, datasetName, mapping, ablation, isSynthetic, productFilter, seed, cvFolds, runAllAblations } = req.body as {
        content?: string;
        datasetName?: string;
        mapping?: {
          reviewId?: string;
          reviewText?: string;
          aspect?: string;
          sentiment?: string;
          language?: string;
          emotion?: string;
          product?: string;
        };
        ablation?: Partial<AblationConfig>;
        isSynthetic?: boolean;
        productFilter?: string | null;
        seed?: number;
        cvFolds?: number | null;
        runAllAblations?: boolean;
      };
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'CSV content is required.' });
        return;
      }
      const { headers, rows } = parseCsv(content);
      const m = {
        reviewId: mapping?.reviewId || headers.find((h) => /review_?id|^id$/i.test(h)) || '',
        reviewText: mapping?.reviewText || headers.find((h) => /review_?text|text|review/i.test(h)) || headers[0],
        aspect: mapping?.aspect || headers.find((h) => /aspect|target|feature/i.test(h)) || '',
        sentiment: mapping?.sentiment || headers.find((h) => /sentiment|label|polarity/i.test(h)) || '',
        language: mapping?.language || headers.find((h) => /lang|language/i.test(h)) || '',
        emotion: mapping?.emotion || headers.find((h) => /emotion/i.test(h)) || '',
        product: mapping?.product || headers.find((h) => /product|item|model|brand|sku/i.test(h)) || '',
      };
      if (!m.reviewText || !m.aspect || !m.sentiment) {
        res.status(400).json({ error: 'Please map review_text, aspect, and sentiment columns.' });
        return;
      }
      const parsedRows: AspectKeyRow[] = rows.map((r, i) => {
        const s = (r[m.sentiment] || '').trim().toLowerCase();
        const sentiment: AspectKeyRow['sentiment'] = s.startsWith('pos')
          ? 'positive'
          : s.startsWith('neg')
          ? 'negative'
          : 'neutral';
        return {
          reviewId: m.reviewId && r[m.reviewId] ? String(r[m.reviewId]) : `row-${i + 1}`,
          reviewText: String(r[m.reviewText] || ''),
          aspect: String(r[m.aspect] || ''),
          sentiment,
          language: m.language ? String(r[m.language] || '') : undefined,
          emotion: m.emotion ? String(r[m.emotion] || '') : undefined,
          product: m.product ? String(r[m.product] || '') : undefined,
        };
      });

      const settings = await db.getAppSettings();
      const report = await runFullAspectEvaluation({
        rows: parsedRows,
        datasetName: (datasetName || 'Aspect_Key.csv').trim().slice(0, 120),
        isSynthetic: Boolean(isSynthetic),
        ablation,
        productFilter: productFilter || null,
        seed: typeof seed === 'number' ? seed : DEFAULT_SPLIT_SEED,
        cvFolds: typeof cvFolds === 'number' ? cvFolds : null,
        confidenceThreshold: settings.confidenceThreshold,
        runAllAblations: Boolean(runAllAblations),
        fastApiUrl: settings.fastApiUrl,
      });
      const id = await db.saveAspectEvaluation(report as unknown as Record<string, unknown>);
      res.json({ ...report, id });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Evaluation failed.' });
    }
  });

  // Explicitly labeled Synthetic Benchmark runner (for quick testing across all tabs)
  app.post('/api/evaluation/run-synthetic', async (req: Request, res: Response) => {
    try {
      const { ablation, productFilter, seed, cvFolds, runAllAblations } = (req.body ?? {}) as {
        ablation?: Partial<AblationConfig>;
        productFilter?: string | null;
        seed?: number;
        cvFolds?: number | null;
        runAllAblations?: boolean;
      };
      const settings = await db.getAppSettings();
      const report = await runFullAspectEvaluation({
        rows: getSyntheticBenchmarkRows(),
        datasetName: 'Synthetic Benchmark (Multilingual Edge-Cases)',
        isSynthetic: true,
        ablation,
        productFilter: productFilter || null,
        seed: typeof seed === 'number' ? seed : DEFAULT_SPLIT_SEED,
        cvFolds: typeof cvFolds === 'number' ? cvFolds : null,
        confidenceThreshold: settings.confidenceThreshold,
        runAllAblations: Boolean(runAllAblations),
        fastApiUrl: settings.fastApiUrl,
      });
      const id = await db.saveAspectEvaluation(report as unknown as Record<string, unknown>);
      res.json({ ...report, id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Synthetic benchmark failed.' });
    }
  });

  // One-click All-Ablations Matrix
  app.post('/api/evaluation/run-ablations', async (req: Request, res: Response) => {
    try {
      const { content, mapping, isSynthetic, productFilter, seed } = (req.body ?? {}) as {
        content?: string;
        mapping?: Record<string, string>;
        isSynthetic?: boolean;
        productFilter?: string | null;
        seed?: number;
      };
      let rows: AspectKeyRow[];
      if (isSynthetic || !content) {
        rows = getSyntheticBenchmarkRows();
      } else {
        const parsed = parseCsv(content);
        const m = {
          reviewId: mapping?.reviewId || parsed.headers.find((h) => /review_?id|^id$/i.test(h)) || '',
          reviewText: mapping?.reviewText || parsed.headers.find((h) => /review_?text|text|review/i.test(h)) || parsed.headers[0],
          aspect: mapping?.aspect || parsed.headers.find((h) => /aspect|target|feature/i.test(h)) || '',
          sentiment: mapping?.sentiment || parsed.headers.find((h) => /sentiment|label|polarity/i.test(h)) || '',
          language: mapping?.language || parsed.headers.find((h) => /lang|language/i.test(h)) || '',
          product: mapping?.product || parsed.headers.find((h) => /product|item|model|brand|sku/i.test(h)) || '',
        };
        rows = parsed.rows.map((r, i) => {
          const s = (r[m.sentiment] || '').trim().toLowerCase();
          return {
            reviewId: m.reviewId && r[m.reviewId] ? String(r[m.reviewId]) : `row-${i + 1}`,
            reviewText: String(r[m.reviewText] || ''),
            aspect: String(r[m.aspect] || ''),
            sentiment: s.startsWith('pos') ? 'positive' : s.startsWith('neg') ? 'negative' : 'neutral',
            language: m.language ? String(r[m.language] || '') : undefined,
            product: m.product ? String(r[m.product] || '') : undefined,
          };
        });
      }
      const filtered = productFilter && productFilter !== 'all'
        ? rows.filter((r) => (r.product || '').trim().toLowerCase() === productFilter.trim().toLowerCase())
        : rows;
      const { testIdSet } = stratifiedReviewSplit(filtered, 0.3, typeof seed === 'number' ? seed : DEFAULT_SPLIT_SEED);
      const testRows = filtered.filter((r) => testIdSet.has(r.reviewId));
      const matrix = await runAblationMatrix({
        testRows,
        hasLanguageColumn: filtered.some((r) => Boolean(r.language?.trim())),
        hasProductColumn: filtered.some((r) => Boolean(r.product?.trim())),
      });
      res.json({ ablationMatrix: matrix, testRows: testRows.length });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Ablation matrix failed.' });
    }
  });

  app.get('/api/evaluation/latest', async (_req: Request, res: Response) => {
    const latest = await db.getLatestAspectEvaluation();
    res.json(latest);
  });

  app.get('/api/evaluation/history', async (_req: Request, res: Response) => {
    const runs = await db.listAspectEvaluations(25);
    res.json({ runs });
  });

  app.get('/api/evaluation/run/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid evaluation run ID.' });
      return;
    }
    const report = await db.getAspectEvaluationById(id);
    if (!report) {
      res.status(404).json({ error: 'Evaluation run not found.' });
      return;
    }
    res.json(report);
  });

  app.get('/api/evaluation/export/xlsx', async (req: Request, res: Response) => {
    try {
      const idParam = req.query.id ? Number(req.query.id) : null;
      const raw = idParam ? await db.getAspectEvaluationById(idParam) : await db.getLatestAspectEvaluation();
      if (!raw) {
        res.status(404).json({ error: 'No evaluation run available to export.' });
        return;
      }
      const r = raw as unknown as FullAspectEvaluationReport;
      const wb = XLSX.utils.book_new();
      const usedNames = new Set<string>();

      const addSheet = (title: string, rows: Record<string, unknown>[]) => {
        const safe = sanitizeSheetName(title, usedNames);
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), safe);
      };

      addSheet('Overall', [
        { Metric: 'Dataset', Value: r.datasetName },
        { Metric: 'Benchmark Type', Value: r.isSynthetic ? 'Synthetic benchmark' : 'Uploaded Aspect_Key.csv' },
        { Metric: 'Sample Note', Value: r.sampleNote || 'Sufficient sample' },
        { Metric: 'Total Rows / Train / Test', Value: `${r.totalRows} / ${r.trainRows} / ${r.testRows}` },
        { Metric: 'Aspect Sentiment Accuracy', Value: r.aspectSentiment.accuracy },
        { Metric: 'Accuracy 95% CI', Value: r.statisticalTests?.proposedAccuracyCI95 ? `[${r.statisticalTests.proposedAccuracyCI95.low}, ${r.statisticalTests.proposedAccuracyCI95.high}]` : 'N/A' },
        { Metric: 'Aspect Sentiment Macro F1', Value: r.aspectSentiment.macroF1 },
        { Metric: 'Macro F1 95% CI', Value: r.statisticalTests?.proposedMacroF1CI95 ? `[${r.statisticalTests.proposedMacroF1CI95.low}, ${r.statisticalTests.proposedMacroF1CI95.high}]` : 'N/A' },
        { Metric: 'Aspect Sentiment Weighted F1', Value: r.aspectSentiment.weightedF1 },
        { Metric: 'Aspect Extraction Precision', Value: r.aspectExtraction.precision },
        { Metric: 'Aspect Extraction Recall', Value: r.aspectExtraction.recall },
        { Metric: 'Aspect Extraction F1', Value: r.aspectExtraction.f1 },
        { Metric: 'Language Detection Accuracy', Value: r.languageDetection.available ? r.languageDetection.accuracy : 'N/A' },
        { Metric: 'McNemar p-value vs Lexicon', Value: r.statisticalTests?.mcnemarVsLexicon?.pValue ?? 'N/A' },
        { Metric: 'McNemar p-value vs SVM', Value: r.statisticalTests?.mcnemarVsSvm?.pValue ?? 'N/A' },
        { Metric: 'ECE (Calibration Error)', Value: r.calibration.ece },
        { Metric: 'Throughput (reviews/sec)', Value: r.performance.reviewsPerSec },
        { Metric: 'Avg / P95 Latency (ms)', Value: `${r.performance.avgLatencyMs} / ${r.performance.p95LatencyMs}` },
        { Metric: 'Heap Used (MB)', Value: r.performance.heapUsedMb },
      ]);

      addSheet('Config', [
        { Parameter: 'Split Seed', Value: r.config?.splitSeed ?? 42 },
        { Parameter: 'Confidence Threshold', Value: r.config?.confidenceThreshold ?? 0.45 },
        { Parameter: 'Dataset Hash (SHA-256)', Value: r.config?.datasetHash ?? 'N/A' },
        { Parameter: 'Product Filter', Value: r.config?.productFilter ?? 'All Products' },
        { Parameter: 'CV Folds', Value: r.config?.cvFolds ?? 'None (70/30 Stratified)' },
        { Parameter: 'CV Accuracy (mean ± std)', Value: r.crossValidation ? `${r.crossValidation.accuracyMean} ± ${r.crossValidation.accuracyStd}` : 'N/A' },
        { Parameter: 'CV Macro F1 (mean ± std)', Value: r.crossValidation ? `${r.crossValidation.macroF1Mean} ± ${r.crossValidation.macroF1Std}` : 'N/A' },
        { Parameter: 'Bootstrap Resamples', Value: r.config?.bootstrapResamples ?? 1000 },
        { Parameter: 'Pipeline Model Version', Value: r.config?.modelVersions?.pipeline ?? r.modelVersion },
        { Parameter: 'Rule Engine Version', Value: r.config?.modelVersions?.ruleEngine ?? MODEL_VERSION },
        { Parameter: 'Transformer Status', Value: r.transformerStatus?.message ?? 'Not evaluated' },
        { Parameter: 'Evaluated At', Value: r.evaluatedAt },
      ]);

      addSheet(
        'Model Comparison',
        r.comparison.map((c) => ({
          model: c.modelName,
          available: c.available !== false,
          status: c.statusMessage || 'Evaluated',
          accuracy: c.aspectSentimentAccuracy ?? 'not evaluated',
          acc_ci95_low: c.accuracyCI95?.low ?? '',
          acc_ci95_high: c.accuracyCI95?.high ?? '',
          macro_f1: c.aspectSentimentMacroF1 ?? 'not evaluated',
          f1_ci95_low: c.macroF1CI95?.low ?? '',
          f1_ci95_high: c.macroF1CI95?.high ?? '',
          weighted_f1: c.aspectSentimentWeightedF1 ?? 'not evaluated',
          extraction_f1: c.aspectExtractionF1 ?? 'not evaluated',
          language_acc: c.languageAccuracy ?? '',
          ece: c.ece ?? '',
          reviews_per_sec: c.reviewsPerSec ?? '',
          avg_latency_ms: c.avgLatencyMs ?? '',
          p95_latency_ms: c.p95LatencyMs ?? '',
        }))
      );

      addSheet(
        'Ablation',
        (r.ablationMatrix && r.ablationMatrix.length > 0
          ? r.ablationMatrix
          : [
              {
                variantLabel: 'Current Run Config',
                accuracy: r.aspectSentiment.accuracy,
                macroF1: r.aspectSentiment.macroF1,
                weightedF1: r.aspectSentiment.weightedF1,
                aspectExtractionF1: r.aspectExtraction.f1,
                languageAccuracy: r.languageDetection.available ? r.languageDetection.accuracy : null,
                ece: r.calibration.ece,
                deltaAccuracyVsFull: 0,
                deltaMacroF1VsFull: 0,
              },
            ]
        ).map((a) => ({
          variant: a.variantLabel,
          accuracy: a.accuracy,
          delta_acc_vs_full: a.deltaAccuracyVsFull,
          macro_f1: a.macroF1,
          delta_f1_vs_full: a.deltaMacroF1VsFull,
          weighted_f1: a.weightedF1,
          extraction_f1: a.aspectExtractionF1,
          language_acc: a.languageAccuracy ?? '',
          ece: a.ece,
        }))
      );

      addSheet('Per-Language', r.perLanguage.map((l) => ({
        language: l.language,
        sample_count: l.sampleCount,
        note: l.note || '',
        accuracy: l.aspectSentimentAccuracy,
        macro_f1: l.aspectSentimentMacroF1,
        weighted_f1: l.aspectSentimentWeightedF1,
        macro_precision: l.macroPrecision,
        macro_recall: l.macroRecall,
        extraction_f1: l.aspectExtractionF1,
        ece: l.ece,
      })));

      addSheet('Per-Product', (r.perProduct || []).map((p) => ({
        product: p.product,
        sample_count: p.sampleCount,
        note: p.note || '',
        accuracy: p.aspectSentimentAccuracy,
        macro_f1: p.aspectSentimentMacroF1,
        weighted_f1: p.aspectSentimentWeightedF1,
        macro_precision: p.macroPrecision,
        macro_recall: p.macroRecall,
        extraction_f1: p.aspectExtractionF1,
        ece: p.ece,
      })));

      // One dedicated sheet per product (cap at 20 sheets for workbook safety)
      for (const p of (r.perProduct || []).slice(0, 20)) {
        const prodErrors = r.errorAnalysis.filter((e) => (e.product || 'Unspecified Product') === p.product);
        addSheet(p.product, [
          { Metric: 'Product', Value: p.product },
          { Metric: 'Sample Count', Value: p.sampleCount },
          { Metric: 'Sample Note', Value: p.note || 'Sufficient sample' },
          { Metric: 'Accuracy', Value: p.aspectSentimentAccuracy },
          { Metric: 'Accuracy 95% CI', Value: p.accuracyCI95 ? `[${p.accuracyCI95.low}, ${p.accuracyCI95.high}]` : 'N/A' },
          { Metric: 'Macro F1', Value: p.aspectSentimentMacroF1 },
          { Metric: 'Weighted F1', Value: p.aspectSentimentWeightedF1 },
          { Metric: 'Macro Precision', Value: p.macroPrecision },
          { Metric: 'Macro Recall', Value: p.macroRecall },
          { Metric: 'Aspect Extraction F1', Value: p.aspectExtractionF1 },
          { Metric: 'ECE', Value: p.ece },
          { Metric: 'Misclassified Rows', Value: prodErrors.length },
        ]);
      }

      addSheet('Calibration ECE', r.calibration.bins.map((b) => ({ ...b })));
      addSheet(
        'Error Analysis',
        r.errorAnalysis.map((e) => ({
          review_id: toCsvCell(e.reviewId),
          product: e.product || '',
          aspect: e.aspect,
          language: e.language,
          true_label: e.trueLabel,
          predicted_label: e.predictedLabel,
          confidence: e.confidence,
          reason: e.reason,
          review_text: toCsvCell(e.reviewText),
        }))
      );

      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="insightlens_evaluation_report.xlsx"');
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Excel export failed.' });
    }
  });

  app.post('/api/evaluation/run', async (req: Request, res: Response) => {
    try {
      const { content, format, task, datasetName, textColumn, labelColumn, aspectColumn } =
        req.body as {
          content?: string;
          format?: 'csv' | 'json';
          task?: 'sentiment' | 'aspect_sentiment' | 'emotion';
          datasetName?: string;
          textColumn?: string;
          labelColumn?: string;
          aspectColumn?: string;
        };

      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'Labeled dataset content is required.' });
        return;
      }

      const evalTask = task || 'sentiment';
      let rows: Record<string, string>[] = [];
      let headers: string[] = [];

      if (format === 'json') {
        const parsed = JSON.parse(content);
        if (!Array.isArray(parsed)) {
          res.status(400).json({ error: 'JSON must be an array of labeled objects.' });
          return;
        }
        headers = Array.from(new Set(parsed.flatMap((o) => Object.keys(o || {}))));
        rows = parsed.map((o) => {
          const r: Record<string, string> = {};
          for (const h of headers) r[h] = o[h] !== undefined && o[h] !== null ? String(o[h]) : '';
          return r;
        });
      } else {
        const parsed = parseCsv(content);
        headers = parsed.headers;
        rows = parsed.rows;
      }

      const tCol =
        textColumn || headers.find((h) => /text|review|comment|sentence/i.test(h)) || headers[0];
      const lCol =
        labelColumn ||
        headers.find((h) => /label|sentiment|emotion|true|expected|gold/i.test(h)) ||
        headers[1];
      const aCol = aspectColumn || headers.find((h) => /aspect|target|feature/i.test(h));

      const samples = rows.map((r) => ({
        text: r[tCol] || '',
        trueLabel: r[lCol] || '',
        aspect: aCol ? r[aCol] : undefined,
      }));

      const settings = await db.getAppSettings();
      const fastApiOk = await checkFastApiHealth(settings.fastApiUrl);
      const engine = fastApiOk ? 'fastapi_transformer' : 'express_hybrid_clause_absa';

      const metrics = runEvaluation(
        samples,
        evalTask,
        datasetName || 'Uploaded Evaluation Set',
        engine
      );
      await db.saveEvaluation(metrics);
      res.json(metrics);
    } catch (err) {
      res.status(400).json({
        error: `Evaluation failed: ${err instanceof Error ? err.message : 'Invalid file'}`,
      });
    }
  });

  // -------------------------------------------------------------------------
  // Exports (CSV with formula-injection protection & JSON report)
  // -------------------------------------------------------------------------
  app.get('/api/export/reviews', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    const header = [
      'review_id',
      'product',
      'category',
      'date',
      'rating',
      'language',
      'overall_sentiment',
      'overall_score',
      'primary_emotion',
      'emotion_confidence',
      'rating_mismatch',
      'model_version',
      'aspects',
      'review_text',
    ].join(',');
    const lines = reviews.map((r) =>
      [
        r.id,
        r.productName,
        r.category,
        r.reviewDate ?? '',
        r.rating ?? '',
        r.languageName,
        r.overallSentiment,
        r.overallScore,
        r.primaryEmotion,
        r.emotionConfidence,
        r.hasRatingMismatch,
        r.modelVersion,
        r.aspects.map((a) => `${a.aspect}:${a.sentiment}(${a.score})`).join(' | '),
        r.originalText,
      ]
        .map(toCsvCell)
        .join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="insightlens_reviews.csv"');
    res.send([header, ...lines].join('\n'));
  });

  app.get('/api/export/aspects', async (req: Request, res: Response) => {
    const reviews = await db.getFilteredReviews(parseFilters(req));
    const aspects = computeAspectAggregates(reviews);
    const header = [
      'aspect',
      'domain',
      'mentions',
      'positive',
      'neutral',
      'negative',
      'positive_pct',
      'neutral_pct',
      'negative_pct',
      'net_score',
      'avg_confidence',
      'dominant_emotion',
    ].join(',');
    const lines = aspects.map((a) =>
      [
        a.aspect,
        a.category,
        a.mentions,
        a.positive,
        a.neutral,
        a.negative,
        a.positivePct,
        a.neutralPct,
        a.negativePct,
        a.netScore,
        a.avgConfidence,
        a.dominantEmotion,
      ]
        .map(toCsvCell)
        .join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="insightlens_aspects.csv"');
    res.send([header, ...lines].join('\n'));
  });

  app.get('/api/export/report', async (req: Request, res: Response) => {
    const filters = parseFilters(req);
    const activeDatasetId = filters.datasetId || (await db.getActiveDatasetId());
    const [reviews, dataset, settings] = await Promise.all([
      db.getFilteredReviews(filters),
      activeDatasetId ? db.getDataset(activeDatasetId) : Promise.resolve(null),
      db.getAppSettings(),
    ]);
    const report = {
      generatedAt: new Date().toISOString(),
      modelVersion: MODEL_VERSION,
      dataset,
      sentiment: computeSentimentSummary(reviews),
      aspects: computeAspectAggregates(reviews),
      emotions: computeEmotionSummary(reviews),
      trends: computeTrends(reviews, 'monthly'),
      recommendations: computeRecommendations(reviews, settings.minMentionsForRecommendation),
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="insightlens_executive_report.json"');
    res.send(JSON.stringify(report, null, 2));
  });

  // One-click per-product XLSX or printable PDF-ready HTML report
  app.get('/api/export/product-report', async (req: Request, res: Response) => {
    try {
      const filters = parseFilters(req);
      const format = req.query.format === 'html' ? 'html' : 'xlsx';
      const settings = await db.getAppSettings();
      const reviews = await db.getFilteredReviews(filters);
      if (reviews.length === 0) {
        res.status(404).json({ error: 'No reviews found for the selected product/filter.' });
        return;
      }
      const productLabel =
        filters.productId && filters.productId !== 'all' ? reviews[0].productName : 'All Products';
      const sentiment = computeSentimentSummary(reviews);
      const aspects = computeAspectAggregates(reviews);
      const emotions = computeEmotionSummary(reviews);
      const trends = computeTrends(reviews, 'monthly');
      const recommendations = computeRecommendations(reviews, settings.minMentionsForRecommendation);
      const routing = computeEngineRoutingStats(reviews);
      const generatedAt = new Date().toISOString();
      const safeSlug = productLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'product';

      if (format === 'html') {
        const aspectRows = aspects
          .slice(0, 15)
          .map(
            (a) =>
              `<tr><td>${escapeHtml(a.aspect)}</td><td>${a.mentions}</td><td>${a.positivePct}%</td><td>${a.neutralPct}%</td><td>${a.negativePct}%</td><td>${a.netScore}</td><td>${escapeHtml(a.dominantEmotion)}</td></tr>`
          )
          .join('');
        const recRows = recommendations
          .slice(0, 8)
          .map(
            (rec) =>
              `<tr><td>${escapeHtml(rec.priority)}</td><td>${escapeHtml(rec.aspect)}</td><td>${escapeHtml(rec.possibleAction)}</td><td>${rec.priorityScore}</td></tr>`
          )
          .join('');
        const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>InsightLens Report — ${escapeHtml(productLabel)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; margin: 32px; line-height: 1.45; }
  h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 15px; margin: 22px 0 8px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 18px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
  .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
  .card .lbl { font-size: 11px; color: #64748b; } .card .val { font-size: 18px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
  th { background: #f8fafc; font-weight: 600; }
  .note { font-size: 11px; color: #64748b; margin-top: 18px; }
  @media print { body { margin: 14px; } .no-print { display: none; } }
</style></head>
<body>
  <div class="no-print" style="margin-bottom:14px;"><button onclick="window.print()">Print / Save as PDF</button></div>
  <h1>InsightLens Product Analysis Report: ${escapeHtml(productLabel)}</h1>
  <div class="meta">Generated ${escapeHtml(generatedAt)} · Model ${escapeHtml(MODEL_VERSION)} · ${reviews.length} reviews analyzed</div>
  <div class="grid">
    <div class="card"><div class="lbl">Reviews</div><div class="val">${reviews.length}</div></div>
    <div class="card"><div class="lbl">Positive / Neutral / Negative</div><div class="val">${sentiment.percentages.positive}% / ${sentiment.percentages.neutral}% / ${sentiment.percentages.negative}%</div></div>
    <div class="card"><div class="lbl">Avg Star Rating</div><div class="val">${sentiment.avgRating ?? 'N/A'}</div></div>
    <div class="card"><div class="lbl">Dominant Emotion</div><div class="val">${escapeHtml(emotions.distribution[0]?.emotion ?? 'Unknown')}</div></div>
  </div>
  <h2>Engine Routing Breakdown</h2>
  <table><thead><tr><th>Engine</th><th>Reviews</th><th>Share %</th><th>Avg Confidence</th></tr></thead><tbody>
    <tr><td>Rule-Based ABSA</td><td>${routing.ruleBased.count}</td><td>${routing.ruleBased.pct}%</td><td>${routing.ruleBased.avgConfidence ?? '—'}</td></tr>
    <tr><td>Transformer (FastAPI)</td><td>${routing.transformer.count}</td><td>${routing.transformer.pct}%</td><td>${routing.transformer.avgConfidence ?? '—'}</td></tr>
    <tr><td>Gemini Fallback</td><td>${routing.gemini.count}</td><td>${routing.gemini.pct}%</td><td>${routing.gemini.avgConfidence ?? '—'}</td></tr>
  </tbody></table>
  <h2>Aspect Sentiment Breakdown</h2>
  <table><thead><tr><th>Aspect</th><th>Mentions</th><th>Pos %</th><th>Neu %</th><th>Neg %</th><th>Net</th><th>Emotion</th></tr></thead><tbody>${aspectRows || '<tr><td colspan="7">No aspects extracted.</td></tr>'}</tbody></table>
  <h2>Priority Recommendations</h2>
  <table><thead><tr><th>Priority</th><th>Aspect</th><th>Recommended Action</th><th>Score</th></tr></thead><tbody>${recRows || '<tr><td colspan="4">No recommendations meet the minimum mention threshold.</td></tr>'}</tbody></table>
  <p class="note">Correlation does not imply causation. Reviews showing rating-text divergence are flagged for investigation only. Language does not indicate customer location.</p>
</body></html>`;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Disposition', `inline; filename="insightlens_${safeSlug}_report.html"`);
        res.send(html);
        return;
      }

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet([
          { Metric: 'Product Scope', Value: productLabel },
          { Metric: 'Generated At', Value: generatedAt },
          { Metric: 'Model Version', Value: MODEL_VERSION },
          { Metric: 'Total Reviews', Value: reviews.length },
          { Metric: 'Avg Rating', Value: sentiment.avgRating ?? 'N/A' },
          { Metric: 'Positive %', Value: sentiment.percentages.positive },
          { Metric: 'Neutral %', Value: sentiment.percentages.neutral },
          { Metric: 'Negative %', Value: sentiment.percentages.negative },
          { Metric: 'Mixed %', Value: sentiment.percentages.mixed },
          { Metric: 'Dominant Emotion', Value: emotions.distribution[0]?.emotion ?? 'Unknown' },
          { Metric: 'Rating-Text Mismatch %', Value: sentiment.mismatchPct },
        ]),
        'Overview'
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet([
          { Engine: 'Rule-Based ABSA', Count: routing.ruleBased.count, SharePct: routing.ruleBased.pct, AvgConfidence: routing.ruleBased.avgConfidence ?? '' },
          { Engine: 'Transformer (FastAPI)', Count: routing.transformer.count, SharePct: routing.transformer.pct, AvgConfidence: routing.transformer.avgConfidence ?? '' },
          { Engine: 'Gemini Fallback', Count: routing.gemini.count, SharePct: routing.gemini.pct, AvgConfidence: routing.gemini.avgConfidence ?? '' },
        ]),
        'Engine Routing'
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(aspects.map((a) => ({
          aspect: a.aspect,
          mentions: a.mentions,
          positive: a.positive,
          neutral: a.neutral,
          negative: a.negative,
          positive_pct: a.positivePct,
          neutral_pct: a.neutralPct,
          negative_pct: a.negativePct,
          net_score: a.netScore,
          avg_confidence: a.avgConfidence,
          dominant_emotion: a.dominantEmotion,
        }))),
        'Aspects'
      );
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(emotions.distribution), 'Emotions');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(trends.series), 'Trends');
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(recommendations.map((rec) => ({
          priority: rec.priority,
          aspect: rec.aspect,
          score: rec.priorityScore,
          action: rec.possibleAction,
          issue_summary: rec.observation,
        }))),
        'Recommendations'
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(reviews.slice(0, 2000).map((r) => ({
          review_id: toCsvCell(r.id),
          product: toCsvCell(r.productName),
          date: r.reviewDate ?? '',
          rating: r.rating ?? '',
          language: r.languageCode,
          sentiment: r.overallSentiment,
          confidence: r.overallConfidence,
          emotion: r.primaryEmotion,
          model_version: r.modelVersion,
          text: toCsvCell(r.originalText),
        }))),
        'Reviews'
      );
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="insightlens_${safeSlug}_report.xlsx"`);
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Product report export failed.' });
    }
  });

  // -------------------------------------------------------------------------
  // Settings (persisted in app_settings table)
  // -------------------------------------------------------------------------
  app.get('/api/settings', async (_req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const fastApiOk = shouldProbeFastApi(settings.fastApiUrl) ? await checkFastApiHealth(settings.fastApiUrl) : false;
    const hasGemini = Boolean(process.env.GEMINI_API_KEY);
    settings.fastApiConnected = fastApiOk;
    settings.activeEngine = fastApiOk
      ? 'fastapi_transformer'
      : hasGemini
      ? 'gemini_hybrid'
      : 'rule_based';
    const activeEngineLabel = fastApiOk
      ? 'FastAPI Transformer + Rule-based fallback'
      : hasGemini
      ? 'Rule-based ABSA + Gemini fallback'
      : 'Rule-based ABSA (local, zero ML model load)';
    const dbStatus = await db.getStatus();
    res.json({
      settings,
      dbStatus,
      demoMode: IS_DEMO_MODE,
      activeEngineLabel,
      domains: listTaxonomyDomains(),
    });
  });

  app.put('/api/settings', async (req: Request, res: Response) => {
    const current = await db.getAppSettings();
    const body = req.body as Partial<AppSettings>;
    const updated: Partial<AppSettings> = {
      theme: body.theme === 'light' || body.theme === 'dark' ? body.theme : current.theme,
      defaultDomain: body.defaultDomain || current.defaultDomain,
      minMentionsForRecommendation:
        typeof body.minMentionsForRecommendation === 'number' && body.minMentionsForRecommendation >= 1
          ? Math.round(body.minMentionsForRecommendation)
          : current.minMentionsForRecommendation,
      confidenceThreshold:
        typeof body.confidenceThreshold === 'number' &&
        body.confidenceThreshold >= 0 &&
        body.confidenceThreshold <= 1
          ? Number(body.confidenceThreshold.toFixed(2))
          : current.confidenceThreshold,
      fastApiUrl:
        typeof body.fastApiUrl === 'string' && /^https?:\/\//i.test(body.fastApiUrl.trim())
          ? body.fastApiUrl.trim()
          : current.fastApiUrl,
    };

    await db.setSetting('app_settings', updated);
    const settings = await db.getAppSettings();
    const fastApiOk = await checkFastApiHealth(settings.fastApiUrl);
    settings.fastApiConnected = fastApiOk;
    settings.activeEngine = fastApiOk ? 'fastapi_transformer' : 'express_hybrid_clause_absa';
    res.json({ settings });
  });

  // -------------------------------------------------------------------------
  // Frontend Serving (Vite Dev Middleware or Static Production Build)
  // -------------------------------------------------------------------------
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InsightLens API & App listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start InsightLens server:', err);
  process.exit(1);
});
