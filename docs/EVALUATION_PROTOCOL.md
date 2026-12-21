# Evaluation protocol (for the research paper)

## Why the built-in benchmark is not enough
The synthetic benchmark (`/api/evaluation/run-synthetic`) and the Task 1–5 tests were written
together with the lexicon fixes. The engine has effectively been tuned on them, so the Hybrid
pipeline scores ~1.00 there. That shows the regressions are fixed. It does **not** measure
real-world accuracy, and must not be reported as the paper's main result.

## Held-out gold set (required)
1. Collect **real** reviews that nobody on the team has looked at while editing lexicons
   (e.g. exported product reviews, public ABSA datasets; check licences).
   Target: ≥100 reviews per language you claim to support, ≥30 per product.
2. Freeze the code (tag a release, e.g. `v2.3.0-eval`) **before** labelling starts.
   Do not change lexicons after seeing gold-set errors. If you do, collect a new test set.
3. Label using `eval/Aspect_Key_TEMPLATE.csv`: one row per (review, aspect).
   - `aspect`: one of the 25 taxonomy names exactly as shown in the app.
   - `sentiment`: positive / neutral / negative toward that aspect only.
   - `emotion`: the 7-class Ekman set (Joy, Anger, Sadness, Fear, Surprise, Disgust, Neutral)
     or the app's 12-class set. Pick one for the whole file and state it in the paper.
4. Two annotators label the same 20% overlap; report Cohen's kappa per language.
   Resolve disagreements before evaluation.
5. Upload the CSV in **Model Evaluation**, map the columns, tick *Run all ablations*,
   use seed 42 and 5-fold CV, and export the XLSX. Every number in the paper comes from that file.

## What to report
- Overall, per-language and per-product: accuracy, macro-F1 (with 95% bootstrap CI),
  aspect extraction P/R/F1, emotion macro-F1, ECE, latency.
- McNemar p-values: Hybrid vs Lexicon, Hybrid vs TF-IDF+SVM.
- Ablation table (language ID, fallback, sarcasm).
- Slices with n < 30 are reported as "insufficient sample".
- Known limitations: sarcasm, short Latin-script language ID, hotel/food vocabulary in Indic
  languages, transformer engine not deployed on Render free tier.
