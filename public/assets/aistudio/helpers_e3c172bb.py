"""
Data Pipeline and Helper Utilities for Multi-Lingual ABSA Dashboard.
Includes fault-tolerant CSV/Excel ingestion, schema normalization,
batch analysis orchestration, and multi-format data export generators.
"""

import io
from datetime import datetime, timedelta
from typing import Callable, Dict, List, Optional, Tuple, Any
import numpy as np
import pandas as pd

from preprocessing.cleaner import clean_text
from preprocessing.language_detection import detect_language, translate_to_english, LANGUAGE_MAP
from aspect_analysis.aspect_extractor import extract_aspects
from sentiment.sentiment_analyzer import analyze_review_aspects, analyze_overall_sentiment
from emotion.emotion_analyzer import detect_emotion, enrich_aspects_with_emotion
from database.database import get_db

# Candidate column names for resilient auto-mapping
COLUMN_CANDIDATES = {
    "review": ["review", "text", "content", "feedback", "comment", "review_text", "review_body", "comments", "description"],
    "date": ["date", "timestamp", "time", "created_at", "review_date", "datetime", "date_added"],
    "product": ["product", "item", "product_name", "item_name", "category", "model", "service", "entity"],
    "rating": ["rating", "stars", "score", "star_rating", "user_rating", "rate"],
    "language": ["language", "lang", "locale", "language_code"],
    "review_id": ["review_id", "id", "rev_id", "uid", "index", "order_id"],
}


def find_matching_column(df_columns: List[str], candidates: List[str]) -> Optional[str]:
    """Finds first matching column name regardless of casing and spaces."""
    cleaned_cols = {re_clean(col): col for col in df_columns}
    for cand in candidates:
        if cand in cleaned_cols:
            return cleaned_cols[cand]
    return None


def re_clean(name: str) -> str:
    """Helper to clean string for column matching."""
    return "".join(c.lower() for c in str(name) if c.isalnum())


def read_csv_robust(source: Any) -> pd.DataFrame:
    """Reads CSV with fallback across multiple encodings to handle multi-lingual characters on Windows."""
    encodings = ["utf-8", "utf-8-sig", "latin1", "cp1252"]
    for enc in encodings:
        try:
            if hasattr(source, "seek"):
                source.seek(0)
            return pd.read_csv(source, encoding=enc)
        except Exception:
            continue
    raise ValueError("Failed to decode CSV with supported encodings (utf-8, utf-8-sig, latin1, cp1252).")


def load_and_validate_file(file_obj_or_path: Any) -> Tuple[Optional[pd.DataFrame], str]:
    """
    Ingests CSV or Excel file and maps columns to unified schema.
    Returns: (normalized_df, status_message)
    """
    try:
        if hasattr(file_obj_or_path, "name"):
            filename = file_obj_or_path.name.lower()
            if filename.endswith(".csv"):
                df = read_csv_robust(file_obj_or_path)
            elif filename.endswith((".xlsx", ".xls")):
                df = pd.read_excel(file_obj_or_path)
            else:
                return None, "Unsupported file format. Please upload a .csv, .xlsx, or .xls file."
        elif isinstance(file_obj_or_path, str):
            if file_obj_or_path.lower().endswith(".csv"):
                df = read_csv_robust(file_obj_or_path)
            else:
                df = pd.read_excel(file_obj_or_path)
        else:
            return None, "Invalid input. Expected file path or file-like buffer."

        if df.empty:
            return None, "Uploaded file contains no rows (Empty dataset)."

        # Normalize columns
        cols = list(df.columns)
        review_col = find_matching_column(cols, COLUMN_CANDIDATES["review"])
        if not review_col:
            return None, f"Required review text column not found! Found columns: {cols}. Please provide a column named 'review', 'text', or 'feedback'."

        # Extract mapped values
        normalized_df = pd.DataFrame()
        normalized_df["raw_text"] = df[review_col].astype(str).str.strip()

        # Filter out empty or whitespace-only reviews
        normalized_df = normalized_df[normalized_df["raw_text"].str.len() > 2]
        if normalized_df.empty:
            return None, "All review entries in the file were blank or invalid."

        # Deduplicate identical reviews
        initial_len = len(normalized_df)
        normalized_df = normalized_df.drop_duplicates(subset=["raw_text"])
        dedup_info = f" (Removed {initial_len - len(normalized_df)} duplicates)" if initial_len > len(normalized_df) else ""

        # Mapped review_id
        id_col = find_matching_column(cols, COLUMN_CANDIDATES["review_id"])
        if id_col:
            normalized_df["review_id"] = df.loc[normalized_df.index, id_col].astype(str)
        else:
            normalized_df["review_id"] = [f"REV-{i+1:04d}" for i in range(len(normalized_df))]

        # Mapped date
        date_col = find_matching_column(cols, COLUMN_CANDIDATES["date"])
        if date_col:
            normalized_df["date"] = df.loc[normalized_df.index, date_col].astype(str)
        else:
            # Generate simulated sequential dates across last 6 months
            base = datetime.now() - timedelta(days=180)
            step = 180 / max(1, len(normalized_df))
            normalized_df["date"] = [(base + timedelta(days=i * step)).strftime("%Y-%m-%d") for i in range(len(normalized_df))]

        # Mapped product
        prod_col = find_matching_column(cols, COLUMN_CANDIDATES["product"])
        if prod_col:
            normalized_df["product"] = df.loc[normalized_df.index, prod_col].astype(str).fillna("General Product")
        else:
            normalized_df["product"] = "General Product"

        # Mapped rating
        rate_col = find_matching_column(cols, COLUMN_CANDIDATES["rating"])
        if rate_col:
            normalized_df["rating"] = pd.to_numeric(df.loc[normalized_df.index, rate_col], errors="coerce").fillna(3.0)
        else:
            normalized_df["rating"] = 3.0

        # Mapped language
        lang_col = find_matching_column(cols, COLUMN_CANDIDATES["language"])
        if lang_col:
            normalized_df["language"] = df.loc[normalized_df.index, lang_col].astype(str)
        else:
            normalized_df["language"] = None  # Will be auto-detected

        normalized_df = normalized_df.reset_index(drop=True)
        return normalized_df, f"Successfully loaded and validated {len(normalized_df)} records.{dedup_info}"

    except Exception as e:
        return None, f"Error reading file: {str(e)}"


def run_single_review_pipeline(text: str, rating: float = 3.0, product: str = "General") -> Dict[str, Any]:
    """
    Executes the complete ABSA analytical pipeline for an individual user review.
    Returns full trace of intermediate artifacts and final conclusions.
    """
    if not text or not text.strip():
        return {"error": "Input text cannot be empty."}

    # 1. Language Detection
    lang_code, lang_name = detect_language(text)

    # 2. Text Cleaning
    cleaned = clean_text(text)

    # 3. Translation
    if lang_code != "en":
        translated, _ = translate_to_english(cleaned, lang_code)
    else:
        translated = cleaned

    # 4. Aspect Extraction
    aspects = extract_aspects(translated)

    # 5. Aspect Sentiment Analysis
    aspects = analyze_review_aspects(aspects, translated)

    # 6. Overall Review Sentiment
    overall_sentiment = analyze_overall_sentiment(translated, rating=rating)

    # 7. Emotion Detection (Overall & Aspect)
    overall_emotion = detect_emotion(translated)
    aspects = enrich_aspects_with_emotion(aspects, translated)

    return {
        "raw_text": text,
        "cleaned_text": cleaned,
        "language_code": lang_code,
        "language_name": lang_name,
        "translated_text": translated,
        "product": product,
        "rating": rating,
        "overall_sentiment": overall_sentiment["label"],
        "sentiment_score": overall_sentiment["score"],
        "overall_emotion": overall_emotion["dominant_emotion"],
        "emotion_distribution": overall_emotion["distribution"],
        "aspects": aspects,
    }


def process_dataset_batch(
    df: pd.DataFrame,
    progress_callback: Optional[Callable[[float, str], None]] = None
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """
    Executes batch ABSA pipeline across all rows of DataFrame.
    Stores results in SQLite database and returns enriched DataFrames.
    """
    db = get_db()
    total = len(df)
    processed_reviews: List[Dict[str, Any]] = []
    all_aspects: List[Dict[str, Any]] = []

    for idx, row in df.iterrows():
        raw_text = str(row["raw_text"])
        rev_id = str(row["review_id"])
        date_str = str(row["date"])
        product = str(row["product"])
        rating = float(row["rating"])
        input_lang = row.get("language")

        # Step 1: Language Detection
        if pd.isna(input_lang) or not input_lang or str(input_lang).strip() == "":
            lang_code, _ = detect_language(raw_text)
        else:
            lang_code = str(input_lang).strip().lower()

        # Step 2: Cleaning
        cleaned = clean_text(raw_text)

        # Step 3: Translation
        if lang_code != "en":
            translated, _ = translate_to_english(cleaned, lang_code)
        else:
            translated = cleaned

        # Step 4: Aspect Extraction
        aspects = extract_aspects(translated)

        # Step 5: Aspect-level Sentiment
        aspects = analyze_review_aspects(aspects, translated)

        # Step 6: Emotion Mining
        overall_emotion = detect_emotion(translated)
        aspects = enrich_aspects_with_emotion(aspects, translated)

        # Step 7: Overall Sentiment
        overall_sent = analyze_overall_sentiment(translated, rating=rating)

        review_record = {
            "review_id": rev_id,
            "date": date_str,
            "product": product,
            "language": lang_code,
            "rating": rating,
            "raw_text": raw_text,
            "cleaned_text": cleaned,
            "translated_text": translated,
            "overall_sentiment": overall_sent["label"],
            "sentiment_score": overall_sent["score"],
            "overall_emotion": overall_emotion["dominant_emotion"],
            "analyzed_at": datetime.now().isoformat(),
        }
        processed_reviews.append(review_record)

        # Collect aspects for this review
        for asp in aspects:
            aspect_record = {
                "review_id": rev_id,
                "aspect_name": asp["aspect_name"],
                "aspect_category": asp.get("aspect_category", "Product"),
                "aspect_sentiment": asp["aspect_sentiment"],
                "sentiment_score": asp["sentiment_score"],
                "dominant_emotion": asp["dominant_emotion"],
                "clause_text": asp.get("clause_text", ""),
                "date": date_str,
                "product": product,
                "language": lang_code,
                "rating": rating,
            }
            all_aspects.append(aspect_record)

        # Persist into SQLite DB
        db.insert_review(review_record)
        db.insert_aspects(rev_id, aspects)

        # Progress update
        if progress_callback and (idx % 10 == 0 or idx == total - 1):
            pct = (idx + 1) / total
            progress_callback(pct, f"Analyzing review {idx + 1}/{total} (Aspects, Sentiment & Emotions)...")

    df_reviews = pd.DataFrame(processed_reviews)
    df_aspects = pd.DataFrame(all_aspects)

    # Save summary audit run
    if not df_reviews.empty:
        pos_pct = round(((df_reviews["overall_sentiment"] == "Positive").sum() / len(df_reviews)) * 100, 1)
        neg_pct = round(((df_reviews["overall_sentiment"] == "Negative").sum() / len(df_reviews)) * 100, 1)
        neu_pct = round(((df_reviews["overall_sentiment"] == "Neutral").sum() / len(df_reviews)) * 100, 1)
        dom_emo = df_reviews["overall_emotion"].mode()[0] if not df_reviews["overall_emotion"].empty else "Neutral"
        crit_count = len(df_aspects[df_aspects["aspect_sentiment"] == "Negative"]["aspect_name"].unique())

        db.save_analysis_run({
            "run_timestamp": datetime.now().isoformat(),
            "dataset_name": "batch_upload",
            "total_reviews": total,
            "positive_pct": pos_pct,
            "negative_pct": neg_pct,
            "neutral_pct": neu_pct,
            "dominant_emotion": dom_emo,
            "critical_aspects_count": crit_count,
        })

    return df_reviews, df_aspects


def convert_df_to_csv(df: pd.DataFrame) -> bytes:
    """Converts DataFrame to UTF-8 CSV bytes for Streamlit download button."""
    return df.to_csv(index=False).encode("utf-8")


def generate_executive_summary_report(
    df_reviews: pd.DataFrame,
    df_aspects: pd.DataFrame,
    recs: List[Dict[str, Any]]
) -> str:
    """Generates a comprehensive Markdown / Text Executive Report for export."""
    total = len(df_reviews)
    pos_c = (df_reviews["overall_sentiment"] == "Positive").sum()
    neg_c = (df_reviews["overall_sentiment"] == "Negative").sum()
    neu_c = (df_reviews["overall_sentiment"] == "Neutral").sum()

    report = f"""# EXECUTIVE REPORT: ASPECT-BASED OPINION MINING & DECISION SUPPORT
Generated: {datetime.now().strftime("%Y-%m-%d %H:%M:%S")}
Project: Multi-Lingual Emotion-Trend ABSA Dashboard

---
## 1. DATASET OVERVIEW
- Total Reviews Analyzed: {total}
- Positive Sentiment: {pos_c} ({pos_c/total*100:.1f}%)
- Negative Sentiment: {neg_c} ({neg_c/total*100:.1f}%)
- Neutral Sentiment: {neu_c} ({neu_c/total*100:.1f}%)
- Total Aspect Mentions: {len(df_aspects)}
- Distinct Aspects Discovered: {df_aspects['aspect_name'].nunique() if not df_aspects.empty else 0}

---
## 2. MULTILINGUAL BREAKDOWN
"""
    for lang, cnt in df_reviews["language"].value_counts().items():
        lang_full = LANGUAGE_MAP.get(lang, lang.upper())
        report += f"- {lang_full} ({lang}): {cnt} reviews ({cnt/total*100:.1f}%)\n"

    report += "\n---\n## 3. DATA-DRIVEN STRATEGIC RECOMMENDATIONS\n\n"
    for r in recs[:6]:
        report += f"### [{r['priority']}] {r['aspect']} (API: {r['api_score']})\n"
        report += f"- **Evidence**: {r['evidence']}\n"
        report += f"- **Trajectory**: {r['trajectory']}\n"
        report += f"- **Recommended Action**: {r['action']}\n"
        report += f"- **Expected Business Impact**: {r['expected_impact']}\n\n"

    report += "---\n*Generated autonomously by the Multi-Lingual ABSA Decision Engine.*"
    return report
