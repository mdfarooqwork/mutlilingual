"""
Dashboard visual charts package for Multi-Lingual ABSA.
"""
from .charts import (
    render_sentiment_donut,
    render_emotion_distribution,
    render_aspect_sentiment_stacked,
    render_aspect_priority_matrix,
    render_sentiment_trend_line,
    render_aspect_trajectory_chart,
    render_emotion_aspect_heatmap,
    render_multilingual_distribution,
    render_language_sentiment_grouped,
    PALETTE,
)

__all__ = [
    "render_sentiment_donut",
    "render_emotion_distribution",
    "render_aspect_sentiment_stacked",
    "render_aspect_priority_matrix",
    "render_sentiment_trend_line",
    "render_aspect_trajectory_chart",
    "render_emotion_aspect_heatmap",
    "render_multilingual_distribution",
    "render_language_sentiment_grouped",
    "PALETTE",
]
