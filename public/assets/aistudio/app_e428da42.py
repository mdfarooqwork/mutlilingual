"""
Aspect-Based Sentiment and Opinion Mining for Data-Driven Decision Making:
A Multi-Lingual Emotion-Trend Dashboard
BTech Final-Year Software Engineering Project

Main Streamlit Application Entrypoint.
"""

import os
import sys
from datetime import datetime
import pandas as pd
import streamlit as st
import plotly.graph_objects as go

# Configure Streamlit page settings
st.set_page_config(
    page_title="Multi-Lingual ABSA Dashboard",
    page_icon="🧠",
    layout="wide",
    initial_sidebar_state="expanded",
)

# Add project root to sys.path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from database.database import get_db
from utils.helpers import (
    load_and_validate_file,
    run_single_review_pipeline,
    process_dataset_batch,
    convert_df_to_csv,
    generate_executive_summary_report,
)
from trend.trend_analyzer import (
    compute_overall_sentiment_trend,
    compute_aspect_sentiment_trends,
    compute_emotion_trend,
)
from decision.decision_engine import evaluate_aspects
from dashboard.charts import (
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
from preprocessing.language_detection import LANGUAGE_MAP

# ---------------------------------------------------------
# CUSTOM MODERN CSS STYLING (Dark Glassmorphic Theme)
# ---------------------------------------------------------
CUSTOM_CSS = """
<style>
    /* Google Fonts */
    @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap');

    html, body, [class*="css"] {
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
    }

    /* Main Container Padding */
    .block-container {
        padding-top: 1.8rem;
        padding-bottom: 2.5rem;
    }

    /* Gradient Headers */
    .hero-title {
        font-size: 2.1rem;
        font-weight: 800;
        background: linear-gradient(135deg, #38BDF8 0%, #818CF8 50%, #C084FC 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        margin-bottom: 0.25rem;
    }

    .hero-subtitle {
        color: #94A3B8;
        font-size: 0.95rem;
        font-weight: 400;
        margin-bottom: 1.5rem;
    }

    /* Metric Cards */
    .metric-card {
        background: rgba(30, 41, 59, 0.7);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 12px;
        padding: 1.1rem 1.2rem;
        box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.25);
        backdrop-filter: blur(10px);
        transition: transform 0.2s ease, border-color 0.2s ease;
    }
    .metric-card:hover {
        transform: translateY(-2px);
        border-color: rgba(56, 189, 248, 0.3);
    }
    .metric-label {
        color: #94A3B8;
        font-size: 0.78rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 0.35rem;
    }
    .metric-val {
        font-size: 1.8rem;
        font-weight: 700;
        color: #F8FAFC;
    }
    .metric-sub {
        font-size: 0.75rem;
        color: #64748B;
        margin-top: 0.25rem;
    }

    /* Custom Badge Pills */
    .badge-pos {
        background: rgba(16, 185, 129, 0.15);
        color: #10B981;
        border: 1px solid rgba(16, 185, 129, 0.3);
        padding: 3px 10px;
        border-radius: 20px;
        font-weight: 600;
        font-size: 0.78rem;
        display: inline-block;
    }
    .badge-neg {
        background: rgba(239, 68, 68, 0.15);
        color: #EF4444;
        border: 1px solid rgba(239, 68, 68, 0.3);
        padding: 3px 10px;
        border-radius: 20px;
        font-weight: 600;
        font-size: 0.78rem;
        display: inline-block;
    }
    .badge-neu {
        background: rgba(245, 158, 11, 0.15);
        color: #F59E0B;
        border: 1px solid rgba(245, 158, 11, 0.3);
        padding: 3px 10px;
        border-radius: 20px;
        font-weight: 600;
        font-size: 0.78rem;
        display: inline-block;
    }
    .badge-crit {
        background: rgba(239, 68, 68, 0.25);
        color: #FCA5A5;
        border: 1px solid #EF4444;
        padding: 4px 12px;
        border-radius: 8px;
        font-weight: 700;
        font-size: 0.8rem;
        display: inline-block;
    }

    /* Aspect Card in Single Review View */
    .aspect-pill {
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 10px;
        padding: 0.85rem 1rem;
        margin-bottom: 0.75rem;
    }

    /* Sidebar aesthetics */
    [data-testid="stSidebar"] {
        background-color: #0B1120;
        border-right: 1px solid rgba(255, 255, 255, 0.05);
    }
</style>
"""
st.markdown(CUSTOM_CSS, unsafe_allow_html=True)


# ---------------------------------------------------------
# DATABASE & DATA SYNCHRONIZATION HELPERS
# ---------------------------------------------------------
db = get_db()

def load_active_data():
    """Fetches active dataset from SQLite database."""
    df_revs = db.get_all_reviews()
    df_asps = db.get_all_aspects()
    return df_revs, df_asps


def show_no_data_state(feature_name: str = "this view"):
    """Renders a friendly card with a one-click button to load sample data."""
    st.info(f"💡 No active review dataset is currently loaded to render {feature_name}.")
    st.markdown("You can upload your own dataset on the **🏠 Home & Ingestion** page or click below to immediately analyze and load the built-in **200 multi-lingual customer reviews**:")
    clean_key = "".join(c for c in feature_name if c.isalnum())
    if st.button("🚀 Load Demonstration Dataset (200 Reviews Now)", key=f"quick_btn_{clean_key}", type="primary"):
        sample_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "sample_reviews.csv")
        norm_df, msg = load_and_validate_file(sample_path)
        if norm_df is not None:
            with st.spinner("Analyzing 200 multi-lingual reviews and populating SQLite database..."):
                db.clear_database()
                process_dataset_batch(norm_df)
                st.success("Demonstration dataset analyzed and loaded!")
                st.rerun()
        else:
            st.error(msg)


# ---------------------------------------------------------
# SIDEBAR NAVIGATION & SYSTEM ACTIONS
# ---------------------------------------------------------
with st.sidebar:
    st.markdown("### 🧠 ABSA Intelligence")
    st.markdown(
        "<span style='font-size:0.8rem; color:#94A3B8;'>BTech Final-Year Capstone Project</span>",
        unsafe_allow_html=True
    )
    st.markdown("---")

    page_selection = st.radio(
        "Navigation",
        [
            "🏠 1. Home & Ingestion",
            "📊 2. Sentiment Overview",
            "🎯 3. Aspect Analysis",
            "🎭 4. Emotion Mining",
            "📈 5. Trend Analysis",
            "🌐 6. Multi-Lingual Insights",
            "💡 7. Decision Support (DSS)",
            "🔍 8. Review Explorer & Export",
        ],
        index=0,
    )

    st.markdown("---")
    st.markdown("#### ⚡ Quick Actions")

    # Quick-load sample dataset button
    if st.button("🚀 Load Sample Dataset (200 Reviews)", use_container_width=True):
        sample_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "sample_reviews.csv")
        if os.path.exists(sample_path):
            with st.spinner("Analyzing 200 multi-lingual records across all NLP pipelines..."):
                norm_df, msg = load_and_validate_file(sample_path)
                if norm_df is not None:
                    db.clear_database()
                    process_dataset_batch(norm_df)
                    st.success("Sample dataset analyzed & loaded into SQLite!")
                    st.rerun()
                else:
                    st.error(msg)
        else:
            st.error("Sample dataset file not found at data/sample_reviews.csv")

    # Clear database button
    if st.button("🗑️ Reset / Clear Database", use_container_width=True):
        db.clear_database()
        st.warning("Database reset. Ingest a dataset or click Quick Load.")
        st.rerun()

    # System Status & Health check
    st.markdown("---")
    stats = db.get_database_stats()
    st.markdown("#### 📦 Database Status")
    st.markdown(f"- **Stored Reviews:** `{stats['total_reviews']}`")
    st.markdown(f"- **Aspect Mentions:** `{stats['total_aspect_mentions']}`")
    st.markdown(f"- **Unique Aspects:** `{stats['unique_aspects']}`")
    st.markdown(f"- **Languages:** `{stats['languages_detected']}`")
    st.markdown(
        "<span style='font-size:0.75rem; color:#64748B;'>Engine: Offline Hybrid Rule-NLP + SQLite</span>",
        unsafe_allow_html=True
    )


# Fetch current dataset state (Auto-populate demonstration dataset on first launch if DB is empty)
df_reviews, df_aspects = load_active_data()
if df_reviews.empty:
    sample_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "sample_reviews.csv")
    if os.path.exists(sample_path):
        norm_df, _ = load_and_validate_file(sample_path)
        if norm_df is not None:
            process_dataset_batch(norm_df)
            df_reviews, df_aspects = load_active_data()
has_data = not df_reviews.empty


# =========================================================
# PAGE 1: HOME & INGESTION
# =========================================================
if page_selection.startswith("🏠"):
    st.markdown('<div class="hero-title">Aspect-Based Sentiment & Opinion Mining</div>', unsafe_allow_html=True)
    st.markdown(
        '<div class="hero-subtitle">Multi-Lingual Emotion-Trend Dashboard for Data-Driven Decision Making • BTech Final-Year Project</div>',
        unsafe_allow_html=True
    )

    tab_upload, tab_live = st.tabs(["📁 Dataset Ingestion & Batch Analysis", "🔬 Live Single Review Testing Sandbox"])

    # TAB 1: DATASET UPLOAD
    with tab_upload:
        st.markdown("#### Upload Customer Review Dataset")
        st.info("Supported formats: **CSV** or **Excel (.xlsx, .xls)**. Columns supported: `review`, `date`, `product`, `language`, `rating`.")

        uploaded_file = st.file_uploader("Upload review dataset file", type=["csv", "xlsx", "xls"], key="dataset_uploader")

        col_up1, col_up2 = st.columns([2, 1])

        with col_up1:
            if uploaded_file is not None:
                norm_df, validation_msg = load_and_validate_file(uploaded_file)
                if norm_df is not None:
                    st.success(validation_msg)
                    st.markdown("##### Preview of Ingested Records (First 5 Rows):")
                    st.dataframe(norm_df.head(5), use_container_width=True)

                    if st.button("🚀 Run Full ABSA Pipeline On Dataset", type="primary", use_container_width=True):
                        prog_bar = st.progress(0.0)
                        status_text = st.empty()

                        def update_prog(pct, msg):
                            prog_bar.progress(pct)
                            status_text.text(msg)

                        db.clear_database()
                        process_dataset_batch(norm_df, progress_callback=update_prog)
                        status_text.text("Analysis Complete!")
                        st.success(f"Successfully processed {len(norm_df)} reviews and stored in SQLite database!")
                        st.balloons()
                        st.rerun()
                else:
                    st.error(validation_msg)

        with col_up2:
            st.markdown("##### Or Quick Start with Demonstration Data:")
            st.markdown("Use the pre-packaged dataset of **200 diverse customer reviews** across 6 languages (English, Hindi, Telugu, Tamil, Kannada, Malayalam).")
            if st.button("⚡ Click to Load Demonstration Dataset", use_container_width=True):
                sample_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "sample_reviews.csv")
                norm_df, msg = load_and_validate_file(sample_path)
                if norm_df is not None:
                    with st.spinner("Processing batch demonstration data..."):
                        db.clear_database()
                        process_dataset_batch(norm_df)
                        st.success("200 reviews successfully analyzed!")
                        st.rerun()

        # Architecture diagram summary
        st.markdown("---")
        st.markdown("#### 🏛️ System Analytical Pipeline")
        st.code(
            """
[Raw Input / CSV] ──► [Language Detection] ──► [Text Cleaner & Emoji Normalizer]
                            │                               │
                            ▼                               ▼
               [Indic/Language Translator] ◄────────[Punctuation & Slang Guard]
                            │
                            ▼
              [Aspect Clause Segmentation & Hybrid Extraction]
                            │
             ┌──────────────┴──────────────┐
             ▼                             ▼
   [Aspect Sentiment Analysis]    [Emotion Affective Mining]
   (Positive / Negative / Neutral) (Joy, Anger, Sadness, etc.)
             │                             │
             └──────────────┬──────────────┘
                            ▼
                 [Temporal Trend Engine]
                            │
                            ▼
            [Data-Driven Decision Support System]
            (Aspect Priority Index & Action Directives)
            """,
            language="text"
        )

    # TAB 2: LIVE SINGLE REVIEW TESTING SANDBOX
    with tab_live:
        st.markdown("#### Real-Time Interactive Review Analyzer")
        st.markdown("Test individual sentences or multi-clause reviews in English or Indian languages (Hindi, Telugu, Tamil, etc.).")

        sample_inputs = [
            "The camera quality is excellent but the battery drains very quickly.",
            "The food tastes good but the service is slow.",
            "कैमरा बहुत शानदार है और तस्वीरें बहुत साफ आती हैं लेकिन बैटरी बैकअप थोड़ा कम है।",
            "కెమెరా క్వాలిటీ అద్భుతంగా ఉంది కానీ బ్యాటరీ చాలా త్వరగా డ్రైన్ అవుతోంది.",
            "Sound quality is rich and immersive, although noise cancellation struggles in windy weather.",
            "The room hygiene was spotless and breakfast buffet had extensive vegetarian options.",
        ]

        preset_choice = st.selectbox("Select a sample review to prefill or type your own below:", ["-- Custom Input --"] + sample_inputs)

        input_text = st.text_area(
            "Enter customer review text:",
            value="" if preset_choice == "-- Custom Input --" else preset_choice,
            height=100,
            placeholder="Type or paste any review here (e.g., 'The camera is amazing but the battery life is terrible...')"
        )

        col_in1, col_in2, col_in3 = st.columns([1, 1, 1])
        with col_in1:
            rating_in = st.slider("Star Rating (Optional)", min_value=1.0, max_value=5.0, value=3.0, step=0.5)
        with col_in2:
            prod_in = st.text_input("Product / Service Name", value="Smartphone X")
        with col_in3:
            st.markdown("<br>", unsafe_allow_html=True)
            analyze_btn = st.button("🔍 Analyze Review Now", type="primary", use_container_width=True)

        if analyze_btn and input_text.strip():
            with st.spinner("Executing end-to-end ABSA analysis..."):
                res = run_single_review_pipeline(input_text, rating=rating_in, product=prod_in)

            st.markdown("---")
            st.markdown("### 🔬 Execution Trace & Extraction Results")

            # Meta row
            col_m1, col_m2, col_m3, col_m4 = st.columns(4)
            with col_m1:
                st.markdown(f'<div class="metric-card"><div class="metric-label">Detected Language</div><div class="metric-val" style="font-size:1.3rem;">{res["language_name"]}</div><div class="metric-sub">ISO Code: {res["language_code"]}</div></div>', unsafe_allow_html=True)
            with col_m2:
                sent_class = "badge-pos" if res["overall_sentiment"] == "Positive" else ("badge-neg" if res["overall_sentiment"] == "Negative" else "badge-neu")
                st.markdown(f'<div class="metric-card"><div class="metric-label">Overall Sentiment</div><div class="metric-val" style="font-size:1.3rem;"><span class="{sent_class}">{res["overall_sentiment"]}</span></div><div class="metric-sub">Polarity: {res["sentiment_score"]:+.2f}</div></div>', unsafe_allow_html=True)
            with col_m3:
                st.markdown(f'<div class="metric-card"><div class="metric-label">Dominant Emotion</div><div class="metric-val" style="font-size:1.3rem;">{res["overall_emotion"]}</div><div class="metric-sub">Affective State</div></div>', unsafe_allow_html=True)
            with col_m4:
                st.markdown(f'<div class="metric-card"><div class="metric-label">Aspects Found</div><div class="metric-val" style="font-size:1.3rem;">{len(res["aspects"])}</div><div class="metric-sub">Features Mined</div></div>', unsafe_allow_html=True)

            st.markdown("<br>", unsafe_allow_html=True)

            # Translation and Cleaning breakdown
            with st.expander("🛠️ Intermediate Preprocessing Artifacts (Cleaner & Translation)", expanded=False):
                st.markdown(f"- **Cleaned Text:** `{res['cleaned_text']}`")
                st.markdown(f"- **Normalized / Translated English:** `{res['translated_text']}`")

            # Aspect Details Cards
            st.markdown("#### 🎯 Aspect-Level Sentiment & Emotion Attribution")
            if res["aspects"]:
                for asp in res["aspects"]:
                    s_label = asp["aspect_sentiment"]
                    s_class = "badge-pos" if s_label == "Positive" else ("badge-neg" if s_label == "Negative" else "badge-neu")
                    st.markdown(
                        f"""
                        <div class="aspect-pill">
                            <div style="display:flex; justify-content:space-between; align-items:center;">
                                <span style="font-weight:700; font-size:1.1rem; color:#38BDF8;">{asp['aspect_name']}</span>
                                <div>
                                    <span class="{s_class}">{s_label} ({asp['sentiment_score']:+.2f})</span>
                                    <span style="background:rgba(99,102,241,0.2); color:#818CF8; border:1px solid rgba(99,102,241,0.4); padding:3px 10px; border-radius:20px; font-weight:600; font-size:0.78rem; margin-left:6px;">{asp['dominant_emotion']}</span>
                                </div>
                            </div>
                            <div style="margin-top:0.4rem; color:#CBD5E1; font-size:0.88rem;">
                                <b>Contextual Clause:</b> <i>"{asp.get('clause_text', '')}"</i>
                            </div>
                            <div style="margin-top:0.25rem; color:#64748B; font-size:0.75rem;">
                                Category: {asp.get('aspect_category', 'General')} | Matched Keyword: <code>{asp.get('matched_term', '')}</code>
                            </div>
                        </div>
                        """,
                        unsafe_allow_html=True
                    )
            else:
                st.info("No specific hardware/service aspects found. Assigned to 'Overall Experience'.")


# =========================================================
# PAGE 2: SENTIMENT OVERVIEW
# =========================================================
elif page_selection.startswith("📊"):
    st.markdown('<div class="hero-title">Sentiment & Affective Overview</div>', unsafe_allow_html=True)
    st.markdown('<div class="hero-subtitle">High-level distribution of customer polarities, rating metrics, and overall emotion prevalence.</div>', unsafe_allow_html=True)

    if not has_data:
        show_no_data_state("Page 2: Sentiment Overview")
    else:
        total_revs = len(df_reviews)
        pos_revs = (df_reviews["overall_sentiment"] == "Positive").sum()
        neg_revs = (df_reviews["overall_sentiment"] == "Negative").sum()
        neu_revs = (df_reviews["overall_sentiment"] == "Neutral").sum()

        pos_pct = round((pos_revs / total_revs) * 100, 1)
        neg_pct = round((neg_revs / total_revs) * 100, 1)
        neu_pct = round((neu_revs / total_revs) * 100, 1)
        nss = round(pos_pct - neg_pct, 1)
        dom_emo = df_reviews["overall_emotion"].mode()[0] if "overall_emotion" in df_reviews.columns else "Neutral"

        # KPI Row
        kpi1, kpi2, kpi3, kpi4, kpi5 = st.columns(5)
        with kpi1:
            st.markdown(f'<div class="metric-card"><div class="metric-label">Total Reviews</div><div class="metric-val">{total_revs}</div><div class="metric-sub">Analyzed corpus</div></div>', unsafe_allow_html=True)
        with kpi2:
            st.markdown(f'<div class="metric-card"><div class="metric-label">Positive</div><div class="metric-val" style="color:#10B981;">{pos_pct}%</div><div class="metric-sub">{pos_revs} reviews</div></div>', unsafe_allow_html=True)
        with kpi3:
            st.markdown(f'<div class="metric-card"><div class="metric-label">Negative</div><div class="metric-val" style="color:#EF4444;">{neg_pct}%</div><div class="metric-sub">{neg_revs} reviews</div></div>', unsafe_allow_html=True)
        with kpi4:
            st.markdown(f'<div class="metric-card"><div class="metric-label">Neutral</div><div class="metric-val" style="color:#F59E0B;">{neu_pct}%</div><div class="metric-sub">{neu_revs} reviews</div></div>', unsafe_allow_html=True)
        with kpi5:
            st.markdown(f'<div class="metric-card"><div class="metric-label">Net Sentiment (NSS)</div><div class="metric-val">{nss:+.1f}</div><div class="metric-sub">Pos% minus Neg%</div></div>', unsafe_allow_html=True)

        st.markdown("<br>", unsafe_allow_html=True)

        # Charts Row
        c1, c2 = st.columns(2)
        with c1:
            fig_donut = render_sentiment_donut(df_reviews)
            st.plotly_chart(fig_donut, use_container_width=True)
        with c2:
            fig_emo = render_emotion_distribution(df_reviews)
            st.plotly_chart(fig_emo, use_container_width=True)

        # Rating vs Sentiment
        st.markdown("---")
        st.markdown("#### 🌟 Star Rating vs Analyzed Sentiment Polarity")
        if "rating" in df_reviews.columns:
            rate_ct = pd.crosstab(df_reviews["rating"], df_reviews["overall_sentiment"]).reset_index()
            for col in ["Positive", "Neutral", "Negative"]:
                if col not in rate_ct.columns:
                    rate_ct[col] = 0

            fig_rate = go.Figure()
            fig_rate.add_trace(go.Bar(name="Positive", x=rate_ct["rating"], y=rate_ct["Positive"], marker_color=PALETTE["Positive"]))
            fig_rate.add_trace(go.Bar(name="Neutral", x=rate_ct["rating"], y=rate_ct["Neutral"], marker_color=PALETTE["Neutral"]))
            fig_rate.add_trace(go.Bar(name="Negative", x=rate_ct["rating"], y=rate_ct["Negative"], marker_color=PALETTE["Negative"]))
            fig_rate.update_layout(
                barmode="group",
                paper_bgcolor="rgba(0,0,0,0)",
                plot_bgcolor="rgba(0,0,0,0)",
                font=dict(family="Inter, sans-serif", color="#E2E8F0", size=12),
                xaxis=dict(title="Star Rating", gridcolor="rgba(255,255,255,0.08)"),
                yaxis=dict(title="Review Count", gridcolor="rgba(255,255,255,0.08)"),
                margin=dict(l=40, r=30, t=30, b=40),
                legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1)
            )
            st.plotly_chart(fig_rate, use_container_width=True)


# =========================================================
# PAGE 3: ASPECT ANALYSIS
# =========================================================
elif page_selection.startswith("🎯"):
    st.markdown('<div class="hero-title">Aspect-Based Sentiment Mining (ABSA)</div>', unsafe_allow_html=True)
    st.markdown('<div class="hero-subtitle">Granular extraction and sentiment attribution for specific features, hardware, and service components.</div>', unsafe_allow_html=True)

    if not has_data or df_aspects.empty:
        show_no_data_state("Page 3: Aspect Analysis")
    else:
        # Aspect Summary Metrics
        top_aspects_list = df_aspects["aspect_name"].value_counts()
        total_mentions = len(df_aspects)
        distinct_aspects = len(top_aspects_list)

        # Calculate best and worst rated aspects
        asp_pos_rate = {}
        for asp, grp in df_aspects.groupby("aspect_name"):
            if len(grp) >= 3:
                asp_pos_rate[asp] = (grp["aspect_sentiment"] == "Positive").sum() / len(grp)

        best_aspect = max(asp_pos_rate.keys(), key=lambda k: asp_pos_rate[k]) if asp_pos_rate else "N/A"
        worst_aspect = min(asp_pos_rate.keys(), key=lambda k: asp_pos_rate[k]) if asp_pos_rate else "N/A"

        m1, m2, m3, m4 = st.columns(4)
        with m1:
            st.markdown(f'<div class="metric-card"><div class="metric-label">Aspect Mentions</div><div class="metric-val">{total_mentions}</div><div class="metric-sub">Total extracted instances</div></div>', unsafe_allow_html=True)
        with m2:
            st.markdown(f'<div class="metric-card"><div class="metric-label">Distinct Aspects</div><div class="metric-val">{distinct_aspects}</div><div class="metric-sub">Unique features identified</div></div>', unsafe_allow_html=True)
        with m3:
            st.markdown(f'<div class="metric-card"><div class="metric-label">Highest Rated Aspect</div><div class="metric-val" style="color:#10B981; font-size:1.3rem;">{best_aspect}</div><div class="metric-sub">Dominant positive feedback</div></div>', unsafe_allow_html=True)
        with m4:
            st.markdown(f'<div class="metric-card"><div class="metric-label">Most Criticized Aspect</div><div class="metric-val" style="color:#EF4444; font-size:1.3rem;">{worst_aspect}</div><div class="metric-sub">High negative complaints</div></div>', unsafe_allow_html=True)

        st.markdown("<br>", unsafe_allow_html=True)

        # Stacked bar chart
        fig_stacked = render_aspect_sentiment_stacked(df_aspects, top_n=10)
        st.plotly_chart(fig_stacked, use_container_width=True)

        st.markdown("---")
        st.markdown("#### 📋 Aspect Ranking & Detailed Statistics")

        aspect_table = []
        for aspect_name, group in df_aspects.groupby("aspect_name"):
            total_m = len(group)
            pos_m = (group["aspect_sentiment"] == "Positive").sum()
            neg_m = (group["aspect_sentiment"] == "Negative").sum()
            neu_m = (group["aspect_sentiment"] == "Neutral").sum()
            category = group["aspect_category"].iloc[0] if "aspect_category" in group.columns else "General"
            dom_emo = group["dominant_emotion"].mode()[0] if "dominant_emotion" in group.columns else "Neutral"

            aspect_table.append({
                "Aspect Name": aspect_name,
                "Category": category,
                "Total Mentions": total_m,
                "Positive (%)": round((pos_m / total_m) * 100, 1),
                "Neutral (%)": round((neu_m / total_m) * 100, 1),
                "Negative (%)": round((neg_m / total_m) * 100, 1),
                "Dominant Emotion": dom_emo,
            })

        aspect_rank_df = pd.DataFrame(aspect_table).sort_values("Total Mentions", ascending=False).reset_index(drop=True)
        st.dataframe(aspect_rank_df, use_container_width=True)

        # Aspect Drill-Down Inspector
        st.markdown("---")
        st.markdown("#### 🔍 Interactive Aspect Drill-Down Inspector")
        chosen_aspect = st.selectbox("Select an aspect to inspect representative reviews and clauses:", aspect_rank_df["Aspect Name"].tolist())

        if chosen_aspect:
            sub_aspect = df_aspects[df_aspects["aspect_name"] == chosen_aspect]
            st.markdown(f"**Showing customer opinions mentioning '{chosen_aspect}' ({len(sub_aspect)} occurrences):**")

            for _, row in sub_aspect.head(5).iterrows():
                s_label = row["aspect_sentiment"]
                s_class = "badge-pos" if s_label == "Positive" else ("badge-neg" if s_label == "Negative" else "badge-neu")
                st.markdown(
                    f"""
                    <div class="aspect-pill">
                        <div style="display:flex; justify-content:space-between;">
                            <b>Review ID: {row['review_id']}</b>
                            <span class="{s_class}">{s_label}</span>
                        </div>
                        <div style="margin-top:0.3rem; color:#CBD5E1;">
                            <i>"{row.get('clause_text', '')}"</i>
                        </div>
                        <div style="margin-top:0.2rem; color:#64748B; font-size:0.75rem;">
                            Date: {row.get('date', 'N/A')} | Emotion: {row.get('dominant_emotion', 'Neutral')}
                        </div>
                    </div>
                    """,
                    unsafe_allow_html=True
                )


# =========================================================
# PAGE 4: EMOTION ANALYSIS
# =========================================================
elif page_selection.startswith("🎭"):
    st.markdown('<div class="hero-title">Affective Emotion Mining</div>', unsafe_allow_html=True)
    st.markdown('<div class="hero-subtitle">Multi-class emotional state detection across 7 psychological dimensions: Joy, Anger, Sadness, Fear, Surprise, Disgust, and Neutral.</div>', unsafe_allow_html=True)

    if not has_data:
        show_no_data_state("Page 4: Emotion Mining")
    else:
        col_e1, col_e2 = st.columns(2)
        with col_e1:
            fig_emo_main = render_emotion_distribution(df_reviews)
            st.plotly_chart(fig_emo_main, use_container_width=True)
        with col_e2:
            fig_heatmap = render_emotion_aspect_heatmap(df_aspects, top_n=8)
            st.plotly_chart(fig_heatmap, use_container_width=True)

        st.markdown("---")
        st.markdown("#### 🌐 Emotion Distribution by Language")
        if "language" in df_reviews.columns and "overall_emotion" in df_reviews.columns:
            df_temp = df_reviews.copy()
            df_temp["Language_Name"] = df_temp["language"].map(lambda c: LANGUAGE_MAP.get(c, c.upper()))
            emo_lang_ct = pd.crosstab(df_temp["Language_Name"], df_temp["overall_emotion"], normalize="index") * 100
            st.bar_chart(emo_lang_ct)


# =========================================================
# PAGE 5: TREND ANALYSIS
# =========================================================
elif page_selection.startswith("📈"):
    st.markdown('<div class="hero-title">Temporal & Trajectory Trend Analysis</div>', unsafe_allow_html=True)
    st.markdown('<div class="hero-subtitle">Longitudinal analysis tracking whether customer sentiment toward specific aspects is improving, declining, or volatile over time.</div>', unsafe_allow_html=True)

    if not has_data:
        show_no_data_state("Page 5: Trend Analysis")
    else:
        trend_df = compute_overall_sentiment_trend(df_reviews)
        aspect_ts_df, traj_df = compute_aspect_sentiment_trends(df_aspects)

        # 1. Overall Trend Chart
        fig_trend = render_sentiment_trend_line(trend_df)
        st.plotly_chart(fig_trend, use_container_width=True)

        st.markdown("---")
        st.markdown("#### 🎯 Aspect Trajectory Velocity & Health Status")
        st.markdown("Identifies whether satisfaction for a given component is on an **upward trajectory** or **deteriorating over time**.")

        if not traj_df.empty:
            display_traj = traj_df[[
                "aspect_name", "total_mentions", "overall_positive_pct",
                "overall_negative_pct", "initial_positive_pct", "latest_positive_pct",
                "sentiment_delta", "status_badge"
            ]].rename(columns={
                "aspect_name": "Aspect Name",
                "total_mentions": "Mentions",
                "overall_positive_pct": "Overall Pos %",
                "overall_negative_pct": "Overall Neg %",
                "initial_positive_pct": "Initial Pos %",
                "latest_positive_pct": "Latest Pos %",
                "sentiment_delta": "Delta (%)",
                "status_badge": "Trajectory Status",
            })
            st.dataframe(display_traj, use_container_width=True)

            # Multi-select aspect trajectory chart
            top_aspect_names = traj_df["aspect_name"].head(6).tolist()
            selected_asps = st.multiselect(
                "Select aspects to plot historical sentiment curves:",
                traj_df["aspect_name"].tolist(),
                default=top_aspect_names[:3] if len(top_aspect_names) >= 3 else top_aspect_names
            )

            if selected_asps:
                fig_asp_traj = render_aspect_trajectory_chart(aspect_ts_df, selected_asps)
                st.plotly_chart(fig_asp_traj, use_container_width=True)


# =========================================================
# PAGE 6: MULTI-LINGUAL ANALYSIS
# =========================================================
elif page_selection.startswith("🌐"):
    st.markdown('<div class="hero-title">Multi-Lingual Processing Insights</div>', unsafe_allow_html=True)
    st.markdown('<div class="hero-subtitle">Cross-lingual intelligence across English, Hindi, Telugu, Tamil, Kannada, and Malayalam.</div>', unsafe_allow_html=True)

    if not has_data:
        show_no_data_state("Page 6: Multi-Lingual Insights")
    else:
        col_l1, col_l2 = st.columns(2)
        with col_l1:
            fig_lang_dist = render_multilingual_distribution(df_reviews)
            st.plotly_chart(fig_lang_dist, use_container_width=True)
        with col_l2:
            fig_lang_sent = render_language_sentiment_grouped(df_reviews)
            st.plotly_chart(fig_lang_sent, use_container_width=True)

        st.markdown("---")
        st.markdown("#### 🔤 Translation & Script Normalization Audit Table")
        st.markdown("Inspect raw multi-lingual customer reviews alongside detected languages and translated English text.")

        show_non_english = st.checkbox("Filter to only non-English reviews (Hindi, Telugu, Tamil, etc.)", value=True)
        if show_non_english:
            sample_df = df_reviews[df_reviews["language"] != "en"]
        else:
            sample_df = df_reviews

        if not sample_df.empty:
            disp_df = sample_df[[
                "review_id", "language", "raw_text", "translated_text",
                "overall_sentiment", "overall_emotion"
            ]].head(10).rename(columns={
                "review_id": "ID",
                "language": "Lang Code",
                "raw_text": "Original Review (Native Script)",
                "translated_text": "Translated English",
                "overall_sentiment": "Sentiment",
                "overall_emotion": "Emotion",
            })
            st.dataframe(disp_df, use_container_width=True)
        else:
            st.info("No non-English reviews present in the active dataset.")


# =========================================================
# PAGE 7: DECISION SUPPORT SYSTEM (DSS)
# =========================================================
elif page_selection.startswith("💡"):
    st.markdown('<div class="hero-title">Data-Driven Decision Support System (DSS)</div>', unsafe_allow_html=True)
    st.markdown('<div class="hero-subtitle">Prescriptive strategic recommendations generated by mathematical evaluation of the Aspect Priority Index (API).</div>', unsafe_allow_html=True)

    if not has_data:
        show_no_data_state("Page 7: Decision Support System")
    else:
        _, traj_df = compute_aspect_sentiment_trends(df_aspects)
        dss_results = evaluate_aspects(df_aspects, traj_df)

        crit_aspects = dss_results["critical_negative_aspects"]
        decl_aspects = dss_results["declining_aspects"]
        star_aspects = dss_results["star_strengths"]
        recommendations = dss_results["recommendations"]
        metrics_df = dss_results["decision_metrics_df"]

        # DSS Executive Metric Badges
        d1, d2, d3 = st.columns(3)
        with d1:
            st.markdown(f'<div class="metric-card"><div class="metric-label">🚨 Critical Vulnerabilities</div><div class="metric-val" style="color:#EF4444;">{len(crit_aspects)}</div><div class="metric-sub">High volume + high negative %</div></div>', unsafe_allow_html=True)
        with d2:
            st.markdown(f'<div class="metric-card"><div class="metric-label">⚠️ Declining Components</div><div class="metric-val" style="color:#F59E0B;">{len(decl_aspects)}</div><div class="metric-sub">Worsening satisfaction trend</div></div>', unsafe_allow_html=True)
        with d3:
            st.markdown(f'<div class="metric-card"><div class="metric-label">⭐ Core Competitive Strengths</div><div class="metric-val" style="color:#10B981;">{len(star_aspects)}</div><div class="metric-sub">High positive advocacy</div></div>', unsafe_allow_html=True)

        st.markdown("<br>", unsafe_allow_html=True)

        # Aspect Priority Matrix
        fig_matrix = render_aspect_priority_matrix(metrics_df)
        st.plotly_chart(fig_matrix, use_container_width=True)

        st.markdown("---")
        st.markdown("#### 🎯 Prioritized Action Directives & Business Recommendations")

        for r in recommendations:
            badge_class = "badge-crit" if r["priority"] == "CRITICAL" else ("badge-neg" if r["priority"] == "HIGH" else "badge-neu")
            st.markdown(
                f"""
                <div class="aspect-pill" style="border-left: 4px solid {'#EF4444' if r['priority'] in ('CRITICAL', 'HIGH') else '#10B981'};">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span style="font-size:1.15rem; font-weight:800; color:#F8FAFC;">#{r['rank']} Aspect: {r['aspect']}</span>
                        <span class="{badge_class}">{r['priority_badge']}</span>
                    </div>
                    <div style="margin-top:0.4rem; color:#94A3B8; font-size:0.85rem;">
                        <b>Empirical Evidence:</b> {r['evidence']} | <b>Priority Index (API):</b> <code>{r['api_score']}</code>
                    </div>
                    <div style="margin-top:0.5rem; background:rgba(255,255,255,0.03); padding:0.6rem 0.8rem; border-radius:8px;">
                        <div style="color:#38BDF8; font-weight:600; font-size:0.9rem;">📌 Prescriptive Action:</div>
                        <div style="color:#E2E8F0; font-size:0.88rem; margin-top:2px;">{r['action']}</div>
                        <div style="color:#10B981; font-weight:600; font-size:0.85rem; margin-top:6px;">📈 Expected Business Impact:</div>
                        <div style="color:#CBD5E1; font-size:0.82rem; margin-top:2px;">{r['expected_impact']}</div>
                    </div>
                </div>
                """,
                unsafe_allow_html=True
            )


# =========================================================
# PAGE 8: REVIEW EXPLORER & EXPORT
# =========================================================
elif page_selection.startswith("🔍"):
    st.markdown('<div class="hero-title">Review Explorer & Output Export</div>', unsafe_allow_html=True)
    st.markdown('<div class="hero-subtitle">Multi-facet filtering, inspection, and comprehensive CSV / Markdown report downloads.</div>', unsafe_allow_html=True)

    if not has_data:
        show_no_data_state("Page 8: Review Explorer & Export")
    else:
        # Multi-facet filters in an expander
        with st.expander("⚙️ Multi-Facet Filtering Options", expanded=True):
            f_col1, f_col2, f_col3, f_col4 = st.columns(4)

            with f_col1:
                available_langs = ["All"] + sorted(df_reviews["language"].unique().tolist())
                selected_lang = st.selectbox("Filter by Language:", available_langs)

            with f_col2:
                available_sent = ["All"] + sorted(df_reviews["overall_sentiment"].unique().tolist())
                selected_sent = st.selectbox("Filter by Sentiment:", available_sent)

            with f_col3:
                available_emos = ["All"] + sorted(df_reviews["overall_emotion"].unique().tolist())
                selected_emo = st.selectbox("Filter by Emotion:", available_emos)

            with f_col4:
                search_query = st.text_input("Keyword Search:", placeholder="e.g. camera, battery, rude...")

        # Apply filters
        filtered_df = df_reviews.copy()

        if selected_lang != "All":
            filtered_df = filtered_df[filtered_df["language"] == selected_lang]

        if selected_sent != "All":
            filtered_df = filtered_df[filtered_df["overall_sentiment"] == selected_sent]

        if selected_emo != "All":
            filtered_df = filtered_df[filtered_df["overall_emotion"] == selected_emo]

        if search_query.strip():
            q = search_query.strip().lower()
            filtered_df = filtered_df[
                filtered_df["raw_text"].str.lower().str.contains(q) |
                filtered_df["translated_text"].str.lower().str.contains(q)
            ]

        st.markdown(f"**Showing {len(filtered_df)} of {len(df_reviews)} total reviews:**")
        st.dataframe(filtered_df, use_container_width=True)

        st.markdown("---")
        st.markdown("#### 📥 Project Export Center")
        st.markdown("Download enriched analytical datasets and executive decision reports for documentation and viva presentation.")

        exp_col1, exp_col2, exp_col3 = st.columns(3)

        with exp_col1:
            csv_reviews = convert_df_to_csv(df_reviews)
            st.download_button(
                label="📄 Download Enriched Reviews CSV",
                data=csv_reviews,
                file_name=f"absa_enriched_reviews_{datetime.now().strftime('%Y%m%d')}.csv",
                mime="text/csv",
                use_container_width=True,
            )

        with exp_col2:
            csv_aspects = convert_df_to_csv(df_aspects)
            st.download_button(
                label="🎯 Download Extracted Aspects CSV",
                data=csv_aspects,
                file_name=f"absa_extracted_aspects_{datetime.now().strftime('%Y%m%d')}.csv",
                mime="text/csv",
                use_container_width=True,
            )

        with exp_col3:
            _, traj_df = compute_aspect_sentiment_trends(df_aspects)
            dss_res = evaluate_aspects(df_aspects, traj_df)
            exec_report = generate_executive_summary_report(df_reviews, df_aspects, dss_res["recommendations"])

            st.download_button(
                label="📋 Download Executive Decision Report",
                data=exec_report.encode("utf-8"),
                file_name=f"absa_executive_decision_report_{datetime.now().strftime('%Y%m%d')}.md",
                mime="text/markdown",
                use_container_width=True,
            )
