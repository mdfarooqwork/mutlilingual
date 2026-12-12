"""
SQLite Database Layer for Multi-Lingual Aspect-Based Sentiment Analysis.
Manages persistent storage for raw reviews, cleaned text, detected languages,
extracted aspects, sentiments, emotions, and analysis audit runs.
"""

import os
import sqlite3
from datetime import datetime
from typing import Dict, List, Optional, Any
import pandas as pd


class DatabaseManager:
    """
    Manages SQLite database connections and CRUD operations for the ABSA project.
    """

    def __init__(self, db_path: Optional[str] = None):
        if db_path is None:
            # Default to local data directory
            base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            data_dir = os.path.join(base_dir, "data")
            os.makedirs(data_dir, exist_ok=True)
            self.db_path = os.path.join(data_dir, "absa_opinion_mining.db")
        else:
            self.db_path = db_path

        self.init_db()

    def get_connection(self) -> sqlite3.Connection:
        """Create and return a thread-safe connection to the SQLite database."""
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def init_db(self) -> None:
        """Initialize the database schema if tables do not exist."""
        with self.get_connection() as conn:
            cursor = conn.cursor()

            # Reviews table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS reviews (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    review_id TEXT UNIQUE NOT NULL,
                    date TEXT,
                    product TEXT,
                    language TEXT,
                    rating REAL,
                    raw_text TEXT NOT NULL,
                    cleaned_text TEXT,
                    translated_text TEXT,
                    overall_sentiment TEXT,
                    sentiment_score REAL,
                    overall_emotion TEXT,
                    analyzed_at TEXT
                )
            """)

            # Aspects table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS aspects (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    review_id TEXT NOT NULL,
                    aspect_name TEXT NOT NULL,
                    aspect_category TEXT,
                    aspect_sentiment TEXT NOT NULL,
                    sentiment_score REAL,
                    dominant_emotion TEXT,
                    clause_text TEXT,
                    FOREIGN KEY (review_id) REFERENCES reviews (review_id) ON DELETE CASCADE
                )
            """)

            # Analysis runs audit table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS analysis_runs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    run_timestamp TEXT NOT NULL,
                    dataset_name TEXT,
                    total_reviews INTEGER,
                    positive_pct REAL,
                    negative_pct REAL,
                    neutral_pct REAL,
                    dominant_emotion TEXT,
                    critical_aspects_count INTEGER
                )
            """)

            # Create indices for high-performance dashboard queries
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rev_id ON reviews(review_id)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rev_date ON reviews(date)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rev_sentiment ON reviews(overall_sentiment)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_aspect_name ON aspects(aspect_name)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_aspect_sentiment ON aspects(aspect_sentiment)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_aspect_rev_id ON aspects(review_id)")

            conn.commit()

    def insert_review(self, review_data: Dict[str, Any]) -> bool:
        """Insert or replace a single review record."""
        sql = """
            INSERT OR REPLACE INTO reviews (
                review_id, date, product, language, rating,
                raw_text, cleaned_text, translated_text,
                overall_sentiment, sentiment_score, overall_emotion, analyzed_at
            ) VALUES (
                :review_id, :date, :product, :language, :rating,
                :raw_text, :cleaned_text, :translated_text,
                :overall_sentiment, :sentiment_score, :overall_emotion, :analyzed_at
            )
        """
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(sql, {
                "review_id": str(review_data.get("review_id", f"REV-{datetime.now().timestamp()}")),
                "date": str(review_data.get("date", datetime.now().strftime("%Y-%m-%d"))),
                "product": str(review_data.get("product", "General")),
                "language": str(review_data.get("language", "en")),
                "rating": float(review_data.get("rating", 3.0)),
                "raw_text": str(review_data.get("raw_text", "")),
                "cleaned_text": str(review_data.get("cleaned_text", "")),
                "translated_text": str(review_data.get("translated_text", "")),
                "overall_sentiment": str(review_data.get("overall_sentiment", "Neutral")),
                "sentiment_score": float(review_data.get("sentiment_score", 0.0)),
                "overall_emotion": str(review_data.get("overall_emotion", "Neutral")),
                "analyzed_at": str(review_data.get("analyzed_at", datetime.now().isoformat())),
            })
            conn.commit()
        return True

    def insert_aspects(self, review_id: str, aspects: List[Dict[str, Any]]) -> None:
        """Insert a batch of aspects linked to a specific review_id."""
        if not aspects:
            return

        with self.get_connection() as conn:
            cursor = conn.cursor()
            # Clear previous aspects for this review if re-analyzing
            cursor.execute("DELETE FROM aspects WHERE review_id = ?", (review_id,))

            insert_sql = """
                INSERT INTO aspects (
                    review_id, aspect_name, aspect_category,
                    aspect_sentiment, sentiment_score, dominant_emotion, clause_text
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """
            aspect_rows = [
                (
                    review_id,
                    str(asp.get("aspect_name", "General")),
                    str(asp.get("aspect_category", "Product")),
                    str(asp.get("aspect_sentiment", "Neutral")),
                    float(asp.get("sentiment_score", 0.0)),
                    str(asp.get("dominant_emotion", "Neutral")),
                    str(asp.get("clause_text", ""))
                )
                for asp in aspects
            ]
            cursor.executemany(insert_sql, aspect_rows)
            conn.commit()

    def save_analysis_run(self, summary: Dict[str, Any]) -> None:
        """Log an analysis run for audit and evaluation tracking."""
        sql = """
            INSERT INTO analysis_runs (
                run_timestamp, dataset_name, total_reviews,
                positive_pct, negative_pct, neutral_pct,
                dominant_emotion, critical_aspects_count
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(sql, (
                summary.get("run_timestamp", datetime.now().isoformat()),
                summary.get("dataset_name", "upload"),
                summary.get("total_reviews", 0),
                summary.get("positive_pct", 0.0),
                summary.get("negative_pct", 0.0),
                summary.get("neutral_pct", 0.0),
                summary.get("dominant_emotion", "Neutral"),
                summary.get("critical_aspects_count", 0)
            ))
            conn.commit()

    def get_all_reviews(self) -> pd.DataFrame:
        """Retrieve all reviews stored in the database as a pandas DataFrame."""
        with self.get_connection() as conn:
            df = pd.read_sql_query("SELECT * FROM reviews ORDER BY date DESC, id DESC", conn)
        return df

    def get_all_aspects(self) -> pd.DataFrame:
        """Retrieve all extracted aspects linked to review metadata."""
        query = """
            SELECT
                a.id AS aspect_id,
                a.review_id,
                a.aspect_name,
                a.aspect_category,
                a.aspect_sentiment,
                a.sentiment_score,
                a.dominant_emotion,
                a.clause_text,
                r.date,
                r.product,
                r.language,
                r.rating
            FROM aspects a
            LEFT JOIN reviews r ON a.review_id = r.review_id
            ORDER BY r.date DESC, a.id DESC
        """
        with self.get_connection() as conn:
            df = pd.read_sql_query(query, conn)
        return df

    def clear_database(self) -> None:
        """Safely purge all records to reset demo state."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("DELETE FROM aspects")
            cursor.execute("DELETE FROM reviews")
            cursor.execute("DELETE FROM analysis_runs")
            conn.commit()

    def get_database_stats(self) -> Dict[str, Any]:
        """Fetch summary statistics for system health checks."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM reviews")
            review_count = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(*) FROM aspects")
            aspect_count = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(DISTINCT aspect_name) FROM aspects")
            unique_aspects = cursor.fetchone()[0]

            cursor.execute("SELECT COUNT(DISTINCT language) FROM reviews")
            unique_langs = cursor.fetchone()[0]

        return {
            "total_reviews": review_count,
            "total_aspect_mentions": aspect_count,
            "unique_aspects": unique_aspects,
            "languages_detected": unique_langs,
            "db_path": self.db_path,
        }


# Singleton database instance getter
_db_instance: Optional[DatabaseManager] = None

def get_db(db_path: Optional[str] = None) -> DatabaseManager:
    global _db_instance
    if _db_instance is None or db_path is not None:
        _db_instance = DatabaseManager(db_path=db_path)
    return _db_instance
