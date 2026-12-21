# Changes in engine 2.4.0 (final update)

## Accuracy
- ~120 common English review opinion words (VADER-informed scores) plus hospitality/food words in
  Hindi, Telugu, Tamil, Kannada, Malayalam. On the 321 demo reviews, agreement with star ratings rose
  from 63.9% to 78.2% and "neutral despite a 1-2 or 4-5 star rating" fell from 34.4% to 19.0%.
  (Some words were taken from these demo reviews, so expect a smaller gain on unseen data.)
- New hotel aspect **Room & Amenities**; restaurant/hotel staff words map to Customer Service;
  more food words (soup, dessert, buffet, dosa, ...) in all languages.
- Fixed false aspects: "step tracking" no longer means Delivery; "warm ambiance" no longer means Heating.
- Fixed cross-language keyword clashes: French *son/sale/lit*, German *Bad/Personal*, Spanish *personal*
  no longer match the English words "son", "sale", "lit", "bad", "personal".
- Spanish/Portuguese gender and plural forms match the lexicon (sucia → sucio).
- Short reviews: language detection threshold scales with length; words shared with English count less.
  32/32 short English + foreign samples now detected correctly (was 22/32).
- Sarcasm: strong ironic markers ("oh great", "yeah right", "thanks for nothing", "just perfect") plus a
  failure/negative event mark the review negative; "dies in two hours" maps to Battery.
- Pipeline overall sentiment now follows the same rule as the engine (only-negative aspects → negative).
- Emotion: when a review has no emotion word but clear sentiment, it gets Satisfaction (positive) or
  Disappointment (negative), flagged `method: "sentiment_prior"`, confidence 0.4, `uncertain: true`.
  Unknown emotions on the demo set: 27.7% → 10.3%.

## Transformer (real ML model)
- Python service defaults to `cardiffnlp/twitter-xlm-roberta-base-sentiment` (already trained for
  3-class sentiment); label order read from the model config. New endpoint `/api/nlp/clause-sentiment`.
- Hybrid fusion in auto mode: the rule engine finds aspects/clauses, the transformer scores each clause,
  scores are averaged (rule found opinion words) or the transformer decides (rule found none, conf ≥ 0.6).
- Remote service works on Render (the old code never checked FastAPI on Render). Health checks cached 60 s.
- `nlp-service/Dockerfile` + `nlp-service/README.md` for a free Hugging Face Space.

## Persistence
- MySQL TLS support for hosted free MySQL (`MYSQL_SSL`, `MYSQL_SSL_CA`, `MYSQL_CONNECT_TIMEOUT_MS`).

## Cleanup
- Removed the AI Studio prompt file that had been committed into `public/`.
- New tests: `tests/task6_final.test.ts` (Node) and stub-model checks; `npm test` runs all 7 suites.

---

# Changes in this update (engine 2.3.0)

## Engine accuracy
- Overall sentiment now agrees with aspect labels: only-negative aspects → negative,
  only-positive → positive, both → mixed (previously could show "neutral"/"positive").
- Hinglish "par" (= but) splits clauses after hai/tha/thi, without breaking "screen par" (= on).
- Lexicon additions: Hinglish *bekaar*/*faltu*; Hindi *देर (से)*; Telugu *ఆలస్యం*, *త్వరగా అయిపోతుంది*;
  Tamil *தாமதமாக*, *நன்றாக இல்லை*; Kannada *ಚೆನ್ನಾಗಿಲ್ಲ*, *ತಡವಾಗಿ*; Malayalam *വൈകി*, *നല്ലതല്ല*;
  German *hält nicht lange*; English "battery life is short", "doesn't last".
- New test: `tests/task5_generalization.test.ts`. Run every suite with `npm test`.

## Demo data
- Demo seed is self-healing: if `seed/demo_seed.json` was made by an older engine or has fewer
  reviews than the demo CSV, the server re-analyses the CSV at start-up (~0.5 s, 0 Gemini calls).
- 121 reviews added: 12 each for es/fr/de/pt/ar/zh/ja and top-ups so
  ta/kn/ml have 20 each. Now 321 reviews, 13 languages. Regenerate any time with `npm run seed`.

## Deployment
- `/api/health` adds `pipelineVersion`, `build.gitCommit` (from Render's `RENDER_GIT_COMMIT`),
  `supportedLanguages`, `geminiModel`, `transformerStatus`.
- Gemini model configurable with env var `GEMINI_MODEL` (default unchanged).
- Rate limits: `/api/analyze/single` 20/min/IP, `/api/ask` 10/min/IP
  (env `ANALYZE_RATE_LIMIT`, `ASK_RATE_LIMIT`). Text cap 2000 chars, question cap 500.
- Frontend retries GET requests on 502/503/504 and shows a "server is waking up" banner.
- Stale `data/insightlens.db-shm/-wal` removed from git and ignored.

## Evaluation
- `docs/EVALUATION_PROTOCOL.md` + `eval/Aspect_Key_TEMPLATE.csv` for the held-out gold set the paper needs.
