"""
Sentiment analysis package for Multi-Lingual ABSA.
"""
from .sentiment_analyzer import (
    AspectSentimentAnalyzer,
    analyze_sentiment,
    analyze_review_aspects,
    analyze_overall_sentiment,
    SENTIMENT_LEXICON,
)

__all__ = [
    "AspectSentimentAnalyzer",
    "analyze_sentiment",
    "analyze_review_aspects",
    "analyze_overall_sentiment",
    "SENTIMENT_LEXICON",
]
