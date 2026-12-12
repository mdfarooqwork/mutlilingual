"""
Aspect-Based Sentiment Analysis (ABSA) Engine.
Computes sentiment polarity (Positive, Negative, Neutral) and continuous scores [-1.0, 1.0]
specifically bound to isolated aspect clauses, with robust negation and intensifier handling.
"""

import math
import re
from typing import Dict, List, Tuple, Any, Optional

# Sentiment Lexicon: Word -> Polarity Weight in [-1.0, 1.0]
SENTIMENT_LEXICON: Dict[str, float] = {
    # High Positive (+0.7 to +1.0)
    "excellent": 0.85, "superb": 0.85, "outstanding": 0.9, "fantastic": 0.85,
    "awesome": 0.85, "amazing": 0.85, "perfect": 0.95, "love": 0.8,
    "adore": 0.8, "wonderful": 0.8, "flawless": 0.9, "magical": 0.8,
    "breathtaking": 0.9, "heavenly": 0.85, "pristine": 0.8, "impeccable": 0.9,
    "delightful": 0.75, "stellar": 0.85, "brilliant": 0.8, "exceptional": 0.85,
    "spectacular": 0.85, "masterpiece": 0.9, "top-notch": 0.85, "unbeatable": 0.8,
    "delicious": 0.85, "tasty": 0.75, "authentic": 0.7, "crisp": 0.7,

    # Moderate Positive (+0.3 to +0.65)
    "good": 0.5, "great": 0.65, "nice": 0.45, "fast": 0.5, "quick": 0.45,
    "smooth": 0.55, "bright": 0.5, "clear": 0.55, "vibrant": 0.6,
    "reliable": 0.6, "durable": 0.6, "comfortable": 0.6, "courteous": 0.65,
    "polite": 0.6, "attentive": 0.6, "clean": 0.6, "affordable": 0.5,
    "worth": 0.55, "recommend": 0.6, "happy": 0.6, "pleased": 0.55,
    "decent": 0.35, "solid": 0.45, "useful": 0.4, "responsive": 0.55,

    # High Negative (-0.7 to -1.0)
    "terrible": -0.85, "horrible": -0.85, "awful": -0.85, "disaster": -0.9,
    "useless": -0.8, "broken": -0.85, "defective": -0.85, "worst": -0.95,
    "waste": -0.8, "disgusting": -0.9, "nauseous": -0.85, "furious": -0.85,
    "unusable": -0.9, "shattered": -0.85, "counterfeit": -0.95, "scam": -0.95,
    "rude": -0.8, "hostile": -0.85, "annoying": -0.65, "frustrating": -0.75,
    "unacceptable": -0.85, "mold": -0.75, "stains": -0.7, "danger": -0.85,
    "dangerous": -0.85, "dead": -0.8, "failed": -0.8, "failure": -0.8,

    # Moderate Negative (-0.3 to -0.65)
    "bad": -0.55, "poor": -0.6, "slow": -0.5, "drains": -0.6, "drain": -0.55,
    "discharges": -0.5, "overheats": -0.7, "overheating": -0.7, "heat": -0.4,
    "lag": -0.6, "laggy": -0.65, "freezes": -0.65, "freeze": -0.6, "crash": -0.7,
    "crashes": -0.7, "cheap": -0.45, "flickering": -0.6, "noisy": -0.55,
    "loud": -0.45, "noise": -0.4, "muffled": -0.55, "cramped": -0.5,
    "cold": -0.4, "delayed": -0.5, "late": -0.45, "expensive": -0.45,
    "overpriced": -0.65, "inaccurate": -0.6, "leaking": -0.65, "rattling": -0.55,
    "unresponsive": -0.65, "disappointed": -0.65, "disappointing": -0.65,
    "degrade": -0.55, "drops": -0.45, "refused": -0.6, "ignored": -0.65,
}

# Negation words that invert downstream sentiment polarity
NEGATION_WORDS = {
    "not", "no", "never", "none", "neither", "nor", "hardly",
    "scarcely", "barely", "cannot", "cant", "can't", "dont", "don't",
    "doesnt", "doesn't", "didnt", "didn't", "wont", "won't", "wouldnt",
    "wouldn't", "couldnt", "couldn't", "shouldnt", "shouldn't", "without"
}

# Intensifier Boosters: Word -> Scalar Multiplier
INTENSIFIERS: Dict[str, float] = {
    "very": 1.3, "extremely": 1.5, "incredibly": 1.5, "absolutely": 1.4,
    "totally": 1.3, "completely": 1.3, "deeply": 1.3, "remarkably": 1.4,
    "exceptionally": 1.4, "super": 1.3, "ultra": 1.4, "truly": 1.25,
    "really": 1.25, "so": 1.2, "drastically": 1.4, "severely": 1.5,
    "wildly": 1.3, "somewhat": 0.8, "slightly": 0.7, "little": 0.7,
    "bit": 0.7, "barely": 0.6,
}


class AspectSentimentAnalyzer:
    """
    Context-aware Aspect-Based Sentiment Analyzer.
    Evaluates polarity directly on the clause associated with each aspect.
    """

    def __init__(self):
        self.lexicon = SENTIMENT_LEXICON
        self.negations = NEGATION_WORDS
        self.intensifiers = INTENSIFIERS

    def analyze_clause_sentiment(self, clause_text: str) -> Dict[str, Any]:
        """
        Analyzes sentiment of a specific clause.
        Returns:
            {
                "label": "Positive" | "Negative" | "Neutral",
                "score": float [-1.0, 1.0],
                "confidence": float [0.0, 1.0]
            }
        """
        if not clause_text or not isinstance(clause_text, str):
            return {"label": "Neutral", "score": 0.0, "confidence": 0.5}

        # Tokenize preserving contractions
        words = re.findall(r"\b[\w']+\b", clause_text.lower())
        if not words:
            return {"label": "Neutral", "score": 0.0, "confidence": 0.5}

        total_score = 0.0
        sentiment_word_count = 0

        # Context window state
        for i, word in enumerate(words):
            if word in self.lexicon:
                base_weight = self.lexicon[word]

                # Check preceding 3 tokens for negation
                is_negated = False
                for step in range(1, 4):
                    if i - step >= 0:
                        prev_word = words[i - step]
                        if prev_word in self.negations:
                            is_negated = True
                            break

                # Check preceding 2 tokens for intensifiers
                multiplier = 1.0
                for step in range(1, 3):
                    if i - step >= 0:
                        prev_word = words[i - step]
                        if prev_word in self.intensifiers:
                            multiplier *= self.intensifiers[prev_word]

                # Apply modifiers
                effective_weight = base_weight * multiplier
                if is_negated:
                    # Invert and slightly attenuate
                    effective_weight = -effective_weight * 0.85

                total_score += effective_weight
                sentiment_word_count += 1

        # Calculate normalized score
        if sentiment_word_count > 0:
            # Soft normalization using hyperbolic tangent or bounded scale
            normalized_score = math.tanh(total_score)
        else:
            # Check for neutral rating or subtle patterns
            normalized_score = 0.0

        # Clamp between -1.0 and 1.0
        normalized_score = max(-1.0, min(1.0, round(normalized_score, 4)))

        # Determine label and confidence
        if normalized_score >= 0.15:
            label = "Positive"
            confidence = min(0.98, 0.6 + abs(normalized_score) * 0.38)
        elif normalized_score <= -0.15:
            label = "Negative"
            confidence = min(0.98, 0.6 + abs(normalized_score) * 0.38)
        else:
            label = "Neutral"
            confidence = 0.65 - abs(normalized_score) * 0.4

        return {
            "label": label,
            "score": normalized_score,
            "confidence": round(confidence, 3),
        }

    def analyze_review_aspects(self, aspects: List[Dict[str, Any]], full_text: str) -> List[Dict[str, Any]]:
        """
        Takes extracted aspects and enriches each with its contextual sentiment.
        """
        enriched_aspects = []
        for asp in aspects:
            clause = asp.get("clause_text") or full_text
            res = self.analyze_clause_sentiment(clause)

            enriched = dict(asp)
            enriched["aspect_sentiment"] = res["label"]
            enriched["sentiment_score"] = res["score"]
            enriched["confidence"] = res["confidence"]
            enriched_aspects.append(enriched)

        return enriched_aspects

    def analyze_overall_sentiment(self, text: str, rating: Optional[float] = None) -> Dict[str, Any]:
        """
        Computes overall review sentiment, incorporating star rating as an auxiliary signal if present.
        """
        text_sentiment = self.analyze_clause_sentiment(text)
        score = text_sentiment["score"]

        # Incorporate numerical rating if provided (1 to 5 scale)
        if rating is not None and not math.isnan(rating):
            # Map rating 1..5 to [-1.0, 1.0]
            # 1 -> -1.0, 2 -> -0.5, 3 -> 0.0, 4 -> 0.5, 5 -> 1.0
            rating_score = (rating - 3.0) / 2.0
            # Blend 70% text sentiment + 30% star rating
            score = round(score * 0.7 + rating_score * 0.3, 4)

        if score >= 0.15:
            label = "Positive"
        elif score <= -0.15:
            label = "Negative"
        else:
            label = "Neutral"

        return {
            "label": label,
            "score": score,
            "confidence": text_sentiment["confidence"]
        }


# Singleton instance
_sentiment_analyzer = AspectSentimentAnalyzer()

def analyze_sentiment(clause_text: str) -> Dict[str, Any]:
    return _sentiment_analyzer.analyze_clause_sentiment(clause_text)

def analyze_review_aspects(aspects: List[Dict[str, Any]], full_text: str) -> List[Dict[str, Any]]:
    return _sentiment_analyzer.analyze_review_aspects(aspects, full_text)

def analyze_overall_sentiment(text: str, rating: Optional[float] = None) -> Dict[str, Any]:
    return _sentiment_analyzer.analyze_overall_sentiment(text, rating)
