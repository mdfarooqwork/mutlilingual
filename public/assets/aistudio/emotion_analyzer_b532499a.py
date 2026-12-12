"""
Emotion Detection Engine for ABSA.
Classifies text into 7 core affective states:
Joy, Anger, Sadness, Fear, Surprise, Disgust, and Neutral.
Enables fine-grained emotion mining per review and per extracted aspect.
"""

import math
import re
from typing import Dict, List, Tuple, Any

# Primary Emotion Categories
EMOTION_CATEGORIES = [
    "Joy",
    "Anger",
    "Sadness",
    "Fear",
    "Surprise",
    "Disgust",
    "Neutral",
]

# Curated NRC & Psychological Emotion Lexicon
EMOTION_LEXICON: Dict[str, Dict[str, float]] = {
    # Joy
    "love": {"Joy": 0.9}, "loved": {"Joy": 0.9}, "lovely": {"Joy": 0.8},
    "happy": {"Joy": 0.85}, "delight": {"Joy": 0.85}, "delightful": {"Joy": 0.85},
    "excellent": {"Joy": 0.8}, "superb": {"Joy": 0.85}, "awesome": {"Joy": 0.85},
    "amazing": {"Joy": 0.85}, "fantastic": {"Joy": 0.85}, "wonderful": {"Joy": 0.85},
    "perfect": {"Joy": 0.9}, "perfection": {"Joy": 0.9}, "heavenly": {"Joy": 0.85},
    "celebration": {"Joy": 0.8}, "pleasure": {"Joy": 0.8}, "enjoy": {"Joy": 0.8},
    "enjoyed": {"Joy": 0.8}, "delicious": {"Joy": 0.8}, "tasty": {"Joy": 0.75},
    "pristine": {"Joy": 0.75}, "flawless": {"Joy": 0.85}, "magical": {"Joy": 0.85},
    "blazing": {"Joy": 0.7}, "vibrant": {"Joy": 0.75}, "breathtaking": {"Joy": 0.85, "Surprise": 0.6},

    # Anger
    "angry": {"Anger": 0.9}, "furious": {"Anger": 0.95}, "rude": {"Anger": 0.85},
    "frustrating": {"Anger": 0.8}, "frustrated": {"Anger": 0.8}, "annoying": {"Anger": 0.75},
    "annoyed": {"Anger": 0.75}, "scam": {"Anger": 0.9}, "cheat": {"Anger": 0.85},
    "refused": {"Anger": 0.7}, "ignored": {"Anger": 0.75}, "arrogant": {"Anger": 0.85},
    "hostile": {"Anger": 0.85}, "worst": {"Anger": 0.8, "Disgust": 0.5},
    "unacceptable": {"Anger": 0.8}, "screaming": {"Anger": 0.8}, "hate": {"Anger": 0.85},

    # Sadness
    "sad": {"Sadness": 0.9}, "disappointed": {"Sadness": 0.85}, "disappointing": {"Sadness": 0.85},
    "crying": {"Sadness": 0.9}, "grief": {"Sadness": 0.9}, "regret": {"Sadness": 0.8},
    "broken": {"Sadness": 0.75, "Anger": 0.5}, "heartbroken": {"Sadness": 0.95},
    "unhappy": {"Sadness": 0.8}, "depressed": {"Sadness": 0.85}, "drained": {"Sadness": 0.7},
    "degraded": {"Sadness": 0.7}, "hopeless": {"Sadness": 0.85}, "failed": {"Sadness": 0.7, "Anger": 0.5},
    "loss": {"Sadness": 0.75}, "pity": {"Sadness": 0.75},

    # Fear
    "scared": {"Fear": 0.9}, "fear": {"Fear": 0.9}, "afraid": {"Fear": 0.85},
    "danger": {"Fear": 0.9}, "dangerous": {"Fear": 0.9}, "hazard": {"Fear": 0.85},
    "scorching": {"Fear": 0.75, "Anger": 0.5}, "threat": {"Fear": 0.85},
    "exploding": {"Fear": 0.9, "Surprise": 0.7}, "smoke": {"Fear": 0.8},
    "risky": {"Fear": 0.75}, "worried": {"Fear": 0.8}, "anxious": {"Fear": 0.8},
    "alarmed": {"Fear": 0.85}, "panic": {"Fear": 0.9},

    # Surprise
    "surprised": {"Surprise": 0.85}, "surprise": {"Surprise": 0.85},
    "astonished": {"Surprise": 0.9}, "unexpected": {"Surprise": 0.8},
    "unbelievable": {"Surprise": 0.85, "Joy": 0.5}, "shocked": {"Surprise": 0.85, "Fear": 0.5},
    "unreal": {"Surprise": 0.8}, "wow": {"Surprise": 0.85, "Joy": 0.6},
    "suddenly": {"Surprise": 0.7}, "miracle": {"Surprise": 0.8, "Joy": 0.8},

    # Disgust
    "disgusting": {"Disgust": 0.95}, "disgusted": {"Disgust": 0.9}, "nasty": {"Disgust": 0.85},
    "gross": {"Disgust": 0.85}, "vomit": {"Disgust": 0.95}, "filthy": {"Disgust": 0.9},
    "dirty": {"Disgust": 0.8}, "mold": {"Disgust": 0.85}, "hair": {"Disgust": 0.7},
    "insect": {"Disgust": 0.85}, "stains": {"Disgust": 0.75}, "smelly": {"Disgust": 0.85},
    "stink": {"Disgust": 0.85}, "odor": {"Disgust": 0.75}, "foul": {"Disgust": 0.85},
    "revolting": {"Disgust": 0.95}, "rotten": {"Disgust": 0.9}, "sticky": {"Disgust": 0.65},
}


class EmotionAnalyzer:
    """
    Multifaceted Emotion Analyzer.
    Provides probability distribution across 7 emotions and determines the dominant emotion.
    """

    def __init__(self):
        self.categories = EMOTION_CATEGORIES
        self.lexicon = EMOTION_LEXICON

    def analyze_emotion(self, text: str) -> Dict[str, Any]:
        """
        Analyzes the emotional profile of the given text.
        Returns:
            {
                "dominant_emotion": str,
                "confidence": float,
                "distribution": Dict[str, float]  # percentages summing to 1.0
            }
        """
        if not text or not isinstance(text, str):
            return {
                "dominant_emotion": "Neutral",
                "confidence": 1.0,
                "distribution": {cat: (1.0 if cat == "Neutral" else 0.0) for cat in self.categories}
            }

        words = re.findall(r"\b[\w']+\b", text.lower())
        if not words:
            return {
                "dominant_emotion": "Neutral",
                "confidence": 1.0,
                "distribution": {cat: (1.0 if cat == "Neutral" else 0.0) for cat in self.categories}
            }

        scores = {cat: 0.0 for cat in self.categories}
        hits = 0

        for word in words:
            if word in self.lexicon:
                em_map = self.lexicon[word]
                for emo, weight in em_map.items():
                    if emo in scores:
                        scores[emo] += weight
                        hits += 1

        total_weight = sum(scores.values())

        if total_weight <= 0.2:
            # Baseline neutral expression
            scores["Neutral"] = 1.0
            distribution = {cat: 0.0 for cat in self.categories}
            distribution["Neutral"] = 1.0
            return {
                "dominant_emotion": "Neutral",
                "confidence": 0.85,
                "distribution": distribution
            }

        # Normalize into a probability distribution
        # Add a subtle smoothing factor
        distribution = {}
        for cat in self.categories:
            prob = scores[cat] / total_weight
            distribution[cat] = round(prob, 4)

        # Identify dominant emotion
        dominant_emotion = max(distribution.keys(), key=lambda k: distribution[k])
        confidence = distribution[dominant_emotion]

        # If highest emotion is below 0.35 threshold, consider it mixed/neutral
        if confidence < 0.35 and dominant_emotion != "Neutral":
            dominant_emotion = "Neutral"

        return {
            "dominant_emotion": dominant_emotion,
            "confidence": round(confidence, 3),
            "distribution": distribution
        }

    def enrich_aspects_with_emotion(self, aspects: List[Dict[str, Any]], full_text: str) -> List[Dict[str, Any]]:
        """
        Calculates dominant emotion for each aspect based on its clause context.
        """
        for asp in aspects:
            clause = asp.get("clause_text") or full_text
            res = self.analyze_emotion(clause)
            asp["dominant_emotion"] = res["dominant_emotion"]
            asp["emotion_distribution"] = res["distribution"]
        return aspects


# Singleton instance
_emotion_analyzer = EmotionAnalyzer()

def detect_emotion(text: str) -> Dict[str, Any]:
    return _emotion_analyzer.analyze_emotion(text)

def enrich_aspects_with_emotion(aspects: List[Dict[str, Any]], full_text: str) -> List[Dict[str, Any]]:
    return _emotion_analyzer.enrich_aspects_with_emotion(aspects, full_text)
