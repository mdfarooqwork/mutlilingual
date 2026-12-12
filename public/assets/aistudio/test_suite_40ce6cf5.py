"""
Automated Test Suite and Verification Script for Multi-Lingual ABSA Dashboard.
Validates all core algorithmic components, pipelines, and database operations.
"""

import os
import sys
import unittest
import pandas as pd

# Add workspace directory to path
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

from preprocessing.cleaner import clean_text, TextCleaner
from preprocessing.language_detection import detect_language, translate_to_english
from aspect_analysis.aspect_extractor import extract_aspects, AspectExtractor
from sentiment.sentiment_analyzer import analyze_sentiment, analyze_review_aspects, analyze_overall_sentiment
from emotion.emotion_analyzer import detect_emotion, enrich_aspects_with_emotion
from trend.trend_analyzer import compute_overall_sentiment_trend, compute_aspect_sentiment_trends
from decision.decision_engine import evaluate_aspects
from database.database import DatabaseManager
from utils.helpers import load_and_validate_file, run_single_review_pipeline


class TestABSACompleteProject(unittest.TestCase):

    def setUp(self):
        self.cleaner = TextCleaner()
        self.test_db_path = os.path.join(BASE_DIR, "data", "test_absa.db")
        self.db = DatabaseManager(db_path=self.test_db_path)

    def tearDown(self):
        # Remove test database file if created
        if os.path.exists(self.test_db_path):
            try:
                os.remove(self.test_db_path)
            except Exception:
                pass

    def test_01_text_cleaning_and_emojis(self):
        """Test emoji translation and repeated character normalization."""
        raw = "The screen is sooooo cooool 😍! But packaging was horrible 😡 http://test.com"
        cleaned = clean_text(raw)
        self.assertIn("cool", cleaned)
        self.assertIn("love", cleaned.lower())
        self.assertIn("angry", cleaned.lower())
        self.assertNotIn("http://test.com", cleaned)

    def test_02_negation_preservation(self):
        """Verify negation words are strictly preserved during cleaning."""
        raw = "The phone does not overheat and never crashes."
        cleaned = clean_text(raw)
        self.assertIn("not", cleaned)
        self.assertIn("never", cleaned)

    def test_03_language_detection_indic(self):
        """Verify deterministic Unicode script detection for Indic languages."""
        hi_text = "कैमरा बहुत शानदार है और तस्वीरें बहुत साफ हैं।"
        te_text = "కెమెరా క్వాలిటీ అద్భుతంగా ఉంది కానీ బ్యాటరీ సమస్య ఉంది."
        ta_text = "கேமரா தரம் மிக அருமையாக உள்ளது."
        kn_text = "ಕ್ಯಾಮೆರಾ ಗುಣಮಟ್ಟ ಅತ್ಯುತ್ತಮವಾಗಿದೆ."
        ml_text = "ക്യാമറ മികച്ചതാണ് എന്നാൽ ബാറ്ററി വേഗത്തിൽ തീരുന്നു."
        en_text = "The camera quality is superb."

        self.assertEqual(detect_language(hi_text)[0], "hi")
        self.assertEqual(detect_language(te_text)[0], "te")
        self.assertEqual(detect_language(ta_text)[0], "ta")
        self.assertEqual(detect_language(kn_text)[0], "kn")
        self.assertEqual(detect_language(ml_text)[0], "ml")
        self.assertEqual(detect_language(en_text)[0], "en")

    def test_04_offline_translation_fallback(self):
        """Verify domain offline translation preserves aspects and sentiment."""
        te_text = "కెమెరా బాగుంది కానీ బ్యాటరీ డ్రైన్ అవుతోంది"
        trans, lang = translate_to_english(te_text, "te", force_offline=True)
        self.assertEqual(lang, "te")
        self.assertTrue("camera" in trans.lower())
        self.assertTrue("battery" in trans.lower() or "drain" in trans.lower())

    def test_05_aspect_extraction_and_clause_isolation(self):
        """Test compound sentence aspect extraction and clause segmentation."""
        review = "The camera quality is excellent but the battery drains very quickly."
        aspects = extract_aspects(review)
        aspect_names = [a["aspect_name"] for a in aspects]

        self.assertIn("Camera", aspect_names)
        self.assertIn("Battery", aspect_names)

        # Check isolated clauses
        for a in aspects:
            if a["aspect_name"] == "Camera":
                self.assertIn("excellent", a["clause_text"].lower())
            elif a["aspect_name"] == "Battery":
                self.assertIn("drains", a["clause_text"].lower())

    def test_06_aspect_level_sentiment_accuracy(self):
        """Verify ABSA: Camera -> Positive, Battery -> Negative on the classic prompt example."""
        review = "The camera quality is excellent but the battery drains very quickly."
        aspects = extract_aspects(review)
        enriched = analyze_review_aspects(aspects, review)

        camera_sent = next(a["aspect_sentiment"] for a in enriched if a["aspect_name"] == "Camera")
        battery_sent = next(a["aspect_sentiment"] for a in enriched if a["aspect_name"] == "Battery")

        self.assertEqual(camera_sent, "Positive")
        self.assertEqual(battery_sent, "Negative")

    def test_07_food_service_example(self):
        """Verify prompt example 2: 'The food tastes good but the service is slow'."""
        review = "The food tastes good but the service is slow."
        aspects = extract_aspects(review)
        enriched = analyze_review_aspects(aspects, review)

        food_sent = next((a["aspect_sentiment"] for a in enriched if "Food" in a["aspect_name"]), None)
        service_sent = next((a["aspect_sentiment"] for a in enriched if "Service" in a["aspect_name"]), None)

        self.assertEqual(food_sent, "Positive")
        self.assertEqual(service_sent, "Negative")

    def test_08_emotion_detection(self):
        """Verify 7-class emotion classification."""
        joy_res = detect_emotion("I absolutely love this gorgeous display! Pure perfection!")
        self.assertEqual(joy_res["dominant_emotion"], "Joy")

        anger_res = detect_emotion("The customer support was rude, arrogant, and refused to help!")
        self.assertEqual(anger_res["dominant_emotion"], "Anger")

        disgust_res = detect_emotion("Found hair and disgusting mold in the food!")
        self.assertEqual(disgust_res["dominant_emotion"], "Disgust")

    def test_09_decision_support_engine(self):
        """Verify Aspect Priority Index and recommendation generation."""
        mock_aspects = pd.DataFrame([
            {"aspect_name": "Battery", "aspect_sentiment": "Negative", "dominant_emotion": "Anger", "clause_text": "drains fast"},
            {"aspect_name": "Battery", "aspect_sentiment": "Negative", "dominant_emotion": "Anger", "clause_text": "worst battery"},
            {"aspect_name": "Battery", "aspect_sentiment": "Negative", "dominant_emotion": "Sadness", "clause_text": "poor battery"},
            {"aspect_name": "Battery", "aspect_sentiment": "Positive", "dominant_emotion": "Joy", "clause_text": "charges ok"},
            {"aspect_name": "Camera", "aspect_sentiment": "Positive", "dominant_emotion": "Joy", "clause_text": "superb camera"},
            {"aspect_name": "Camera", "aspect_sentiment": "Positive", "dominant_emotion": "Joy", "clause_text": "clear camera"},
        ])

        traj_df = pd.DataFrame([
            {"aspect_name": "Battery", "trajectory_status": "Declining", "sentiment_delta": -12.0},
            {"aspect_name": "Camera", "trajectory_status": "Improving", "sentiment_delta": +10.0},
        ])

        res = evaluate_aspects(mock_aspects, traj_df)
        recs = res["recommendations"]

        self.assertTrue(len(recs) > 0)
        top_rec = recs[0]
        self.assertEqual(top_rec["aspect"], "Battery")
        self.assertIn(top_rec["priority"], ("CRITICAL", "HIGH"))
        self.assertIn("firmware", top_rec["action"].lower())

    def test_10_database_crud(self):
        """Verify SQLite database operations."""
        rev_data = {
            "review_id": "TEST-001",
            "date": "2026-05-10",
            "product": "Phone Z",
            "language": "en",
            "rating": 4.5,
            "raw_text": "Great screen and fast processor.",
            "cleaned_text": "great screen and fast processor.",
            "translated_text": "great screen and fast processor.",
            "overall_sentiment": "Positive",
            "sentiment_score": 0.75,
            "overall_emotion": "Joy",
        }
        self.db.insert_review(rev_data)

        aspects_data = [
            {"aspect_name": "Display", "aspect_category": "Hardware", "aspect_sentiment": "Positive", "sentiment_score": 0.8, "dominant_emotion": "Joy", "clause_text": "great screen"}
        ]
        self.db.insert_aspects("TEST-001", aspects_data)

        all_revs = self.db.get_all_reviews()
        self.assertEqual(len(all_revs), 1)

        all_asps = self.db.get_all_aspects()
        self.assertEqual(len(all_asps), 1)
        self.assertEqual(all_asps.iloc[0]["aspect_name"], "Display")

    def test_11_sample_dataset_validation(self):
        """Verify pre-packaged sample dataset can be loaded and validated."""
        sample_path = os.path.join(BASE_DIR, "data", "sample_reviews.csv")
        self.assertTrue(os.path.exists(sample_path))
        df, msg = load_and_validate_file(sample_path)
        self.assertIsNotNone(df)
        self.assertGreaterEqual(len(df), 100)
        self.assertTrue("raw_text" in df.columns)


if __name__ == "__main__":
    unittest.main(verbosity=2)
