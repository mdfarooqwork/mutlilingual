"""Regression tests for InsightLens Python FastAPI NLP service."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "nlp-service"))
from main import analyze_text  # noqa: E402


def test_mixed_review_independent_of_star_rating():
    text = "The display is amazing, but the battery is horrible and the camera is average."
    res_4 = analyze_text(text, rating=4)
    res_1 = analyze_text(text, rating=1)
    res_5 = analyze_text(text, rating=5)

    aspects_4 = {a["aspect"]: a["sentiment"] for a in res_4["aspects"]}
    assert aspects_4["Display"] == "positive"
    assert aspects_4["Battery"] == "negative"
    assert aspects_4["Camera"] == "neutral"
    assert res_4["aspectSentimentUsesRating"] is False
    assert res_4["ratingMismatch"]["hasMismatch"] is True

    # Identical text with different star ratings must yield identical aspect sentiment
    assert {a["aspect"]: a["sentiment"] for a in res_1["aspects"]} == {
        a["aspect"]: a["sentiment"] for a in res_5["aspects"]
    }


def test_negation_scope():
    res = analyze_text("The battery is not good and the charging is not fast.")
    aspects = {a["aspect"]: a["sentiment"] for a in res["aspects"]}
    assert aspects["Battery"] == "negative"
    assert aspects["Charging"] == "negative"


def test_multilingual_hinglish_and_te_en():
    te = analyze_text("Phone display chala bagundi kaani battery backup baledu.")
    assert te["language"]["code"] == "te-en"
    te_aspects = {a["aspect"]: a["sentiment"] for a in te["aspects"]}
    assert te_aspects["Display"] == "positive"
    assert te_aspects["Battery"] == "negative"

    hi = analyze_text("कैमरा बहुत शानदार है लेकिन बैटरी बहुत खराब है।")
    assert hi["language"]["code"] == "hi"
    hi_aspects = {a["aspect"]: a["sentiment"] for a in hi["aspects"]}
    assert hi_aspects["Camera"] == "positive"
    assert hi_aspects["Battery"] == "negative"
