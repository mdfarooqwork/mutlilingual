"""
Trend analysis package for Multi-Lingual ABSA.
"""
from .trend_analyzer import (
    TrendAnalyzer,
    compute_overall_sentiment_trend,
    compute_aspect_sentiment_trends,
    compute_emotion_trend,
)

__all__ = [
    "TrendAnalyzer",
    "compute_overall_sentiment_trend",
    "compute_aspect_sentiment_trends",
    "compute_emotion_trend",
]
