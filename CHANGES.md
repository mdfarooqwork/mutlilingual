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
  reviews than the demo CSV, the server re-analyses the CSV at start-up (~0.5 s, 0 Gemini calls). 121 reviews added: 12 each for es/fr/de/pt/ar/zh/ja and top-ups so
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
