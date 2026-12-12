"""
Emotion detection package for Multi-Lingual ABSA.
"""
from .emotion_analyzer import (
    EmotionAnalyzer,
    detect_emotion,
    enrich_aspects_with_emotion,
    EMOTION_CATEGORIES,
    EMOTION_LEXICON,
)

__all__ = [
    "EmotionAnalyzer",
    "detect_emotion",
    "enrich_aspects_with_emotion",
    "EMOTION_CATEGORIES",
    "EMOTION_LEXICON",
]
