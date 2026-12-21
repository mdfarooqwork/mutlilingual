import type {
  AspectMention,
  AspectSentimentLabel,
  EkmanEmotionLabel,
  EmotionLabel,
  EmotionPrediction,
  EmotionTaxonomyMode,
  LanguageResult,
  OpinionMention,
  SentimentLabel,
  TaxonomyDomain,
  TextAnalysisResult,
} from './types.ts';
import {
  detectInternationalLanguage,
  getAllInternationalClauseMarkers,
  getAllInternationalDiminishers,
  getAllInternationalEmotionCues,
  getAllInternationalIntensifiers,
  getAllInternationalNegativeWords,
  getAllInternationalNegations,
  getAllInternationalNeutralWords,
  getAllInternationalPhrases,
  getAllInternationalPositiveWords,
  getAllInternationalPostNegations,
  getInternationalAspectKeywords,
  segmentNoSpaceText,
} from './languageRegistry.ts';

export const MODEL_VERSION = 'insightlens-clause-absa-2.5.0';

// Mapping from 12-class emotion taxonomy to 7-class Ekman + Neutral
export const EMOTION_12_TO_7_MAP: Record<EmotionLabel, EkmanEmotionLabel> = {
  Satisfaction: 'Joy',
  Happiness: 'Joy',
  Excitement: 'Joy',
  Trust: 'Joy',
  Frustration: 'Anger',
  Anger: 'Anger',
  Disappointment: 'Sadness',
  Sadness: 'Sadness',
  Confusion: 'Surprise',
  Fear: 'Fear',
  Indifference: 'Neutral',
  Unknown: 'Neutral',
};

const DISGUST_CUES = [
  'disgusting', 'gross', 'filthy', 'nasty', 'repulsive', 'revolting', 'stale', 'rotten',
  'dirty', 'unhygienic', 'scam', 'fraud', 'garbage', 'trash', 'junk', 'pathetic', 'cheated',
  'गंदा', 'घटिया', 'బక్క', 'చెత్త', 'అసహ్యం', 'அருவருப்பு', 'ಕೊಳಕು', 'ವಿಕಾರ', 'വൃത്തികെട്ട',
];

export function mapEmotionToEkman(
  primary12: EmotionLabel,
  scores12: Record<EmotionLabel, number>,
  textLower = ''
): { ekmanEmotion: EkmanEmotionLabel; ekmanScores: Record<EkmanEmotionLabel, number> } {
  const ekmanScores: Record<EkmanEmotionLabel, number> = {
    Joy: 0,
    Anger: 0,
    Sadness: 0,
    Fear: 0,
    Surprise: 0,
    Disgust: 0,
    Neutral: 0,
  };
  for (const [label, score] of Object.entries(scores12) as Array<[EmotionLabel, number]>) {
    const mapped = EMOTION_12_TO_7_MAP[label] ?? 'Neutral';
    ekmanScores[mapped] = Number((ekmanScores[mapped] + score).toFixed(3));
  }
  const hasDisgustCue = DISGUST_CUES.some((cue) => textLower.includes(cue));
  if (hasDisgustCue && (primary12 === 'Anger' || primary12 === 'Disappointment' || primary12 === 'Frustration')) {
    ekmanScores.Disgust = Number(Math.max(ekmanScores.Disgust, 0.45).toFixed(3));
    return { ekmanEmotion: 'Disgust', ekmanScores };
  }
  const ekmanEmotion = EMOTION_12_TO_7_MAP[primary12] ?? 'Neutral';
  return { ekmanEmotion, ekmanScores };
}

// Lightweight Indic suffix stripping for agglutinative/inflected forms
const INDIC_SUFFIX_RE =
  /(?:వరకు|తోంది|తున్నది|తున్నారు|గా|లో|ని|కి|కు|తో|నుంచి|ల|లు|మై|మైన|యైన|யான|யாக|ஆக|இல்|உடன்|ஐ|க்கு|கிறது|கின்றன|கள்|ಾದ|ವಾಗಿದೆ|ಯಾಗಿದೆ|ಆಗಿದೆ|ಗಳಲ್ಲಿ|ಗೆ|ಅನ್ನು|ನ್ನ|ತ್ತದೆ|ುತ್ತ|ാണ്|താണ്|ത്തിൽ|യുടെ|യ്ക്ക്|ുന്നു|ില്ല|ിനെ)$/;

function stripIndicSuffix(tok: string): string {
  if (tok.length <= 3 || !/[\u0900-\u0DFF]/.test(tok)) return tok;
  const stripped = tok.replace(INDIC_SUFFIX_RE, '');
  return stripped.length >= 2 ? stripped : tok;
}

// ---------------------------------------------------------------------------
// 1. Emoji Decoding & Normalization
// ---------------------------------------------------------------------------
const EMOJI_MAP: Array<[RegExp, string]> = [
  [/👍|👏|💯|❤️|♥️|😍|🥰|😊|😄|😁|🥳|🌟|⭐|🔥|👌|🙌|💖|✨/g, ' excellent_emoji '],
  [/😡|🤬|😤|👎|💔|🤢|🤮|😭|😢|😞|😔|😫|😩|😒|🙄|💩|⚠️/g, ' terrible_emoji '],
  [/😕|🤔|❓|😐|😑|🤷/g, ' average_emoji '],
  [/😱|😨|😰|😟/g, ' fear_emoji '],
];

const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF]/g;
const URL_RE = /https?:\/\/\S+|www\.\S+/gi;
const HTML_TAG_RE = /<[^>]+>/g;
const MULTISPACE_RE = /\s+/g;

export function normalizeText(raw: string): { normalized: string; cleaned: string } {
  if (!raw || typeof raw !== 'string') {
    return { normalized: '', cleaned: '' };
  }
  const normalized = raw.normalize('NFC').replace(ZERO_WIDTH_RE, '').trim();
  let cleaned = normalized.replace(URL_RE, ' ').replace(HTML_TAG_RE, ' ');
  for (const [pattern, replacement] of EMOJI_MAP) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  cleaned = cleaned.replace(MULTISPACE_RE, ' ').trim();
  return { normalized, cleaned };
}

// ---------------------------------------------------------------------------
// 2. Multilingual Language Detection (Indic scripts + code-mixed + English)
// ---------------------------------------------------------------------------
const SCRIPT_RANGES: Array<{ code: string; name: string; re: RegExp }> = [
  { code: 'te', name: 'Telugu', re: /[\u0C00-\u0C7F]/g },
  { code: 'ta', name: 'Tamil', re: /[\u0B80-\u0BFF]/g },
  { code: 'kn', name: 'Kannada', re: /[\u0C80-\u0CFF]/g },
  { code: 'ml', name: 'Malayalam', re: /[\u0D00-\u0D7F]/g },
  { code: 'bn', name: 'Bengali', re: /[\u0980-\u09FF]/g },
  { code: 'ur', name: 'Urdu', re: /[\u0600-\u06FF]/g },
  { code: 'hi', name: 'Hindi', re: /[\u0900-\u097F]/g },
];

// Scripts without a native lexicon: detected so the review can be routed to LLM-assisted analysis
const OTHER_SCRIPT_RANGES: Array<{ code: string; name: string; re: RegExp }> = [
  { code: 'ru', name: 'Russian (Cyrillic)', re: /[\u0400-\u04FF]/g },
  { code: 'el', name: 'Greek', re: /[\u0370-\u03FF]/g },
  { code: 'he', name: 'Hebrew', re: /[\u0590-\u05FF]/g },
  { code: 'th', name: 'Thai', re: /[\u0E00-\u0E7F]/g },
  { code: 'ko', name: 'Korean', re: /[\uAC00-\uD7AF\u1100-\u11FF]/g },
  { code: 'gu', name: 'Gujarati', re: /[\u0A80-\u0AFF]/g },
  { code: 'pa', name: 'Punjabi (Gurmukhi)', re: /[\u0A00-\u0A7F]/g },
  { code: 'or', name: 'Odia', re: /[\u0B00-\u0B7F]/g },
  { code: 'si', name: 'Sinhala', re: /[\u0D80-\u0DFF]/g },
  { code: 'ka', name: 'Georgian', re: /[\u10A0-\u10FF]/g },
  { code: 'hy', name: 'Armenian', re: /[\u0530-\u058F]/g },
  { code: 'am', name: 'Amharic (Ethiopic)', re: /[\u1200-\u137F]/g },
  { code: 'km', name: 'Khmer', re: /[\u1780-\u17FF]/g },
  { code: 'lo', name: 'Lao', re: /[\u0E80-\u0EFF]/g },
  { code: 'my', name: 'Burmese', re: /[\u1000-\u109F]/g },
  { code: 'bo', name: 'Tibetan', re: /[\u0F00-\u0FFF]/g },
];

// Latin-script languages without a native lexicon (named so dashboards can group them)
const OTHER_LATIN_MARKERS: Array<{ code: string; name: string; words: string[]; chars?: RegExp }> = [
  { code: 'it', name: 'Italian', words: ['della', 'molto', 'è', 'che', 'per', 'ma', 'buono', 'buona', 'ottimo', 'ottima', 'pessimo', 'pessima', 'batteria', 'fotocamera', 'prezzo', 'consegna', 'spedizione', 'prodotto', 'qualità', 'perfetto', 'funziona', 'anche', 'questo', 'sono'] },
  { code: 'nl', name: 'Dutch', words: ['het', 'een', 'niet', 'zeer', 'goed', 'slecht', 'maar', 'levering', 'batterij', 'prijs', 'kwaliteit', 'erg', 'heel', 'snel', 'mooi', 'werkt', 'deze', 'traag'] },
  { code: 'id', name: 'Indonesian/Malay', words: ['dan', 'yang', 'tidak', 'sangat', 'bagus', 'jelek', 'tapi', 'barang', 'pengiriman', 'baterai', 'harga', 'kualitas', 'cepat', 'lambat', 'produk', 'sekali', 'banget', 'ini'] },
  { code: 'tr', name: 'Turkish', words: ['ve', 'bir', 'çok', 'değil', 'güzel', 'kötü', 'ama', 'ürün', 'kargo', 'batarya', 'fiyat', 'kalite', 'hızlı', 'yavaş', 'harika', 'berbat', 'bu'], chars: /[ğışİ]/ },
  { code: 'pl', name: 'Polish', words: ['nie', 'bardzo', 'dobry', 'dobra', 'zły', 'ale', 'dostawa', 'bateria', 'cena', 'jakość', 'szybko', 'świetny', 'słaby', 'jest', 'to'], chars: /[ąęłńśźż]/ },
  { code: 'vi', name: 'Vietnamese', words: ['rất', 'không', 'tốt', 'sản', 'phẩm', 'giao', 'hàng', 'giá', 'nhưng', 'pin', 'đẹp', 'tệ'], chars: /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/ },
  { code: 'sw', name: 'Swahili', words: ['na', 'ni', 'sana', 'nzuri', 'mbaya', 'lakini', 'bidhaa', 'bei', 'haraka', 'kwa'] },
  { code: 'tl', name: 'Filipino', words: ['ang', 'ng', 'mga', 'maganda', 'pangit', 'pero', 'napaka', 'hindi', 'sobrang', 'yung'] },
];

// Common English words used to decide whether Latin-script text is English at all
const ENGLISH_COMMON = new Set(('the a an and or but if so to of in on at for with from by as is are was were be been being it its this that these those ' +
  'i me my we our you your he she they them their his her not no very too really just also only all any some more most much many ' +
  'good bad great nice poor best worst love like hate product phone item quality price delivery battery camera screen service staff ' +
  'food room hotel order buy bought use used using works work working fast slow late after before when than then there here have has had ' +
  'do does did will would can could should get got one two day days time well even still again').split(' '));

const NATIVE_LANGUAGE_BASES = new Set(['en', 'hi', 'te', 'ta', 'kn', 'ml', 'mr', 'bn', 'ur', 'es', 'fr', 'de', 'pt', 'ar', 'zh', 'ja']);

/** True when the language has native lexicons and rules (other languages use LLM-assisted analysis). */
export function isNativelySupportedLanguage(code: string | null | undefined): boolean {
  if (!code) return false;
  return NATIVE_LANGUAGE_BASES.has(code.toLowerCase().split('-')[0]);
}

function detectOtherLatinLanguage(text: string): LanguageResult | null {
  const tokens = text.toLowerCase().match(/[\p{L}\p{M}']+/gu) ?? [];
  if (tokens.length < 3) return null; // too short to judge
  const enKnown = tokens.filter(
    (t) => ENGLISH_COMMON.has(t) || Object.prototype.hasOwnProperty.call(POSITIVE_WORDS, t) || Object.prototype.hasOwnProperty.call(NEGATIVE_WORDS, t)
  ).length;
  let best: { code: string; name: string; score: number } | null = null;
  for (const lang of OTHER_LATIN_MARKERS) {
    const set = new Set(lang.words);
    let score = tokens.filter((t) => set.has(t)).length;
    if (lang.chars && lang.chars.test(text.toLowerCase())) score += 1.5;
    if (!best || score > best.score) best = { code: lang.code, name: lang.name, score };
  }
  // Positive evidence is required: several typical words of that language, outweighing English words
  const strong = best && best.score >= 3 && best.score > enKnown;
  const weakButClear = best && best.score >= 2 && enKnown / tokens.length < 0.2;
  if (!best || !(strong || weakButClear)) return null;
  return {
    code: best.code,
    name: best.name,
    confidence: Number(Math.min(0.9, 0.55 + best.score * 0.08).toFixed(3)),
    isCodeMixed: false,
    scriptDetected: 'Latin',
    nativeSupport: false,
  };
}

const MARATHI_MARKERS = [
  'आहे',
  'नाही',
  'चांगला',
  'चांगली',
  'छान',
  'खूप',
  'आम्ही',
  'माझा',
  'माझी',
  'झाला',
  'असते',
  'पाहिजे',
  'येते',
  'मोठा',
];

const HINGLISH_MARKERS = new Set([
  'hai',
  'nahi',
  'nhi',
  'bahut',
  'bohot',
  'accha',
  'achha',
  'acha',
  'bekar',
  'kharab',
  'mast',
  'bakwas',
  'lekin',
  'par',
  'mera',
  'meri',
  'yeh',
  'ye',
  'bhi',
  'kam',
  'zyada',
  'paisa',
  'wasool',
  'theek',
  'thik',
  'kaisa',
  'kaise',
  'chalta',
  'chalti',
]);

const TE_EN_MARKERS = new Set([
  'chala',
  'bagundi',
  'bagundhi',
  'baagundi',
  'ledhu',
  'ledu',
  'kaani',
  'kani',
  'baledu',
  'baledhu',
  'parledu',
  'parledhu',
  'undi',
  'undhi',
  'naku',
  'naaku',
  'ikkada',
  'asalu',
  'koncham',
  'superga',
  'tvaraga',
]);

export function detectLanguage(text: string): LanguageResult {
  if (!text || text.trim().length === 0) {
    return {
      code: 'unknown',
      name: 'Unknown',
      confidence: 0,
      isCodeMixed: false,
      scriptDetected: 'none',
    };
  }

  // Check 7 international language packs (distinguishes ja/zh, ar/ur, es/fr/de/pt vs en)
  const intlMatch = detectInternationalLanguage(text);
  if (intlMatch && (intlMatch.scriptDetected === 'Japanese' || intlMatch.scriptDetected === 'Han' || intlMatch.scriptDetected === 'Arabic')) {
    return intlMatch;
  }

  const letters = text.match(/[\p{L}]/gu) ?? [];
  const totalLetters = Math.max(1, letters.length);
  const latinCount = (text.match(/[A-Za-z]/g) ?? []).length;

  let bestScript: { code: string; name: string; count: number } | null = null;
  for (const s of SCRIPT_RANGES) {
    const count = (text.match(s.re) ?? []).length;
    if (count > 0 && (!bestScript || count > bestScript.count)) {
      bestScript = { code: s.code, name: s.name, count };
    }
  }

  if (bestScript && bestScript.count >= 2) {
    let code = bestScript.code;
    let name = bestScript.name;
    if (code === 'hi') {
      const mrHits = MARATHI_MARKERS.filter((m) => text.includes(m)).length;
      if (mrHits >= 1) {
        code = 'mr';
        name = 'Marathi';
      }
    }
    const scriptRatio = bestScript.count / totalLetters;
    const latinRatio = latinCount / totalLetters;
    const isCodeMixed = latinCount >= 3 && latinRatio >= 0.15;
    return {
      code: isCodeMixed ? `${code}-en` : code,
      name: isCodeMixed ? `${name}-English (Mixed)` : name,
      confidence: Math.min(0.99, Number((0.65 + Math.min(0.34, scriptRatio * 0.45)).toFixed(3))),
      isCodeMixed,
      scriptDetected: name.replace('-English (Mixed)', ''),
    };
  }

  // Scripts without native support (Cyrillic, Korean, Thai, Gujarati, ...) -> LLM-assisted analysis
  let otherScript: { code: string; name: string; count: number } | null = null;
  for (const s of OTHER_SCRIPT_RANGES) {
    const count = (text.match(s.re) ?? []).length;
    if (count > 0 && (!otherScript || count > otherScript.count)) otherScript = { code: s.code, name: s.name, count };
  }
  if (otherScript && otherScript.count >= 2 && otherScript.count >= latinCount) {
    return {
      code: otherScript.code,
      name: otherScript.name,
      confidence: Number(Math.min(0.95, 0.6 + (otherScript.count / totalLetters) * 0.35).toFixed(3)),
      isCodeMixed: false,
      scriptDetected: otherScript.name,
      nativeSupport: false,
    };
  }

  // Romanized code-mixed checks
  const tokens = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const hinglishHits = tokens.filter((t) => HINGLISH_MARKERS.has(t)).length;
  const teEnHits = tokens.filter((t) => TE_EN_MARKERS.has(t)).length;

  if (teEnHits >= 2) {
    return {
      code: 'te-en',
      name: 'Telugu-English (Mixed)',
      confidence: Number(Math.min(0.92, 0.58 + teEnHits * 0.1).toFixed(3)),
      isCodeMixed: true,
      scriptDetected: 'Latin',
    };
  }
  if (hinglishHits >= 2) {
    return {
      code: 'hi-en',
      name: 'Hinglish (Mixed)',
      confidence: Number(Math.min(0.92, 0.58 + hinglishHits * 0.1).toFixed(3)),
      isCodeMixed: true,
      scriptDetected: 'Latin',
    };
  }

  // Latin text with clear evidence of a language without native lexicons (Italian, Turkish, Dutch, ...)
  // takes precedence over the es/fr/de/pt match, which can be triggered by shared accents
  if (latinCount > 0) {
    const otherLatin = detectOtherLatinLanguage(text);
    if (otherLatin) return otherLatin;
  }

  if (intlMatch) {
    return intlMatch;
  }

  if (latinCount > 0) {
    return {
      code: 'en',
      name: 'English',
      confidence: Number(Math.min(0.98, 0.62 + (latinCount / totalLetters) * 0.35).toFixed(3)),
      isCodeMixed: false,
      scriptDetected: 'Latin',
    };
  }

  return {
    code: 'unknown',
    name: 'Unknown',
    confidence: 0.2,
    isCodeMixed: false,
    scriptDetected: 'other',
  };
}

// ---------------------------------------------------------------------------
// 3. Multi-Domain Aspect Taxonomy (Extensible + Dynamic Noun Phrase Discovery)
// ---------------------------------------------------------------------------
interface AspectDef {
  aspect: string;
  domain: string;
  keywords: string[];
}

const ASPECT_TAXONOMY: AspectDef[] = [
  // Electronics / Smartphones / Laptops / Wearables
  {
    aspect: 'Display',
    domain: 'electronics',
    keywords: [
      'display', 'screen', 'amoled', 'oled', 'lcd', 'refresh rate', 'brightness', 'resolution',
      '120hz', 'colors', 'colour', 'touchscreen', 'bezel', 'panel',
      'डिस्प्ले', 'स्क्रीन', 'డిస్‌ప్లే', 'డిస్ప్లే', 'స్క్రీన్', 'டிஸ்ப்ளே', 'திரை', 'ಡಿಸ್ಪ್ಲೇ', 'ಡಿಸ್‌ಪ್ಲೇ',
      'സ്ക്രീൻ', 'ഡിസ്‌പ്ലേ', 'ഡിസ്പ്ലേ', 'ডিসপ্লে', 'اسکرین', 'ڈسپلے',
    ],
  },
  {
    aspect: 'Battery',
    domain: 'electronics',
    keywords: [
      'battery', 'battery life', 'battery backup', 'backup', 'drain', 'drains', 'draining',
      'mah', 'screen on time', 'standby',
      'बैटरी', 'बॅटरी', 'బ్యాటరీ', 'பேட்டரி', 'ಬ್ಯಾಟರಿ', 'ബാറ്ററി', 'ব্যাটারি', 'بیٹری',
    ],
  },
  {
    aspect: 'Camera',
    domain: 'electronics',
    keywords: [
      'camera', 'photo', 'photos', 'picture', 'pictures', 'video', 'selfie', 'night mode',
      'zoom', 'lens', 'portrait', 'image quality', 'shutter',
      'कैमरा', 'कॅमेरा', 'तस्वीरें', 'కెమెరా', 'ఫోటో', 'கேமரா', 'புகைப்படம்', 'ಕ್ಯಾಮೆರಾ', 'ക്യാമറ',
      'ক্যামেরা', 'کیمرہ',
    ],
  },
  {
    aspect: 'Charging',
    domain: 'electronics',
    keywords: [
      'charging', 'charger', 'fast charging', 'charge', 'adapter', 'wireless charging',
      'usb-c', 'power brick',
      'चार्जिंग', 'चार्जर', 'ఛార్జింగ్', 'ఛార్జర్', 'చార్జింగ్', 'చార్జర్', 'చార్జ్',
      'சார்ஜிங்', 'சார்ஜர்', 'ಚಾರ್ಜಿಂಗ್', 'ಚಾರ್ಜರ್', 'ചാർജിംഗ്', 'ചാർജർ', 'ചാർജ്',
    ],
  },
  {
    aspect: 'Heating',
    domain: 'electronics',
    keywords: [
      'heating', 'overheating', 'overheat', 'gets hot', 'heats up', 'heats', 'thermal', 'gets warm', 'runs warm', 'feels warm', 'heat',
      'हीटिंग', 'गर्म', 'వేడి', 'వేడెక్కుతోంది', 'వేడెక్కు', 'சூடு', 'சூடாகுது', 'சூடாகிறது',
      'ಬಿಸಿ', 'ಬಿಸಿಯಾಗುತ್ತದೆ', 'ചൂട്', 'ചൂടാകുന്നു', 'ചൂടാവുന്നു',
    ],
  },
  {
    aspect: 'Performance',
    domain: 'electronics',
    keywords: [
      'performance', 'speed', 'processor', 'chipset', 'ram', 'lag', 'lags', 'lagging', 'laggy',
      'hang', 'hangs', 'hanging', 'freezes', 'freeze', 'multitasking', 'gaming', 'fps', 'snappy', 'boot',
      'परफॉरमेंस', 'प्रदर्शन', 'स्पीड', 'పనితీరు', 'స్పీడ్', 'செயல்திறன்', 'வேகம்',
      'ಕಾರ್ಯಕ್ಷಮತೆ', 'ಪ್ರದರ್ಶನ', 'പ്രകടനം', 'സ്പീഡ്', 'പേർഫോമൻസ്',
    ],
  },
  {
    aspect: 'Audio & Sound',
    domain: 'electronics',
    keywords: [
      'sound', 'audio', 'speaker', 'speakers', 'bass', 'volume', 'mic', 'microphone',
      'sound quality', 'anc', 'noise cancellation', 'earbuds', 'call quality', 'fan noise',
      'आवाज़', 'आवाज', 'साउंड', 'स्पीकर', 'बेस', 'पंखा',
      'సౌండ్', 'స్పీకర్', 'మైక్రోఫోన్', 'మైక్', 'ఆడియో',
      'ஒலி', 'மைக்ரோஃபோன்', 'ஸ்பீக்கர்', 'ஆடியோ',
      'ಧ್ವನಿ', 'ಸ್ಪೀಕರ್', 'ಮೈಕ್', 'ശബ്ദം', 'സ്പീക്കർ', 'മൈക്രോഫോൺ', 'শব্দ',
    ],
  },
  {
    aspect: 'Build & Design',
    domain: 'electronics',
    keywords: [
      'build', 'build quality', 'design', 'look', 'looks', 'material', 'weight',
      'lightweight', 'compact', 'plastic', 'metal', 'glass', 'durability', 'durable',
      'sturdy', 'grip', 'finish', 'hinge', 'ergonomic', 'strap',
      'डिज़ाइन', 'बिल्ड', 'क्वालिटी', 'డిజైన్', 'నాణ్యత', 'క్వాలిటీ', 'స్ట్రాప్',
      'வடிவமைப்பு', 'தரம்', 'ವಿನ್ಯಾಸ', 'ಗುಣಮಟ್ಟ', 'രൂപകൽപ്പന', 'നിർമ്മാണം', 'ബിൽഡ്',
    ],
  },
  {
    aspect: 'Software & UI',
    domain: 'electronics',
    keywords: [
      'software', 'ui', 'os', 'update', 'updates', 'bloatware', 'bug', 'bugs', 'crash',
      'crashes', 'app', 'interface', 'navigation', 'feature', 'features',
      'सॉफ्टवेयर', 'अपडेट', 'ऐप', 'సాఫ్ట్‌వేర్', 'అప్‌డేట్', 'యాప్',
      'மென்பொருள்', 'அப்டேட்', 'ஆப்', 'ಸಾಫ್ಟ್‌ವೇರ್', 'ಅಪ್‌ಡೇಟ್', 'ಆ್ಯಪ್', 'സോഫ്റ്റ്‌വെയർ', 'അപ്‌ഡേറ്റ്', 'ആപ്പ്',
    ],
  },
  {
    aspect: 'Connectivity',
    domain: 'electronics',
    keywords: [
      'bluetooth', 'wifi', 'wi-fi', 'network', 'signal', '5g', '4g', 'pairing',
      'connection', 'connectivity', 'gps', 'hotspot', 'sim',
      'नेटवर्क', 'वाईफाई', 'కనెక్షన్', 'నెట్‌వర్క్', 'பிணையம்', 'ನೆಟ್‌ವರ್ಕ್', 'നെറ്റ്‌വർക്ക്',
    ],
  },
  // E-commerce / General Product
  {
    aspect: 'Price & Value',
    domain: 'ecommerce',
    keywords: [
      'price', 'value', 'value for money', 'cost', 'expensive', 'overpriced', 'cheap',
      'affordable', 'worth', 'budget', 'deal', 'discount', 'refund', 'money', 'paisa',
      'कीमत', 'दाम', 'पैसा', 'ధర', 'విలువ', 'விலை', 'ಬೆಲೆ', 'വില', 'দাম', 'قیمت',
    ],
  },
  {
    aspect: 'Delivery & Shipping',
    domain: 'ecommerce',
    keywords: [
      'delivery', 'shipping', 'delivered', 'dispatch', 'courier', 'late delivery',
      'fast delivery', 'on time', 'order tracking', 'tracking number', 'tracking id', 'shipment',
      'डिलीवरी', 'शिपिंग', 'డెలివరీ', 'டெலிவரி', 'ಡೆಲಿವರಿ', 'ഡെലിവറി', 'ডেলিভারি', 'ڈیلیوری',
    ],
  },
  {
    aspect: 'Packaging',
    domain: 'ecommerce',
    keywords: [
      'packaging', 'package', 'box', 'packed', 'wrapping', 'damaged box', 'seal', 'unboxing',
      'पैकेजिंग', 'बॉक्स', 'ప్యాకేజింగ్', 'பேக்கேஜிங்', 'ಪ್ಯಾಕೇಜಿಂಗ್', 'ಬಾಕ್ಸ್', 'പാക്കേജിംഗ്', 'ബോക്സ്',
    ],
  },
  {
    aspect: 'Customer Service',
    domain: 'ecommerce',
    keywords: [
      'service', 'customer service', 'support', 'customer support', 'warranty', 'replacement',
      'return', 'returns', 'staff', 'response', 'seller', 'representative', 'helpdesk',
      'waiter', 'waitress', 'manager', 'concierge', 'front desk', 'receptionist', 'valet', 'host',
      'कर्मचारी', 'कर्मचारियों', 'వెయిటర్', 'సిబ్బంది', 'ஊழியர்கள்', 'பணியாளர்', 'ಸಿಬ್ಬಂದಿ', 'ജീവനക്കാർ',
      'सर्विस', 'सपोर्ट', 'कस्टमर सपोर्ट', 'कस्टमर सर्विस', 'सेवा', 'ग्राहक सेवा',
      'సేవ', 'సపోర్ట్', 'సర్వీస్', 'కస్టమర్ సర్వీస్', 'కస్టమర్ సపోర్ట్', 'వారంటీ',
      'சேவை', 'கஸ்டமர் சர்வீஸ்', 'வாடிக்கையாளர் சேவை', 'சப்போர்ட்', 'உத்தரவாதம்',
      'ಸೇವೆ', 'ಗ್ರಾಹಕ ಸೇವೆ', 'ಕಸ್ಟಮರ್ ಸರ್ವೀಸ್', 'ಸಪೋರ್ಟ್', 'ವಾರಂಟಿ',
      'സേവനം', 'കസ്റ്റമർ സർവീസ്', 'സപ്പോർട്ട്', 'വാറണ്ടി',
      'সেবা', 'سروس',
    ],
  },
  // Restaurants / Food
  {
    aspect: 'Food & Taste',
    domain: 'restaurants',
    keywords: [
      'food', 'taste', 'tasty', 'flavor', 'flavour', 'dish', 'meal', 'biryani', 'menu',
      'fresh', 'spicy', 'delicious', 'portion', 'serving', 'breakfast', 'dinner', 'lunch',
      'soup', 'salad', 'dessert', 'buffet', 'starter', 'starters', 'curry', 'pizza', 'pasta', 'coffee', 'tea', 'drinks',
      'platter', 'souffle', 'dosa', 'idli', 'thali', 'cuisine', 'chef',
      'भोजन', 'சாப்பாடு', 'ಊಟ', 'ತಿಂಡಿ', 'ഊണ്',
      'खाना', 'स्वाद', 'భోజనం', 'ఆహారం', 'రుచి', 'உணவு', 'சுவை', 'ಆಹಾರ', 'ರುಚಿ', 'ഭക്ഷണം', 'രുചി',
    ],
  },
  {
    aspect: 'Ambience',
    domain: 'restaurants',
    keywords: [
      'ambience', 'ambiance', 'atmosphere', 'decor', 'music', 'seating', 'interior', 'crowded', 'vibe',
      'వాతావరణం', 'माहौल', 'சூழல்', 'ವಾತಾವರಣ', 'അന്തരീക്ഷം',
    ],
  },
  // Hotels & Hospitality
  {
    aspect: 'Cleanliness',
    domain: 'hotels',
    keywords: [
      'clean', 'cleanliness', 'hygiene', 'dirty', 'hygienic', 'spotless', 'filthy',
      'linen', 'housekeeping', 'smell', 'dust', 'saaf', 'ganda',
      'सफाई', 'साफ', 'गंदा', 'साफ-सुथरे', 'శుభ్రత', 'శుభ్రంగా', 'சுத்தம்', 'சுத்தமாக', 'ಅಚ್ಚುಕಟ್ಟು', 'ಸ್ವಚ್ಛತೆ', 'ಸ್ವಚ್ಛವಾಗಿತ್ತು', 'വൃത്തി', 'വൃത്തിയുള്ളതായിരുന്നു',
    ],
  },
  {
    aspect: 'Room & Amenities',
    domain: 'hotels',
    keywords: [
      'room', 'rooms', 'bathroom', 'bed', 'beds', 'mattress', 'pillow', 'towel', 'towels', 'shower', 'balcony',
      'amenities', 'air conditioning', 'air conditioner', 'pool', 'suite', 'minibar', 'room service',
      'कमरा', 'कमरे', 'గది', 'రూమ్', 'அறை', 'ರೂಮ್', 'ಕೊಠಡಿ', 'മുറി',
    ],
  },
  {
    aspect: 'Location',
    domain: 'hotels',
    keywords: ['location', 'parking', 'nearby', 'access', 'accessible', 'view', 'area', 'neighborhood'],
  },
  // Healthcare
  {
    aspect: 'Doctor & Care',
    domain: 'healthcare',
    keywords: ['doctor', 'nurse', 'treatment', 'diagnosis', 'care', 'appointment', 'clinic', 'hospital', 'wait time', 'waiting time', 'medicine', 'prescription'],
  },
  // Automotive
  {
    aspect: 'Mileage & Engine',
    domain: 'automotive',
    keywords: ['mileage', 'engine', 'brakes', 'brake', 'ride', 'handling', 'suspension', 'pickup', 'range', 'ac', 'fuel'],
  },
  // Banking & FinTech
  {
    aspect: 'Transactions & Fees',
    domain: 'banking',
    keywords: ['transaction', 'payment', 'fee', 'fees', 'interest', 'loan', 'card', 'upi', 'transfer', 'atm', 'otp', 'charges'],
  },
  // Education
  {
    aspect: 'Course & Instructor',
    domain: 'education',
    keywords: ['course', 'instructor', 'teacher', 'curriculum', 'lesson', 'content', 'module', 'certificate', 'quiz', 'assignment'],
  },
  // General fallback
  {
    aspect: 'Quality',
    domain: 'general',
    keywords: ['quality', 'overall quality', 'product quality', 'condition', 'finish', 'standard', 'genuine', 'original', 'fake'],
  },
  {
    aspect: 'Usability',
    domain: 'general',
    keywords: ['easy to use', 'ease of use', 'user friendly', 'comfortable', 'comfort', 'fit', 'setup', 'install', 'installation', 'intuitive', 'confusing'],
  },
  {
    aspect: 'Reliability',
    domain: 'general',
    keywords: ['reliable', 'reliability', 'defect', 'defective', 'broken', 'stopped working', 'dead', 'faulty', 'lasts', 'longevity', 'warranty'],
  },
];

// ---------------------------------------------------------------------------
// 4. Multilingual Sentiment Lexicon (Clause-level, NEVER uses star rating)
// ---------------------------------------------------------------------------
const POSITIVE_WORDS: Record<string, number> = {
  amazing: 0.92, awesome: 0.9, excellent: 0.92, superb: 0.92, outstanding: 0.95,
  fantastic: 0.9, brilliant: 0.88, wonderful: 0.88, perfect: 0.95, flawless: 0.95,
  great: 0.8, good: 0.62, nice: 0.58, solid: 0.6, crisp: 0.72, sharp: 0.68,
  bright: 0.65, vivid: 0.72, smooth: 0.7, fast: 0.65, snappy: 0.75, responsive: 0.7,
  impressive: 0.8, love: 0.88, loved: 0.88, loving: 0.85, best: 0.88, happy: 0.75,
  satisfied: 0.72, reliable: 0.72, durable: 0.72, sturdy: 0.68, comfortable: 0.68,
  worth: 0.68, affordable: 0.65, reasonable: 0.52, clean: 0.65, fresh: 0.68,
  delicious: 0.88, tasty: 0.8, helpful: 0.72, polite: 0.72, friendly: 0.72,
  quick: 0.65, punctual: 0.72, sleek: 0.68, lightweight: 0.62, gorgeous: 0.88,
  stunning: 0.9, vibrant: 0.75, premium: 0.72, crispest: 0.85, clear: 0.58,
  easy: 0.6, intuitive: 0.7, seamless: 0.78, recommend: 0.78, recommended: 0.78,
  excellent_emoji: 0.8,
  // Hindi / Hinglish / Marathi
  अच्छा: 0.7, अच्छी: 0.7, अच्छे: 0.7, बढ़िया: 0.85, बेहतरीन: 0.9, शानदार: 0.9,
  उत्कृष्ट: 0.9, संतुष्ट: 0.75, तेज़: 0.65, मस्त: 0.85, लाजवाब: 0.9, छान: 0.8,
  चांगला: 0.7, चांगली: 0.7, जबरदस्त: 0.88, पसंद: 0.7, साफ: 0.68, दमदार: 0.82,
  accha: 0.7, achha: 0.7, acha: 0.7, badhiya: 0.85, mast: 0.85, shaandar: 0.9,
  behtareen: 0.9, zabardast: 0.88, wasool: 0.75, badiya: 0.82,
  // Telugu / Te-En
  బాగుంది: 0.75, బాగున్నాయి: 0.75, బాగా: 0.72, అద్భుతం: 0.92, అద్భుతంగా: 0.92,
  సూపర్: 0.88, ఉత్తమం: 0.9, స్పష్టంగా: 0.74, రుచిగా: 0.82, ఆహ్లాదకరంగా: 0.82,
  మంచిది: 0.72, మంచి: 0.7, వేగంగా: 0.68, ప్రీమియం: 0.72,
  bagundi: 0.75, bagundhi: 0.75, baagundi: 0.75, adbhutam: 0.9, superga: 0.85, manchidi: 0.72,
  // Tamil
  நல்ல: 0.7, நன்றாக: 0.75, நன்று: 0.72, அருமை: 0.9, அருமையான: 0.9, சிறப்பு: 0.85,
  சூப்பர்: 0.88, திருப்தி: 0.75, சுவையாக: 0.82, அழகாக்கியுள்ளது: 0.82, அற்புதம்: 0.9,
  // Kannada
  ಚೆನ್ನಾಗಿದೆ: 0.75, ಚೆನ್ನಾಗಿ: 0.75, ಉತ್ತಮ: 0.85, ಉತ್ತಮವಾಗಿದೆ: 0.85, ಅತ್ಯುತ್ತಮ: 0.95,
  ಅತ್ಯುತ್ತಮವಾಗಿದೆ: 0.95, ಅದ್ಭುತ: 0.92, ಅದ್ಭುತವಾಗಿದೆ: 0.92, ಸೂಪರ್: 0.88, ಸುಧಾರಿಸಿದೆ: 0.74,
  ಒಳ್ಳೆಯ: 0.7, ಒಳ್ಳೆಯದು: 0.72, ತೃಪ್ತಿ: 0.78, ಸೊಗಸಾಗಿದೆ: 0.85,
  // Malayalam
  നല്ലത്: 0.72, നല്ല: 0.72, നല്ലതാണ്: 0.75, മികച്ച: 0.88, മികച്ചതാണ്: 0.9,
  അത്യുഗ്രൻ: 0.92, അടിപൊളി: 0.9, മനോഹരം: 0.85, സൂപ്പർ: 0.88, ഉഗ്രൻ: 0.88,
  തൃപ്തി: 0.75, വേഗതയുള്ള: 0.72, ഗംഭീരം: 0.9,
  // Bengali
  ভালো: 0.72, দারুণ: 0.88, চমৎকার: 0.88, অসাধারণ: 0.92,
  // Urdu
  اچھا: 0.72, بہترین: 0.9, شاندار: 0.9,
  // General transliterated
  super: 0.82, top: 0.62, fabulous: 0.88, phenomenal: 0.92,
  // v2.4.0: common product/hospitality review opinion words (VADER-informed valences)
  loves: 0.82, adore: 0.85,
  accurate: 0.7, precise: 0.72, magical: 0.85, punchy: 0.7, impeccable: 0.92, breathtaking: 0.92,
  rapid: 0.65, heavenly: 0.9, courteous: 0.8, exceptional: 0.92, delightful: 0.88, joy: 0.85,
  comfortably: 0.7, dependable: 0.78, prompt: 0.7, rich: 0.65, immersive: 0.8, pristine: 0.85,
  spectacular: 0.9, effortless: 0.78, tactile: 0.55, crystal: 0.6, elegant: 0.75, attentive: 0.75,
  cozy: 0.72, spacious: 0.72, scenic: 0.72, flavorful: 0.8, flavourful: 0.8, yummy: 0.82, spotless: 0.88,
  hygienic: 0.72, quiet: 0.55, peaceful: 0.72, secure: 0.55, smoothly: 0.68, quickly: 0.3, early: 0.45,
  enjoyable: 0.8, incredible: 0.88, remarkable: 0.82, remarkably: 0.6, pleased: 0.75, impressed: 0.8,
  'स्वादिष्ट': 0.85, 'विनम्र': 0.78, 'सुथरे': 0.7, 'साफ़': 0.62, 'జీవంత': 0.6, 'శుభ్రంగా': 0.75,
  'రుచికరమైన': 0.85, 'சுத்தமாக': 0.75, 'சுவையான': 0.85, 'ಸ್ವಚ್ಛವಾಗಿತ್ತು': 0.78, 'ಸ್ವಚ್ಛವಾಗಿದೆ': 0.78,
  'ರುಚಿಕರ': 0.85, 'ರುಚಿಯಾಗಿತ್ತು': 0.85, 'വൃത്തിയുള്ളതായിരുന്നു': 0.78, 'വൃത്തിയുള്ള': 0.75, 'രുചികരം': 0.85,
  'രുചികരമായ': 0.85,
};

const NEGATIVE_WORDS: Record<string, number> = {
  horrible: -0.95, terrible: -0.95, awful: -0.92, worst: -0.95, pathetic: -0.92,
  useless: -0.9, garbage: -0.95, trash: -0.95, junk: -0.9, broken: -0.88,
  defective: -0.88, faulty: -0.85, damaged: -0.82, dead: -0.9, bad: -0.75,
  poor: -0.78, weak: -0.68, slow: -0.68, sluggish: -0.72, laggy: -0.78,
  lag: -0.72, lags: -0.72, lagging: -0.75, hangs: -0.78, hanging: -0.78,
  freezes: -0.78, crash: -0.82, crashes: -0.82, crashing: -0.82, bug: -0.62,
  bugs: -0.65, buggy: -0.75, drain: -0.7, drains: -0.75, draining: -0.75,
  overheats: -0.85, overheating: -0.85, overheat: -0.82, hot: -0.62,
  expensive: -0.6, overpriced: -0.78, disappointing: -0.82, disappointed: -0.82,
  disappointment: -0.82, frustrating: -0.82, frustrated: -0.82, annoying: -0.72,
  angry: -0.85, furious: -0.9, rude: -0.82, unhelpful: -0.78, late: -0.65,
  delayed: -0.72, delay: -0.68, dirty: -0.82, stale: -0.78, cold: -0.5,
  bland: -0.65, noisy: -0.65, blurry: -0.75, grainy: -0.68, dim: -0.62,
  cheap: -0.55, fragile: -0.68, flimsy: -0.72, heavy: -0.45, bulky: -0.5,
  confusing: -0.68, complicated: -0.62, scam: -0.98, fake: -0.95, hate: -0.9,
  regret: -0.85, waste: -0.88, terrible_emoji: -0.82, fear_emoji: -0.55,
  unreliable: -0.8, uncomfortable: -0.72, sucks: -0.9, issue: -0.52, issues: -0.55,
  problem: -0.62, problems: -0.65, dies: -0.78, dying: -0.78,
  // Hindi / Hinglish / Marathi
  खराब: -0.82, घटिया: -0.9, बेकार: -0.88, बकवास: -0.92, धीमा: -0.72,
  गंदा: -0.82, टूटा: -0.85, निराश: -0.82, निराशाजनक: -0.88, गुस्सा: -0.85,
  महंगा: -0.62, देरी: -0.68, देर: -0.66, समस्या: -0.68, दिक्कत: -0.68, हैंग: -0.78,
  कम: -0.42, खत्म: -0.65, बेड: -0.72, कमजोर: -0.7,
  kharab: -0.82, bekar: -0.88, bekaar: -0.88, faltu: -0.8, bakwas: -0.92, ghatiya: -0.9, dhima: -0.7,
  ganda: -0.82, mehnga: -0.6, pareshan: -0.75,
  // Telugu / Te-En
  చెత్త: -0.9, చెడ్డ: -0.85, చెడ్డగా: -0.85, బాగాలేదు: -0.8, బాలేదు: -0.78,
  నిరాశ: -0.82, నెమ్మదిగా: -0.72, దారుణంగా: -0.92, దారుణం: -0.92,
  నాసిరకంగా: -0.86, నాసిరకం: -0.86, సమస్య: -0.68, డ్రైన్: -0.75, వేడెక్కుతోంది: -0.84,
  ఎక్కువ: -0.45, ఆలస్యంగా: -0.72, ఆలస్యం: -0.7, అయిపోతుంది: -0.55,
  baledu: -0.78, baledhu: -0.78, chetta: -0.9, chedda: -0.85, cheddaga: -0.85, ledhu: -0.35,
  // Tamil
  மோசம்: -0.88, மோசமான: -0.88, மோசமாக: -0.88, வீண்: -0.85, மெதுவான: -0.72,
  ஏமாற்றம்: -0.82, ஏமாற்றமளிக்கும்: -0.85, குறைகிறது: -0.62, சூடாகுது: -0.8,
  சூடாகிறது: -0.8, அதிகம்: -0.42, தாமதமாக: -0.72, தாமதம்: -0.7, பிரச்சனை: -0.72,
  // Kannada
  ಕೆಟ್ಟ: -0.85, ಕೆಟ್ಟದಾಗಿದೆ: -0.88, ಕಳಪೆ: -0.84, ಕಳಪೆಯಾಗಿದೆ: -0.86, ನಿರಾಶೆ: -0.82,
  ಖಾಲಿಯಾಗುತ್ತದೆ: -0.78, ನಿಧಾನ: -0.72, ತಿರಸ್ಕರಿಸಿದರು: -0.8, ನೀಡಿಲ್ಲ: -0.7,
  ಸಮಸ್ಯೆ: -0.7, ದುಬಾರಿ: -0.62, ಚೆನ್ನಾಗಿಲ್ಲ: -0.8, ತಡವಾಗಿ: -0.7,
  // Malayalam
  മോശം: -0.85, മോശമാണ്: -0.86, നിരാശ: -0.82, സാവധാനം: -0.74, സാവധാനത്തിലാണ്: -0.76,
  ചൂടാകുന്നു: -0.82, വൈകി: -0.7, നല്ലതല്ല: -0.8, തീരുന്നു: -0.72, നിൽക്കുന്നില്ല: -0.78, പ്രശ്നം: -0.7, വിലക്കൂടുതൽ: -0.65,
  // Bengali
  খারাপ: -0.82, বাজে: -0.85, হতাশ: -0.8,
  // Urdu
  خراب: -0.82, بیکار: -0.88, مایوس: -0.82,
  // v2.4.0: common product/hospitality review opinion words (VADER-informed valences)
  inaccurate: -0.75, leaking: -0.78, leaks: -0.75, ignored: -0.7, broke: -0.8, disgusting: -0.92,
  wrong: -0.7, sticky: -0.65, crushed: -0.8, shattered: -0.85, degrade: -0.65, degrades: -0.65, loose: -0.55,
  died: -0.82, refused: -0.7, inattentive: -0.72, unsatisfactory: -0.78, torn: -0.72, missing: -0.65,
  rash: -0.6, cramped: -0.6, lack: -0.5, lacks: -0.55, lacking: -0.55, buzzing: -0.6, crackling: -0.62,
  restarting: -0.7, restarts: -0.7, unresponsive: -0.78, glitchy: -0.75, scratched: -0.7, dented: -0.7,
  unprofessional: -0.8, filthy: -0.9, smelly: -0.78, stinks: -0.8, soggy: -0.7, overcooked: -0.7,
  undercooked: -0.75, burnt: -0.7, salty: -0.45, greasy: -0.6, pricey: -0.45, lost: -0.65, mediocre: -0.45,
  meh: -0.3, washed: -0.3, 'असभ्य': -0.82, 'बदतमीज': -0.85, 'गंदे': -0.8, 'ठंडा': -0.4, 'మురికి': -0.8,
  'அழுக்கு': -0.8, 'ಕೊಳಕು': -0.8, 'വൃത്തികെട്ട': -0.82,
};

const NEUTRAL_WORDS = new Set([
  'average', 'okay', 'ok', 'decent', 'mediocre', 'fine', 'acceptable', 'moderate',
  'standard', 'normal', 'ordinary', 'usable', 'fair', 'nothing special', 'passable',
  'so-so', 'meh', 'middle', 'alright', 'manageable', 'average_emoji',
  'ठीक', 'सामान्य', 'औसत', 'ঠিক', 'సాధారణం', 'సగటు', 'సరిపోతుంది', 'பரவாயில்லை',
  'சாதாரணம்', 'ಸಾಧಾರಣ', 'സാധാരണ', 'مناسب', 'theek', 'thik', 'parledu', 'parledhu',
]);

const NEGATION_WORDS = new Set([
  'not', "n't", 'never', 'no', 'neither', 'nor', 'hardly', 'barely', 'without', 'scarcely',
  'nothing', 'none', 'nowhere',
  'नहीं', 'ना', 'मत', 'nahi', 'nhi', 'नाही',
  'కాదు', 'లేదు', 'లేవు', 'ఇல்லை', 'இல்லை', 'அல்ல', 'ಇಲ್ಲ', 'അല്ല', 'നല്ലതല്ല',
  'না', 'নয়', 'نہیں',
]);

const INTENSIFIERS: Record<string, number> = {
  very: 1.3, extremely: 1.45, really: 1.25, super: 1.25, incredibly: 1.4,
  absolutely: 1.4, totally: 1.3, completely: 1.3, quite: 1.12, highly: 1.3,
  so: 1.2, too: 1.2, way: 1.2, pretty: 1.1, awfully: 1.35, horribly: 1.4,
  terribly: 1.4, exceptionally: 1.45, remarkably: 1.35,
  बहुत: 1.3, बेहद: 1.4, काफी: 1.15, చాలా: 1.3, மிகவும்: 1.3, மிக: 1.3, மிகச்: 1.3,
  ತುಂಬಾ: 1.3, വളരെ: 1.3, খুব: 1.3, بہت: 1.3, bahut: 1.3, bohot: 1.3, chala: 1.3,
  romba: 1.3, tumba: 1.3, valare: 1.3,
};

const DIMINISHERS: Record<string, number> = {
  slightly: 0.65, somewhat: 0.7, bit: 0.7, little: 0.7, mildly: 0.65,
  partially: 0.65, kind: 0.75, barely: 0.55, थोड़ा: 0.7, సற்று: 0.7, சற்று: 0.7,
};

// Multi-word phrase overrides (scored BEFORE single words, longest-first!)
const PHRASE_SENTIMENTS: Array<{ phrase: string; score: number; polarity: AspectSentimentLabel }> = [
  // Negative failure / drain / heating / hang phrases
  { phrase: 'drains way too fast', score: -0.9, polarity: 'negative' },
  { phrase: 'drains too fast', score: -0.88, polarity: 'negative' },
  { phrase: 'drains very fast', score: -0.88, polarity: 'negative' },
  { phrase: 'drains so fast', score: -0.86, polarity: 'negative' },
  { phrase: 'drains fast', score: -0.85, polarity: 'negative' },
  { phrase: 'drains quickly', score: -0.85, polarity: 'negative' },
  { phrase: 'drains rapidly', score: -0.85, polarity: 'negative' },
  { phrase: 'drain fast', score: -0.84, polarity: 'negative' },
  { phrase: 'dies too fast', score: -0.88, polarity: 'negative' },
  { phrase: 'dies quickly', score: -0.86, polarity: 'negative' },
  { phrase: 'dies fast', score: -0.85, polarity: 'negative' },
  { phrase: 'runs out quickly', score: -0.82, polarity: 'negative' },
  { phrase: 'runs out fast', score: -0.82, polarity: 'negative' },
  { phrase: 'hangs a lot', score: -0.86, polarity: 'negative' },
  { phrase: 'lags a lot', score: -0.84, polarity: 'negative' },
  { phrase: 'freezes a lot', score: -0.84, polarity: 'negative' },
  { phrase: 'crashes a lot', score: -0.86, polarity: 'negative' },
  { phrase: 'heats up quickly', score: -0.84, polarity: 'negative' },
  { phrase: 'heats up fast', score: -0.84, polarity: 'negative' },
  { phrase: 'heats up', score: -0.78, polarity: 'negative' },
  { phrase: 'gets very hot', score: -0.85, polarity: 'negative' },
  { phrase: 'gets too hot', score: -0.86, polarity: 'negative' },
  { phrase: 'gets hot', score: -0.78, polarity: 'negative' },
  { phrase: 'charges slowly', score: -0.78, polarity: 'negative' },
  { phrase: 'charges very slow', score: -0.82, polarity: 'negative' },
  { phrase: 'very slow', score: -0.82, polarity: 'negative' },
  { phrase: 'too slow', score: -0.8, polarity: 'negative' },
  { phrase: 'not worth', score: -0.82, polarity: 'negative' },
  { phrase: 'waste of money', score: -0.92, polarity: 'negative' },
  { phrase: 'stopped working', score: -0.9, polarity: 'negative' },
  { phrase: 'does not work', score: -0.88, polarity: 'negative' },
  { phrase: "doesn't work", score: -0.88, polarity: 'negative' },
  { phrase: 'did not last', score: -0.8, polarity: 'negative' },
  { phrase: "didn't last", score: -0.8, polarity: 'negative' },
  { phrase: 'not good', score: -0.68, polarity: 'negative' },
  { phrase: 'not great', score: -0.55, polarity: 'negative' },
  { phrase: 'not fast', score: -0.62, polarity: 'negative' },
  { phrase: 'no solution', score: -0.78, polarity: 'negative' },
  { phrase: 'battery life is short', score: -0.8, polarity: 'negative' },
  { phrase: 'connection drops', score: -0.75, polarity: 'negative' },
  { phrase: 'keeps dropping', score: -0.78, polarity: 'negative' },
  { phrase: 'keeps restarting', score: -0.82, polarity: 'negative' },
  { phrase: 'could be improved', score: -0.35, polarity: 'negative' },
  { phrase: 'needs improvement', score: -0.45, polarity: 'negative' },
  { phrase: 'never showed up', score: -0.8, polarity: 'negative' },
  { phrase: 'did not respond', score: -0.72, polarity: 'negative' },
  { phrase: 'no response', score: -0.72, polarity: 'negative' },
  { phrase: 'took forever', score: -0.75, polarity: 'negative' },
  { phrase: 'ahead of schedule', score: 0.72, polarity: 'positive' },
  { phrase: 'before schedule', score: 0.7, polarity: 'positive' },
  { phrase: 'top notch', score: 0.9, polarity: 'positive' },
  { phrase: 'melted in', score: 0.6, polarity: 'positive' },
  { phrase: 'battery life is too short', score: -0.84, polarity: 'negative' },
  { phrase: 'short battery life', score: -0.8, polarity: 'negative' },
  { phrase: 'battery is short', score: -0.75, polarity: 'negative' },
  { phrase: 'does not last', score: -0.8, polarity: 'negative' },
  { phrase: "doesn't last", score: -0.8, polarity: 'negative' },
  { phrase: 'could be better', score: -0.25, polarity: 'neutral' },
  { phrase: 'nothing special', score: 0.0, polarity: 'neutral' },
  // Positive phrases
  { phrase: 'value for money', score: 0.85, polarity: 'positive' },
  { phrase: 'not bad', score: 0.45, polarity: 'positive' },
  { phrase: 'no issues', score: 0.68, polarity: 'positive' },
  { phrase: 'no problem', score: 0.65, polarity: 'positive' },
  { phrase: 'zero lag', score: 0.82, polarity: 'positive' },
  { phrase: 'lasts all day', score: 0.85, polarity: 'positive' },
  { phrase: 'crystal clear', score: 0.88, polarity: 'positive' },
  { phrase: 'easy to use', score: 0.78, polarity: 'positive' },
  { phrase: 'worth every penny', score: 0.92, polarity: 'positive' },
  { phrase: 'on time', score: 0.72, polarity: 'positive' },
  { phrase: 'fast charging', score: 0.76, polarity: 'positive' },
  { phrase: 'paisa wasool', score: 0.86, polarity: 'positive' },
  { phrase: 'bahut accha', score: 0.85, polarity: 'positive' },
  { phrase: 'bahut kharab', score: -0.88, polarity: 'negative' },
  { phrase: 'chala bagundi', score: 0.88, polarity: 'positive' },
  { phrase: 'chala baledu', score: -0.85, polarity: 'negative' },
  // Hindi aspect-aware phrases
  { phrase: 'जल्दी खत्म हो जाती', score: -0.86, polarity: 'negative' },
  { phrase: 'जल्दी खत्म हो जाता', score: -0.86, polarity: 'negative' },
  { phrase: 'जल्दी खत्म', score: -0.84, polarity: 'negative' },
  { phrase: 'बहुत देर से', score: -0.8, polarity: 'negative' },
  { phrase: 'देर से', score: -0.72, polarity: 'negative' },
  { phrase: 'खत्म हो जाती', score: -0.78, polarity: 'negative' },
  { phrase: 'खत्म हो जाता', score: -0.78, polarity: 'negative' },
  { phrase: 'आधा दिन भी नहीं चलता', score: -0.88, polarity: 'negative' },
  { phrase: 'कोई समाधान नहीं', score: -0.82, polarity: 'negative' },
  { phrase: 'बहुत आवाज करता', score: -0.72, polarity: 'negative' },
  { phrase: 'थोड़ा कम है', score: -0.55, polarity: 'negative' },
  { phrase: 'बहुत खराब', score: -0.88, polarity: 'negative' },
  { phrase: 'बहुत निराशाजनक', score: -0.9, polarity: 'negative' },
  { phrase: 'बहुत ज्यादा', score: -0.55, polarity: 'negative' },
  { phrase: 'बहुत शानदार', score: 0.92, polarity: 'positive' },
  { phrase: 'बहुत बेहतरीन', score: 0.92, polarity: 'positive' },
  { phrase: 'बहुत अच्छा', score: 0.85, polarity: 'positive' },
  { phrase: 'बहुत अच्छी', score: 0.85, polarity: 'positive' },
  { phrase: 'बहुत साफ', score: 0.78, polarity: 'positive' },
  { phrase: 'बहुत दमदार', score: 0.86, polarity: 'positive' },
  // Telugu aspect-aware phrases
  { phrase: 'త్వరగా డ్రైన్ అవుతోంది', score: -0.88, polarity: 'negative' },
  { phrase: 'త్వరగా డ్రైన్', score: -0.85, polarity: 'negative' },
  { phrase: 'త్వరగా అయిపోతుంది', score: -0.86, polarity: 'negative' },
  { phrase: 'చాలా చెడ్డగా ఉంది', score: -0.9, polarity: 'negative' },
  { phrase: 'చాలా చెడ్డగా', score: -0.88, polarity: 'negative' },
  { phrase: 'చాలా ఎక్కువ', score: -0.6, polarity: 'negative' },
  { phrase: 'దారుణంగా పెరిగింది', score: -0.92, polarity: 'negative' },
  { phrase: 'అద్భుతంగా ఉంది', score: 0.92, polarity: 'positive' },
  { phrase: 'చాలా బాగుంది', score: 0.88, polarity: 'positive' },
  { phrase: 'చాలా స్పష్టంగా', score: 0.8, polarity: 'positive' },
  { phrase: 'చాలా రుచిగా', score: 0.86, polarity: 'positive' },
  { phrase: 'చాలా ఆహ్లాదకరంగా', score: 0.86, polarity: 'positive' },
  // Tamil aspect-aware phrases
  { phrase: 'மிக வேகமாக குறைகிறது', score: -0.88, polarity: 'negative' },
  { phrase: 'வேகமாக குறைகிறது', score: -0.84, polarity: 'negative' },
  { phrase: 'அரை நாள் கூட நீடிக்கவில்லை', score: -0.88, polarity: 'negative' },
  { phrase: 'மிக மோசமாக', score: -0.9, polarity: 'negative' },
  { phrase: 'மிக மோசம்', score: -0.9, polarity: 'negative' },
  { phrase: 'நன்றாக உள்ளது', score: 0.8, polarity: 'positive' },
  { phrase: 'நன்றாக இல்லை', score: -0.8, polarity: 'negative' },
  { phrase: 'மிகச் சுவையாக', score: 0.86, polarity: 'positive' },
  { phrase: 'சற்று அதிகம்', score: -0.52, polarity: 'negative' },
  // Kannada aspect-aware phrases
  { phrase: 'ಬೇಗನೆ ಖಾಲಿಯಾಗುತ್ತದೆ', score: -0.86, polarity: 'negative' },
  { phrase: 'ತುಂಬಾ ಕೆಟ್ಟದಾಗಿದೆ', score: -0.92, polarity: 'negative' },
  { phrase: 'ತುಂಬಾ ಕಳಪೆಯಾಗಿದೆ', score: -0.9, polarity: 'negative' },
  { phrase: 'ಉತ್ತಮವಾಗಿರಬೇಕಿತ್ತು', score: -0.55, polarity: 'negative' },
  { phrase: 'ಬಾಕ್ಸ್‌ನಲ್ಲಿ ನೀಡಿಲ್ಲ', score: -0.65, polarity: 'negative' },
  { phrase: 'ಅತ್ಯುತ್ತಮವಾಗಿದೆ', score: 0.94, polarity: 'positive' },
  { phrase: 'ಅದ್ಭುತವಾಗಿದೆ', score: 0.92, polarity: 'positive' },
  // Malayalam aspect-aware phrases
  { phrase: 'വേഗത്തിൽ തീരുന്നു', score: -0.86, polarity: 'negative' },
  { phrase: 'ചാർജ് നിൽക്കുന്നില്ല', score: -0.85, polarity: 'negative' },
  { phrase: 'വളരെ സാവധാനത്തിലാണ്', score: -0.86, polarity: 'negative' },
  { phrase: 'പെട്ടെന്ന് ചൂടാകുന്നു', score: -0.86, polarity: 'negative' },
  { phrase: 'മികച്ചതാണ്', score: 0.88, polarity: 'positive' },
  { phrase: 'നല്ലതാണ്', score: 0.78, polarity: 'positive' },
];

// ---------------------------------------------------------------------------
// 5. Emotion Lexicon (11 Target Emotions + Unknown, expanded multilingual)
// ---------------------------------------------------------------------------
const EMOTION_LEXICON: Record<Exclude<EmotionLabel, 'Unknown'>, string[]> = {
  Satisfaction: [
    'satisfied', 'worth', 'solid', 'reliable', 'value', 'meets expectations', 'good',
    'decent', 'comfortable', 'works well', 'no issues', 'no problem', 'smooth', 'happy with',
    'crisp', 'clear', 'bright', 'nice', 'clean', 'sharp', 'responsive', 'fast charging',
    'lasts all day', 'on time', 'well built', 'sturdy', 'affordable', 'reasonable', 'fresh',
    'accurate', 'pristine', 'secure', 'effortless', 'rapid', 'polite', 'attentive', 'cozy',
    'prompt', 'helpful', 'spacious', 'quiet', 'efficient', 'useful', 'neat', 'tidy', 'will visit again',
    'संतुष्ट', 'अच्छा', 'अच्छी', 'साफ', 'पैसा वसूल', 'सही', 'सुरक्षित', 'समय पर', 'प्रीमियम', 'हल्का', 'wasool', 'accha', 'badhiya',
    'సంతృప్తి', 'బాగుంది', 'స్పష్టంగా', 'మంచిది', 'bagundi',
    'திருப்தி', 'நல்ல', 'நன்றாக', 'நன்று', 'சிறப்பு',
    'ತೃಪ್ತಿ', 'ಚೆನ್ನಾಗಿದೆ', 'ಸುಧಾರಿಸಿದೆ', 'ಸರಿ', 'ಒಳ್ಳೆಯ',
    'തൃപ്തി', 'നല്ലത്', 'നല്ലതാണ്', 'നല്ല',
    'সন্তুষ্ট', 'ভালো', 'مطمئن', 'اچھا',
  ],
  Happiness: [
    'happy', 'glad', 'pleased', 'delighted', 'love', 'loved', 'loving', 'wonderful', 'great',
    'fantastic', 'awesome', 'joy', 'smile', 'delicious', 'tasty', 'gorgeous', 'impressed',
    'impressive', 'enjoyed', 'enjoy', 'best', 'romantic', 'warm', 'welcoming', 'excellent_emoji', 'khush',
    'खुश', 'आनंद', 'पसंद', 'बढ़िया', 'बेहतरीन', 'दमदार', 'स्वादिष्ट', 'जीवंत',
    'సంతోషం', 'రుచిగా', 'ఆహ్లాదకరంగా',
    'மகிழ்ச்சி', 'சுவையாக', 'அழகாக்கியுள்ளது',
    'ಖುಷಿ', 'ಸೊಗಸಾಗಿದೆ',
    'സന്തോഷം', 'മനോഹരം', 'രുചികരം',
    'খুশি', 'خوش',
  ],
  Excitement: [
    'amazing', 'excited', 'stunning', 'incredible', 'unbelievable', 'wow', 'blown away',
    'brilliant', 'superb', 'outstanding', 'mind blowing', 'must buy', 'phenomenal',
    'fabulous', 'exceptional', 'extraordinary', 'top notch', 'super', 'mast',
    'spectacular', 'impeccable', 'lightning fast', 'flawless', 'perfect', 'gorgeous',
    'शानदार', 'लाजवाब', 'अद्भुत', 'जबरदस्त', 'मस्त', 'zabardast',
    'అద్భుతం', 'అద్భుతంగా', 'సూపర్', 'ఉత్తమం', 'అసாதாரణ', 'అదిరిపోయింది', 'adbhutam',
    'அருமை', 'அருமையான', 'சூப்பர்', 'அற்புதம்',
    'ಅದ್ಭುತ', 'ಅದ್ಭುತವಾಗಿದೆ', 'ಅತ್ಯುತ್ತಮ', 'ಅತ್ಯುತ್ತಮವಾಗಿದೆ', 'ಸೂಪರ್',
    'അത്യുഗ്രൻ', 'അടിപൊളി', 'മികച്ച', 'മികച്ചതാണ്', 'ഗംഭീരം', 'സൂപ്പർ',
    'দারুণ', 'চমৎকার', 'بہترین', 'شاندار',
  ],
  Trust: [
    'trust', 'trusted', 'reliable', 'durable', 'genuine', 'authentic', 'recommend',
    'recommended', 'faithful', 'sturdy', 'warranty', 'dependable', 'consistent',
    'quality is great', 'build quality', 'original', 'solid build',
    'भरोसा', 'विश्वास', 'అసలు', 'నమ్మకం', 'நம்பிக்கை', 'ನಂಬಿಕೆ', 'വിശ്വാസം', 'বিশ্বাস', 'اعتماد',
  ],
  Frustration: [
    'frustrating', 'frustrated', 'annoying', 'annoyed', 'irritating', 'drain', 'drains',
    'draining', 'drains fast', 'drains too fast', 'lag', 'lagging', 'laggy', 'hang', 'hangs',
    'hanging', 'crash', 'crashes', 'crashed', 'keeps crashing', 'freeze', 'freezes', 'bug',
    'bugs', 'buggy', 'delay', 'delayed', 'late', 'stuck', 'heating', 'overheating', 'overheat',
    'gets hot', 'heats up', 'slow', 'sluggish', 'wait', 'waiting', 'noise', 'noisy',
    'problem', 'issue', 'issues', 'stops working', 'stopped working',
    'restarting', 'drops', 'disconnects', 'leaking', 'cramped', 'took nearly', 'took too long',
    'परेशान', 'झंझट', 'समस्या', 'हैंग', 'धीमा', 'धीमी', 'देरी', 'जल्दी खत्म', 'आवाज', 'खामियां', 'pareshan',
    'విసుగు', 'సమస్య', 'డ్రైన్', 'వేడెక్కుతోంది', 'నెమ్మదిగా',
    'சலிப்பு', 'குறைகிறது', 'சூடாகுது', 'பிரச்சனை', 'மெதுவான',
    'ಕಿರಿಕಿರಿ', 'ಖಾಲಿಯಾಗುತ್ತದೆ', 'ಸಮಸ್ಯೆ', 'ನಿಧಾನ',
    'വിരസത', 'തീരുന്നു', 'ചൂടാകുന്നു', 'നിൽക്കുന്നില്ല', 'സാവധാനത്തിലാണ്', 'പ്രശ്നം',
    'বিরক্ত', 'پریشان',
  ],
  Anger: [
    'angry', 'furious', 'outraged', 'horrible', 'terrible', 'pathetic', 'scam', 'fraud',
    'fake', 'garbage', 'trash', 'junk', 'worst', 'hate', 'rude', 'unacceptable', 'cheated',
    'unhelpful', 'rejected', 'denied', 'awful', 'sucks', 'disgusting', 'gross', 'filthy',
    'ignored', 'refused', 'unhygienic', 'dirty', 'stale', 'hair in', 'terrible_emoji',
    'गुस्सा', 'बकवास', 'घटिया', 'खराब', 'बेकार', 'कोई समाधान नहीं',
    'కోపం', 'చెత్త', 'చెడ్డగా', 'దారుణంగా', 'నాసిరకంగా',
    'கோபம்', 'மோசம்', 'மோசமாக', 'மோசமான', 'வீண்',
    'ಕೋಪ', 'ಕೆಟ್ಟ', 'ಕೆಟ್ಟದಾಗಿದೆ', 'ಕಳಪೆ', 'ಕಳಪೆಯಾಗಿದೆ', 'ತಿರಸ್ಕರಿಸಿದರು',
    'ദേഷ്യം', 'മോശം', 'മോശമാണ്',
    'রাগ', 'খারাপ', 'বাজে', 'غصہ', 'خراب',
  ],
  Disappointment: [
    'disappointed', 'disappointing', 'disappointment', 'expected better', 'not worth',
    'letdown', 'let down', 'regret', 'poor', 'underwhelming', 'overpriced', 'expensive',
    'bad', 'weak', 'waste of money', 'mediocre', 'not good', 'not great', 'fails', 'failed',
    'broken', 'defective', 'faulty', 'damaged', 'bloatware', 'not included', 'missing',
    'lack', 'lacks', 'could be improved', 'needs improvement', 'subpar', 'below average',
    'निराश', 'निराशाजनक', 'महंगा', 'कम है', 'खराब',
    'నిరాశ', 'బాలేదు', 'బాగాలేదు', 'ఎక్కువ', 'ధర', 'డ్యామేజ్', 'baledu',
    'ஏமாற்றம்', 'ஏமாற்றமளிக்கும்', 'அதிகம்', 'நீடிக்கவில்லை',
    'ನಿರಾಶೆ', 'ಉತ್ತಮವಾಗಿರಬೇಕಿತ್ತು', 'ನೀಡಿಲ್ಲ', 'ದುಬಾರಿ',
    'നിരാശ', 'വിലക്കൂടുതൽ',
    'হতাশ', 'مایوس',
  ],
  Sadness: [
    'sad', 'unhappy', 'sorry', 'upset', 'heartbroken', 'unfortunately', 'depressing',
    'miserable', 'broke', 'dead', 'stopped', 'दुखी', 'దుఃఖం', 'வருத்தம்', 'ದುಃಖ', 'ദുഃഖം', 'দুঃখিত',
  ],
  Confusion: [
    'confused', 'confusing', 'complicated', 'unclear', 'hard to understand', 'weird',
    'strange', 'unsure', 'mixed', 'why', 'how come', '?', 'समझ नहीं', 'అర్థం కావడం లేదు',
    'குழப்பம்', 'ಗೊಂದಲ', 'ആശയക്കുഴപ്പം', 'বিভ্রান্ত',
  ],
  Fear: [
    'fear', 'afraid', 'worried', 'scared', 'unsafe', 'danger', 'dangerous', 'risk',
    'explode', 'spark', 'shock', 'burn', 'burning', 'concern', 'concerned', 'fear_emoji',
    'डर', 'खतरा', 'భయం', 'பயம்', 'ಭಯ', 'ഭയം', 'ভয়', 'خوف',
  ],
  Indifference: [
    'average', 'okay', 'ok', 'meh', 'ordinary', 'nothing special', 'fine',
    'passable', 'alright', 'so-so', 'normal', 'standard', 'acceptable', 'average_emoji',
    'सामान्य', 'औसत', 'ঠিক', 'సాధారణం', 'சாதாரணம்', 'பரவாயில்லை', 'ಸಾಧಾರಣ', 'സാധാരണ', 'parledu',
  ],
};

// ---------------------------------------------------------------------------
// Merge 7 international language packs (es, fr, de, pt, ar, zh, ja)
// ---------------------------------------------------------------------------
for (const def of ASPECT_TAXONOMY) {
  const extraKws = getInternationalAspectKeywords(def.aspect);
  if (extraKws.length > 0) {
    const existing = new Set(def.keywords.map((k) => k.toLowerCase()));
    for (const kw of extraKws) {
      if (!existing.has(kw.toLowerCase())) {
        def.keywords.push(kw);
        existing.add(kw.toLowerCase());
      }
    }
  }
}
Object.assign(POSITIVE_WORDS, getAllInternationalPositiveWords());
Object.assign(NEGATIVE_WORDS, getAllInternationalNegativeWords());
for (const w of getAllInternationalNeutralWords()) NEUTRAL_WORDS.add(w);
for (const w of getAllInternationalNegations()) NEGATION_WORDS.add(w);
const POST_NEGATION_SET = new Set([
  'nahi', 'nhi', 'नहीं', 'नाही', 'ledhu', 'ledu', 'లేదు', 'இல்லை', 'ಇಲ್ಲ', 'ना', 'নয়', 'نہیں',
  ...getAllInternationalPostNegations(),
]);
Object.assign(INTENSIFIERS, getAllInternationalIntensifiers());
Object.assign(DIMINISHERS, getAllInternationalDiminishers());
for (const p of getAllInternationalPhrases()) PHRASE_SENTIMENTS.push(p);
for (const emo of Object.keys(EMOTION_LEXICON) as Array<Exclude<EmotionLabel, 'Unknown'>>) {
  const extra = getAllInternationalEmotionCues(emo);
  if (extra.length > 0) EMOTION_LEXICON[emo].push(...extra);
}

// ---------------------------------------------------------------------------
// 6. Clause Segmentation (Preserves contrast boundaries incl. CJK + intl!)
// ---------------------------------------------------------------------------
const INTL_CLAUSE_WORD_MARKERS = getAllInternationalClauseMarkers()
  .filter((m) => /^[a-zà-ÿ\s]+$/i.test(m))
  .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');
const INTL_CLAUSE_NONLATIN_MARKERS = getAllInternationalClauseMarkers()
  .filter((m) => !/^[a-zà-ÿ\s]+$/i.test(m))
  .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');

const CLAUSE_SPLIT_RE = new RegExp(
  `(?<=[.!?।;\\n。！？；])` +
    `|\\s*(?:,\\s*(?=(?:but|however|although|though|yet|whereas|while|except|still|unfortunately|${INTL_CLAUSE_WORD_MARKERS}|and\\s+(?:the|my|its|it|their|battery|camera|display|screen|sound|charging|heating|delivery|price|service|quality|food|room|build|software|performance)\\b))` +
    `|[，,、]?\\s*(?:${INTL_CLAUSE_NONLATIN_MARKERS})\\s*` +
    `|\\s+(?:लेकिन|परंतु|मगर|కానీ|ஆனால்|ಆದರೆ|പക്ഷേ|എന്നാൽ|কিন্তু|لیکن)\\s+` +
    `|\\s+\\b(?:but|however|although|though|yet|whereas|except|lekin|magar|parantu|kaani|kani|kintu|aanaal|aana|pakshe|aadare|ennaal|ennal|${INTL_CLAUSE_WORD_MARKERS})\\b\\s*` +
    `|(?<=\\b(?:hai|hain|he|tha|thi|the|h)),?\\s+(?:par|pr)\\b\\s*` +
    `|\\s+\\band\\s+(?=(?:the|my|its|battery|camera|display|screen|sound|charging|heating|delivery|price|service|quality|food|room|build|software|performance)\\b))`,
  'i'
);

export function segmentClauses(text: string): string[] {
  if (!text || !text.trim()) return [];
  const rawParts = text.split(CLAUSE_SPLIT_RE);
  const clauses: string[] = [];
  for (const p of rawParts) {
    const cleaned = p.replace(/^[,;:\-–—，；：\s]+|[,;:\-–—，；：\s]+$/g, '').trim();
    if (cleaned.length >= 2) {
      clauses.push(cleaned);
    }
  }
  return clauses.length > 0 ? clauses : [text.trim()];
}

// ---------------------------------------------------------------------------
// 7. Tokenization helper (Unicode-aware + zh/ja no-space segmentation)
// ---------------------------------------------------------------------------
function tokenizeClause(clause: string, langCode?: string): string[] {
  const baseLang = (langCode || '').split('-')[0];
  if (baseLang === 'zh' || baseLang === 'ja' || /[\u3040-\u30FF\u4E00-\u9FFF]/.test(clause)) {
    const segLang = baseLang === 'ja' || /[\u3040-\u30FF]/.test(clause) ? 'ja' : 'zh';
    return segmentNoSpaceText(clause.toLowerCase(), segLang);
  }
  return (clause.toLowerCase().match(/[\p{L}\p{M}\p{N}'_-]+/gu) ?? []).filter(Boolean);
}

// ---------------------------------------------------------------------------
// 8. Clause-level Sentiment Scorer (Strictly text-only)
// ---------------------------------------------------------------------------
const SORTED_PHRASE_SENTIMENTS = [...PHRASE_SENTIMENTS].sort(
  (a, b) => b.phrase.length - a.phrase.length
);

function lookupLexiconToken(tok: string): { score: number | null; isNeutral: boolean } {
  const candidates = [tok, stripIndicSuffix(tok)];
  // Spanish/Portuguese gender & plural variants (sucia -> sucio, buenas -> bueno) for Latin-script tokens
  if (tok.length > 3 && /^[a-záéíóúñãõâêôç]+$/.test(tok)) {
    if (tok.endsWith('as')) candidates.push(tok.slice(0, -2) + 'o', tok.slice(0, -1));
    else if (tok.endsWith('os')) candidates.push(tok.slice(0, -1));
    else if (tok.endsWith('a')) candidates.push(tok.slice(0, -1) + 'o');
    else if (tok.endsWith('s')) candidates.push(tok.slice(0, -1)); // French/English plurals: rapides -> rapide
  }
  for (const cand of candidates) {
    if (Object.prototype.hasOwnProperty.call(POSITIVE_WORDS, cand)) {
      return { score: POSITIVE_WORDS[cand], isNeutral: false };
    }
    if (Object.prototype.hasOwnProperty.call(NEGATIVE_WORDS, cand)) {
      return { score: NEGATIVE_WORDS[cand], isNeutral: false };
    }
    if (NEUTRAL_WORDS.has(cand)) {
      return { score: 0, isNeutral: true };
    }
  }
  return { score: null, isNeutral: false };
}

function scoreClause(clause: string): {
  score: number;
  sentiment: AspectSentimentLabel;
  confidence: number;
  opinions: OpinionMention[];
  opinionSpans: Array<[number, number]>;
  noOpinionFound: boolean;
} {
  const lower = clause.toLowerCase();
  const tokens = tokenizeClause(clause);
  const opinions: OpinionMention[] = [];
  let totalScore = 0;
  let signalCount = 0;
  let hasNeutralSignal = false;

  // Step A: Multi-word aspect-aware phrase matches (longest first!)
  const matchedSpans: Array<[number, number]> = [];
  for (const p of SORTED_PHRASE_SENTIMENTS) {
    const idx = lower.indexOf(p.phrase);
    if (idx !== -1) {
      const end = idx + p.phrase.length;
      if (matchedSpans.some(([s, e]) => idx < e && end > s)) continue;
      matchedSpans.push([idx, end]);
      totalScore += p.score;
      signalCount += 1;
      if (p.polarity === 'neutral') hasNeutralSignal = true;
      opinions.push({
        term: clause.slice(idx, end),
        polarity: p.polarity,
        score: p.score,
        start: idx,
        end,
        negated: p.phrase.startsWith('not ') || p.phrase.startsWith('no ') || p.phrase.startsWith('does not'),
        intensified: p.phrase.startsWith('very ') || p.phrase.includes(' too '),
      });
    }
  }

  // Step B: Token-level lexicon scoring with negation, intensifiers & Indic suffix stripping
  let searchOffset = 0;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const tokIdx = lower.indexOf(tok, searchOffset);
    if (tokIdx !== -1) searchOffset = tokIdx + tok.length;

    // Skip if already covered by multi-word phrase
    if (tokIdx !== -1 && matchedSpans.some(([s, e]) => tokIdx >= s && tokIdx < e)) {
      continue;
    }

    const hit = lookupLexiconToken(tok);
    const baseScore = hit.score;
    const isNeutralWord = hit.isNeutral;
    if (isNeutralWord) hasNeutralSignal = true;

    if (baseScore === null) continue;
    if (tokIdx !== -1) {
      matchedSpans.push([tokIdx, tokIdx + tok.length]);
    }

    // Check up to 3 tokens before for negation (e.g., "not very good")
    let negated = false;
    let mult = 1.0;
    let intensified = false;
    for (let j = Math.max(0, i - 3); j < i; j++) {
      const prev = tokens[j];
      if (NEGATION_WORDS.has(prev)) {
        negated = !negated;
      } else if (Object.prototype.hasOwnProperty.call(INTENSIFIERS, prev)) {
        mult = Math.max(mult, INTENSIFIERS[prev]);
        intensified = true;
      } else if (Object.prototype.hasOwnProperty.call(DIMINISHERS, prev)) {
        mult = Math.min(mult, DIMINISHERS[prev]);
      }
    }

    // Check 1-2 tokens after for Indic & Japanese post-positional negation
    for (let j = i + 1; j <= Math.min(tokens.length - 1, i + 2); j++) {
      const next = tokens[j];
      if (POST_NEGATION_SET.has(next)) {
        negated = true;
      }
    }

    let finalScore = baseScore * mult;
    if (negated && !isNeutralWord) {
      // Negating positive turns negative; negating strongly negative softens slightly toward neutral/pos
      finalScore = baseScore > 0 ? -Math.min(0.85, baseScore * 0.85) : Math.min(0.45, Math.abs(baseScore) * 0.45);
    } else if (negated && isNeutralWord) {
      finalScore = -0.35;
    }

    finalScore = Math.max(-1, Math.min(1, finalScore));
    totalScore += finalScore;
    signalCount += 1;

    const polarity: AspectSentimentLabel =
      finalScore >= 0.18 ? 'positive' : finalScore <= -0.18 ? 'negative' : 'neutral';

    const start = Math.max(0, tokIdx);
    const end = start + tok.length;
    opinions.push({
      term: tokIdx !== -1 ? clause.slice(start, end) : tok,
      polarity,
      score: Number(finalScore.toFixed(3)),
      start,
      end,
      negated,
      intensified,
    });
  }

  if (signalCount === 0) {
    return {
      score: 0,
      sentiment: 'neutral',
      confidence: 0.28,
      opinions: [],
      opinionSpans: [],
      noOpinionFound: true,
    };
  }

  // Smooth averaging bounded to [-1, 1]
  const avg = totalScore / Math.sqrt(signalCount);
  const score = Number(Math.max(-1, Math.min(1, avg)).toFixed(3));
  let sentiment: AspectSentimentLabel = 'neutral';
  if (score >= 0.18) sentiment = 'positive';
  else if (score <= -0.18) sentiment = 'negative';
  else sentiment = 'neutral';

  const confidence = Number(
    Math.min(
      0.96,
      Math.max(
        0.4,
        hasNeutralSignal && sentiment === 'neutral'
          ? 0.78
          : 0.48 + Math.min(0.44, Math.abs(score) * 0.42 + Math.min(signalCount, 3) * 0.06)
      )
    ).toFixed(3)
  );

  return { score, sentiment, confidence, opinions, opinionSpans: matchedSpans, noOpinionFound: false };
}

// ---------------------------------------------------------------------------
// 9. Aspect Mention Extraction (Taxonomy + Lightweight Dynamic Discovery)
// ---------------------------------------------------------------------------
const DISCOVERY_STOP = new Set([
  'the', 'this', 'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their',
  'product', 'item', 'thing', 'stuff', 'review', 'experience', 'overall', 'today',
  'day', 'week', 'month', 'year', 'time', 'times', 'lot', 'everything', 'nothing',
  'money', 'everyone', 'someone', 'anyone', 'device', 'phone', 'one',
]);

function matchesWholePhrase(lowerText: string, keyword: string): number {
  // For non-ASCII scripts, substring match is appropriate
  if (/[^\x00-\x7F]/.test(keyword)) {
    return lowerText.indexOf(keyword);
  }
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${escaped}\\b`, 'i');
  const m = re.exec(lowerText);
  return m ? m.index : -1;
}

function extractAspectsFromText(
  originalText: string,
  clauses: string[],
  domainPreference: TaxonomyDomain
): AspectMention[] {
  const mentions: AspectMention[] = [];
  const seenAspectInClause = new Set<string>();
  let globalCursor = 0;

  for (const clause of clauses) {
    const clauseStartInOrig = Math.max(0, originalText.indexOf(clause, globalCursor));
    if (clauseStartInOrig >= globalCursor) {
      globalCursor = clauseStartInOrig + clause.length;
    }

    const lowerClause = clause.toLowerCase();
    const clauseSentiment = scoreClause(clause);
    let foundInClause = false;

    for (const def of ASPECT_TAXONOMY) {
      // If a domain is explicitly selected (not 'auto'), still allow 'general' + 'ecommerce' cross-domain aspects
      if (
        domainPreference !== 'auto' &&
        def.domain !== domainPreference &&
        def.domain !== 'general' &&
        def.domain !== 'ecommerce'
      ) {
        continue;
      }

      // Sort keywords longest-first; suppress overloaded opinion/modifier keywords (e.g. "fast" in "drains too fast",
      // "clean" in "clean UI", "hot" in "gets hot") when they fall inside a matched opinion span.
      // True aspect-event terms ("hangs a lot", "heats up") remain eligible to anchor their aspect.
      const OPINION_OVERLOADED_KWS = new Set([
        'fast', 'smooth', 'snappy', 'bright', 'colors', 'colour', 'clean', 'dirty',
        'tasty', 'delicious', 'fresh', 'spicy', 'cheap', 'expensive', 'overpriced',
        'affordable', 'worth', 'heavy', 'lightweight', 'durable', 'sturdy', 'comfortable',
        'confusing', 'reliable', 'warm', 'hot', 'fake', 'original', 'genuine', 'broken',
        'defective', 'faulty', 'dead', 'damaged box', 'late delivery', 'fast delivery',
        'on time', 'fast charging', 'easy to use', 'user friendly',
      ]);
      let bestMatch: { kw: string; idx: number } | null = null;
      for (const kw of def.keywords) {
        const idx = matchesWholePhrase(lowerClause, kw);
        if (idx === -1) continue;
        const kwEnd = idx + kw.length;
        const overlapsOpinion = clauseSentiment.opinionSpans.some(
          ([os, oe]) => idx >= os && kwEnd <= oe
        );
        if (overlapsOpinion && OPINION_OVERLOADED_KWS.has(kw.toLowerCase())) {
          continue;
        }
        if (!bestMatch || kw.length > bestMatch.kw.length) {
          bestMatch = { kw, idx };
        }
      }

      if (bestMatch) {
        const key = `${def.aspect}::${clause.slice(0, 24)}`;
        if (seenAspectInClause.has(key)) continue;
        seenAspectInClause.add(key);
        foundInClause = true;

        const absStart = clauseStartInOrig + bestMatch.idx;
        const absEnd = absStart + bestMatch.kw.length;

        mentions.push({
          aspect: def.aspect,
          category: def.domain,
          domain: def.domain,
          matchedTerm: clause.slice(bestMatch.idx, bestMatch.idx + bestMatch.kw.length),
          clauseText: clause,
          sentiment: clauseSentiment.sentiment,
          score: clauseSentiment.score,
          confidence: clauseSentiment.confidence,
          evidenceStart: absStart,
          evidenceEnd: absEnd,
          opinions: clauseSentiment.opinions.map((op) => ({
            ...op,
            start: clauseStartInOrig + op.start,
            end: clauseStartInOrig + op.end,
          })),
          isDiscovered: false,
          method: 'clause_absa_taxonomy',
        });
      }
    }

    // Dynamic noun-pattern discovery for unseen aspects ("the X is amazing/horrible")
    if (!foundInClause && clauseSentiment.opinions.length > 0) {
      const pattern = /\b(?:the|my|its)\s+([a-z]{3,18})\s+(?:is|are|was|were|feels|seems|looks)\b/gi;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(clause)) !== null) {
        const candidate = match[1].toLowerCase();
        if (DISCOVERY_STOP.has(candidate)) continue;
        const label = candidate.charAt(0).toUpperCase() + candidate.slice(1);
        const absStart = clauseStartInOrig + match.index + match[0].toLowerCase().indexOf(candidate);
        mentions.push({
          aspect: label,
          category: 'discovered',
          domain: 'discovered',
          matchedTerm: match[1],
          clauseText: clause,
          sentiment: clauseSentiment.sentiment,
          score: clauseSentiment.score,
          confidence: Number(Math.max(0.35, clauseSentiment.confidence - 0.1).toFixed(3)),
          evidenceStart: absStart,
          evidenceEnd: absStart + candidate.length,
          opinions: clauseSentiment.opinions.map((op) => ({
            ...op,
            start: clauseStartInOrig + op.start,
            end: clauseStartInOrig + op.end,
          })),
          isDiscovered: true,
          method: 'clause_pattern_discovery',
        });
        break;
      }
    }
  }

  return mentions;
}

// ---------------------------------------------------------------------------
// 10. Emotion Inference (Text-derived, NO rating fallback)
// ---------------------------------------------------------------------------
export function applySentimentPriorEmotion(
  base: EmotionPrediction,
  sentiment: 'positive' | 'negative',
  emotionLabelSet: EmotionTaxonomyMode = '12-class'
): EmotionPrediction {
  const primary: EmotionLabel = sentiment === 'positive' ? 'Satisfaction' : 'Disappointment';
  const scores = { ...base.scores, Unknown: 0, [primary]: 1 } as Record<EmotionLabel, number>;
  const ekman = mapEmotionToEkman(primary, scores, '');
  return {
    ...base,
    primaryEmotion: primary,
    secondaryEmotions: [],
    scores,
    confidence: 0.4,
    uncertain: true,
    evidenceTerms: [],
    method: 'sentiment_prior',
    emotionLabelSet,
    ekmanEmotion: ekman.ekmanEmotion,
    ekmanScores: ekman.ekmanScores,
  };
}

export function inferEmotion(
  text: string,
  emotionLabelSet: EmotionTaxonomyMode = '12-class'
): EmotionPrediction {
  const lower = text.toLowerCase();
  const tokenStems = tokenizeClause(text).map(stripIndicSuffix);
  const scores: Record<EmotionLabel, number> = {
    Satisfaction: 0,
    Happiness: 0,
    Excitement: 0,
    Trust: 0,
    Frustration: 0,
    Anger: 0,
    Disappointment: 0,
    Sadness: 0,
    Confusion: 0,
    Fear: 0,
    Indifference: 0,
    Unknown: 0,
  };
  const evidenceTerms: string[] = [];

  for (const [emotion, words] of Object.entries(EMOTION_LEXICON) as Array<
    [Exclude<EmotionLabel, 'Unknown'>, string[]]
  >) {
    for (const w of words) {
      if (w === '?') {
        if (text.includes('?')) {
          scores[emotion] += 0.45;
          if (!evidenceTerms.includes('?')) evidenceTerms.push('?');
        }
        continue;
      }
      const idx = matchesWholePhrase(lower, w);
      const stemHit = idx === -1 && /[\u0900-\u0DFF]/.test(w) && tokenStems.includes(stripIndicSuffix(w));
      if (idx !== -1 || stemHit) {
        scores[emotion] += w.includes(' ') ? 1.25 : 1.0;
        if (!evidenceTerms.includes(w)) evidenceTerms.push(w);
      }
    }
  }

  // Handle negated positive emotion markers ("not happy" -> Disappointment)
  if (/\b(?:not|never|hardly)\s+(?:happy|satisfied|pleased|impressed|good|great)\b/i.test(lower)) {
    scores.Happiness = Math.max(0, scores.Happiness - 1.0);
    scores.Satisfaction = Math.max(0, scores.Satisfaction - 1.0);
    scores.Disappointment += 1.2;
  }

  const totalRaw = (Object.entries(scores) as Array<[EmotionLabel, number]>)
    .filter(([k]) => k !== 'Unknown')
    .reduce((sum, [, v]) => sum + v, 0);

  if (totalRaw === 0) {
    scores.Unknown = 1;
    const ekman = mapEmotionToEkman('Unknown', scores, lower);
    return {
      primaryEmotion: 'Unknown',
      secondaryEmotions: [],
      scores,
      confidence: 0.25,
      uncertain: true,
      evidenceTerms: [],
      method: 'multilingual_emotion_lexicon',
      emotionLabelSet,
      ekmanEmotion: ekman.ekmanEmotion,
      ekmanScores: ekman.ekmanScores,
    };
  }

  // Normalize to probability-like shares
  const normalizedScores: Record<EmotionLabel, number> = { ...scores };
  for (const k of Object.keys(normalizedScores) as EmotionLabel[]) {
    normalizedScores[k] = Number((scores[k] / totalRaw).toFixed(3));
  }

  const sorted = (Object.entries(normalizedScores) as Array<[EmotionLabel, number]>)
    .filter(([k, v]) => k !== 'Unknown' && v > 0)
    .sort((a, b) => b[1] - a[1]);

  const primaryEmotion = sorted[0][0];
  const secondaryEmotions = sorted.slice(1, 3).map(([k]) => k);
  const dominance = sorted[0][1];
  const confidence = Number(Math.min(0.95, 0.35 + dominance * 0.42 + Math.min(totalRaw, 3) * 0.08).toFixed(3));
  const uncertain = confidence < 0.55 || evidenceTerms.length === 0;
  const ekman = mapEmotionToEkman(primaryEmotion, normalizedScores, lower);

  return {
    primaryEmotion,
    secondaryEmotions,
    scores: normalizedScores,
    confidence,
    uncertain,
    evidenceTerms: evidenceTerms.slice(0, 8),
    method: 'multilingual_emotion_lexicon',
    emotionLabelSet,
    ekmanEmotion: ekman.ekmanEmotion,
    ekmanScores: ekman.ekmanScores,
  };
}

// ---------------------------------------------------------------------------
// 11. Full Single-Review Analysis Entry Point
//     CRITICAL INVARIANT: `optionalRating` is used ONLY to detect
//     rating-vs-text mismatch AFTER sentiment & aspects are finalized!
// ---------------------------------------------------------------------------
export function analyzeReviewText(
  rawText: string,
  options?: {
    rating?: number | null;
    domain?: TaxonomyDomain;
    emotionLabelSet?: EmotionTaxonomyMode;
  }
): TextAnalysisResult {
  const started = performance.now();
  const { normalized, cleaned } = normalizeText(rawText);
  const language = detectLanguage(normalized);
  language.nativeSupport = isNativelySupportedLanguage(language.code);
  const clauses = segmentClauses(cleaned);
  const domain = options?.domain ?? 'auto';

  const aspects = extractAspectsFromText(cleaned, clauses, domain);

  // Overall sentiment derived strictly from clauses & extracted aspects (ZERO rating influence!)
  let overallScore = 0;
  let overallConfidence = 0.35;
  let posClauses = 0;
  let negClauses = 0;

  if (aspects.length > 0) {
    const sum = aspects.reduce((s, a) => s + a.score, 0);
    overallScore = Number(Math.max(-1, Math.min(1, sum / aspects.length)).toFixed(3));
    overallConfidence = Number(
      Math.min(0.95, aspects.reduce((s, a) => s + a.confidence, 0) / aspects.length).toFixed(3)
    );
    posClauses = aspects.filter((a) => a.sentiment === 'positive').length;
    negClauses = aspects.filter((a) => a.sentiment === 'negative').length;
  } else {
    const scored = clauses.map((c) => scoreClause(c));
    const sum = scored.reduce((s, c) => s + c.score, 0);
    overallScore = Number(Math.max(-1, Math.min(1, sum / Math.max(1, scored.length))).toFixed(3));
    overallConfidence = Number(
      Math.min(0.92, scored.reduce((s, c) => s + c.confidence, 0) / Math.max(1, scored.length)).toFixed(3)
    );
    posClauses = scored.filter((c) => c.sentiment === 'positive').length;
    negClauses = scored.filter((c) => c.sentiment === 'negative').length;
  }

  let overallSentiment: SentimentLabel = 'neutral';
  if (posClauses > 0 && negClauses > 0) {
    overallSentiment = 'mixed';
  } else if (negClauses > 0 && posClauses === 0) {
    // Only negative (and possibly neutral) aspects/clauses: overall must not read as neutral/positive
    overallSentiment = 'negative';
  } else if (posClauses > 0 && negClauses === 0) {
    overallSentiment = 'positive';
  } else if (overallScore >= 0.18) {
    overallSentiment = 'positive';
  } else if (overallScore <= -0.18) {
    overallSentiment = 'negative';
  } else {
    overallSentiment = 'neutral';
  }

  let emotion = inferEmotion(cleaned, options?.emotionLabelSet ?? '12-class');
  // v2.4.0: when no emotion cue word is present but text sentiment is clearly one-sided, fall back to
  // the typical review emotion (positive -> Satisfaction, negative -> Disappointment). Marked as a
  // low-confidence, uncertain "sentiment_prior" so analytics can separate it from cue-based emotions.
  if (emotion.primaryEmotion === 'Unknown' && (overallSentiment === 'positive' || overallSentiment === 'negative') && overallConfidence >= 0.5) {
    emotion = applySentimentPriorEmotion(emotion, overallSentiment, options?.emotionLabelSet ?? '12-class');
  }
  const totalOpinions = aspects.reduce((s, a) => s + a.opinions.length, 0);
  const clauseScored = clauses.map((c) => scoreClause(c));
  const noOpinionFound =
    totalOpinions === 0 && clauseScored.every((c) => c.noOpinionFound);
  if (noOpinionFound) {
    overallConfidence = Math.min(overallConfidence, 0.28);
  }
  const totalTokens = Math.max(1, tokenizeClause(cleaned).length);
  const lexiconCoverage = Number(
    Math.min(1, (clauseScored.reduce((s, c) => s + c.opinions.length, 0) + aspects.length) / totalTokens).toFixed(3)
  );

  // Post-hoc diagnostic comparison ONLY (does NOT modify sentiment or aspects!)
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
        .join(', ') || 'the experience'}. Text-based aspect sentiment is preserved without star-rating override.`;
    } else if (ratingPolarity === 'negative' && (overallSentiment === 'positive' || (overallSentiment === 'mixed' && hasPosAspect))) {
      hasMismatch = true;
      explanation = `Star rating is ${ratingProvided}/5 (negative), yet review text praises ${aspects
        .filter((a) => a.sentiment === 'positive')
        .map((a) => a.aspect)
        .join(', ') || 'the product'}. Text-based aspect sentiment is preserved without star-rating override.`;
    }
  }

  const processingMs = Number((performance.now() - started).toFixed(2));

  return {
    originalText: rawText,
    normalizedText: normalized,
    cleanedText: cleaned,
    language,
    overallSentiment,
    overallScore,
    overallConfidence,
    ratingMismatch: {
      hasMismatch,
      ratingProvided,
      ratingPolarity,
      explanation,
    },
    aspects,
    emotion,
    engine: 'express_hybrid_clause_absa',
    modelVersion: MODEL_VERSION,
    processingMs,
    clauses,
    aspectSentimentUsesRating: false,
    noOpinionFound,
    lexiconCoverage,
  };
}

// Optional FastAPI proxy call (falls back transparently if local FastAPI is unreachable)
export async function analyzeWithOptionalFastApi(
  rawText: string,
  fastApiUrl: string,
  options?: { rating?: number | null; domain?: TaxonomyDomain }
): Promise<TextAnalysisResult> {
  const timeoutMs = Number(process.env.NLP_REQUEST_TIMEOUT_MS || 5000);
  if (fastApiUrl && /^https?:\/\//i.test(fastApiUrl)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(`${fastApiUrl.replace(/\/$/, '')}/api/nlp/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: rawText,
          rating: options?.rating ?? null,
          domain: options?.domain ?? 'auto',
        }),
        signal: controller.signal,
      });
      if (resp.ok) {
        const data = (await resp.json()) as TextAnalysisResult;
        if (data && Array.isArray(data.aspects)) {
          return { ...data, aspectSentimentUsesRating: false };
        }
      }
    } catch {
      // FastAPI service not running locally; fall back cleanly to built-in Express clause ABSA engine
    } finally {
      clearTimeout(timer);
    }
  }
  return analyzeReviewText(rawText, options);
}

export function listTaxonomyDomains(): Array<{ domain: TaxonomyDomain; label: string; aspectCount: number }> {
  const counts = new Map<string, number>();
  for (const a of ASPECT_TAXONOMY) {
    counts.set(a.domain, (counts.get(a.domain) ?? 0) + 1);
  }
  return [
    { domain: 'auto', label: 'Auto-detect (all domains)', aspectCount: ASPECT_TAXONOMY.length },
    { domain: 'electronics', label: 'Electronics & Devices', aspectCount: counts.get('electronics') ?? 0 },
    { domain: 'ecommerce', label: 'E-commerce & Delivery', aspectCount: counts.get('ecommerce') ?? 0 },
    { domain: 'restaurants', label: 'Restaurants & Food', aspectCount: counts.get('restaurants') ?? 0 },
    { domain: 'hotels', label: 'Hotels & Hospitality', aspectCount: counts.get('hotels') ?? 0 },
    { domain: 'healthcare', label: 'Healthcare & Clinics', aspectCount: counts.get('healthcare') ?? 0 },
    { domain: 'automotive', label: 'Automotive', aspectCount: counts.get('automotive') ?? 0 },
    { domain: 'banking', label: 'Banking & FinTech', aspectCount: counts.get('banking') ?? 0 },
    { domain: 'education', label: 'Education & Courses', aspectCount: counts.get('education') ?? 0 },
    { domain: 'general', label: 'General Products', aspectCount: counts.get('general') ?? 0 },
  ];
}
