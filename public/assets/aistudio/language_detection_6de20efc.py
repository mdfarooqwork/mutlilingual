"""
Language Detection and Translation Module.
Supports English, Hindi, Telugu, Tamil, Kannada, and Malayalam.
Includes deterministic Unicode script detection (100% offline, zero-latency)
and an intelligent multi-tier translation pipeline (deep-translator with offline fallback).
"""

import logging
import re
from typing import Dict, Tuple, Optional

logger = logging.getLogger(__name__)

# ISO-639-1 Language Code to Human-readable Name
LANGUAGE_MAP: Dict[str, str] = {
    "en": "English",
    "hi": "Hindi",
    "te": "Telugu",
    "ta": "Tamil",
    "kn": "Kannada",
    "ml": "Malayalam",
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "other": "Other Language",
}

# Unicode Script Ranges for Indic Languages
UNICODE_SCRIPT_RANGES = [
    (re.compile(r"[\u0900-\u097F]"), "hi"),  # Devanagari (Hindi)
    (re.compile(r"[\u0C00-\u0C7F]"), "te"),  # Telugu
    (re.compile(r"[\u0B80-\u0BFF]"), "ta"),  # Tamil
    (re.compile(r"[\u0C80-\u0CFF]"), "kn"),  # Kannada
    (re.compile(r"[\u0D00-\u0D7F]"), "ml"),  # Malayalam
]

# Offline Curated Translation Lexicon for Technical Review Domain
# Guarantees robust offline translation for BTech project demonstrations
OFFLINE_DOMAIN_TRANSLATIONS: Dict[str, Dict[str, str]] = {
    "hi": {
        "कैमरा": "camera", "तस्वीरें": "photos", "तस्वीर": "photo", "फोटो": "photo",
        "बैटरी": "battery", "बैकअप": "backup", "चार्जिंग": "charging", "चार्जर": "charger",
        "स्क्रीन": "screen", "डिस्प्ले": "display", "आवाज": "sound", "साउंड": "sound",
        "बेस": "bass", "परफॉर्मेंस": "performance", "स्पीड": "speed",
        "डिलीवरी": "delivery", "पैकेजिंग": "packaging", "कस्टमर": "customer",
        "सर्विस": "service", "सपोर्ट": "support", "खाना": "food", "कमरा": "room",
        "कमरे": "rooms", "सफाई": "cleanliness", "होटल": "hotel",
        "शानदार": "superb", "अच्छा": "good", "अच्छी": "good", "साफ": "clear clean",
        "खराब": "bad", "बेहतर": "better", "लाजवाब": "fabulous", "दमदार": "powerful",
        "कमजोर": "weak", "गर्म": "hot overheated", "धीमी": "slow", "धीमा": "slow",
        "तेज": "fast", "सस्ता": "cheap", "महंगा": "expensive", "बहुत": "very",
        "लेकिन": "but", "परंतु": "however", "किंतु": "however", "नहीं": "not",
        "समस्या": "problem issue", "बग": "bug", "बग्स": "bugs", "निराशाजनक": "disappointing",
        "घटिया": "terrible awful", "असभ्य": "rude", "अव्वल": "top quality",
    },
    "te": {
        "కెమెరా": "camera", "ఫోటోలు": "photos", "ఫోటో": "photo", "పిక్స్": "photos",
        "బ్యాటరీ": "battery", "ఛార్జింగ్": "charging", "చార్జర్": "charger",
        "డిస్ప్లే": "display", "స్క్రీన్": "screen", "సౌండ్": "sound", "ఆడియో": "audio",
        "పనితీరు": "performance", "లాప్‌టాప్": "laptop", "ఫోన్": "phone",
        "డెలివరీ": "delivery", "ప్యాకేజింగ్": "packaging", "కస్టమర్": "customer",
        "సర్వీస్": "service", "ఆహారం": "food", "రుచి": "taste", "హోటల్": "hotel",
        "రూమ్": "room", "ధర": "price", "నాణ్యత": "quality", "స్ట్రాప్": "strap",
        "అద్భుతంగా": "excellent", "బాగుంది": "is good", "సూపర్": "superb",
        "అదిరిపోయింది": "amazing", "చాలా": "very", "త్వరగా": "quickly",
        "డ్రైన్": "drain", "అయిపోతోంది": "draining out", "కానీ": "but",
        "స్పష్టంగా": "clear", "చెడ్డగా": "bad", "బాలేదు": "not good",
        "దారుణం": "terrible", "నాసిరకంగా": "substandard", "ఎక్కువ": "high more",
        "వేడెక్కుతోంది": "overheating", "సమస్య": "problem", "నిరాకరించారు": "refused",
    },
    "ta": {
        "கேமரா": "camera", "புகைப்படங்கள்": "photos", "பேட்டரி": "battery", "சார்ஜிங்": "charging",
        "டிஸ்பிளே": "display", "திரை": "screen", "ஒலி": "sound", "தரம்": "quality",
        "செயல்திறன்": "performance", "டெலிவரி": "delivery", "சேவை": "service",
        "உணவு": "food", "சுவை": "taste", "விலை": "price", "வடிவமைப்பு": "design",
        "அருமை": "wonderful", "நன்றாக": "good", "வேகமாக": "fast quickly",
        "மோசமாக": "badly", "குறைகிறது": "draining decreasing", "ஆனால்": "but",
        "அதிகம்": "high expensive", "ஏமாற்றமளிக்கும்": "disappointing", "வெப்பமடைகிறது": "overheating",
    },
    "kn": {
        "ಕ್ಯಾಮೆರಾ": "camera", "ಚಿತ್ರಗಳು": "pictures", "ಬ್ಯಾಟರಿ": "battery", "ಚಾರ್ಜಿಂಗ್": "charging",
        "ಡಿಸ್ಪ್ಲೇ": "display", "ಪರದೆಯ": "screen", "ಧ್ವನಿ": "sound", "ಗುಣಮಟ್ಟ": "quality",
        "ಕಾರ್ಯಕ್ಷಮತೆ": "performance", "ಗ್ರಾಹಕ": "customer", "ಸೇವೆ": "service",
        "ಆಹಾರ": "food", "ಬೆಲೆ": "price", "ವಿನ್ಯಾಸ": "design",
        "ಅತ್ಯುತ್ತಮವಾಗಿದೆ": "excellent", "ಉತ್ತಮ": "good", "ಬೇಗನೆ": "fast quickly",
        "ಖಾಲಿಯಾಗುತ್ತದೆ": "empties drains", "ಆದರೆ": "but", "ಕಳಪೆಯಾಗಿದೆ": "poor bad",
        "ಕೆಟ್ಟದಾಗಿದೆ": "is bad", "ತುಂಬಾ": "very", "ಕಡಿಮೆ": "low",
    },
    "ml": {
        "ക്യാമറ": "camera", "ചിത്രങ്ങൾ": "pictures", "ബാറ്ററി": "battery", "ചാർജ്": "charge",
        "ഡിസ്‌പ്ലേ": "display", "ശബ്ദ": "sound", "നിലവാരം": "quality", "ഫോൺ": "phone",
        "ഭക്ഷണം": "food", "വില": "price", "സേവനം": "service",
        "മികച്ചതാണ്": "is excellent", "നല്ലതാണ്": "is good", "വേഗത്തിൽ": "quickly",
        "തീരുന്നു": "drains ends", "എന്നാൽ": "but", "ചൂടാകുന്നു": "heats up",
        "തൃപ്തികരമല്ല": "unsatisfactory", "സാവധാനത്തിലാണ്": "very slow",
    }
}


class LanguageDetectorTranslator:
    """
    Detects input language and provides translation to English for unified ABSA processing.
    """

    def __init__(self):
        self._deep_translator_available = None
        self._translator_instance = None

    def detect_language(self, text: str) -> Tuple[str, str]:
        """
        Detects the language of the input text.
        Returns (language_code, language_name).
        """
        if not text or not isinstance(text, str):
            return "en", "English"

        # 1. High-accuracy Unicode Script Matching (100% offline, covers Indian languages)
        for pattern, lang_code in UNICODE_SCRIPT_RANGES:
            # If at least 3 characters match the script, confirm language
            matches = pattern.findall(text)
            if len(matches) >= 3:
                return lang_code, LANGUAGE_MAP.get(lang_code, "Indian Language")

        # 2. Try third-party langdetect if available
        try:
            from langdetect import detect
            code = detect(text)
            if code in LANGUAGE_MAP:
                return code, LANGUAGE_MAP[code]
            return code, code.upper()
        except Exception:
            pass

        # 3. Default to English for standard Latin text
        return "en", "English"


    def translate_to_english(
        self,
        text: str,
        source_lang: Optional[str] = None,
        force_offline: bool = False
    ) -> Tuple[str, str]:
        """
        Translates text to English if needed.
        Returns: (translated_text, detected_language_code).
        Preserves original text if already English.
        """
        if not text or not isinstance(text, str):
            return "", "en"

        if source_lang is None or source_lang == "auto":
            source_lang, _ = self.detect_language(text)

        # If already English, no translation necessary
        if source_lang == "en":
            return text, "en"

        # Offline domain lexical translation
        lexical_translated = self._offline_lexical_translate(text, source_lang)

        # If online translation is enabled and not forced offline, try GoogleTranslator
        if not force_offline:
            try:
                from deep_translator import GoogleTranslator
                translator = GoogleTranslator(source="auto", target="en")
                online_translated = translator.translate(text)
                if online_translated and len(online_translated.strip()) > 0:
                    # Ensure any untranslated technical terms are mapped
                    final = self._offline_lexical_translate(online_translated, source_lang)
                    return final.strip(), source_lang
            except Exception:
                pass

        return lexical_translated, source_lang

    def _offline_lexical_translate(self, text: str, lang: str) -> str:
        """
        Performs rule-based word-and-phrase mapping for domain vocabulary when offline.
        Ensures aspects and sentiment polarities are preserved for downstream ABSA.
        """
        lang_dict = OFFLINE_DOMAIN_TRANSLATIONS.get(lang, {})
        if not lang_dict:
            return text

        # Sort keys by length descending to match longest multi-word expressions first
        sorted_keys = sorted(lang_dict.keys(), key=len, reverse=True)
        result = text
        for k in sorted_keys:
            if k in result:
                result = result.replace(k, f" {lang_dict[k]} ")

        return re.sub(r"\s+", " ", result).strip()


# Singleton instance
_detector_translator = LanguageDetectorTranslator()

def detect_language(text: str) -> Tuple[str, str]:
    return _detector_translator.detect_language(text)

def translate_to_english(text: str, source_lang: Optional[str] = None, force_offline: bool = False) -> Tuple[str, str]:
    return _detector_translator.translate_to_english(text, source_lang, force_offline=force_offline)
