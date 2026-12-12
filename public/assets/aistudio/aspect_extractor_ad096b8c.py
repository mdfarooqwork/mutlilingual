"""
Aspect Extraction and Clause Isolation for ABSA.
Combines domain ontology clusters, noun-phrase grammatical extraction,
and adversative clause segmentation to accurately isolate aspect contexts.
"""

import re
from typing import Dict, List, Set, Tuple, Optional, Any

# Canonical Aspect Ontology with Seed Keywords and Categories
ASPECT_TAXONOMY: Dict[str, Dict[str, Any]] = {
    "Camera": {
        "category": "Hardware",
        "keywords": ["camera", "photo", "photos", "picture", "pictures", "lens", "sensor", "portrait",
                     "selfie", "video", "recording", "bokeh", "megapixels", "night photography", "macro"]
    },
    "Battery": {
        "category": "Hardware",
        "keywords": ["battery", "charging", "charger", "backup", "power", "drain", "charge",
                     "standby", "battery life", "discharges", "overheating battery", "battery backup"]
    },
    "Display": {
        "category": "Hardware",
        "keywords": ["display", "screen", "amoled", "oled", "brightness", "refresh rate",
                     "resolution", "touch", "colors", "touchscreen", "viewing angles", "120hz"]
    },
    "Performance": {
        "category": "Hardware",
        "keywords": ["performance", "speed", "processor", "ram", "lag", "freezing", "restarting",
                     "heating", "overheats", "cooling", "fan", "multitasking", "gpu", "ssd", "smoothness"]
    },
    "Sound": {
        "category": "Hardware",
        "keywords": ["sound", "audio", "speakers", "speaker", "bass", "treble", "noise cancellation",
                     "anc", "microphone", "mic", "earbud", "earbuds", "volume", "soundstage"]
    },
    "Build Quality": {
        "category": "Hardware",
        "keywords": ["build quality", "design", "durability", "material", "chassis", "strap",
                     "hinge", "keyboard", "trackpad", "waterproof", "ergonomics", "plastic", "aluminum", "weight"]
    },
    "Price & Value": {
        "category": "Commercial",
        "keywords": ["price", "cost", "value", "expensive", "affordable", "budget",
                     "overpriced", "discount", "worth", "money", "deal", "cheap"]
    },
    "Customer Service": {
        "category": "Service",
        "keywords": ["customer service", "customer support", "support", "warranty", "refund",
                     "return", "repair", "service center", "staff", "waiter", "manager", "chatbot", "ticket"]
    },
    "Delivery & Shipping": {
        "category": "Logistics",
        "keywords": ["delivery", "shipping", "packaging", "box", "courier", "dispatch",
                     "package", "arrived", "unboxing", "bubble wrap"]
    },
    "Food & Dining": {
        "category": "Food/Beverage",
        "keywords": ["food", "taste", "flavor", "meal", "pasta", "pizza", "buffet",
                     "breakfast", "dinner", "soup", "dessert", "drinks", "salad"]
    },
    "Ambiance & Cleanliness": {
        "category": "Hospitality",
        "keywords": ["cleanliness", "hygiene", "room", "bed", "bathroom", "air conditioning",
                     "ac", "pool", "ambiance", "atmosphere", "mold", "stains", "odor"]
    },
    "Software & Connectivity": {
        "category": "Software",
        "keywords": ["software", "ui", "app", "bluetooth", "wifi", "wi-fi", "connection",
                     "update", "sync", "bugs", "patch", "firmware", "pedometer", "gps"]
    },
}

# Clause Splitters (Adversative conjunctions & punctuation) - Non-capturing group to prevent None in split
CLAUSE_DELIMITERS = re.compile(
    r"\b(?:but|however|although|though|whereas|while|yet|except|on the other hand|nevertheless)\b|[;!?.]",
    re.IGNORECASE
)


class AspectExtractor:
    """
    Hybrid Aspect Extractor combining curated taxonomy mapping with noun-phrase extraction
    and syntactic clause isolation for context-bound sentiment attribution.
    """

    def __init__(self):
        # Build inverted index for fast keyword -> canonical aspect lookup
        self.keyword_to_aspect: Dict[str, Tuple[str, str]] = {}
        for canonical_aspect, details in ASPECT_TAXONOMY.items():
            category = details["category"]
            for kw in details["keywords"]:
                self.keyword_to_aspect[kw.lower()] = (canonical_aspect, category)

        # Sort keywords by length descending so multi-word expressions match first
        self.sorted_keywords = sorted(
            self.keyword_to_aspect.keys(),
            key=lambda k: len(k.split()),
            reverse=True
        )

    def segment_into_clauses(self, text: str) -> List[str]:
        """
        Splits a compound sentence into distinct semantic clauses based on
        conjunctions and punctuation.
        Example: "The camera is great but the battery drains fast"
        -> ["The camera is great", "the battery drains fast"]
        """
        raw_parts = CLAUSE_DELIMITERS.split(text)
        # Filter out empty, None, or delimiter-only tokens
        clauses = []
        for part in raw_parts:
            if part is None:
                continue
            part = part.strip()
            if part and len(part) > 2 and not CLAUSE_DELIMITERS.fullmatch(part):
                clauses.append(part)

        if not clauses:
            clauses = [text.strip()]
        return clauses

    def extract_aspects(self, text: str) -> List[Dict[str, Any]]:
        """
        Extracts all relevant aspects present in the review text.
        For each aspect, locates:
        - canonical aspect name
        - aspect category
        - exact matched term
        - isolated clause text where the aspect occurs
        """
        if not text or not isinstance(text, str):
            return []

        text_lower = text.lower()
        clauses = self.segment_into_clauses(text)
        detected_aspects: List[Dict[str, Any]] = []
        seen_canonical: Set[str] = set()

        # 1. Match against Domain Taxonomy Keywords
        for kw in self.sorted_keywords:
            # Use word-boundary regex to prevent partial substring false positives
            pattern = r"\b" + re.escape(kw) + r"\b"
            if re.search(pattern, text_lower):
                canonical_aspect, category = self.keyword_to_aspect[kw]

                if canonical_aspect not in seen_canonical:
                    seen_canonical.add(canonical_aspect)

                    # Find the specific clause containing this keyword
                    best_clause = ""
                    for cl in clauses:
                        if re.search(pattern, cl.lower()):
                            best_clause = cl
                            break

                    # Fallback to local window if no clause matched cleanly
                    if not best_clause:
                        best_clause = self._extract_local_window(text, kw)

                    detected_aspects.append({
                        "aspect_name": canonical_aspect,
                        "aspect_category": category,
                        "matched_term": kw,
                        "clause_text": best_clause,
                    })

        # 2. Heuristic Noun-Phrase Extraction for domain-agnostic aspects
        # If no ontology aspects detected or text contains specific unlisted components
        if not detected_aspects:
            np_aspects = self._extract_noun_phrases(text)
            for np in np_aspects:
                if np.title() not in seen_canonical and len(seen_canonical) < 3:
                    seen_canonical.add(np.title())
                    detected_aspects.append({
                        "aspect_name": np.title(),
                        "aspect_category": "General Feature",
                        "matched_term": np,
                        "clause_text": text,
                    })

        # If still none detected, assign "Overall Experience" as the default aspect
        if not detected_aspects:
            detected_aspects.append({
                "aspect_name": "Overall Experience",
                "aspect_category": "General",
                "matched_term": "overall",
                "clause_text": text,
            })

        return detected_aspects

    def _extract_local_window(self, text: str, keyword: str, window_words: int = 7) -> str:
        """Extract a window of +/- N words around keyword occurrence."""
        words = text.split()
        kw_parts = keyword.split()
        for i in range(len(words)):
            if words[i:i + len(kw_parts)].lower() == kw_parts:
                start = max(0, i - window_words)
                end = min(len(words), i + len(kw_parts) + window_words)
                return " ".join(words[start:end])
        return text

    def _extract_noun_phrases(self, text: str) -> List[str]:
        """
        Lightweight grammatical pattern matching for candidate aspect noun phrases:
        [Adjective]* [Noun]+ (e.g. 'audio quality', 'key travel', 'truffle pasta')
        """
        # Try spaCy or NLTK if available
        try:
            import nltk
            tokens = nltk.word_tokenize(text)
            tagged = nltk.pos_tag(tokens)
            nouns = [word.lower() for word, pos in tagged if pos in ("NN", "NNS", "NNP") and len(word) > 3]
            return list(dict.fromkeys(nouns))[:2]
        except Exception:
            pass

        # Regex heuristic: words followed by typical evaluative nouns
        pattern = r"\b([a-zA-Z]{3,})\s+(quality|service|experience|performance|life|speed|level|design)\b"
        matches = re.findall(pattern, text, re.IGNORECASE)
        results = [f"{m[0]} {m[1]}".lower() for m in matches]
        return results


# Module singleton
_extractor = AspectExtractor()

def extract_aspects(text: str) -> List[Dict[str, Any]]:
    return _extractor.extract_aspects(text)
