"""
InsightLens Python FastAPI NLP Service (v3.0)
- Configurable multilingual transformer backbone via TRANSFORMER_MODEL env var:
  (default: xlm-roberta-base; supports google/muril-base-cased,
   microsoft/mdeberta-v3-base, distilbert-base-multilingual-cased, etc.)
- Lazy-loaded PyTorch/HuggingFace inference with torch.no_grad() and clean
  fallback to multilingual clause-level ABSA if torch/transformers are unavailable.
- Fine-tuning endpoint POST /api/nlp/finetune accepting Aspect_Key.csv train rows.
- Supports Indic + code-mixed + 7 international languages (es, fr, de, pt, ar, zh, ja).
- Enforces strict text-only aspect sentiment (ZERO star-rating leakage!).
"""

from __future__ import annotations

import os
import re
import time
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

MODEL_VERSION = "insightlens-fastapi-absa-3.0.0"
# Default: a multilingual model already fine-tuned for 3-class sentiment (negative/neutral/positive).
# A bare backbone such as xlm-roberta-base has an untrained classification head and must be fine-tuned first.
DEFAULT_TRANSFORMER_MODEL = os.environ.get("TRANSFORMER_MODEL", "cardiffnlp/twitter-xlm-roberta-base-sentiment")
FINETUNED_MODEL_DIR = Path(
    os.environ.get("FINETUNED_MODEL_DIR", str(Path(__file__).resolve().parent / "models" / "finetuned_absa"))
)
ENABLE_TRANSFORMER = os.environ.get("ENABLE_TRANSFORMER", "true").lower() not in ("0", "false", "no")

SUPPORTED_LANGUAGES = [
    "en", "hi", "te", "ta", "kn", "ml", "mr", "bn", "ur",
    "hi-en", "te-en", "ta-en", "kn-en", "ml-en",
    "es", "fr", "de", "pt", "ar", "zh", "ja",
]
SENTIMENT_LABELS = ["negative", "neutral", "positive"]
LABEL2ID = {label: idx for idx, label in enumerate(SENTIMENT_LABELS)}
ID2LABEL = {idx: label for idx, label in enumerate(SENTIMENT_LABELS)}

# Detect optional ML dependencies honestly without crashing on lightweight hosts
try:
    import torch  # type: ignore
    from transformers import (  # type: ignore
        AutoModelForSequenceClassification,
        AutoTokenizer,
        Trainer,
        TrainingArguments,
    )
    TRANSFORMERS_AVAILABLE = True
except ImportError:
    torch = None  # type: ignore
    AutoModelForSequenceClassification = None  # type: ignore
    AutoTokenizer = None  # type: ignore
    Trainer = None  # type: ignore
    TrainingArguments = None  # type: ignore
    TRANSFORMERS_AVAILABLE = False

app = FastAPI(
    title="InsightLens NLP Service",
    description=(
        "Multilingual Transformer + clause-level aspect-based sentiment analysis "
        "service with optional fine-tuning on Aspect_Key.csv."
    ),
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Lazy Transformer Engine Wrapper
# ---------------------------------------------------------------------------
def resolve_label_indices(id2label: Optional[Dict[Any, Any]]) -> Optional[Dict[str, int]]:
    """Map a model's own id2label (e.g. {0: 'negative', 1: 'neutral', 2: 'positive'} or
    {0: 'NEG', 1: 'NEU', 2: 'POS'}) to logit indices. Returns None for generic LABEL_0..2 heads."""
    if not id2label or len(id2label) != 3:
        return None
    aliases = {
        "negative": ("negative", "neg"),
        "neutral": ("neutral", "neu"),
        "positive": ("positive", "pos"),
    }
    mapping: Dict[str, int] = {}
    for raw_idx, raw_name in id2label.items():
        name = str(raw_name).strip().lower()
        for label, names in aliases.items():
            if name in names or name.startswith(names[0]):
                mapping[label] = int(raw_idx)
    if len(mapping) == 3 and len(set(mapping.values())) == 3:
        return mapping
    return None


class TransformerEngine:
    """Lazy-loads a multilingual sequence classifier (e.g. XLM-RoBERTa / MuRIL)."""

    def __init__(self, base_model_name: str, finetuned_dir: Path) -> None:
        self.base_model_name = base_model_name
        self.finetuned_dir = finetuned_dir
        self.tokenizer: Any = None
        self.model: Any = None
        self.active_model_name: Optional[str] = None
        self.device: str = "cpu"
        self.load_error: Optional[str] = None
        self.is_finetuned: bool = False
        # Index of each sentiment class in the model's output logits
        self.label_index: Dict[str, int] = dict(LABEL2ID)
        self.pretrained_sentiment_head: bool = False

    def _has_finetuned_checkpoint(self) -> bool:
        return (self.finetuned_dir / "config.json").exists()

    def status(self) -> Dict[str, Any]:
        return {
            "transformers_available": TRANSFORMERS_AVAILABLE,
            "enable_transformer": ENABLE_TRANSFORMER,
            "configured_model": self.base_model_name,
            "active_model": self.active_model_name,
            "model_loaded": self.model is not None,
            "finetuned_available": self._has_finetuned_checkpoint(),
            "finetuned_active": self.is_finetuned,
            "finetuned_dir": str(self.finetuned_dir),
            "device": self.device,
            "load_error": self.load_error,
            "pretrained_sentiment_head": self.pretrained_sentiment_head,
        }

    def load(self) -> bool:
        if self.model is not None and self.tokenizer is not None:
            return True
        if not ENABLE_TRANSFORMER or not TRANSFORMERS_AVAILABLE:
            self.load_error = (
                "transformers/torch not installed on this host"
                if not TRANSFORMERS_AVAILABLE
                else "ENABLE_TRANSFORMER is disabled"
            )
            return False

        target = str(self.finetuned_dir) if self._has_finetuned_checkpoint() else self.base_model_name
        try:
            self.device = "cuda" if torch.cuda.is_available() else "cpu"
            self.tokenizer = AutoTokenizer.from_pretrained(target)
            from transformers import AutoConfig  # type: ignore

            config = AutoConfig.from_pretrained(target)
            mapping = resolve_label_indices(getattr(config, "id2label", None))
            if mapping is not None:
                # Model already has a trained negative/neutral/positive head: keep its own label order
                self.model = AutoModelForSequenceClassification.from_pretrained(target)
                self.label_index = mapping
                self.pretrained_sentiment_head = True
            else:
                # Bare backbone: attach a fresh 3-class head (only meaningful after /api/nlp/finetune)
                self.model = AutoModelForSequenceClassification.from_pretrained(
                    target,
                    num_labels=len(SENTIMENT_LABELS),
                    id2label=ID2LABEL,
                    label2id=LABEL2ID,
                    ignore_mismatched_sizes=True,
                )
                self.label_index = dict(LABEL2ID)
                self.pretrained_sentiment_head = False
            self.model.to(self.device)
            self.model.eval()
            self.active_model_name = target
            self.is_finetuned = self._has_finetuned_checkpoint()
            self.load_error = None
            return True
        except Exception as exc:  # pragma: no cover
            self.load_error = f"{type(exc).__name__}: {exc}"
            self.model = None
            self.tokenizer = None
            return False

    def predict_aspect_pair(self, aspect: str, clause_text: str) -> Optional[Dict[str, Any]]:
        """Predict sentiment distribution for an (aspect, clause) pair with torch.no_grad()."""
        if not self.load():
            return None
        try:
            if self.is_finetuned:
                # Fine-tuned ABSA checkpoints were trained on (aspect, clause) pairs
                encoded = self.tokenizer(
                    aspect, clause_text, return_tensors="pt", truncation=True, max_length=256, padding=True
                )
            else:
                # Pretrained sentence-level sentiment models expect the clause alone
                encoded = self.tokenizer(
                    clause_text, return_tensors="pt", truncation=True, max_length=256, padding=True
                )
            encoded = {k: v.to(self.device) for k, v in encoded.items()}
            with torch.no_grad():
                logits = self.model(**encoded).logits
                probs = torch.softmax(logits, dim=-1).squeeze(0).cpu().tolist()

            p = {label: float(probs[self.label_index[label]]) for label in SENTIMENT_LABELS}
            sentiment = max(SENTIMENT_LABELS, key=lambda label: p[label])
            confidence = round(p[sentiment], 4)
            # Signed polarity score in [-1, 1] from class probabilities
            signed_score = round(p["positive"] - p["negative"], 4)
            return {
                "sentiment": sentiment,
                "score": signed_score,
                "confidence": confidence,
                "probs": {label: round(p[label], 4) for label in SENTIMENT_LABELS},
                "model": self.active_model_name,
            }
        except Exception as exc:  # pragma: no cover
            self.load_error = f"inference_error: {type(exc).__name__}: {exc}"
            return None

    def reload_finetuned(self) -> bool:
        self.model = None
        self.tokenizer = None
        self.active_model_name = None
        return self.load()


transformer_engine = TransformerEngine(DEFAULT_TRANSFORMER_MODEL, FINETUNED_MODEL_DIR)


# ---------------------------------------------------------------------------
# Normalization & Language Detection (Indic + code-mixed + 7 international)
# ---------------------------------------------------------------------------
SCRIPT_RANGES = [
    ("te", "Telugu", re.compile(r"[\u0C00-\u0C7F]")),
    ("ta", "Tamil", re.compile(r"[\u0B80-\u0BFF]")),
    ("kn", "Kannada", re.compile(r"[\u0C80-\u0CFF]")),
    ("ml", "Malayalam", re.compile(r"[\u0D00-\u0D7F]")),
    ("bn", "Bengali", re.compile(r"[\u0980-\u09FF]")),
    ("hi", "Hindi", re.compile(r"[\u0900-\u097F]")),
]
MARATHI_MARKERS = {"आहे", "नाही", "चांगला", "चांगली", "छान", "खूप", "माझा"}
URDU_WORDS = {"بہترین", "اچھا", "خراب", "پریشان", "مایوس", "نہیں", "ہے", "اور", "بہت", "شکریہ"}
HINGLISH_MARKERS = {"hai", "nahi", "nhi", "bahut", "accha", "achha", "bekar", "kharab", "lekin", "par", "paisa", "wasool"}
TE_EN_MARKERS = {"chala", "bagundi", "bagundhi", "ledhu", "ledu", "kaani", "baledu", "parledu", "undi"}

LATIN_LANG_MARKERS: Dict[str, tuple[str, set[str], re.Pattern[str]]] = {
    "es": ("Spanish", {"el", "la", "los", "las", "muy", "pero", "está", "batería", "cámara", "pantalla", "calidad", "precio", "no", "es", "excelente", "malo", "mala"}, re.compile(r"[ñ¿¡]")),
    "fr": ("French", {"le", "la", "les", "très", "mais", "est", "pas", "avec", "pour", "batterie", "caméra", "écran", "qualité", "prix", "trop", "vite"}, re.compile(r"[èêëàâùûîïœç]")),
    "de": ("German", {"der", "die", "das", "sehr", "aber", "ist", "nicht", "und", "mit", "für", "akku", "kamera", "display", "qualität", "preis", "gut", "schlecht"}, re.compile(r"[äöüß]")),
    "pt": ("Portuguese", {"o", "a", "os", "as", "muito", "mas", "está", "não", "com", "para", "bateria", "câmera", "tela", "qualidade", "preço", "ruim", "excelente"}, re.compile(r"[ãõâêôç]")),
}


def normalize_text(raw: str) -> str:
    if not raw:
        return ""
    text = unicodedata.normalize("NFC", raw)
    text = re.sub(r"[\u200B-\u200D\uFEFF]", "", text)
    text = re.sub(r"https?://\S+|www\.\S+", " ", text)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def detect_language(text: str) -> Dict[str, Any]:
    if not text.strip():
        return {"code": "unknown", "name": "Unknown", "confidence": 0.0, "isCodeMixed": False, "scriptDetected": "none"}

    latin_count = len(re.findall(r"[A-Za-z]", text))
    total_len = max(1, len(text))

    # Japanese vs Chinese disambiguation
    jp_kana = len(re.findall(r"[\u3040-\u309F\u30A0-\u30FF]", text))
    cjk_han = len(re.findall(r"[\u4E00-\u9FFF]", text))
    if jp_kana >= 2 or (jp_kana >= 1 and cjk_han >= 1):
        is_mixed = latin_count >= 4 and (latin_count / total_len) >= 0.2
        return {"code": "ja-en" if is_mixed else "ja", "name": "Japanese-English (Mixed)" if is_mixed else "Japanese", "confidence": 0.94, "isCodeMixed": is_mixed, "scriptDetected": "Japanese"}
    if cjk_han >= 2:
        is_mixed = latin_count >= 4 and (latin_count / total_len) >= 0.2
        return {"code": "zh-en" if is_mixed else "zh", "name": "Chinese-English (Mixed)" if is_mixed else "Chinese", "confidence": 0.94, "isCodeMixed": is_mixed, "scriptDetected": "Han"}

    # Arabic vs Urdu disambiguation (shared U+0600-U+06FF block)
    arabic_chars = len(re.findall(r"[\u0600-\u06FF]", text))
    if arabic_chars >= 2:
        urdu_only = len(re.findall(r"[ٹڈڑںےھچپژگ]", text))
        urdu_hits = sum(1 for w in URDU_WORDS if w in text)
        code, name = ("ur", "Urdu") if (urdu_only > 0 or urdu_hits > 0) else ("ar", "Arabic")
        is_mixed = latin_count >= 4 and (latin_count / total_len) >= 0.2
        return {"code": f"{code}-en" if is_mixed else code, "name": f"{name}-English (Mixed)" if is_mixed else name, "confidence": 0.92, "isCodeMixed": is_mixed, "scriptDetected": "Arabic"}

    # Indic scripts
    best = None
    for code, name, pattern in SCRIPT_RANGES:
        cnt = len(pattern.findall(text))
        if cnt > 0 and (best is None or cnt > best[2]):
            best = (code, name, cnt)

    if best and best[2] >= 2:
        code, name, cnt = best
        if code == "hi" and any(m in text for m in MARATHI_MARKERS):
            code, name = "mr", "Marathi"
        is_mixed = latin_count >= 3 and (latin_count / total_len) >= 0.12
        return {
            "code": f"{code}-en" if is_mixed else code,
            "name": f"{name}-English (Mixed)" if is_mixed else name,
            "confidence": round(min(0.98, 0.72 + min(0.25, cnt / total_len)), 3),
            "isCodeMixed": is_mixed,
            "scriptDetected": name,
        }

    # Romanized Indic code-mixed
    tokens = set(re.findall(r"[^\W\d_]+", text.lower(), flags=re.UNICODE))
    if len(tokens & TE_EN_MARKERS) >= 2:
        return {"code": "te-en", "name": "Telugu-English (Mixed)", "confidence": 0.78, "isCodeMixed": True, "scriptDetected": "Latin"}
    if len(tokens & HINGLISH_MARKERS) >= 2:
        return {"code": "hi-en", "name": "Hinglish (Mixed)", "confidence": 0.78, "isCodeMixed": True, "scriptDetected": "Latin"}

    # Latin-script international languages (es, fr, de, pt)
    en_stop = {"the", "is", "are", "was", "and", "but", "with", "for", "this", "that", "very", "good", "bad", "phone"}
    en_hits = len(tokens & en_stop)
    best_latin: Optional[tuple[str, str, float]] = None
    for code, (name, markers, diacritic_re) in LATIN_LANG_MARKERS.items():
        score = float(len(tokens & markers))
        if diacritic_re.search(text.lower()):
            score += 1.2
        if best_latin is None or score > best_latin[2]:
            best_latin = (code, name, score)
    if best_latin and best_latin[2] >= 2.2 and best_latin[2] >= en_hits + 0.5:
        code, name, score = best_latin
        return {"code": code, "name": name, "confidence": round(min(0.95, 0.6 + score * 0.06), 3), "isCodeMixed": False, "scriptDetected": "Latin"}

    return {"code": "en", "name": "English", "confidence": 0.9, "isCodeMixed": False, "scriptDetected": "Latin"}


# ---------------------------------------------------------------------------
# Clause-level Aspect Extractor & Fallback Lexicon
# ---------------------------------------------------------------------------
ASPECT_KEYWORDS: Dict[str, List[str]] = {
    "Display": ["display", "screen", "amoled", "oled", "brightness", "डिस्प्ले", "డిస్‌ప్లే", "டிஸ்ப்ளே", "pantalla", "écran", "bildschirm", "tela", "الشاشة", "屏幕", "画面"],
    "Battery": ["battery", "battery life", "backup", "drain", "बैटरी", "బ్యాటరీ", "பேட்டரி", "batería", "batterie", "akku", "bateria", "البطارية", "电池", "バッテリー"],
    "Camera": ["camera", "photo", "video", "selfie", "lens", "कैमरा", "కెమెరా", "கேமரா", "cámara", "caméra", "kamera", "câmera", "الكاميرا", "相机", "カメラ"],
    "Charging": ["charging", "charger", "fast charging", "charge", "चार्जिंग", "ఛార్జింగ్", "carga", "chargeur", "laden", "carregamento", "الشحن", "充电", "充電"],
    "Heating": ["heating", "overheating", "gets hot", "thermal", "हीटिंग", "వేడి", "calienta", "surchauffe", "überhitzt", "esquenta", "يسخن", "发热", "発熱"],
    "Performance": ["performance", "speed", "processor", "lag", "smooth", "परफॉरमेंस", "పనితీరు", "rendimiento", "leistung", "desempenho", "الأداء", "性能"],
    "Audio & Sound": ["sound", "audio", "speaker", "bass", "mic", "आवाज़", "సౌండ్", "sonido", "son", "ton", "som", "الصوت", "音质", "音"],
    "Build & Design": ["build", "design", "weight", "material", "durable", "डिज़ाइन", "డిజైన్", "diseño", "design", "verarbeitungsqualität", "تصميم", "外观", "デザイン"],
    "Software & UI": ["software", "ui", "os", "update", "bug", "app", "सॉफ्टवेयर", "యాప్", "actualización", "mise à jour", "aktualisierung", "atualização", "تحديث", "系统", "ソフト"],
    "Price & Value": ["price", "value", "cost", "expensive", "worth", "कीमत", "ధర", "விலை", "precio", "prix", "preis", "preço", "السعر", "价格", "価格"],
    "Delivery & Shipping": ["delivery", "shipping", "courier", "delivered", "डिलीवरी", "డెలివరీ", "entrega", "livraison", "lieferung", "frete", "التوصيل", "物流", "发货", "配送"],
    "Customer Service": ["service", "support", "warranty", "return", "staff", "सर्विस", "సేవ", "servicio", "service client", "kundenservice", "atendimento", "خدمة العملاء", "客服", "サポート"],
    "Food & Taste": ["food", "taste", "flavor", "meal", "biryani", "खाना", "భోజనం", "comida", "nourriture", "essen", "طعام", "味道", "味"],
    "Cleanliness": ["clean", "cleanliness", "hygiene", "room", "bathroom", "सफाई", "శుభ్రత", "limpieza", "propreté", "sauberkeit", "limpeza", "نظافة", "干净", "清潔"],
    "Quality": ["quality", "condition", "finish", "genuine", "calidad", "qualité", "qualität", "qualidade", "الجودة", "质量", "品質"],
}

POS_LEXICON = {
    "amazing": 0.92, "awesome": 0.9, "excellent": 0.92, "superb": 0.92, "great": 0.8,
    "good": 0.62, "nice": 0.58, "smooth": 0.7, "fast": 0.65, "crisp": 0.72,
    "अच्छा": 0.7, "बढ़िया": 0.85, "शानदार": 0.9, "accha": 0.7, "bagundi": 0.75, "బాగుంది": 0.75,
    "excelente": 0.9, "buena": 0.7, "bueno": 0.7, "magnifique": 0.9, "ausgezeichnet": 0.9,
    "super": 0.85, "ótima": 0.85, "ممتازة": 0.9, "رائعة": 0.88, "不错": 0.65, "优秀": 0.88, "満足": 0.85, "綺麗": 0.8,
}
NEG_LEXICON = {
    "horrible": -0.95, "terrible": -0.95, "awful": -0.92, "worst": -0.95, "bad": -0.75,
    "poor": -0.78, "slow": -0.68, "lag": -0.72, "drain": -0.7, "overheating": -0.85,
    "broken": -0.88, "disappointing": -0.82, "खराब": -0.82, "बेकार": -0.88, "kharab": -0.82,
    "baledu": -0.78, "బాలేదు": -0.78, "மோசம்": -0.88,
    "mala": -0.78, "pésimo": -0.9, "mauvaise": -0.78, "schlecht": -0.78, "schrecklich": -0.9,
    "ruim": -0.78, "péssimo": -0.9, "سيئة": -0.8, "غالي": -0.72, "很差": -0.85, "糟糕": -0.9, "悪い": -0.78, "最悪": -0.92,
}
NEU_LEXICON = {"average", "okay", "ok", "decent", "mediocre", "fine", "normal", "theek", "parledu", "promedio", "moyen", "durchschnittlich", "regular", "عادي", "一般", "普通"}
NEGATIONS = {"not", "n't", "never", "no", "hardly", "without", "nahi", "nhi", "नहीं", "లేదు", "ledhu", "pas", "nicht", "não", "ليس", "ليست", "不"}
CLAUSE_SPLIT = re.compile(
    r"(?<=[.!?।;。！？；])|\s*(?:,\s*(?=(?:but|however|although|though|yet|whereas|pero|mais|aber|mas|porém|但是|不过|and\s+the)\b)|\s+(?:लेकिन|परंतु|मगर|కానీ|ஆனால்|ಆದರೆ|പക്ഷേ|কিন্তু|لیکن|لكن|ولكن|그러나|但是|不过)\s+|\s+(?:ですが|ますが|けど|けれど|しかし)\s*|\s+\b(?:but|however|although|though|yet|whereas|lekin|magar|kaani|kani|aanaal|pero|mais|aber|mas|porém)\b\s*|\s+\band\s+(?=(?:the|my|its|battery|camera|display|screen|sound|charging|heating|delivery|price|service|quality|food|room)\b))",
    re.IGNORECASE,
)


def segment_clauses(text: str) -> List[str]:
    parts = [p.strip(" ,;:-") for p in CLAUSE_SPLIT.split(text) if p and len(p.strip(" ,;:-")) >= 2]
    return parts or [text.strip()]


def score_clause_lexicon(clause: str) -> Dict[str, Any]:
    tokens = re.findall(r"[\w'\u0600-\u0DFF\u3040-\u9FFF]+", clause.lower())
    total = 0.0
    hits = 0
    opinions = []

    for i, tok in enumerate(tokens):
        base = POS_LEXICON.get(tok, NEG_LEXICON.get(tok))
        if base is None and tok in NEU_LEXICON:
            hits += 1
            opinions.append({"term": tok, "polarity": "neutral", "score": 0.0, "start": 0, "end": len(tok), "negated": False, "intensified": False})
            continue
        if base is None:
            continue
        window = tokens[max(0, i - 3):i]
        negated = any(w in NEGATIONS for w in window)
        val = (-base * 0.85 if base > 0 else abs(base) * 0.45) if negated else base
        val = max(-1.0, min(1.0, val))
        pol = "positive" if val >= 0.18 else "negative" if val <= -0.18 else "neutral"
        total += val
        hits += 1
        opinions.append({"term": tok, "polarity": pol, "score": round(val, 3), "start": 0, "end": len(tok), "negated": negated, "intensified": False})

    if hits == 0:
        return {"score": 0.0, "sentiment": "neutral", "confidence": 0.35, "opinions": []}

    score = max(-1.0, min(1.0, total / (hits ** 0.5)))
    sentiment = "positive" if score >= 0.18 else "negative" if score <= -0.18 else "neutral"
    conf = round(min(0.95, 0.48 + abs(score) * 0.4), 3)
    return {"score": round(score, 3), "sentiment": sentiment, "confidence": conf, "opinions": opinions}


def analyze_text(raw_text: str, rating: Optional[float] = None) -> Dict[str, Any]:
    """CRITICAL: `rating` is used ONLY for post-hoc mismatch flag, NEVER for aspect sentiment."""
    t0 = time.perf_counter()
    normalized = normalize_text(raw_text)
    language = detect_language(normalized)
    clauses = segment_clauses(normalized)
    aspects = []
    used_transformer = False

    for clause in clauses:
        low = clause.lower()
        lex_sent = score_clause_lexicon(clause)
        for aspect_name, keywords in ASPECT_KEYWORDS.items():
            matched = None
            for kw in sorted(keywords, key=len, reverse=True):
                if kw in low:
                    matched = kw
                    break
            if not matched:
                continue

            idx = low.find(matched)
            tr_pred = transformer_engine.predict_aspect_pair(aspect_name, clause)
            if tr_pred is not None:
                used_transformer = True
                sentiment = tr_pred["sentiment"]
                score = tr_pred["score"]
                confidence = tr_pred["confidence"]
                method = f"transformer:{tr_pred['model']}"
            else:
                sentiment = lex_sent["sentiment"]
                score = lex_sent["score"]
                confidence = lex_sent["confidence"]
                method = "fastapi_clause_absa_fallback"

            aspects.append({
                "aspect": aspect_name,
                "category": "auto",
                "domain": "auto",
                "matchedTerm": clause[idx:idx + len(matched)],
                "clauseText": clause,
                "sentiment": sentiment,
                "score": score,
                "confidence": confidence,
                "evidenceStart": idx,
                "evidenceEnd": idx + len(matched),
                "opinions": lex_sent["opinions"],
                "isDiscovered": False,
                "method": method,
            })

    if aspects:
        overall_score = round(sum(a["score"] for a in aspects) / len(aspects), 3)
        pos_c = sum(1 for a in aspects if a["sentiment"] == "positive")
        neg_c = sum(1 for a in aspects if a["sentiment"] == "negative")
        conf = round(sum(a["confidence"] for a in aspects) / len(aspects), 3)
    else:
        tr_overall = transformer_engine.predict_aspect_pair("Overall", normalized)
        if tr_overall is not None:
            used_transformer = True
            overall_score = tr_overall["score"]
            conf = tr_overall["confidence"]
            pos_c = 1 if tr_overall["sentiment"] == "positive" else 0
            neg_c = 1 if tr_overall["sentiment"] == "negative" else 0
        else:
            cs = [score_clause_lexicon(c) for c in clauses]
            overall_score = round(sum(c["score"] for c in cs) / max(1, len(cs)), 3)
            pos_c = sum(1 for c in cs if c["sentiment"] == "positive")
            neg_c = sum(1 for c in cs if c["sentiment"] == "negative")
            conf = round(sum(c["confidence"] for c in cs) / max(1, len(cs)), 3)

    overall_sentiment = (
        "mixed" if (pos_c > 0 and neg_c > 0)
        else "positive" if overall_score >= 0.18
        else "negative" if overall_score <= -0.18
        else "neutral"
    )

    has_mismatch = False
    rating_pol = None
    explanation = None
    if rating is not None:
        rating_pol = "positive" if rating >= 4 else "negative" if rating <= 2 else "neutral"
        if rating_pol == "positive" and any(a["sentiment"] == "negative" for a in aspects):
            has_mismatch = True
            explanation = "Star rating is positive while text contains negative aspect sentiment."
        elif rating_pol == "negative" and any(a["sentiment"] == "positive" for a in aspects):
            has_mismatch = True
            explanation = "Star rating is negative while text contains positive aspect sentiment."

    return {
        "originalText": raw_text,
        "normalizedText": normalized,
        "cleanedText": normalized,
        "language": language,
        "overallSentiment": overall_sentiment,
        "overallScore": overall_score,
        "overallConfidence": conf,
        "ratingMismatch": {
            "hasMismatch": has_mismatch,
            "ratingProvided": rating,
            "ratingPolarity": rating_pol,
            "explanation": explanation,
        },
        "aspects": aspects,
        "emotion": {
            "primaryEmotion": "Unknown",
            "secondaryEmotions": [],
            "scores": {"Unknown": 1.0},
            "confidence": 0.3,
            "uncertain": True,
            "evidenceTerms": [],
            "method": "fastapi_transformer" if used_transformer else "fastapi_clause_absa_fallback",
        },
        "engine": "fastapi_transformer" if used_transformer else "fastapi_hybrid",
        "modelVersion": MODEL_VERSION,
        "activeTransformerModel": transformer_engine.active_model_name if used_transformer else None,
        "processingMs": round((time.perf_counter() - t0) * 1000, 2),
        "clauses": clauses,
        "aspectSentimentUsesRating": False,
    }


# ---------------------------------------------------------------------------
# API Schemas & Routes
# ---------------------------------------------------------------------------
class AnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=10000)
    rating: Optional[float] = Field(None, ge=0, le=5)
    domain: Optional[str] = "auto"


class BatchRequest(BaseModel):
    reviews: List[AnalyzeRequest] = Field(..., min_length=1, max_length=500)


class FinetuneRow(BaseModel):
    review_text: str = Field(..., min_length=1, max_length=5000)
    aspect: str = Field(..., min_length=1, max_length=100)
    sentiment: str = Field(..., pattern="^(positive|neutral|negative)$")
    language: Optional[str] = None


class FinetuneRequest(BaseModel):
    rows: List[FinetuneRow] = Field(..., min_length=6, max_length=20000)
    base_model: Optional[str] = None
    epochs: int = Field(2, ge=1, le=10)
    batch_size: int = Field(8, ge=1, le=64)
    learning_rate: float = Field(2e-5, gt=0, lt=1e-2)


@app.get("/health")
def health() -> Dict[str, Any]:
    st = transformer_engine.status()
    return {
        "status": "ok",
        "service": "InsightLens FastAPI NLP",
        "version": MODEL_VERSION,
        "model": st["active_model"] or st["configured_model"],
        "model_loaded": st["model_loaded"],
        "transformers_available": st["transformers_available"],
        "device": st["device"],
    }


class ClauseItem(BaseModel):
    aspect: str = Field("Overall", max_length=80)
    text: str = Field(..., min_length=1, max_length=2000)


class ClauseSentimentRequest(BaseModel):
    items: List[ClauseItem] = Field(..., min_length=1, max_length=40)


@app.post("/api/nlp/clause-sentiment")
def api_clause_sentiment(req: ClauseSentimentRequest) -> Dict[str, Any]:
    """Score the sentiment of each (aspect, clause) pair with the transformer only.
    The Express gateway does aspect extraction itself and fuses these scores with its rule engine."""
    if not transformer_engine.load():
        raise HTTPException(status_code=503, detail=f"Transformer model not loaded: {transformer_engine.load_error}")
    started = time.perf_counter()
    results = []
    for item in req.items:
        pred = transformer_engine.predict_aspect_pair(item.aspect, item.text)
        if pred is None:
            raise HTTPException(status_code=503, detail=f"Transformer inference failed: {transformer_engine.load_error}")
        results.append({"aspect": item.aspect, **pred})
    return {
        "model": transformer_engine.active_model_name,
        "pretrainedSentimentHead": transformer_engine.pretrained_sentiment_head,
        "latencyMs": round((time.perf_counter() - started) * 1000, 2),
        "results": results,
    }


@app.on_event("startup")
def warm_model() -> None:
    """Load the model in the background at start-up so the first request is not slow."""
    if os.environ.get("WARM_MODEL_ON_START", "true").lower() in ("0", "false", "no"):
        return
    import threading

    threading.Thread(target=transformer_engine.load, daemon=True).start()


@app.get("/api/nlp/info")
def api_info() -> Dict[str, Any]:
    return {
        "service": "InsightLens FastAPI NLP",
        "version": MODEL_VERSION,
        "supported_languages": SUPPORTED_LANGUAGES,
        "supported_models": [
            "cardiffnlp/twitter-xlm-roberta-base-sentiment",
            "xlm-roberta-base",
            "google/muril-base-cased",
            "microsoft/mdeberta-v3-base",
            "distilbert-base-multilingual-cased",
        ],
        "aspectSentimentUsesRating": False,
        "transformer": transformer_engine.status(),
    }


@app.post("/api/nlp/analyze")
def api_analyze(req: AnalyzeRequest) -> Dict[str, Any]:
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Review text must not be empty.")
    return analyze_text(req.text, rating=req.rating)


@app.post("/api/nlp/batch")
def api_batch(req: BatchRequest) -> Dict[str, Any]:
    results = [analyze_text(r.text, rating=r.rating) for r in req.reviews]
    return {"count": len(results), "results": results}


@app.post("/api/nlp/finetune")
def api_finetune(req: FinetuneRequest) -> Dict[str, Any]:
    """Fine-tune the configured multilingual transformer on Aspect_Key.csv train split rows."""
    if not TRANSFORMERS_AVAILABLE:
        raise HTTPException(
            status_code=503,
            detail=(
                "Transformer fine-tuning requires PyTorch and HuggingFace Transformers. "
                "Install packages from nlp-service/requirements.txt on a host with >=4 GB RAM or GPU."
            ),
        )

    base_model = req.base_model or DEFAULT_TRANSFORMER_MODEL
    started = time.perf_counter()

    try:
        tokenizer = AutoTokenizer.from_pretrained(base_model)
        model = AutoModelForSequenceClassification.from_pretrained(
            base_model,
            num_labels=len(SENTIMENT_LABELS),
            id2label=ID2LABEL,
            label2id=LABEL2ID,
            ignore_mismatched_sizes=True,
        )

        texts_a = [r.aspect for r in req.rows]
        texts_b = [normalize_text(r.review_text) for r in req.rows]
        labels = [LABEL2ID[r.sentiment] for r in req.rows]

        encodings = tokenizer(
            texts_a,
            texts_b,
            truncation=True,
            padding=True,
            max_length=256,
        )

        class _AbsaDataset(torch.utils.data.Dataset):
            def __init__(self, enc: Dict[str, Any], lbls: List[int]) -> None:
                self.enc = enc
                self.lbls = lbls

            def __getitem__(self, idx: int) -> Dict[str, Any]:
                item = {k: torch.tensor(v[idx]) for k, v in self.enc.items()}
                item["labels"] = torch.tensor(self.lbls[idx])
                return item

            def __len__(self) -> int:
                return len(self.lbls)

        dataset = _AbsaDataset(encodings, labels)
        FINETUNED_MODEL_DIR.mkdir(parents=True, exist_ok=True)
        training_args = TrainingArguments(
            output_dir=str(FINETUNED_MODEL_DIR / "checkpoints"),
            num_train_epochs=req.epochs,
            per_device_train_batch_size=req.batch_size,
            learning_rate=req.learning_rate,
            logging_steps=10,
            save_strategy="no",
            report_to=[],
        )
        trainer = Trainer(model=model, args=training_args, train_dataset=dataset)
        train_result = trainer.train()
        trainer.save_model(str(FINETUNED_MODEL_DIR))
        tokenizer.save_pretrained(str(FINETUNED_MODEL_DIR))
        transformer_engine.reload_finetuned()

        return {
            "status": "completed",
            "base_model": base_model,
            "output_dir": str(FINETUNED_MODEL_DIR),
            "train_rows": len(req.rows),
            "epochs": req.epochs,
            "training_loss": round(float(train_result.training_loss), 5),
            "duration_sec": round(time.perf_counter() - started, 2),
        }
    except Exception as exc:  # pragma: no cover
        raise HTTPException(status_code=500, detail=f"Fine-tuning failed: {type(exc).__name__}: {exc}") from exc
