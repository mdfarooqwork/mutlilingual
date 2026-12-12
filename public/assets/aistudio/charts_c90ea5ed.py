"""
Interactive Visualization Engine for Multi-Lingual ABSA Dashboard.
Built with Plotly for dynamic, responsive, publication-grade analytical charts.
Features a bespoke dark/glassmorphic palette: Emerald, Rose, Amber, and Indigo.
"""

from typing import Dict, List, Optional
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go

# Consistent Project Color Palette
PALETTE = {
    "Positive": "#10B981",    # Vibrant Emerald
    "Negative": "#EF4444",    # Crimson Red
    "Neutral": "#F59E0B",     # Amber Gold
    "Joy": "#10B981",         # Emerald
    "Anger": "#EF4444",       # Rose Red
    "Sadness": "#6366F1",     # Indigo
    "Fear": "#8B5CF6",        # Violet
    "Surprise": "#EC4899",    # Fuchsia Pink
    "Disgust": "#D97706",     # Ochre
    "Background": "rgba(0,0,0,0)",
    "Paper": "rgba(0,0,0,0)",
    "Text": "#E2E8F0",        # Slate light
    "Grid": "rgba(255,255,255,0.08)",
}

DEFAULT_LAYOUT = dict(
    paper_bgcolor=PALETTE["Paper"],
    plot_bgcolor=PALETTE["Background"],
    font=dict(family="Inter, system-ui, sans-serif", color=PALETTE["Text"], size=12),
    margin=dict(l=40, r=30, t=50, b=40),
    legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
)


def render_sentiment_donut(df_reviews: pd.DataFrame) -> go.Figure:
    """Renders a sleek donut chart showing overall sentiment proportions."""
    if df_reviews.empty or "overall_sentiment" not in df_reviews.columns:
        return go.Figure()

    counts = df_reviews["overall_sentiment"].value_counts().reset_index()
    counts.columns = ["Sentiment", "Count"]

    color_map = {
        "Positive": PALETTE["Positive"],
        "Negative": PALETTE["Negative"],
        "Neutral": PALETTE["Neutral"],
    }

    fig = go.Figure(data=[
        go.Pie(
            labels=counts["Sentiment"],
            values=counts["Count"],
            hole=0.62,
            marker=dict(colors=[color_map.get(s, "#94A3B8") for s in counts["Sentiment"]],
                        line=dict(color="#1E293B", width=2)),
            textinfo="label+percent",
            hoverinfo="label+value+percent",
            textfont=dict(size=13, weight="bold"),
        )
    ])

    total = len(df_reviews)
    fig.update_layout(
        **DEFAULT_LAYOUT,
        title=dict(text="<b>Overall Sentiment Distribution</b>", x=0.5, font=dict(size=16)),
        annotations=[dict(text=f"<b>{total}</b><br><span style='font-size:11px;color:#94A3B8;'>Reviews</span>",
                          x=0.5, y=0.5, font_size=18, showarrow=False)],
    )
    return fig


def render_emotion_distribution(df_reviews: pd.DataFrame) -> go.Figure:
    """Renders a horizontal bar chart of the 7 detected emotions."""
    if df_reviews.empty or "overall_emotion" not in df_reviews.columns:
        return go.Figure()

    counts = df_reviews["overall_emotion"].value_counts().reset_index()
    counts.columns = ["Emotion", "Count"]

    color_map = {
        "Joy": PALETTE["Joy"],
        "Anger": PALETTE["Anger"],
        "Sadness": PALETTE["Sadness"],
        "Fear": PALETTE["Fear"],
        "Surprise": PALETTE["Surprise"],
        "Disgust": PALETTE["Disgust"],
        "Neutral": PALETTE["Neutral"],
    }

    fig = go.Figure(data=[
        go.Bar(
            x=counts["Count"],
            y=counts["Emotion"],
            orientation="h",
            marker=dict(
                color=[color_map.get(e, "#94A3B8") for e in counts["Emotion"]],
                line=dict(color="#1E293B", width=1.5)
            ),
            text=counts["Count"],
            textposition="auto",
        )
    ])

    fig.update_layout(
        **DEFAULT_LAYOUT,
        title=dict(text="<b>Affective State & Emotion Breakdown</b>", x=0.5, font=dict(size=16)),
        xaxis=dict(title="Review Count", gridcolor=PALETTE["Grid"]),
        yaxis=dict(categoryorder="total ascending", gridcolor=PALETTE["Grid"]),
    )
    return fig


def render_aspect_sentiment_stacked(df_aspects: pd.DataFrame, top_n: int = 10) -> go.Figure:
    """Renders a 100% stacked bar chart showing sentiment breakdown per aspect."""
    if df_aspects.empty or "aspect_name" not in df_aspects.columns:
        return go.Figure()

    # Select top N most mentioned aspects
    top_aspects = df_aspects["aspect_name"].value_counts().head(top_n).index.tolist()
    sub_df = df_aspects[df_aspects["aspect_name"].isin(top_aspects)]

    # Pivot table with percentages
    pivot = pd.crosstab(
        sub_df["aspect_name"],
        sub_df["aspect_sentiment"],
        normalize="index"
    ) * 100

    # Ensure all columns exist
    for col in ["Positive", "Neutral", "Negative"]:
        if col not in pivot.columns:
            pivot[col] = 0.0

    # Sort by Positive percentage descending
    pivot = pivot.sort_values("Positive", ascending=True)

    fig = go.Figure()
    fig.add_trace(go.Bar(
        y=pivot.index,
        x=pivot["Positive"],
        name="Positive",
        orientation="h",
        marker=dict(color=PALETTE["Positive"]),
        text=[f"{v:.1f}%" if v > 4 else "" for v in pivot["Positive"]],
        textposition="inside",
    ))
    fig.add_trace(go.Bar(
        y=pivot.index,
        x=pivot["Neutral"],
        name="Neutral",
        orientation="h",
        marker=dict(color=PALETTE["Neutral"]),
        text=[f"{v:.1f}%" if v > 4 else "" for v in pivot["Neutral"]],
        textposition="inside",
    ))
    fig.add_trace(go.Bar(
        y=pivot.index,
        x=pivot["Negative"],
        name="Negative",
        orientation="h",
        marker=dict(color=PALETTE["Negative"]),
        text=[f"{v:.1f}%" if v > 4 else "" for v in pivot["Negative"]],
        textposition="inside",
    ))

    fig.update_layout(
        **DEFAULT_LAYOUT,
        barmode="stack",
        title=dict(text=f"<b>Top {top_n} Aspects: Sentiment Breakdown</b>", x=0.5, font=dict(size=16)),
        xaxis=dict(title="Percentage (%)", range=[0, 100], gridcolor=PALETTE["Grid"]),
        yaxis=dict(title="Aspect Name", gridcolor=PALETTE["Grid"]),
    )
    return fig


def render_aspect_priority_matrix(metrics_df: pd.DataFrame) -> go.Figure:
    """
    Renders an Aspect Priority Matrix (Scatter Bubble Plot).
    X-axis: Mentions (Volume)
    Y-axis: Negative Sentiment % (Severity)
    Bubble size: Aspect Priority Index (API)
    Color: Trajectory Status
    """
    if metrics_df.empty:
        return go.Figure()

    color_discrete_map = {
        "Declining": PALETTE["Negative"],
        "Stable": PALETTE["Neutral"],
        "Improving": PALETTE["Positive"],
    }

    fig = px.scatter(
        metrics_df,
        x="mentions",
        y="negative_pct",
        size="api_score",
        color="trajectory_status",
        text="aspect_name",
        hover_name="aspect_name",
        hover_data={"mentions": True, "negative_pct": ":.1f", "api_score": ":.2f", "dominant_emotion": True},
        color_discrete_map=color_discrete_map,
        size_max=36,
    )

    fig.update_traces(
        textposition="top center",
        marker=dict(line=dict(width=1.5, color="#0F172A")),
        textfont=dict(size=11, color="#F8FAFC", family="Inter"),
    )

    fig.update_layout(
        **DEFAULT_LAYOUT,
        title=dict(text="<b>Aspect Priority Matrix (Mentions vs Negative % Risk)</b>", x=0.5, font=dict(size=16)),
        xaxis=dict(title="Total Mentions (Volume)", gridcolor=PALETTE["Grid"]),
        yaxis=dict(title="Negative Sentiment (%)", range=[0, 100], gridcolor=PALETTE["Grid"]),
    )

    # Reference threshold lines for quadrant visualization
    fig.add_hline(y=40, line_dash="dash", line_color="rgba(239, 68, 68, 0.4)", annotation_text="High Risk Threshold (40%)")
    return fig


def render_sentiment_trend_line(trend_df: pd.DataFrame) -> go.Figure:
    """Renders longitudinal time-series curves for sentiment percentages."""
    if trend_df.empty or "period" not in trend_df.columns:
        return go.Figure()

    fig = go.Figure()
    fig.add_trace(go.Scatter(
        x=trend_df["period"],
        y=trend_df["positive_pct"],
        mode="lines+markers",
        name="Positive %",
        line=dict(color=PALETTE["Positive"], width=3),
        marker=dict(size=7),
    ))
    fig.add_trace(go.Scatter(
        x=trend_df["period"],
        y=trend_df["negative_pct"],
        mode="lines+markers",
        name="Negative %",
        line=dict(color=PALETTE["Negative"], width=3),
        marker=dict(size=7),
    ))
    fig.add_trace(go.Scatter(
        x=trend_df["period"],
        y=trend_df["neutral_pct"],
        mode="lines+markers",
        name="Neutral %",
        line=dict(color=PALETTE["Neutral"], width=2, dash="dot"),
        marker=dict(size=5),
    ))

    fig.update_layout(
        **DEFAULT_LAYOUT,
        title=dict(text="<b>Longitudinal Sentiment Evolution Over Time</b>", x=0.5, font=dict(size=16)),
        xaxis=dict(title="Timeline (Period)", gridcolor=PALETTE["Grid"]),
        yaxis=dict(title="Percentage (%)", range=[0, 100], gridcolor=PALETTE["Grid"]),
    )
    return fig


def render_aspect_trajectory_chart(aspect_ts_df: pd.DataFrame, selected_aspects: List[str]) -> go.Figure:
    """Renders line chart tracking sentiment of specific selected aspects over time."""
    if aspect_ts_df.empty or not selected_aspects:
        return go.Figure()

    sub = aspect_ts_df[aspect_ts_df["aspect_name"].isin(selected_aspects)]
    if sub.empty:
        return go.Figure()

    fig = px.line(
        sub,
        x="period",
        y="positive_pct",
        color="aspect_name",
        markers=True,
        line_shape="spline",
    )

    fig.update_layout(
        **DEFAULT_LAYOUT,
        title=dict(text="<b>Aspect-Specific Sentiment Trajectories (Positive %)</b>", x=0.5, font=dict(size=16)),
        xaxis=dict(title="Period", gridcolor=PALETTE["Grid"]),
        yaxis=dict(title="Positive Sentiment (%)", range=[0, 100], gridcolor=PALETTE["Grid"]),
    )
    return fig


def render_emotion_aspect_heatmap(df_aspects: pd.DataFrame, top_n: int = 8) -> go.Figure:
    """Renders cross-tabulated heatmap of Aspect vs Emotion co-occurrence."""
    if df_aspects.empty or "aspect_name" not in df_aspects.columns or "dominant_emotion" not in df_aspects.columns:
        return go.Figure()

    top_aspects = df_aspects["aspect_name"].value_counts().head(top_n).index.tolist()
    sub = df_aspects[df_aspects["aspect_name"].isin(top_aspects)]

    ct = pd.crosstab(sub["aspect_name"], sub["dominant_emotion"])

    fig = go.Figure(data=go.Heatmap(
        z=ct.values,
        x=ct.columns.tolist(),
        y=ct.index.tolist(),
        colorscale="Viridis",
        colorbar=dict(title="Mentions"),
    ))

    fig.update_layout(
        **DEFAULT_LAYOUT,
        title=dict(text=f"<b>Cross-Tabulation: Top {top_n} Aspects vs Emotion Heatmap</b>", x=0.5, font=dict(size=16)),
        xaxis=dict(title="Emotion", gridcolor=PALETTE["Grid"]),
        yaxis=dict(title="Aspect", gridcolor=PALETTE["Grid"]),
    )
    return fig


def render_multilingual_distribution(df_reviews: pd.DataFrame) -> go.Figure:
    """Renders language breakdown bar chart."""
    if df_reviews.empty or "language" not in df_reviews.columns:
        return go.Figure()

    from preprocessing.language_detection import LANGUAGE_MAP
    counts = df_reviews["language"].value_counts().reset_index()
    counts.columns = ["Code", "Count"]
    counts["Language"] = counts["Code"].map(lambda c: LANGUAGE_MAP.get(c, c.upper()))

    fig = px.bar(
        counts,
        x="Language",
        y="Count",
        color="Language",
        text="Count",
        color_discrete_sequence=px.colors.qualitative.Prism,
    )

    fig.update_traces(textposition="outside")
    fig.update_layout(
        **DEFAULT_LAYOUT,
        showlegend=False,
        title=dict(text="<b>Multi-Lingual Dataset Ingestion Breakdown</b>", x=0.5, font=dict(size=16)),
        xaxis=dict(gridcolor=PALETTE["Grid"]),
        yaxis=dict(title="Number of Reviews", gridcolor=PALETTE["Grid"]),
    )
    return fig


def render_language_sentiment_grouped(df_reviews: pd.DataFrame) -> go.Figure:
    """Renders grouped bar chart of sentiment by language."""
    if df_reviews.empty or "language" not in df_reviews.columns:
        return go.Figure()

    from preprocessing.language_detection import LANGUAGE_MAP
    df = df_reviews.copy()
    df["Language_Name"] = df["language"].map(lambda c: LANGUAGE_MAP.get(c, c.upper()))

    ct = pd.crosstab(df["Language_Name"], df["overall_sentiment"], normalize="index") * 100
    for col in ["Positive", "Neutral", "Negative"]:
        if col not in ct.columns:
            ct[col] = 0.0

    fig = go.Figure()
    fig.add_trace(go.Bar(name="Positive", x=ct.index, y=ct["Positive"], marker_color=PALETTE["Positive"]))
    fig.add_trace(go.Bar(name="Neutral", x=ct.index, y=ct["Neutral"], marker_color=PALETTE["Neutral"]))
    fig.add_trace(go.Bar(name="Negative", x=ct.index, y=ct["Negative"], marker_color=PALETTE["Negative"]))

    fig.update_layout(
        **DEFAULT_LAYOUT,
        barmode="group",
        title=dict(text="<b>Sentiment Distribution by Language (%)</b>", x=0.5, font=dict(size=16)),
        xaxis=dict(gridcolor=PALETTE["Grid"]),
        yaxis=dict(title="Percentage (%)", range=[0, 100], gridcolor=PALETTE["Grid"]),
    )
    return fig
