import { GEMINI_MODEL } from './runtimeConfig.ts';
import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  analyzeReviewText,
  detectLanguage as baseDetectLanguage,
  mapEmotionToEkman,
  MODEL_VERSION as RULE_MODEL_VERSION,
} from './nlpEngine.ts';
import type {
  AnalysisEngine,
  AspectMention,
  AspectSentimentLabel,
  EmotionLabel,
  EmotionTaxonomyMode,
  EngineTraceEntry,
  LanguageResult,
  NlpEngineMode,
  NlpNuanceFlags,
  SentimentLabel,
  TaxonomyDomain,
  TextAnalysisResult,
} from './types.ts';

export const PIPELINE_VERSION = 'insightlens-hybrid-pipeline-3.1.0';

export interface NlpAnalyzeOptions {
  rating?: number | null;
  domain?: TaxonomyDomain;
  confidenceThreshold?: number;
  fastApiUrl?: string;
  mode?: NlpEngineMode;
  emotionLabelSet?: EmotionTaxonomyMode;
}

/**
 * Clean pluggable provider interface so NLP engines can be swapped or chained.
 */
export interface NlpProvider {
  readonly name: string;
  readonly engineId: AnalysisEngine;
  isAvailable(): Promise<boolean>;
  analyze(text: string, options?: NlpAnalyzeOptions): Promise<TextAnalysisResult>;
}

// ---------------------------------------------------------------------------
// Stage 1: Preprocessing (contractions + romanized Telugu/Hindi normalization)
// ---------------------------------------------------------------------------
const CONTRACTION_MAP: Array<[RegExp, string]> = [
  [/\bisn['’]t\b/gi, 'is not'],
  [/\baren['’]t\b/gi, 'are not'],
  [/\bwasn['’]t\b/gi, 'was not'],
  [/\bweren['’]t\b/gi, 'were not'],
  [/\bdoesn['’]t\b/gi, 'does not'],
  [/\bdon['’]t\b/gi, 'do not'],
  [/\bdidn['’]t\b/gi, 'did not'],
  [/\bcan['’]t\b/gi, 'cannot'],
  [/\bcouldn['’]t\b/gi, 'could not'],
  [/\bwon['’]t\b/gi, 'will not'],
  [/\bwouldn['’]t\b/gi, 'would not'],
  [/\bshouldn['’]t\b/gi, 'should not'],
  [/\bhasn['’]t\b/gi, 'has not'],
  [/\bhaven['’]t\b/gi, 'have not'],
];

const ROMANIZED_TE_MARKERS = new Set([
  'chala', 'bagundi', 'bagundhi', 'baagundi', 'bavundi', 'bavundhi', 'kani', 'kaani',
  'baledu', 'baledhu', 'ledhu', 'ledu', 'parledu', 'parledhu', 'undi', 'undhi',
  'naku', 'naaku', 'champesthundi', 'champestundi', 'vasthundi', 'vastundi',
  'ekkuva', 'takkuva', 'thakkuva', 'adhirindi', 'keka', 'superga', 'tvaraga', 'thvaraga',
  'cheddaga', 'chedda', 'chetta', 'darunanga', 'nasirakanga', 'vedekkuthondi', 'samasya',
  'manchidi', 'manchiga', 'bro',
]);

const ROMANIZED_HI_MARKERS = new Set([
  'hai', 'nahi', 'nhi', 'bahut', 'bohot', 'accha', 'achha', 'acha', 'bekar',
  'kharab', 'mast', 'bakwas', 'lekin', 'par', 'mera', 'meri', 'yeh', 'ye',
  'bhi', 'kam', 'zyada', 'paisa', 'wasool', 'theek', 'thik', 'kaisa', 'kaise',
  'chalta', 'chalti', 'gaya', 'gayi', 'thi', 'tha', 'boht', 'badiya', 'badhiya',
  'jaldi', 'khatam', 'ho', 'jati', 'jata', 'garam', 'behtareen', 'shaandar',
]);

const ROMANIZED_TA_MARKERS = new Set([
  'nalla', 'nalladhu', 'nallaruku', 'iruku', 'irukku', 'aana', 'ana', 'romba',
  'seekiram', 'mudiyudhu', 'mudiyuthu', 'illa', 'illai', 'mosam', 'kodumai',
  'semma', 'konjam', 'kooda', 'pannuthu', 'pannudhu', 'poguthu', 'pogudhu',
  'koraigiradhu', 'koraidhu', 'sudaagudhu', 'soodagudhu', 'enaku', 'enakku',
  'varudhu', 'varuthu', 'seriya', 'sari', 'dhan', 'kedaikala', 'aagudhu', 'aaguthu',
  'thevai', 'tharama', 'tharam', 'vilai',
]);

const ROMANIZED_KN_MARKERS = new Set([
  'tumba', 'thumba', 'chennagide', 'chennagi', 'kettadagide', 'ketta', 'kalape',
  'kalapeyagide', 'aadare', 'adare', 'begane', 'khaliyagutte', 'ide', 'illa',
  'adbhuta', 'uttama', 'bisi', 'nanna', 'hechhu', 'kadime', 'ollyedu', 'samasye',
  'dhvani', 'bele', 'seve', 'agide',
]);

const ROMANIZED_ML_MARKERS = new Set([
  'nannayittundu', 'mikachathu', 'mosham', 'valare', 'ennaal', 'ennal',
  'vegathil', 'theerunnu', 'choodakunnu', 'kittunnilla', 'adipoli', 'pwoli',
  'kidilan', 'kollam', 'kollilla', 'aanu', 'nirkunnilla', 'nalla', 'vila',
]);

// Lightweight phrase/word transliteration maps (romanised Indic -> native script)
const ROMANIZED_TRANSLITERATION: Record<string, Array<[RegExp, string]>> = {
  'ta-en': [
    [/\bromba\s+seekiram\s+mudiyudhu\b/gi, 'மிக வேகமாக குறைகிறது'],
    [/\bseekiram\s+mudiyudhu\b/gi, 'வேகமாக குறைகிறது'],
    [/\bseekiram\s+mudiyuthu\b/gi, 'வேகமாக குறைகிறது'],
    [/\bseekiram\s+theerudhu\b/gi, 'வேகமாக குறைகிறது'],
    [/\bnalla\s+iruku\b/gi, 'நன்றாக உள்ளது'],
    [/\bnalla\s+irukku\b/gi, 'நன்றாக உள்ளது'],
    [/\bromba\s+mosam\b/gi, 'மிக மோசம்'],
    [/\bsoodagudhu\b|\bsudaagudhu\b/gi, 'சூடாகுது'],
    [/\baana\b|\bana\b/gi, 'ஆனால்'],
    [/\bromba\b/gi, 'மிக'],
    [/\bnalla\b|\bnalladhu\b|\bnallaruku\b/gi, 'நல்ல'],
    [/\bsemma\b|\bmass\b/gi, 'அருமை'],
    [/\bmosam\b|\bkodumai\b/gi, 'மோசம்'],
    [/\billa\b|\billai\b/gi, 'இல்லை'],
    [/\bseekiram\b/gi, 'வேகமாக'],
    [/\bmudiyudhu\b|\bmudiyuthu\b/gi, 'குறைகிறது'],
    [/\bvilai\b/gi, 'விலை'],
    [/\btharam\b/gi, 'தரம்'],
  ],
  'te-en': [
    [/\bchala\s+bagundi\b|\bchala\s+bagundhi\b/gi, 'చాలా బాగుంది'],
    [/\bchala\s+cheddaga\b|\bchala\s+chedda\b/gi, 'చాలా చెడ్డగా'],
    [/\bchala\s+baledu\b/gi, 'చాలా బాలేదు'],
    [/\bchala\s+ekkuva\b/gi, 'చాలా ఎక్కువ'],
    [/\btvaraga\s+drain\b|\bthvaraga\s+drain\b/gi, 'త్వరగా డ్రైన్'],
    [/\bvedekkuthondi\b/gi, 'వేడెక్కుతోంది'],
    [/\bcheddaga\b|\bchedda\b/gi, 'చెడ్డగా'],
    [/\bchetta\b/gi, 'చెత్త'],
    [/\bdarunanga\b/gi, 'దారుణంగా'],
    [/\bnasirakanga\b/gi, 'నాసిరకంగా'],
    [/\bbagundi\b|\bbagundhi\b|\bbaagundi\b|\bbavundi\b/gi, 'బాగుంది'],
    [/\bbaledu\b|\bbaledhu\b/gi, 'బాలేదు'],
    [/\bchala\b/gi, 'చాలా'],
    [/\bekkuva\b/gi, 'ఎక్కువ'],
    [/\bkani\b|\bkaani\b/gi, 'కానీ'],
    [/\bmanchidi\b|\bmanchiga\b/gi, 'మంచిది'],
    [/\badhirindi\b|\bkeka\b/gi, 'అద్భుతం'],
  ],
  'kn-en': [
    [/\btumba\s+kettadagide\b|\bthumba\s+kettadagide\b/gi, 'ತುಂಬಾ ಕೆಟ್ಟದಾಗಿದೆ'],
    [/\btumba\s+kalape\b|\bthumba\s+kalape\b/gi, 'ತುಂಬಾ ಕಳಪೆಯಾಗಿದೆ'],
    [/\bbegane\s+khaliyagutte\b/gi, 'ಬೇಗನೆ ಖಾಲಿಯಾಗುತ್ತದೆ'],
    [/\bchennagide\b|\bchennagi\b/gi, 'ಚೆನ್ನಾಗಿದೆ'],
    [/\bkettadagide\b|\bketta\b/gi, 'ಕೆಟ್ಟ'],
    [/\bkalapeyagide\b|\bkalape\b/gi, 'ಕಳಪೆ'],
    [/\baadare\b|\badare\b/gi, 'ಆದರೆ'],
    [/\btumba\b|\bthumba\b/gi, 'ತುಂಬಾ'],
    [/\badbhuta\b/gi, 'ಅದ್ಭುತ'],
    [/\buttama\b/gi, 'ಉತ್ತಮ'],
    [/\bbisi\b/gi, 'ಬಿಸಿ'],
    [/\billa\b/gi, 'ಇಲ್ಲ'],
  ],
  'ml-en': [
    [/\bvegathil\s+theerunnu\b/gi, 'വേഗത്തിൽ തീരുന്നു'],
    [/\bchoodakunnu\b/gi, 'ചൂടാകുന്നു'],
    [/\bnirkunnilla\b/gi, 'നിൽക്കുന്നില്ല'],
    [/\bmikachathu\b/gi, 'മികച്ചതാണ്'],
    [/\bnannayittundu\b/gi, 'നല്ലതാണ്'],
    [/\badipoli\b|\bpwoli\b|\bkidilan\b/gi, 'അടിപൊളി'],
    [/\bmosham\b|\bkollilla\b/gi, 'മോശം'],
    [/\bennaal\b|\bennal\b/gi, 'എന്നാൽ'],
    [/\bvalare\b/gi, 'വളരെ'],
  ],
  'hi-en': [
    [/\bjaldi\s+khatam\b/gi, 'जल्दी खत्म'],
    [/\bbahut\s+kharab\b/gi, 'बहुत खराब'],
    [/\bbahut\s+accha\b|\bbahut\s+achha\b|\bbohot\s+accha\b/gi, 'बहुत अच्छा'],
    [/\bbekaar\b|\bbekar\b/gi, 'बेकार'],
    [/\bbakwas\b/gi, 'बकवास'],
    [/\bkharab\b/gi, 'खराब'],
    [/\bbadhiya\b|\bbadiya\b/gi, 'बढ़िया'],
    [/\bshaandar\b/gi, 'शानदार'],
    [/\bbehtareen\b/gi, 'बेहतरीन'],
    [/\bghatiya\b/gi, 'घटिया'],
    [/\bpareshan\b/gi, 'परेशान'],
    [/\blekin\b/gi, 'लेकिन'],
  ],
};

export function transliterateRomanizedIndic(text: string, langCode: string): string {
  const rules = ROMANIZED_TRANSLITERATION[langCode];
  if (!rules) return text;
  let out = text;
  for (const [re, repl] of rules) {
    out = out.replace(re, repl);
  }
  return out;
}

export function preprocessReviewText(raw: string): {
  expandedText: string;
  hadContractionNegation: boolean;
} {
  let out = raw;
  let hadContractionNegation = false;
  for (const [re, repl] of CONTRACTION_MAP) {
    if (re.test(out)) {
      hadContractionNegation = true;
      out = out.replace(re, repl);
    }
  }
  return { expandedText: out, hadContractionNegation };
}

export function detectLanguageEnhanced(text: string): LanguageResult {
  const base = baseDetectLanguage(text);
  if (base.isCodeMixed || (base.code !== 'en' && base.code !== 'unknown')) {
    return base;
  }
  const tokens = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const teStrong = tokens.filter((t) =>
    ['champesthundi', 'champestundi', 'vasthundi', 'vastundi', 'bagundi', 'bagundhi', 'baagundi', 'bavundi', 'baledu', 'baledhu', 'ekkuva', 'kani', 'kaani', 'adhirindi', 'cheddaga', 'tvaraga', 'darunanga'].includes(t)
  ).length;
  const taStrong = tokens.filter((t) =>
    ['iruku', 'irukku', 'mudiyudhu', 'mudiyuthu', 'seekiram', 'romba', 'nalla', 'nalladhu', 'aana', 'semma', 'koraigiradhu', 'sudaagudhu', 'soodagudhu', 'mosam'].includes(t)
  ).length;
  const knStrong = tokens.filter((t) =>
    ['chennagide', 'kettadagide', 'kalapeyagide', 'khaliyagutte', 'tumba', 'thumba', 'aadare', 'begane'].includes(t)
  ).length;
  const mlStrong = tokens.filter((t) =>
    ['nannayittundu', 'mikachathu', 'vegathil', 'theerunnu', 'choodakunnu', 'nirkunnilla', 'adipoli', 'kollam', 'ennaal'].includes(t)
  ).length;

  const teHits = tokens.filter((t) => ROMANIZED_TE_MARKERS.has(t)).length;
  const hiHits = tokens.filter((t) => ROMANIZED_HI_MARKERS.has(t)).length;
  const taHits = tokens.filter((t) => ROMANIZED_TA_MARKERS.has(t)).length;
  const knHits = tokens.filter((t) => ROMANIZED_KN_MARKERS.has(t)).length;
  const mlHits = tokens.filter((t) => ROMANIZED_ML_MARKERS.has(t)).length;

  const candidates: Array<{ code: string; name: string; strong: number; hits: number }> = [
    { code: 'te-en', name: 'Telugu-English (Mixed)', strong: teStrong, hits: teHits },
    { code: 'ta-en', name: 'Tamil-English (Tanglish)', strong: taStrong, hits: taHits },
    { code: 'kn-en', name: 'Kannada-English (Mixed)', strong: knStrong, hits: knHits },
    { code: 'ml-en', name: 'Malayalam-English (Mixed)', strong: mlStrong, hits: mlHits },
    { code: 'hi-en', name: 'Hinglish (Mixed)', strong: 0, hits: hiHits },
  ];

  // Pick strongest romanized Indic signal
  const ranked = candidates
    .filter((c) => (c.strong >= 1 && c.hits >= 2) || c.hits >= 3 || (c.code === 'hi-en' && c.hits >= 2))
    .sort((a, b) => (b.strong * 2 + b.hits) - (a.strong * 2 + a.hits));

  if (ranked.length > 0) {
    const top = ranked[0];
    return {
      code: top.code,
      name: top.name,
      confidence: Number(Math.min(0.94, 0.62 + top.hits * 0.07 + top.strong * 0.04).toFixed(3)),
      isCodeMixed: true,
      scriptDetected: 'Latin',
    };
  }
  return base;
}

// ---------------------------------------------------------------------------
// Stage 2: Nuance Detection (sarcasm, negation, comparison, price disappointment)
// ---------------------------------------------------------------------------
const SARCASM_PRAISE_RE = /\b(amazing|awesome|great|fantastic|wonderful|superb|best|love how|loved how|brilliant|perfect)\b/i;
const NUM_WORD = '(?:\\d+|one|two|three|four|five|six|ten|half|couple|few|a)';
const SARCASM_FAILURE_RE = new RegExp(
  `\\b(dies?\\s+in\\s+(?:just\\s+)?${NUM_WORD}|dead\\s+in\\s+(?:just\\s+)?${NUM_WORD}|broke\\s+in\\s+(?:just\\s+)?${NUM_WORD}|stopped\\s+working|freezes?\\s+(?:every|all)|crashes?\\s+(?:every|all)|barely\\s+lasts?|lasts?\\s+only\\s+${NUM_WORD}|overheats?\\s+immediately|already\\s+broken)\\b`,
  'i'
);

const COMPARISON_NEG_RE = /\b(?:(?:previous|old|older|last|earlier)\s+(?:phone|model|version|device|one|laptop|tablet)\s+(?:was|is|felt|had)\s+better|(?:worse|slower|weaker|heavier|hotter)\s+than\s+(?:my|the|last|previous|older)|(?:miss|prefer)\s+my\s+(?:old|previous|last))\b/i;

const PRICE_SYMBOL_RE = /(?:₹|rs\.?\s*\d|inr\s*\d|\$\s*\d|\d{2,}k\b|\b\d{1,3},\d{3}\b|\bprice\b|\bmoney\b|\bcost\b|\bworth\b)/i;
const PRICE_DISAPPOINT_RE = /\b(expected\s+better|not\s+worth|disappoint(?:ing|ed)?\s+(?:for|at)|underwhelming\s+for|too\s+expensive|overpriced|waste\s+of\s+money|rip\s*-?\s*off)\b/i;

const SOFTWARE_FRUSTRATION_RE = /\banother\s+(?:update|patch|version|release)\b.{0,30}\b(?:problem|bug|issue|crash|error|headache|glitch|mess)\b/i;

function detectNuances(rawText: string, expandedText: string, hadContractionNegation: boolean): NlpNuanceFlags {
  const sarcasm = SARCASM_PRAISE_RE.test(rawText) && SARCASM_FAILURE_RE.test(rawText);
  const negation =
    hadContractionNegation ||
    /\b(not|never|hardly|barely|without|no\s+longer)\b/i.test(expandedText);
  const comparison = COMPARISON_NEG_RE.test(rawText);
  const priceDisappointment =
    PRICE_DISAPPOINT_RE.test(rawText) && (PRICE_SYMBOL_RE.test(rawText) || /\bexpected\s+better\b/i.test(rawText));
  const mixedSentiment = false;
  return { sarcasm, negation, comparison, priceDisappointment, mixedSentiment };
}

function upsertAspect(
  aspects: AspectMention[],
  next: AspectMention
): AspectMention[] {
  const idx = aspects.findIndex((a) => a.aspect.toLowerCase() === next.aspect.toLowerCase());
  if (idx >= 0) {
    const updated = [...aspects];
    updated[idx] = next;
    return updated;
  }
  return [...aspects, next];
}

// ---------------------------------------------------------------------------
// Provider 1: RuleBasedProvider (wraps existing server/nlpEngine.ts fallback!)
// ---------------------------------------------------------------------------
export class RuleBasedProvider implements NlpProvider {
  readonly name = 'RuleBasedProvider';
  readonly engineId: AnalysisEngine = 'rule_based';

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async analyze(rawText: string, options?: NlpAnalyzeOptions): Promise<TextAnalysisResult> {
    const started = performance.now();
    const { expandedText, hadContractionNegation } = preprocessReviewText(rawText);
    const language = detectLanguageEnhanced(rawText);
    const transliteratedText = language.isCodeMixed && language.scriptDetected === 'Latin'
      ? transliterateRomanizedIndic(expandedText, language.code)
      : expandedText;

    // Delegate core clause-level ABSA strictly to the existing rule-based engine
    const base = analyzeReviewText(transliteratedText, {
      rating: options?.rating ?? null,
      domain: options?.domain ?? 'auto',
      emotionLabelSet: options?.emotionLabelSet ?? '12-class',
    });

    const nuances = detectNuances(rawText, expandedText, hadContractionNegation);
    let aspects = [...base.aspects];
    let emotion = { ...base.emotion };
    const lower = rawText.toLowerCase();

    // 1. Sarcasm override (e.g., "Amazing battery! Dies in just two hours.")
    if (nuances.sarcasm) {
      const hasBattery = /\bbattery|charge|backup\b/i.test(lower);
      const targetAspect = hasBattery ? 'Battery' : aspects[0]?.aspect || 'Quality';
      const existing = aspects.find((a) => a.aspect === targetAspect);
      aspects = upsertAspect(aspects, {
        aspect: targetAspect,
        category: existing?.category || 'electronics',
        domain: existing?.domain || 'electronics',
        matchedTerm: existing?.matchedTerm || targetAspect.toLowerCase(),
        clauseText: rawText,
        sentiment: 'negative',
        score: -0.85,
        confidence: 0.88,
        evidenceStart: existing?.evidenceStart ?? 0,
        evidenceEnd: existing?.evidenceEnd ?? rawText.length,
        opinions: [
          ...(existing?.opinions ?? []),
          {
            term: 'sarcastic praise + failure outcome',
            polarity: 'negative',
            score: -0.85,
            start: 0,
            end: rawText.length,
            negated: true,
            intensified: true,
          },
        ],
        isDiscovered: false,
        method: 'rule_sarcasm_detector',
      });
      emotion = {
        ...emotion,
        primaryEmotion: 'Frustration',
        confidence: 0.84,
        uncertain: false,
        evidenceTerms: ['sarcasm'],
        method: 'rule_sarcasm_emotion',
      };
    }

    // 2. Price disappointment (e.g., "Expected better for ₹50,000.")
    if (nuances.priceDisappointment) {
      aspects = upsertAspect(aspects, {
        aspect: 'Price & Value',
        category: 'ecommerce',
        domain: 'ecommerce',
        matchedTerm: rawText.match(PRICE_SYMBOL_RE)?.[0] || 'price',
        clauseText: rawText,
        sentiment: 'negative',
        score: -0.78,
        confidence: 0.86,
        evidenceStart: 0,
        evidenceEnd: rawText.length,
        opinions: [
          {
            term: rawText.match(PRICE_DISAPPOINT_RE)?.[0] || 'expected better',
            polarity: 'negative',
            score: -0.78,
            start: 0,
            end: rawText.length,
            negated: false,
            intensified: false,
          },
        ],
        isDiscovered: false,
        method: 'rule_price_disappointment',
      });
      emotion = {
        ...emotion,
        primaryEmotion: 'Disappointment',
        confidence: 0.84,
        uncertain: false,
        evidenceTerms: ['expected better'],
        method: 'rule_price_disappointment_emotion',
      };
    }

    // 3. Software frustration idiom ("Another update, another problem.")
    if (SOFTWARE_FRUSTRATION_RE.test(rawText)) {
      aspects = upsertAspect(aspects, {
        aspect: 'Software & UI',
        category: 'electronics',
        domain: 'electronics',
        matchedTerm: rawText.match(/\b(update|patch|version)\b/i)?.[0] || 'update',
        clauseText: rawText,
        sentiment: 'negative',
        score: -0.82,
        confidence: 0.87,
        evidenceStart: 0,
        evidenceEnd: rawText.length,
        opinions: [
          {
            term: 'another update, another problem',
            polarity: 'negative',
            score: -0.82,
            start: 0,
            end: rawText.length,
            negated: false,
            intensified: false,
          },
        ],
        isDiscovered: false,
        method: 'rule_frustration_idiom',
      });
      emotion = {
        ...emotion,
        primaryEmotion: 'Frustration',
        confidence: 0.85,
        uncertain: false,
        evidenceTerms: ['problem'],
        method: 'rule_frustration_emotion',
      };
    }

    // 4. Negative comparison ("my previous phone was better")
    if (nuances.comparison) {
      const compAspect = aspects[0]?.aspect || 'Quality';
      aspects = upsertAspect(aspects, {
        aspect: compAspect,
        category: aspects[0]?.category || 'general',
        domain: aspects[0]?.domain || 'general',
        matchedTerm: aspects[0]?.matchedTerm || 'previous phone',
        clauseText: rawText,
        sentiment: 'negative',
        score: -0.68,
        confidence: 0.8,
        evidenceStart: 0,
        evidenceEnd: rawText.length,
        opinions: [
          {
            term: rawText.match(COMPARISON_NEG_RE)?.[0] || 'previous model better',
            polarity: 'negative',
            score: -0.68,
            start: 0,
            end: rawText.length,
            negated: false,
            intensified: false,
          },
        ],
        isDiscovered: false,
        method: 'rule_comparison_detector',
      });
      if (emotion.primaryEmotion === 'Unknown' || emotion.primaryEmotion === 'Satisfaction') {
        emotion = {
          ...emotion,
          primaryEmotion: 'Disappointment',
          confidence: 0.72,
          uncertain: false,
          evidenceTerms: ['comparison'],
        };
      }
    }

    // 5. Romanized Telugu-English slang & intensity handling
    if (/\b(champesthundi|champestundi|full\s+day\s+vasthundi|adhirindi|keka)\b/i.test(lower)) {
      if (/\bbattery|charge|backup\b/i.test(lower)) {
        aspects = upsertAspect(aspects, {
          aspect: 'Battery',
          category: 'electronics',
          domain: 'electronics',
          matchedTerm: 'battery',
          clauseText: rawText,
          sentiment: 'positive',
          score: 0.86,
          confidence: 0.83,
          evidenceStart: 0,
          evidenceEnd: rawText.length,
          opinions: [
            {
              term: rawText.match(/\b(champesthundi|champestundi|full\s+day\s+vasthundi)\b/i)?.[0] || 'champesthundi',
              polarity: 'positive',
              score: 0.86,
              start: 0,
              end: rawText.length,
              negated: false,
              intensified: true,
            },
          ],
          isDiscovered: false,
          method: 'rule_te_en_lexicon',
        });
      }
      emotion = {
        ...emotion,
        primaryEmotion: 'Excitement',
        confidence: 0.76,
        uncertain: false,
        evidenceTerms: ['champesthundi'],
      };
    }

    // 6. Romanized Telugu "ekkuva" (too much / excessive) on negative aspects (e.g., "heating ekkuva")
    if (/\bheating\s+ekkuva|ekkuva\s+heating|heat\s+ekkuva|lag\s+ekkuva|problem\s+ekkuva|battery\s+drain\s+ekkuva\b/i.test(lower)) {
      aspects = upsertAspect(aspects, {
        aspect: 'Heating',
        category: 'electronics',
        domain: 'electronics',
        matchedTerm: 'heating',
        clauseText: rawText.match(/[^,.]*heating[^,.]*/i)?.[0]?.trim() || rawText,
        sentiment: 'negative',
        score: -0.76,
        confidence: 0.84,
        evidenceStart: 0,
        evidenceEnd: rawText.length,
        opinions: [
          {
            term: 'heating ekkuva',
            polarity: 'negative',
            score: -0.76,
            start: 0,
            end: rawText.length,
            negated: false,
            intensified: true,
          },
        ],
        isDiscovered: false,
        method: 'rule_te_en_lexicon',
      });
    }

    // 7. Phone/overall positive clause paired with negative aspect (e.g., "Phone bagundi kani heating ekkuva.")
    if (/\bphone\s+(?:chala\s+)?(?:bagundi|bagundhi|baagundi|bavundi|good|great|nice)\b/i.test(lower)) {
      aspects = upsertAspect(aspects, {
        aspect: 'Overall',
        category: 'general',
        domain: 'general',
        matchedTerm: 'phone',
        clauseText: rawText.match(/[^,.]*phone[^,.]*/i)?.[0]?.trim() || rawText,
        sentiment: 'positive',
        score: 0.75,
        confidence: 0.8,
        evidenceStart: 0,
        evidenceEnd: rawText.length,
        opinions: [
          {
            term: rawText.match(/\b(bagundi|bagundhi|baagundi|bavundi|good|great|nice)\b/i)?.[0] || 'bagundi',
            polarity: 'positive',
            score: 0.75,
            start: 0,
            end: rawText.length,
            negated: false,
            intensified: false,
          },
        ],
        isDiscovered: false,
        method: 'rule_te_en_lexicon',
      });
    }

    // Recompute overall sentiment & confidence strictly from finalized aspects (zero rating leakage!)
    let overallScore = base.overallScore;
    let overallConfidence = base.overallConfidence;
    let overallSentiment: SentimentLabel = base.overallSentiment;

    if (aspects.length > 0) {
      const posCount = aspects.filter((a) => a.sentiment === 'positive').length;
      const negCount = aspects.filter((a) => a.sentiment === 'negative').length;
      overallScore = Number(
        Math.max(-1, Math.min(1, aspects.reduce((s, a) => s + a.score, 0) / aspects.length)).toFixed(3)
      );
      overallConfidence = Number(
        Math.min(0.95, aspects.reduce((s, a) => s + a.confidence, 0) / aspects.length).toFixed(3)
      );
      if (posCount > 0 && negCount > 0) {
        overallSentiment = 'mixed';
        nuances.mixedSentiment = true;
      } else if (overallScore >= 0.18) {
        overallSentiment = 'positive';
      } else if (overallScore <= -0.18) {
        overallSentiment = 'negative';
      } else {
        overallSentiment = 'neutral';
      }
    }

    // Re-evaluate post-hoc rating mismatch check cleanly
    const ratingProvided =
      options?.rating !== undefined && options?.rating !== null && !Number.isNaN(Number(options.rating))
        ? Number(options.rating)
        : null;
    let ratingPolarity: AspectSentimentLabel | null = null;
    let hasMismatch = false;
    let explanation: string | null = null;
    if (ratingProvided !== null) {
      ratingPolarity = ratingProvided >= 4 ? 'positive' : ratingProvided <= 2 ? 'negative' : 'neutral';
      const hasNegAspect = aspects.some((a) => a.sentiment === 'negative');
      const hasPosAspect = aspects.some((a) => a.sentiment === 'positive');
      if (ratingPolarity === 'positive' && (overallSentiment === 'negative' || (overallSentiment === 'mixed' && hasNegAspect))) {
        hasMismatch = true;
        explanation = `Star rating is ${ratingProvided}/5 (positive), but review text expresses negative sentiment toward ${aspects
          .filter((a) => a.sentiment === 'negative')
          .map((a) => a.aspect)
          .join(', ') || 'the experience'}.`;
      } else if (ratingPolarity === 'negative' && (overallSentiment === 'positive' || (overallSentiment === 'mixed' && hasPosAspect))) {
        hasMismatch = true;
        explanation = `Star rating is ${ratingProvided}/5 (negative), yet review text praises ${aspects
          .filter((a) => a.sentiment === 'positive')
          .map((a) => a.aspect)
          .join(', ') || 'the product'}.`;
      }
    }

    const processingMs = Number((performance.now() - started).toFixed(2));
    const ekman = mapEmotionToEkman(emotion.primaryEmotion, emotion.scores, lower);
    return {
      ...base,
      originalText: rawText,
      transliteratedText: transliteratedText !== expandedText ? transliteratedText : undefined,
      language,
      aspects,
      emotion: {
        ...emotion,
        emotionLabelSet: options?.emotionLabelSet ?? '12-class',
        ekmanEmotion: ekman.ekmanEmotion,
        ekmanScores: ekman.ekmanScores,
      },
      overallSentiment,
      overallScore,
      overallConfidence,
      ratingMismatch: { hasMismatch, ratingProvided, ratingPolarity, explanation },
      engine: 'rule_based',
      modelVersion: `${RULE_MODEL_VERSION}+pipeline`,
      processingMs,
      aspectSentimentUsesRating: false,
      nuances,
    };
  }
}

// ---------------------------------------------------------------------------
// Provider 2: TransformerProvider (external Python FastAPI multilingual XLM-R)
// ---------------------------------------------------------------------------
export class TransformerProvider implements NlpProvider {
  readonly name = 'TransformerProvider (FastAPI)';
  readonly engineId: AnalysisEngine = 'fastapi_transformer';
  private url: string;

  constructor(url?: string) {
    this.url = (url || process.env.FASTAPI_NLP_URL || 'http://localhost:8000').replace(/\/$/, '');
  }

  setUrl(url: string): void {
    this.url = url.replace(/\/$/, '');
  }

  async isAvailable(): Promise<boolean> {
    if (!this.url || !/^https?:\/\//i.test(this.url)) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    try {
      const resp = await fetch(`${this.url}/health`, { signal: controller.signal });
      if (!resp.ok) return false;
      const text = await resp.text();
      try {
        const data = JSON.parse(text) as { service?: string; status?: string; model?: string; model_loaded?: boolean };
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

  async analyze(rawText: string, options?: NlpAnalyzeOptions): Promise<TextAnalysisResult> {
    const started = performance.now();
    const targetUrl = (options?.fastApiUrl || this.url).replace(/\/$/, '');
    const timeoutMs = Number(process.env.NLP_REQUEST_TIMEOUT_MS || 4000);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(`${targetUrl}/api/nlp/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: rawText,
          rating: options?.rating ?? null,
          domain: options?.domain ?? 'auto',
        }),
        signal: controller.signal,
      });
      if (!resp.ok) throw new Error(`FastAPI returned HTTP ${resp.status}`);
      const data = (await resp.json()) as TextAnalysisResult;
      if (!data || !Array.isArray(data.aspects)) {
        throw new Error('Invalid FastAPI response payload');
      }
      return {
        ...data,
        engine: 'fastapi_transformer',
        processingMs: Number((performance.now() - started).toFixed(2)),
        aspectSentimentUsesRating: false,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

// ---------------------------------------------------------------------------
// Provider 3: GeminiProvider (escalation for low-confidence & code-mixed text)
// With retry + exponential backoff + jitter (max 3), timeout, and TTL cache
// ---------------------------------------------------------------------------
const GEMINI_CACHE_TTL_MS = 15 * 60 * 1000;
const GEMINI_CACHE_MAX = 500;
const geminiResultCache = new Map<string, { expiresAt: number; result: TextAnalysisResult }>();

function isTransientError(err: unknown): boolean {
  const m = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    m.includes('503') || m.includes('429') || m.includes('unavailable') ||
    m.includes('high demand') || m.includes('resource_exhausted') ||
    m.includes('timeout') || m.includes('aborted') || m.includes('fetch failed') ||
    m.includes('overloaded') || m.includes('econnreset')
  );
}

function friendlyGeminiReason(err: unknown): string {
  const m = (err instanceof Error ? err.message : '').toLowerCase();
  if (m.includes('timeout') || m.includes('abort')) return 'AI fallback timed out; kept local analysis result.';
  if (m.includes('429') || m.includes('quota')) return 'AI fallback temporarily rate-limited; kept local analysis result.';
  return 'AI fallback temporarily busy; kept local analysis result.';
}

export class GeminiProvider implements NlpProvider {
  readonly name = `GeminiProvider (${GEMINI_MODEL})`;
  readonly engineId: AnalysisEngine = 'gemini_hybrid';

  private getClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  async isAvailable(): Promise<boolean> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  }

  async analyze(rawText: string, options?: NlpAnalyzeOptions): Promise<TextAnalysisResult> {
    const ai = this.getClient();
    if (!ai) {
      throw new Error('AI fallback is not configured on the server.');
    }
    const cacheKey = crypto
      .createHash('sha256')
      .update(`${options?.domain ?? 'auto'}::${options?.emotionLabelSet ?? '12-class'}::${rawText.trim()}`)
      .digest('hex');
    const hit = geminiResultCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return { ...hit.result, processingMs: 0.1 };
    }

    const started = performance.now();
    const { expandedText } = preprocessReviewText(rawText);

    let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
    let lastErr: unknown = null;
    for (let attempt = 0; attempt <= 3; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        response = await Promise.race([
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: `Analyze this customer review strictly from its text (never use any star rating):\n"${rawText}"`,
            config: {
              systemInstruction:
                'You are a multilingual aspect-based sentiment analysis engine. Handle English, Spanish, French, German, Portuguese, Arabic, Chinese, Japanese, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali, Urdu, and romanized code-mixing (Hinglish, Telugu-English, Tanglish, Kannada-English, Malayalam-English). Detect sarcasm, negation, comparisons, disappointment relative to price, and mixed sentiment accurately. Return JSON matching the schema.',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  languageCode: { type: Type.STRING },
                  languageName: { type: Type.STRING },
                  isCodeMixed: { type: Type.BOOLEAN },
                  overallSentiment: { type: Type.STRING, description: 'positive, neutral, negative, or mixed' },
                  overallScore: { type: Type.NUMBER, description: 'Range -1 to 1' },
                  overallConfidence: { type: Type.NUMBER, description: 'Range 0 to 1' },
                  primaryEmotion: {
                    type: Type.STRING,
                    description:
                      'One of: Satisfaction, Happiness, Excitement, Trust, Frustration, Anger, Disappointment, Sadness, Confusion, Fear, Indifference, Unknown',
                  },
                  emotionConfidence: { type: Type.NUMBER, description: 'Range 0 to 1' },
                  nuances: {
                    type: Type.OBJECT,
                    properties: {
                      sarcasm: { type: Type.BOOLEAN },
                      negation: { type: Type.BOOLEAN },
                      comparison: { type: Type.BOOLEAN },
                      priceDisappointment: { type: Type.BOOLEAN },
                      mixedSentiment: { type: Type.BOOLEAN },
                    },
                  },
                  aspects: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        aspect: { type: Type.STRING },
                        sentiment: { type: Type.STRING, description: 'positive, neutral, or negative' },
                        score: { type: Type.NUMBER },
                        confidence: { type: Type.NUMBER },
                        matchedTerm: { type: Type.STRING },
                        clauseText: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          }),
          new Promise<never>((_, reject) => {
            controller.signal.addEventListener('abort', () => reject(new Error('timeout')));
          }),
        ]);
        clearTimeout(timer);
        break;
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
        if (attempt < 3 && isTransientError(err)) {
          const delay = 350 * Math.pow(2, attempt) + Math.floor(Math.random() * 180);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw new Error(friendlyGeminiReason(err));
      }
    }
    if (!response) throw new Error(friendlyGeminiReason(lastErr));

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      languageCode?: string;
      languageName?: string;
      isCodeMixed?: boolean;
      overallSentiment?: SentimentLabel;
      overallScore?: number;
      overallConfidence?: number;
      primaryEmotion?: EmotionLabel;
      emotionConfidence?: number;
      nuances?: Partial<NlpNuanceFlags>;
      aspects?: Array<{
        aspect: string;
        sentiment: AspectSentimentLabel;
        score: number;
        confidence: number;
        matchedTerm?: string;
        clauseText?: string;
      }>;
    };

    const validSentiments = new Set<SentimentLabel>(['positive', 'neutral', 'negative', 'mixed']);
    const validAspectSentiments = new Set<AspectSentimentLabel>(['positive', 'neutral', 'negative']);
    const validEmotions = new Set<EmotionLabel>([
      'Satisfaction', 'Happiness', 'Excitement', 'Trust', 'Frustration', 'Anger',
      'Disappointment', 'Sadness', 'Confusion', 'Fear', 'Indifference', 'Unknown',
    ]);

    const overallSentiment: SentimentLabel = validSentiments.has(parsed.overallSentiment as SentimentLabel)
      ? (parsed.overallSentiment as SentimentLabel)
      : 'neutral';
    const primaryEmotion: EmotionLabel = validEmotions.has(parsed.primaryEmotion as EmotionLabel)
      ? (parsed.primaryEmotion as EmotionLabel)
      : 'Unknown';

    const mappedAspects: AspectMention[] = (parsed.aspects ?? []).map((a) => ({
      aspect: String(a.aspect || 'Overall'),
      category: 'general',
      domain: options?.domain ?? 'auto',
      matchedTerm: String(a.matchedTerm || a.aspect || ''),
      clauseText: String(a.clauseText || rawText),
      sentiment: validAspectSentiments.has(a.sentiment) ? a.sentiment : 'neutral',
      score: Number(Math.max(-1, Math.min(1, Number(a.score ?? 0))).toFixed(3)),
      confidence: Number(Math.max(0, Math.min(1, Number(a.confidence ?? 0.75))).toFixed(3)),
      evidenceStart: 0,
      evidenceEnd: rawText.length,
      opinions: [],
      isDiscovered: false,
      method: 'gemini_4_hydrogen_absa',
    }));

    const emotionScores: Record<EmotionLabel, number> = {
      Satisfaction: 0, Happiness: 0, Excitement: 0, Trust: 0, Frustration: 0, Anger: 0,
      Disappointment: 0, Sadness: 0, Confusion: 0, Fear: 0, Indifference: 0, Unknown: 0,
    };
    emotionScores[primaryEmotion] = 1;

    const ratingProvided =
      options?.rating !== undefined && options?.rating !== null && !Number.isNaN(Number(options.rating))
        ? Number(options.rating)
        : null;
    const ratingPolarity: AspectSentimentLabel | null =
      ratingProvided !== null
        ? ratingProvided >= 4 ? 'positive' : ratingProvided <= 2 ? 'negative' : 'neutral'
        : null;
    const hasMismatch = Boolean(
      (ratingPolarity === 'positive' && (overallSentiment === 'negative' || mappedAspects.some((a) => a.sentiment === 'negative'))) ||
      (ratingPolarity === 'negative' && (overallSentiment === 'positive' || mappedAspects.some((a) => a.sentiment === 'positive')))
    );

    const processingMs = Number((performance.now() - started).toFixed(2));
    const ekman = mapEmotionToEkman(primaryEmotion, emotionScores, rawText.toLowerCase());
    const result: TextAnalysisResult = {
      originalText: rawText,
      normalizedText: rawText.trim(),
      cleanedText: expandedText.trim(),
      language: {
        code: parsed.languageCode || 'en',
        name: parsed.languageName || 'English',
        confidence: 0.92,
        isCodeMixed: Boolean(parsed.isCodeMixed),
        scriptDetected: 'Multilingual',
      },
      overallSentiment,
      overallScore: Number(Math.max(-1, Math.min(1, Number(parsed.overallScore ?? 0))).toFixed(3)),
      overallConfidence: Number(Math.max(0, Math.min(1, Number(parsed.overallConfidence ?? 0.85))).toFixed(3)),
      ratingMismatch: {
        hasMismatch,
        ratingProvided,
        ratingPolarity,
        explanation: hasMismatch
          ? `Star rating is ${ratingProvided}/5, which differs from the text-derived sentiment (${overallSentiment}).`
          : null,
      },
      aspects: mappedAspects,
      emotion: {
        primaryEmotion,
        secondaryEmotions: [],
        scores: emotionScores,
        confidence: Number(Math.max(0, Math.min(1, Number(parsed.emotionConfidence ?? 0.8))).toFixed(3)),
        uncertain: false,
        evidenceTerms: [],
        method: 'gemini_4_hydrogen_emotion',
        emotionLabelSet: options?.emotionLabelSet ?? '12-class',
        ekmanEmotion: ekman.ekmanEmotion,
        ekmanScores: ekman.ekmanScores,
      },
      engine: 'gemini_hybrid',
      modelVersion: `${GEMINI_MODEL}+${PIPELINE_VERSION}`,
      processingMs,
      clauses: [rawText],
      aspectSentimentUsesRating: false,
      nuances: {
        sarcasm: Boolean(parsed.nuances?.sarcasm),
        negation: Boolean(parsed.nuances?.negation),
        comparison: Boolean(parsed.nuances?.comparison),
        priceDisappointment: Boolean(parsed.nuances?.priceDisappointment),
        mixedSentiment: Boolean(parsed.nuances?.mixedSentiment || overallSentiment === 'mixed'),
      },
    };
    if (geminiResultCache.size >= GEMINI_CACHE_MAX) {
      const oldest = geminiResultCache.keys().next().value;
      if (oldest) geminiResultCache.delete(oldest);
    }
    geminiResultCache.set(cacheKey, {
      expiresAt: Date.now() + GEMINI_CACHE_TTL_MS,
      result,
    });
    return result;
  }
}

// ---------------------------------------------------------------------------
// Hybrid Router Pipeline
// ---------------------------------------------------------------------------
export class HybridNlpPipeline {
  readonly ruleBased = new RuleBasedProvider();
  readonly transformer = new TransformerProvider();
  readonly gemini = new GeminiProvider();

  async getProviderStatus(fastApiUrl?: string) {
    if (fastApiUrl) this.transformer.setUrl(fastApiUrl);
    const [ruleOk, transformerOk, geminiOk] = await Promise.all([
      this.ruleBased.isAvailable(),
      this.transformer.isAvailable(),
      this.gemini.isAvailable(),
    ]);
    return {
      ruleBased: ruleOk,
      transformer: transformerOk,
      gemini: geminiOk,
    };
  }

  async analyze(text: string, options?: NlpAnalyzeOptions): Promise<TextAnalysisResult> {
    const mode: NlpEngineMode = options?.mode ?? 'auto';
    const threshold = options?.confidenceThreshold ?? 0.65;
    if (options?.fastApiUrl) this.transformer.setUrl(options.fastApiUrl);

    const trace: EngineTraceEntry[] = [];

    // Explicit single-provider overrides
    if (mode === 'rule_based') {
      const res = await this.ruleBased.analyze(text, options);
      trace.push({
        provider: this.ruleBased.name,
        engine: res.engine,
        status: 'used',
        confidence: res.overallConfidence,
        latencyMs: res.processingMs,
        reason: 'Selected explicitly via Rule-Based mode.',
      });
      return { ...res, engineTrace: trace, routedFrom: null, routingReason: 'Explicit rule_based mode' };
    }

    if (mode === 'gemini') {
      const canGemini = await this.gemini.isAvailable();
      if (canGemini) {
        try {
          const res = await this.gemini.analyze(text, options);
          trace.push({
            provider: this.gemini.name,
            engine: res.engine,
            status: 'used',
            confidence: res.overallConfidence,
            latencyMs: res.processingMs,
            reason: 'Selected explicitly via Gemini mode.',
          });
          return { ...res, engineTrace: trace, routedFrom: null, routingReason: 'Explicit gemini mode' };
        } catch (err) {
          trace.push({
            provider: this.gemini.name,
            engine: 'gemini_hybrid',
            status: 'unavailable',
            confidence: null,
            latencyMs: 0,
            reason: err instanceof Error ? err.message : 'Gemini request failed',
          });
        }
      } else {
        trace.push({
          provider: this.gemini.name,
          engine: 'gemini_hybrid',
          status: 'unavailable',
          confidence: null,
          latencyMs: 0,
          reason: 'GEMINI_API_KEY not configured on server; fell back to RuleBasedProvider.',
        });
      }
      const fallback = await this.ruleBased.analyze(text, options);
      trace.push({
        provider: this.ruleBased.name,
        engine: fallback.engine,
        status: 'used',
        confidence: fallback.overallConfidence,
        latencyMs: fallback.processingMs,
        reason: 'Fallback after Gemini unavailable.',
      });
      return { ...fallback, engineTrace: trace, routedFrom: 'GeminiProvider', routingReason: 'Fallback to rule-based engine' };
    }

    if (mode === 'transformer') {
      const canTrans = await this.transformer.isAvailable();
      if (canTrans) {
        try {
          const res = await this.transformer.analyze(text, options);
          trace.push({
            provider: this.transformer.name,
            engine: res.engine,
            status: 'used',
            confidence: res.overallConfidence,
            latencyMs: res.processingMs,
            reason: 'Selected explicitly via Transformer mode.',
          });
          return { ...res, engineTrace: trace, routedFrom: null, routingReason: 'Explicit transformer mode' };
        } catch (err) {
          trace.push({
            provider: this.transformer.name,
            engine: 'fastapi_transformer',
            status: 'unavailable',
            confidence: null,
            latencyMs: 0,
            reason: err instanceof Error ? err.message : 'FastAPI unreachable',
          });
        }
      } else {
        trace.push({
          provider: this.transformer.name,
          engine: 'fastapi_transformer',
          status: 'unavailable',
          confidence: null,
          latencyMs: 0,
          reason: 'Local FastAPI transformer service not running; fell back to RuleBasedProvider.',
        });
      }
      const fallback = await this.ruleBased.analyze(text, options);
      trace.push({
        provider: this.ruleBased.name,
        engine: fallback.engine,
        status: 'used',
        confidence: fallback.overallConfidence,
        latencyMs: fallback.processingMs,
        reason: 'Fallback after Transformer unavailable.',
      });
      return { ...fallback, engineTrace: trace, routedFrom: 'TransformerProvider', routingReason: 'Fallback to rule-based engine' };
    }

    // AUTO (Hybrid Router):
    // 1. Primary: TransformerProvider if reachable, else RuleBasedProvider
    let primaryResult: TextAnalysisResult;
    let primaryProviderName: string;

    const transformerAvailable = await this.transformer.isAvailable();
    if (transformerAvailable) {
      try {
        primaryResult = await this.transformer.analyze(text, options);
        primaryProviderName = this.transformer.name;
      } catch {
        trace.push({
          provider: this.transformer.name,
          engine: 'fastapi_transformer',
          status: 'unavailable',
          confidence: null,
          latencyMs: 0,
          reason: 'FastAPI call failed; using RuleBasedProvider.',
        });
        primaryResult = await this.ruleBased.analyze(text, options);
        primaryProviderName = this.ruleBased.name;
      }
    } else {
      trace.push({
        provider: this.transformer.name,
        engine: 'fastapi_transformer',
        status: 'unavailable',
        confidence: null,
        latencyMs: 0,
        reason: 'External FastAPI transformer service not running locally.',
      });
      primaryResult = await this.ruleBased.analyze(text, options);
      primaryProviderName = this.ruleBased.name;
    }

    // 2. Decide whether to escalate to GeminiProvider
    const lowConfidence = primaryResult.overallConfidence < threshold;
    const noOpinionFound = Boolean(primaryResult.noOpinionFound);
    const isCodeMixed = Boolean(primaryResult.language.isCodeMixed);
    const shouldEscalate = lowConfidence || noOpinionFound || isCodeMixed;

    if (!shouldEscalate) {
      trace.push({
        provider: primaryProviderName,
        engine: primaryResult.engine,
        status: 'used',
        confidence: primaryResult.overallConfidence,
        latencyMs: primaryResult.processingMs,
        reason: `Confidence ${primaryResult.overallConfidence} >= threshold ${threshold}; no escalation needed.`,
      });
      return {
        ...primaryResult,
        engineTrace: trace,
        routedFrom: null,
        routingReason: `Primary confidence >= ${threshold}`,
      };
    }

    const escalationReason = noOpinionFound
      ? `No opinion cue found (low confidence ${primaryResult.overallConfidence})`
      : lowConfidence
      ? `Confidence ${primaryResult.overallConfidence} < threshold ${threshold}`
      : `Code-mixed language detected (${primaryResult.language.code})`;

    trace.push({
      provider: primaryProviderName,
      engine: primaryResult.engine,
      status: 'escalated',
      confidence: primaryResult.overallConfidence,
      latencyMs: primaryResult.processingMs,
      reason: `${escalationReason} → checking GeminiProvider.`,
    });

    const geminiAvailable = await this.gemini.isAvailable();
    if (geminiAvailable) {
      try {
        const gemRes = await this.gemini.analyze(text, options);
        const isWeakIntl =
          primaryResult.language.code !== 'en' &&
          primaryResult.language.code !== 'unknown' &&
          (noOpinionFound || (primaryResult.lexiconCoverage ?? 1) < 0.15);
        const finalAspects = isWeakIntl
          ? gemRes.aspects.map((a) => ({
              ...a,
              method: 'translated_fallback',
              confidence: Number(Math.min(0.85, a.confidence * 0.88).toFixed(3)),
            }))
          : gemRes.aspects;
        const finalConfidence = isWeakIntl
          ? Number(Math.min(0.85, gemRes.overallConfidence * 0.88).toFixed(3))
          : gemRes.overallConfidence;
        trace.push({
          provider: this.gemini.name,
          engine: gemRes.engine,
          status: 'used',
          confidence: finalConfidence,
          latencyMs: gemRes.processingMs,
          reason: isWeakIntl
            ? `Translated fallback (${primaryResult.language.code} -> en) due to weak local lexicon coverage.`
            : `Escalated from ${primaryProviderName}: ${escalationReason}.`,
        });
        return {
          ...gemRes,
          aspects: finalAspects,
          overallConfidence: finalConfidence,
          engineTrace: trace,
          routedFrom: primaryProviderName,
          routingReason: isWeakIntl ? 'translated_fallback' : escalationReason,
        };
      } catch (err) {
        trace.push({
          provider: this.gemini.name,
          engine: 'gemini_hybrid',
          status: 'unavailable',
          confidence: null,
          latencyMs: 0,
          reason: err instanceof Error ? err.message : 'Gemini call failed',
        });
      }
    } else {
      trace.push({
        provider: this.gemini.name,
        engine: 'gemini_hybrid',
        status: 'skipped',
        confidence: null,
        latencyMs: 0,
        reason: 'GEMINI_API_KEY not configured on server; keeping primary result.',
      });
    }

    // Fall back cleanly to primaryResult
    trace[trace.length - 2].status = 'used';
    return {
      ...primaryResult,
      engineTrace: trace,
      routedFrom: null,
      routingReason: `${escalationReason}; retained ${primaryProviderName} result.`,
    };
  }
}

export const hybridPipeline = new HybridNlpPipeline();
