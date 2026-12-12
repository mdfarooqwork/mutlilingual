"""
Temporal Trend Analysis Engine for Multi-Lingual ABSA.
Computes longitudinal trajectories for sentiments, emotions, and aspect-specific ratings.
Calculates velocity and trend slopes to detect improving, declining, or volatile aspects.
"""

from typing import Dict, List, Any, Optional, Tuple
import pandas as pd
import numpy as np


class TrendAnalyzer:
    """
    Computes time-series metrics over reviews and extracted aspect evaluations.
    """

    def __init__(self):
        pass

    def prepare_dataframe_dates(self, df: pd.DataFrame, date_column: str = "date") -> pd.DataFrame:
        """
        Safely parses the date column into pandas datetime and extracts temporal groupings.
        """
        if df.empty or date_column not in df.columns:
            return df

        df = df.copy()
        # Parse datetime with fallback
        df[date_column] = pd.to_datetime(df[date_column], errors="coerce")

        # Fill NaNs with current date if parsing failed
        df[date_column] = df[date_column].fillna(pd.Timestamp.now())

        # Extract period tags
        df["period_month"] = df[date_column].dt.to_period("M").astype(str)
        df["period_date"] = df[date_column].dt.date.astype(str)
        return df

    def compute_overall_sentiment_trend(self, df_reviews: pd.DataFrame, freq: str = "M") -> pd.DataFrame:
        """
        Calculates Positive, Negative, Neutral percentages and Net Sentiment Score (NSS) over time.
        """
        if df_reviews.empty or "date" not in df_reviews.columns:
            return pd.DataFrame()

        df = self.prepare_dataframe_dates(df_reviews, "date")
        period_col = "period_month" if freq == "M" else "period_date"

        records = []
        for period, group in df.groupby(period_col):
            total = len(group)
            if total == 0:
                continue

            pos_count = (group["overall_sentiment"] == "Positive").sum()
            neg_count = (group["overall_sentiment"] == "Negative").sum()
            neu_count = (group["overall_sentiment"] == "Neutral").sum()

            pos_pct = round((pos_count / total) * 100, 2)
            neg_pct = round((neg_count / total) * 100, 2)
            neu_pct = round((neu_count / total) * 100, 2)
            # Net Sentiment Score: % Positive - % Negative
            nss = round(pos_pct - neg_pct, 2)

            records.append({
                "period": str(period),
                "total_reviews": total,
                "positive_pct": pos_pct,
                "negative_pct": neg_pct,
                "neutral_pct": neu_pct,
                "net_sentiment_score": nss,
            })

        trend_df = pd.DataFrame(records)
        if not trend_df.empty:
            trend_df = trend_df.sort_values("period").reset_index(drop=True)
        return trend_df

    def compute_aspect_sentiment_trends(self, df_aspects: pd.DataFrame) -> Tuple[pd.DataFrame, pd.DataFrame]:
        """
        Computes aspect sentiment percentages across time periods, and calculates
        velocity/trajectory status (Improving, Declining, Stable).
        Returns:
            (aspect_time_series_df, aspect_trajectory_summary_df)
        """
        if df_aspects.empty or "date" not in df_aspects.columns:
            return pd.DataFrame(), pd.DataFrame()

        df = self.prepare_dataframe_dates(df_aspects, "date")

        # 1. Group by aspect and month
        records = []
        for (aspect, period), group in df.groupby(["aspect_name", "period_month"]):
            total = len(group)
            if total == 0:
                continue

            pos_cnt = (group["aspect_sentiment"] == "Positive").sum()
            neg_cnt = (group["aspect_sentiment"] == "Negative").sum()
            neu_cnt = (group["aspect_sentiment"] == "Neutral").sum()

            records.append({
                "aspect_name": aspect,
                "period": str(period),
                "mentions": total,
                "positive_pct": round((pos_cnt / total) * 100, 2),
                "negative_pct": round((neg_cnt / total) * 100, 2),
                "neutral_pct": round((neu_cnt / total) * 100, 2),
                "avg_score": round(group["sentiment_score"].mean(), 3),
            })

        ts_df = pd.DataFrame(records)
        if not ts_df.empty:
            ts_df = ts_df.sort_values(["aspect_name", "period"]).reset_index(drop=True)

        # 2. Compute Trajectory Velocity & Status per Aspect
        summary_records = []
        top_aspects = df["aspect_name"].value_counts().head(10).index.tolist()

        for aspect in top_aspects:
            sub = ts_df[ts_df["aspect_name"] == aspect]
            total_mentions = len(df[df["aspect_name"] == aspect])
            overall_neg_pct = round(((df[df["aspect_name"] == aspect]["aspect_sentiment"] == "Negative").sum() / total_mentions) * 100, 1)
            overall_pos_pct = round(((df[df["aspect_name"] == aspect]["aspect_sentiment"] == "Positive").sum() / total_mentions) * 100, 1)

            if len(sub) >= 2:
                initial_pos = sub.iloc[0]["positive_pct"]
                latest_pos = sub.iloc[-1]["positive_pct"]
                pos_delta = round(latest_pos - initial_pos, 1)

                initial_neg = sub.iloc[0]["negative_pct"]
                latest_neg = sub.iloc[-1]["negative_pct"]
                neg_delta = round(latest_neg - initial_neg, 1)

                # Determine trajectory status
                if pos_delta >= 7.0 or neg_delta <= -7.0:
                    status = "Improving"
                    status_badge = "🟢 Improving"
                elif pos_delta <= -7.0 or neg_delta >= 7.0:
                    status = "Declining"
                    status_badge = "🔴 Declining"
                else:
                    status = "Stable"
                    status_badge = "🟡 Stable"
            else:
                initial_pos = overall_pos_pct
                latest_pos = overall_pos_pct
                pos_delta = 0.0
                status = "Stable"
                status_badge = "🟡 Stable"

            summary_records.append({
                "aspect_name": aspect,
                "total_mentions": total_mentions,
                "overall_positive_pct": overall_pos_pct,
                "overall_negative_pct": overall_neg_pct,
                "initial_positive_pct": initial_pos,
                "latest_positive_pct": latest_pos,
                "sentiment_delta": pos_delta,
                "trajectory_status": status,
                "status_badge": status_badge,
            })

        traj_df = pd.DataFrame(summary_records)
        if not traj_df.empty:
            traj_df = traj_df.sort_values("total_mentions", reverse=True).reset_index(drop=True)

        return ts_df, traj_df

    def compute_emotion_trend(self, df_reviews: pd.DataFrame) -> pd.DataFrame:
        """
        Computes dominant emotion counts and percentages per time period.
        """
        if df_reviews.empty or "date" not in df_reviews.columns:
            return pd.DataFrame()

        df = self.prepare_dataframe_dates(df_reviews, "date")
        if "overall_emotion" not in df.columns:
            return pd.DataFrame()

        records = []
        for period, group in df.groupby("period_month"):
            total = len(group)
            if total == 0:
                continue

            row = {"period": str(period), "total": total}
            for emo in ["Joy", "Anger", "Sadness", "Fear", "Surprise", "Disgust", "Neutral"]:
                count = (group["overall_emotion"] == emo).sum()
                row[emo] = round((count / total) * 100, 1)

            records.append(row)

        trend_df = pd.DataFrame(records)
        if not trend_df.empty:
            trend_df = trend_df.sort_values("period").reset_index(drop=True)
        return trend_df


# Singleton instance
_trend_analyzer = TrendAnalyzer()

def compute_overall_sentiment_trend(df_reviews: pd.DataFrame) -> pd.DataFrame:
    return _trend_analyzer.compute_overall_sentiment_trend(df_reviews)

def compute_aspect_sentiment_trends(df_aspects: pd.DataFrame) -> Tuple[pd.DataFrame, pd.DataFrame]:
    return _trend_analyzer.compute_aspect_sentiment_trends(df_aspects)

def compute_emotion_trend(df_reviews: pd.DataFrame) -> pd.DataFrame:
    return _trend_analyzer.compute_emotion_trend(df_reviews)
