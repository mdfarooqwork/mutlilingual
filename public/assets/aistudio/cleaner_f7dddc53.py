"""
Text Preprocessing Pipeline for ABSA.
Preserves sentiment signals (negation, emoji meaning, punctuation intensity)
while removing noise, URLs, HTML tags, and normalizing character repetitions.
"""

import html
import re
from typing import Dict, List, Tuple

# Comprehensive Emoji to sentiment token mapping
EMOJI_SENTIMENT_MAP: Dict[str, str] = {
    # Positive / Joy
    "❤️": " love ",
    "💖": " love ",
    "😍": " love adore ",
    "🥰": " love ",
    "😊": " happy ",
    "😀": " good ",
    "😃": " good ",
    "😄": " great ",
    "😁": " happy ",
    "🤩": " awesome ",
    "👍": " thumbs up good ",
    "👌": " perfect ",
    "🔥": " excellent fire ",
    "⭐": " star good ",
    "🌟": " star superb ",
    "🎉": " celebration great ",
    "💯": " one hundred percent perfect ",
    "✨": " sparkling great ",

    # Negative / Anger / Disgust / Sadness
    "😡": " angry terrible ",
    "😠": " angry annoyed ",
    "🤬": " furious terrible ",
    "😤": " frustrated bad ",
    "👎": " thumbs down bad ",
    "💔": " broken heart sad ",
    "😢": " sad crying ",
    "😭": " crying devastated ",
    "😞": " disappointed sad ",
    "😔": " sad regret ",
    "🤮": " disgusted vomit ",
    "🤢": " disgusted nauseous ",
    "💩": " poop awful ",
    "💀": " dead awful ",
    "🤦": " facepalm stupid ",
    "🤦‍♂️": " facepalm bad ",
    "🤦‍♀️": " facepalm bad ",

    # Surprise / Fear
    "😱": " shocked terrified ",
    "😨": " scared fearful ",
    "😰": " anxious worried ",
    "😲": " surprised shocked ",
    "🤯": " mind blown astonished ",
    "😐": " neutral flat ",
    "😑": " neutral expressionless ",
}

# Standard English stopwords excluding sentiment-critical negation and contrast words
SENTIMENT_SAFE_STOPWORDS = {
    "a", "about", "above", "after", "again", "all", "am", "an", "and", "any", "are",
    "as", "at", "be", "because", "been", "before", "being", "below", "between",
    "both", "by", "could", "did", "do", "does", "doing", "down", "during", "each",
    "few", "for", "from", "further", "had", "has", "have", "having", "he", "her",
    "here", "hers", "herself", "him", "himself", "his", "how", "i", "if", "in",
    "into", "is", "it", "its", "itself", "me", "more", "most", "my", "myself",
    "of", "off", "on", "once", "only", "or", "other", "ought", "our", "ours",
    "ourselves", "out", "over", "own", "same", "she", "should", "so", "some",
    "such", "than", "that", "the", "their", "theirs", "them", "themselves",
    "then", "there", "these", "they", "this", "those", "through", "to", "too",
    "under", "until", "up", "very", "was", "we", "were", "what", "when", "where",
    "which", "while", "who", "whom", "why", "with", "would", "you", "your",
    "yours", "yourself", "yourselves"
}

# Explicitly PRESERVED sentiment words that must never be removed:
# "not", "no", "nor", "never", "none", "neither", "barely", "hardly", "scarcely",
# "but", "however", "although", "except", "yet", "against"


class TextCleaner:
    """
    Cleans raw review text while meticulously retaining sentiment semantics.
    """

    def __init__(self):
        # Compile common regex patterns for fast batch execution
        self.url_pattern = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
        self.html_pattern = re.compile(r"<.*?>", re.IGNORECASE)
        self.mention_pattern = re.compile(r"@[\w_]+", re.IGNORECASE)
        self.hashtag_pattern = re.compile(r"#(\w+)", re.IGNORECASE)
        # Normalize repeated characters: e.g., "sooooo" -> "soo", "greattt" -> "great"
        self.repeat_char_pattern = re.compile(r"(.)\1{2,}", re.IGNORECASE)
        # Multiple whitespace
        self.whitespace_pattern = re.compile(r"\s+")

    def decode_emojis(self, text: str) -> str:
        """Convert emoji characters into descriptive sentiment tokens."""
        for emoji_char, replacement in EMOJI_SENTIMENT_MAP.items():
            if emoji_char in text:
                text = text.replace(emoji_char, replacement)
        return text

    def normalize_repeated_characters(self, text: str) -> str:
        """Compress sequences of 3+ repeated characters down to 2."""
        # e.g., "cooool" -> "cool", "baaaad" -> "baad"
        return self.repeat_char_pattern.sub(r"\1\1", text)

    def clean(self, text: str, preserve_case_for_ner: bool = False) -> str:
        """
        Execute full cleaning pipeline on input review text.
        """
        if not text or not isinstance(text, str):
            return ""

        # 1. Unescape HTML entities (&amp;, &lt;, etc.)
        cleaned = html.unescape(text)

        # 2. Remove HTML tags
        cleaned = self.html_pattern.sub(" ", cleaned)

        # 3. Remove URLs and links
        cleaned = self.url_pattern.sub(" ", cleaned)

        # 4. Remove User Mentions (@username)
        cleaned = self.mention_pattern.sub(" ", cleaned)

        # 5. Expand hashtags (#batteryLife -> batteryLife)
        cleaned = self.hashtag_pattern.sub(r"\1", cleaned)

        # 6. Transform emojis to sentiment tokens
        cleaned = self.decode_emojis(cleaned)

        # 7. Normalize repeated characters (e.g., "greaaaat" -> "great")
        cleaned = self.normalize_repeated_characters(cleaned)

        # 8. Clean special non-punctuation symbols (keep basic sentence delimiters: . , ! ? ; -)
        cleaned = re.sub(r"[^\w\s.,!?;:\'\"\-—\u0900-\u097F\u0C00-\u0C7F\u0B80-\u0BFF\u0C80-\u0CFF\u0D00-\u0D7F]", " ", cleaned)

        # 9. Case normalization (optional flag for NER preservation)
        if not preserve_case_for_ner:
            cleaned = cleaned.lower()

        # 10. Collapse multiple spaces and trim
        cleaned = self.whitespace_pattern.sub(" ", cleaned).strip()

        return cleaned

    def tokenize(self, text: str) -> List[str]:
        """Simple whitespace and punctuation-aware tokenization."""
        # Handles contractions like don't, can't
        return re.findall(r"\b[\w']+\b|[.,!?;]", text)

    def remove_stopwords(self, tokens: List[str]) -> List[str]:
        """
        Remove trivial stopwords while strictly preserving negation and contrastive tokens.
        """
        return [
            tok for tok in tokens
            if tok.lower() not in SENTIMENT_SAFE_STOPWORDS
        ]

    def clean_and_tokenize(self, text: str) -> Tuple[str, List[str]]:
        """Convenience method returning both cleaned string and token list."""
        cleaned = self.clean(text)
        tokens = self.tokenize(cleaned)
        filtered_tokens = self.remove_stopwords(tokens)
        return cleaned, filtered_tokens


# Module level singleton
_cleaner = TextCleaner()

def clean_text(text: str) -> str:
    return _cleaner.clean(text)
