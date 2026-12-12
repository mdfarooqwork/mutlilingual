import type {
  AspectMention,
  AspectSentimentLabel,
  EmotionLabel,
  EmotionPrediction,
  LanguageResult,
  OpinionMention,
  SentimentLabel,
  TaxonomyDomain,
  TextAnalysisResult,
} from './types.ts';

export const MODEL_VERSION = 'insightlens-clause-absa-2.0.0';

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
      'डिस्प्ले', 'स्क्रीन', 'డిస్‌ప్లే', 'స్క్రీన్', 'டிஸ்ப்ளே', 'திரை', 'ಡಿಸ್ಪ್ಲೇ', 'സ്ക്രീൻ',
      'ডিসপ্লে', 'اسکرین', 'ڈسپلے',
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
      'कैमरा', 'कॅमेरा', 'కెమెరా', 'கேமரா', 'ಕ್ಯಾಮೆರಾ', 'ക്യാമറ', 'ক্যামেরা', 'کیمرہ',
    ],
  },
  {
    aspect: 'Charging',
    domain: 'electronics',
    keywords: [
      'charging', 'charger', 'fast charging', 'charge', 'adapter', 'wireless charging',
      'usb-c', 'power brick', 'चार्जिंग', 'चार्जर', 'ఛార్జింగ్', 'சார்ஜிங்', 'ಚಾರ್ಜಿಂಗ್', 'ചാർജിംഗ്',
    ],
  },
  {
    aspect: 'Heating',
    domain: 'electronics',
    keywords: [
      'heating', 'overheating', 'overheat', 'gets hot', 'thermal', 'warm', 'heat',
      'हीटिंग', 'गर्म', 'వేడి', 'சூடு', 'ಬಿಸಿ', 'ചൂട്',
    ],
  },
  {
    aspect: 'Performance',
    domain: 'electronics',
    keywords: [
      'performance', 'speed', 'fast', 'processor', 'chipset', 'ram', 'lag', 'lagging',
      'hang', 'hanging', 'smooth', 'multitasking', 'gaming', 'fps', 'snappy', 'boot',
      'परफॉरमेंस', 'प्रदर्शन', 'स्पीड', 'పనితీరు', 'స్పీడ్', 'செயல்திறன்', 'வேகம்', 'ಕಾರ್ಯಕ್ಷಮತೆ', 'പ്രകടനം',
    ],
  },
  {
    aspect: 'Audio & Sound',
    domain: 'electronics',
    keywords: [
      'sound', 'audio', 'speaker', 'speakers', 'bass', 'volume', 'mic', 'microphone',
      'sound quality', 'anc', 'noise cancellation', 'earbuds', 'call quality',
      'आवाज़', 'साउंड', 'स्पीकर', 'సౌండ్', 'స్పీకర్', 'ஒலி', 'ಧ್ವನಿ', 'ശബ്ദം', 'শব্দ',
    ],
  },
  {
    aspect: 'Build & Design',
    domain: 'electronics',
    keywords: [
      'build', 'build quality', 'design', 'look', 'looks', 'material', 'weight', 'heavy',
      'lightweight', 'compact', 'plastic', 'metal', 'glass', 'durability', 'durable',
      'sturdy', 'grip', 'finish', 'hinge', 'ergonomic',
      'डिज़ाइन', 'बिल्ड', 'क्वालिटी', 'డిజైన్', 'నాణ్యత', 'வடிவமைப்பு', 'ವಿನ್ಯಾಸ', 'രൂപകൽപ്പന',
    ],
  },
  {
    aspect: 'Software & UI',
    domain: 'electronics',
    keywords: [
      'software', 'ui', 'os', 'update', 'updates', 'bloatware', 'bug', 'bugs', 'crash',
      'crashes', 'app', 'interface', 'navigation', 'feature', 'features',
      'सॉफ्टवेयर', 'अपडेट', 'ऐप', 'సాఫ్ట్‌వేర్', 'యాప్', 'மென்பொருள்', 'ಆ್ಯಪ್', 'ആപ്പ്',
    ],
  },
  {
    aspect: 'Connectivity',
    domain: 'electronics',
    keywords: [
      'bluetooth', 'wifi', 'wi-fi', 'network', 'signal', '5g', '4g', 'pairing',
      'connection', 'connectivity', 'gps', 'hotspot', 'sim',
      'नेटवर्क', 'वाईफाई', 'కనెక్షన్', 'నెట్‌వర్క్', 'பிணையம்',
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
      'fast delivery', 'on time', 'tracking', 'shipment',
      'डिलीवरी', 'शिपिंग', 'డెలివరీ', 'டெலிவரி', 'ಡೆಲಿವರಿ', 'ഡെലിവറി', 'ডেলিভারি', 'ڈیلیوری',
    ],
  },
  {
    aspect: 'Packaging',
    domain: 'ecommerce',
    keywords: [
      'packaging', 'package', 'box', 'packed', 'wrapping', 'damaged box', 'seal', 'unboxing',
      'पैकेजिंग', 'बॉक्स', 'ప్యాకేజింగ్', 'பேக்கேஜிங்', 'ಪ್ಯಾಕೇಜಿಂಗ್', 'പാക്കേജിംഗ്',
    ],
  },
  {
    aspect: 'Customer Service',
    domain: 'ecommerce',
    keywords: [
      'service', 'customer service', 'support', 'customer support', 'warranty', 'replacement',
      'return', 'returns', 'staff', 'response', 'seller', 'representative', 'helpdesk',
      'सर्विस', 'सपोर्ट', 'సేవ', 'సపోర్ట్', 'சேவை', 'ಸೇವೆ', 'സേവനം', 'সেবা', 'سروس',
    ],
  },
  // Restaurants / Food
  {
    aspect: 'Food & Taste',
    domain: 'restaurants',
    keywords: [
      'food', 'taste', 'tasty', 'flavor', 'flavour', 'dish', 'meal', 'biryani', 'menu',
      'fresh', 'spicy', 'delicious', 'portion', 'serving', 'breakfast', 'dinner', 'lunch',
      'खाना', 'स्वाद', 'భోజనం', 'రుచి', 'உணவு', 'சுவை', 'ಆಹಾರ', 'ರುಚಿ', 'ഭക്ഷണം',
    ],
  },
  {
    aspect: 'Ambience',
    domain: 'restaurants',
    keywords: ['ambience', 'ambiance', 'atmosphere', 'decor', 'music', 'seating', 'interior', 'crowded'],
  },
  // Hotels & Hospitality
  {
    aspect: 'Cleanliness',
    domain: 'hotels',
    keywords: [
      'clean', 'cleanliness', 'hygiene', 'dirty', 'hygienic', 'bathroom', 'room', 'rooms',
      'bed', 'linen', 'housekeeping', 'smell', 'dust', 'saaf', 'ganda',
      'सफाई', 'साफ', 'गंदा', 'శుభ్రత', 'గది', 'சுத்தம்', 'ಅಚ್ಚುಕಟ್ಟು', 'വൃത്തി',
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
  चांगला: 0.7, चांगली: 0.7, जबरदस्त: 0.88, पसंद: 0.7,
  accha: 0.7, achha: 0.7, acha: 0.7, badhiya: 0.85, mast: 0.85, shaandar: 0.9,
  behtareen: 0.9, zabardast: 0.88, wasool: 0.75, badiya: 0.82,
  // Telugu / Te-En
  బాగుంది: 0.75, బాగున్నాయి: 0.75, అద్భుతం: 0.92, సూపర్: 0.88, ఉత్తమం: 0.9,
  bagundi: 0.75, bagundhi: 0.75, baagundi: 0.75, adbhutam: 0.9, superga: 0.85,
  // Tamil
  நல்ல: 0.7, அருமை: 0.9, சிறப்பு: 0.85, சூப்பர்: 0.88, திருப்தி: 0.75, நன்று: 0.72,
  // Kannada
  ಚೆನ್ನಾಗಿದೆ: 0.75, ಉತ್ತಮ: 0.85, ಅದ್ಭುತ: 0.92, ಸೂಪರ್: 0.88,
  // Malayalam
  നല്ലത്: 0.72, മികച്ച: 0.88, മനോഹരം: 0.85,
  // Bengali
  ভালো: 0.72, দারুণ: 0.88, চমৎকার: 0.88, অসাধারণ: 0.92,
  // Urdu
  اچھا: 0.72, بہترین: 0.9, شاندار: 0.9,
  // General transliterated
  super: 0.82, top: 0.62, fabulous: 0.88, phenomenal: 0.92,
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
  // Multi-word negative idioms handled before token lookup as well
  unreliable: -0.8, uncomfortable: -0.72, pathetic_: -0.9, sucks: -0.9,
  // Hindi / Hinglish / Marathi
  खराब: -0.82, घटिया: -0.9, बेकार: -0.88, बकवास: -0.92, धीमा: -0.72,
  गंदा: -0.82, टूटा: -0.85, निराश: -0.82, गुस्सा: -0.85, महंगा: -0.62,
  देरी: -0.68, समस्या: -0.62,
  kharab: -0.82, bekar: -0.88, bakwas: -0.92, ghatiya: -0.9, dhima: -0.7,
  ganda: -0.82, mehnga: -0.6, pareshan: -0.75,
  // Telugu / Te-En
  చెత్త: -0.9, బాగాలేదు: -0.8, బాలేదు: -0.78, నిరాశ: -0.82, నెమ్మదిగా: -0.7,
  baledu: -0.78, baledhu: -0.78, chetta: -0.9, ledhu: -0.35,
  // Tamil
  மோசம்: -0.88, மோசமான: -0.88, வீண்: -0.85, மெதுவான: -0.7, ஏமாற்றம்: -0.82,
  // Kannada
  ಕೆಟ್ಟ: -0.85, ಕಳಪೆ: -0.82, ನಿರಾಶೆ: -0.8,
  // Malayalam
  മോശം: -0.85, നിരാശ: -0.82,
  // Bengali
  খারাপ: -0.82, বাজে: -0.85, হতাশ: -0.8,
  // Urdu
  خراب: -0.82, بیکار: -0.88, مایوس: -0.82,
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
  बहुत: 1.3, बेहद: 1.4, काफी: 1.15, చాలా: 1.3, மிகவும்: 1.3, ತುಂಬಾ: 1.3,
  വളരെ: 1.3, খুব: 1.3, بہت: 1.3, bahut: 1.3, bohot: 1.3, chala: 1.3,
};

const DIMINISHERS: Record<string, number> = {
  slightly: 0.65, somewhat: 0.7, bit: 0.7, little: 0.7, mildly: 0.65,
  partially: 0.65, kind: 0.75, barely: 0.55,
};

// Multi-word phrase overrides (checked inside each clause before token scoring)
const PHRASE_SENTIMENTS: Array<{ phrase: string; score: number; polarity: AspectSentimentLabel }> = [
  { phrase: 'not worth', score: -0.82, polarity: 'negative' },
  { phrase: 'waste of money', score: -0.92, polarity: 'negative' },
  { phrase: 'value for money', score: 0.85, polarity: 'positive' },
  { phrase: 'stopped working', score: -0.9, polarity: 'negative' },
  { phrase: 'does not work', score: -0.88, polarity: 'negative' },
  { phrase: "doesn't work", score: -0.88, polarity: 'negative' },
  { phrase: 'did not last', score: -0.8, polarity: 'negative' },
  { phrase: "didn't last", score: -0.8, polarity: 'negative' },
  { phrase: 'drains fast', score: -0.85, polarity: 'negative' },
  { phrase: 'drains quickly', score: -0.85, polarity: 'negative' },
  { phrase: 'nothing special', score: 0.0, polarity: 'neutral' },
  { phrase: 'could be better', score: -0.25, polarity: 'neutral' },
  { phrase: 'not bad', score: 0.32, polarity: 'positive' },
  { phrase: 'not good', score: -0.68, polarity: 'negative' },
  { phrase: 'not great', score: -0.5, polarity: 'negative' },
  { phrase: 'no issues', score: 0.65, polarity: 'positive' },
  { phrase: 'no problem', score: 0.62, polarity: 'positive' },
  { phrase: 'zero lag', score: 0.82, polarity: 'positive' },
  { phrase: 'gets very hot', score: -0.85, polarity: 'negative' },
  { phrase: 'gets hot', score: -0.78, polarity: 'negative' },
  { phrase: 'heats up', score: -0.72, polarity: 'negative' },
  { phrase: 'lasts all day', score: 0.85, polarity: 'positive' },
  { phrase: 'on time', score: 0.72, polarity: 'positive' },
  { phrase: 'very slow', score: -0.82, polarity: 'negative' },
  { phrase: 'crystal clear', score: 0.88, polarity: 'positive' },
  { phrase: 'easy to use', score: 0.78, polarity: 'positive' },
  { phrase: 'worth every penny', score: 0.92, polarity: 'positive' },
  { phrase: 'paisa wasool', score: 0.86, polarity: 'positive' },
  { phrase: 'bahut accha', score: 0.85, polarity: 'positive' },
  { phrase: 'bahut kharab', score: -0.88, polarity: 'negative' },
  { phrase: 'chala bagundi', score: 0.88, polarity: 'positive' },
  { phrase: 'chala baledu', score: -0.85, polarity: 'negative' },
];

// ---------------------------------------------------------------------------
// 5. Emotion Lexicon (11 Target Emotions + Unknown)
// ---------------------------------------------------------------------------
const EMOTION_LEXICON: Record<Exclude<EmotionLabel, 'Unknown'>, string[]> = {
  Satisfaction: [
    'satisfied', 'worth', 'solid', 'reliable', 'value', 'meets expectations', 'good',
    'decent', 'comfortable', 'works well', 'no issues', 'smooth', 'happy with',
    'संतुष्ट', 'సంతృప్తి', 'திருப்தி', 'ತೃಪ್ತಿ', 'ಸರಿ', 'సంతుష్టి', 'सही', 'wasool',
  ],
  Happiness: [
    'happy', 'glad', 'pleased', 'delighted', 'love', 'loved', 'wonderful', 'great',
    'fantastic', 'awesome', 'joy', 'smile', 'excellent_emoji', 'khush',
    'खुश', 'आनंद', 'సంతోషం', 'மகிழ்ச்சி', 'ಖುಷಿ', 'സന്തോഷം', 'খুশি', 'خوش',
  ],
  Excitement: [
    'amazing', 'excited', 'stunning', 'incredible', 'unbelievable', 'wow', 'blown away',
    'brilliant', 'superb', 'outstanding', 'mind blowing', 'must buy', 'phenomenal',
    'शानदार', 'लाजवाब', 'अद्भुत', 'అద్భుతం', 'అసாதாரణ', 'அருமை', 'ಅದ್ಭುತ', 'দারুণ', 'zabardast',
  ],
  Trust: [
    'trust', 'trusted', 'reliable', 'durable', 'genuine', 'authentic', 'recommend',
    'recommended', 'faithful', 'sturdy', 'warranty', 'dependable', 'consistent',
    'भरोसा', 'विश्वास', 'నమ్మకం', 'நம்பிக்கை', 'ನಂಬಿಕೆ', 'വിശ്വാസം', 'বিশ্বাস', 'اعتماد',
  ],
  Frustration: [
    'frustrating', 'frustrated', 'annoying', 'annoyed', 'irritating', 'drain', 'drains',
    'draining', 'lag', 'lagging', 'hang', 'hanging', 'keeps crashing', 'bug', 'bugs',
    'delay', 'delayed', 'stuck', 'heating', 'overheating', 'wait', 'waiting',
    'परेशान', 'झंझट', 'విసుగు', 'சலிப்பு', 'ಕಿರಿಕಿರಿ', 'വിരസത', 'বিরক্ত', 'pareshan',
  ],
  Anger: [
    'angry', 'furious', 'outraged', 'horrible', 'terrible', 'pathetic', 'scam', 'fraud',
    'fake', 'garbage', 'trash', 'worst', 'hate', 'rude', 'unacceptable', 'cheated',
    'terrible_emoji', 'गुस्सा', 'बकवास', 'घटिया', 'కోపం', 'చెత్త', 'கோபம்', 'ಕೋಪ', 'ദേഷ്യം', 'রাগ', 'غصہ',
  ],
  Disappointment: [
    'disappointed', 'disappointing', 'disappointment', 'expected better', 'not worth',
    'letdown', 'let down', 'regret', 'poor', 'underwhelming', 'overpriced', 'bad',
    'waste of money', 'निराश', 'निराशाजनक', 'నిరాశ', 'ஏமாற்றம்', 'ನಿರಾಶೆ', 'നിരാശ', 'হতাশ', 'مایوس',
  ],
  Sadness: [
    'sad', 'unhappy', 'sorry', 'upset', 'heartbroken', 'unfortunately', 'depressing',
    'miserable', 'broke', 'दुखी', 'దుఃఖం', 'வருத்தம்', 'ದುಃಖ', 'ദുഃഖം', 'দুঃখিত',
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
    'average', 'okay', 'ok', 'meh', 'ordinary', 'nothing special', 'mediocre', 'fine',
    'passable', 'alright', 'so-so', 'normal', 'standard', 'average_emoji',
    'सामान्य', 'औसत', 'ঠিক', 'సాధారణం', 'சாதாரணம்', 'ಸಾಧಾರಣ', 'സാധാരണ', 'parledu',
  ],
};

// ---------------------------------------------------------------------------
// 6. Clause Segmentation (Preserves contrast boundaries!)
// ---------------------------------------------------------------------------
const CLAUSE_SPLIT_RE =
  /(?<=[.!?।;\n])|\s*(?:,\s*(?=(?:but|however|although|though|yet|whereas|while|except|still|unfortunately|and\s+(?:the|my|its|it|their|battery|camera|display|screen|sound|charging|heating|delivery|price|service|quality|food|room|build|software|performance)\b))|\s+(?:लेकिन|परंतु|मगर|కానీ|ఆనాల్|ಆದರೆ|പക്ഷേ|কিন্তু|لیکن)\s+|\s+\b(?:but|however|although|though|yet|whereas|except|lekin|magar|parantu|kaani|kani|kintu|aanaal|pakshe|aadare)\b\s*|\s+\band\s+(?=(?:the|my|its|battery|camera|display|screen|sound|charging|heating|delivery|price|service|quality|food|room|build|software|performance)\b))/i;

export function segmentClauses(text: string): string[] {
  if (!text || !text.trim()) return [];
  const rawParts = text.split(CLAUSE_SPLIT_RE);
  const clauses: string[] = [];
  for (const p of rawParts) {
    const cleaned = p.replace(/^[,;:\-–—\s]+|[,;:\-–—\s]+$/g, '').trim();
    if (cleaned.length >= 3) {
      clauses.push(cleaned);
    }
  }
  return clauses.length > 0 ? clauses : [text.trim()];
}

// ---------------------------------------------------------------------------
// 7. Tokenization helper (Unicode-aware for Indic scripts + Latin)
// ---------------------------------------------------------------------------
function tokenizeClause(clause: string): string[] {
  return (clause.toLowerCase().match(/[\p{L}\p{M}\p{N}'_-]+/gu) ?? []).filter(Boolean);
}

// ---------------------------------------------------------------------------
// 8. Clause-level Sentiment Scorer (Strictly text-only)
// ---------------------------------------------------------------------------
function scoreClause(clause: string): {
  score: number;
  sentiment: AspectSentimentLabel;
  confidence: number;
  opinions: OpinionMention[];
} {
  const lower = clause.toLowerCase();
  const tokens = tokenizeClause(clause);
  const opinions: OpinionMention[] = [];
  let totalScore = 0;
  let signalCount = 0;
  let hasNeutralSignal = false;

  // Step A: Multi-word phrase matches
  const matchedSpans: Array<[number, number]> = [];
  for (const p of PHRASE_SENTIMENTS) {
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
        intensified: p.phrase.startsWith('very '),
      });
    }
  }

  // Step B: Token-level lexicon scoring with negation & intensifier windows
  let searchOffset = 0;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const tokIdx = lower.indexOf(tok, searchOffset);
    if (tokIdx !== -1) searchOffset = tokIdx + tok.length;

    // Skip if already covered by multi-word phrase
    if (tokIdx !== -1 && matchedSpans.some(([s, e]) => tokIdx >= s && tokIdx < e)) {
      continue;
    }

    let baseScore: number | null = null;
    let isNeutralWord = false;
    if (Object.prototype.hasOwnProperty.call(POSITIVE_WORDS, tok)) {
      baseScore = POSITIVE_WORDS[tok];
    } else if (Object.prototype.hasOwnProperty.call(NEGATIVE_WORDS, tok)) {
      baseScore = NEGATIVE_WORDS[tok];
    } else if (NEUTRAL_WORDS.has(tok)) {
      baseScore = 0;
      isNeutralWord = true;
      hasNeutralSignal = true;
    }

    if (baseScore === null) continue;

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

    // Check 1-2 tokens after for Indic post-positional negation (e.g. "accha nahi", "bagundi ledhu")
    for (let j = i + 1; j <= Math.min(tokens.length - 1, i + 2); j++) {
      const next = tokens[j];
      if (
        next === 'nahi' ||
        next === 'nhi' ||
        next === 'नहीं' ||
        next === 'नाही' ||
        next === 'ledhu' ||
        next === 'ledu' ||
        next === 'లేదు' ||
        next === 'இல்லை' ||
        next === 'ಇಲ್ಲ' ||
        next === 'ना' ||
        next === 'নয়' ||
        next === 'نہیں'
      ) {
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
    return { score: 0, sentiment: 'neutral', confidence: 0.32, opinions: [] };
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

  return { score, sentiment, confidence, opinions };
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

      // Sort keywords longest-first to match specific phrases (e.g. "battery life" before "battery")
      let bestMatch: { kw: string; idx: number } | null = null;
      for (const kw of def.keywords) {
        const idx = matchesWholePhrase(lowerClause, kw);
        if (idx !== -1 && (!bestMatch || kw.length > bestMatch.kw.length)) {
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
export function inferEmotion(text: string): EmotionPrediction {
  const lower = text.toLowerCase();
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
      if (idx !== -1) {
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
    return {
      primaryEmotion: 'Unknown',
      secondaryEmotions: [],
      scores,
      confidence: 0.25,
      uncertain: true,
      evidenceTerms: [],
      method: 'multilingual_emotion_lexicon',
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

  return {
    primaryEmotion,
    secondaryEmotions,
    scores: normalizedScores,
    confidence,
    uncertain,
    evidenceTerms: evidenceTerms.slice(0, 8),
    method: 'multilingual_emotion_lexicon',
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
  }
): TextAnalysisResult {
  const started = performance.now();
  const { normalized, cleaned } = normalizeText(rawText);
  const language = detectLanguage(normalized);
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
  } else if (overallScore >= 0.18) {
    overallSentiment = 'positive';
  } else if (overallScore <= -0.18) {
    overallSentiment = 'negative';
  } else {
    overallSentiment = 'neutral';
  }

  const emotion = inferEmotion(cleaned);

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
