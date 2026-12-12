# InsightLens — Honest Codebase & Scale Audit

Generated: 2026-12-12  
Scope: Read-only audit of existing features (`src/`, `server.ts`, `server/`, `nlp-service/`, `database/`). No existing application features were modified.  
Benchmark Script: `scripts/benchmark_scale.ts`

---

## 1. Pages, API Routes & Actual Data Sources

### 1.1 Frontend Pages (13 total)

| # | Page Component | Route / Nav ID | API Endpoints Called | Actual Data Source |
| --- | --- | --- | --- | --- |
| 1 | `src/pages/OverviewPage.tsx` | `overview` | `GET /api/overview` | In-memory `store` (preloaded with demo `sample_reviews.csv`) |
| 2 | `src/pages/ProductsPage.tsx` | `products` | `GET /api/products` | In-memory `store` |
| 3 | `src/pages/DatasetsPage.tsx` | `datasets` | `GET /api/datasets`, `POST /api/datasets/preview`, `POST /api/datasets/upload`, `POST /api/datasets/load-demo`, `POST /api/datasets/:id/select`, `DELETE /api/datasets/:id`, `/api/export/*` | In-memory `store` (reads `sample_reviews.csv` from disk on load-demo) |
| 4 | `src/pages/ReviewsPage.tsx` | `reviews` | `GET /api/reviews` | In-memory `store` |
| 5 | `src/pages/AspectsPage.tsx` | `aspects` | `GET /api/analytics/aspects` | In-memory `store` |
| 6 | `src/pages/SentimentPage.tsx` | `sentiment` | `GET /api/analytics/sentiment` | In-memory `store` |
| 7 | `src/pages/EmotionsPage.tsx` | `emotions` | `GET /api/analytics/emotions` | In-memory `store` |
| 8 | `src/pages/TrendsPage.tsx` | `trends` | `GET /api/analytics/trends` | In-memory `store` (uses real timestamps only; never invents dates) |
| 9 | `src/pages/ComparisonPage.tsx` | `comparison` | `GET /api/analytics/compare` | In-memory `store` |
| 10 | `src/pages/RecommendationsPage.tsx` | `recommendations` | `GET /api/recommendations` | In-memory `store` (computed dynamically using weighted heuristic formula) |
| 11 | `src/pages/LiveAnalyzerPage.tsx` | `analyzer` | `POST /api/analyze/single` | Live `analyzeWithOptionalFastApi` → `server/nlpEngine.ts` (preset buttons contain hardcoded sample review strings) |
| 12 | `src/pages/EvaluationPage.tsx` | `evaluation` | `GET /api/evaluation`, `POST /api/evaluation/run` | In-memory `store.lastEvaluation` (shows `"Not evaluated"` until user uploads labeled CSV/JSON) |
| 13 | `src/pages/SettingsPage.tsx` | `settings` | `GET /api/settings`, `PUT /api/settings` | In-memory `store.settings` + `localStorage` for theme (`insightlens-theme`) |

> **Important finding:** **Zero routes currently read from or write to MySQL.** `database/schema.sql` exists as a standalone schema file, and `server/store.ts` line 177 only checks `Boolean(process.env.MYSQL_HOST && process.env.MYSQL_PASSWORD)` for display status. All datasets, reviews, evaluations, and settings live in Node.js process memory and are lost on restart.

### 1.2 Backend API Routes (`server.ts`, 22 endpoints)

| Method & Route | Line | Data Source | Notes |
| --- | --- | --- | --- |
| `GET /api/health` | 106 | In-memory + FastAPI HTTP probe | Checks `FASTAPI_NLP_URL/health` (1.2s timeout) |
| `GET /api/datasets` | 127 | In-memory `store.datasets` | — |
| `POST /api/datasets/preview` | 134 | Request body (stateless) | Parses full CSV twice on lines 158 & 166 (`estimatedTotalRows`) |
| `POST /api/datasets/upload` | 175 | In-memory `store.ingestRows` | **Synchronous**; 25 MB JSON body limit (`server.ts:79`); capped by `DATASET_MAX_ROWS` (default `50000`) |
| `POST /api/datasets/load-demo` | 246 | Disk CSV → In-memory | Reads `sample_reviews.csv` (200 F55 rows) |
| `POST /api/datasets/:id/select` | 257 | In-memory | — |
| `DELETE /api/datasets/:id` | 267 | In-memory | — |
| `GET /api/jobs/:id` | 276 | In-memory `store.jobs` | Job is always already `completed` before upload responds |
| `GET /api/overview` | 288 | In-memory + `analytics.ts` | Recomputes sentiment, aspects, emotions, trends, and recommendations on every request |
| `GET /api/products` | 348 | In-memory + `analytics.ts` | Recomputes per request |
| `GET /api/products/:id` | 353 | In-memory + `analytics.ts` | Recomputes per request |
| `GET /api/analytics/compare` | 372 | In-memory + `analytics.ts` | Ignores global product/date filters other than `datasetId` |
| `GET /api/reviews` | 430 | In-memory | Supports pagination, sorting, search, sentiment, mismatch filter |
| `POST /api/analyze/single` | 470 | FastAPI proxy → `nlpEngine.ts` fallback | Always sets `aspectSentimentUsesRating: false` |
| `POST /api/analyze/bulk` | 487 | FastAPI proxy → `nlpEngine.ts` fallback | Hard cap of 100 reviews (`reviews.slice(0, 100)`); UI does not expose bulk mode |
| `GET /api/analytics/aspects` | 512 | In-memory + `analytics.ts` | Recomputes per request |
| `GET /api/analytics/sentiment` | 520 | In-memory + `analytics.ts` | Recomputes per request |
| `GET /api/analytics/emotions` | 537 | In-memory + `analytics.ts` | Recomputes per request |
| `GET /api/analytics/trends` | 542 | In-memory + `analytics.ts` | Real timestamps only |
| `GET /api/recommendations` | 555 | In-memory + `analytics.ts` | Uses fixed weights in formula |
| `GET /api/evaluation` | 569 | In-memory `store.lastEvaluation` | Initial state: `evaluated: false` |
| `POST /api/evaluation/run` | 573 | Request body → In-memory | Evaluates against uploaded ground-truth CSV/JSON |
| `GET /api/export/reviews` | 645 | In-memory | CSV with formula-injection escaping (`toCsvCell`) |
| `GET /api/export/aspects` | 686 | In-memory | CSV with formula-injection escaping |
| `GET /api/export/report` | 726 | In-memory | JSON executive snapshot |
| `GET /api/settings` | 746 | In-memory + FastAPI probe | — |
| `PUT /api/settings` | 757 | In-memory | Not persisted across restarts |

*(Note: 27 route handlers total across `/api/*`.)*

### 1.3 Missing / Divergent vs. Target Design Spec
- **Navigation**: Currently has 13 pages in 3 groups (`Workspace`, `Analytics`, `Decisions & Lab`). Target 5 groups require adding: **Languages**, **Emerging Issues**, **Review Integrity**, **Action Tracker**, and **Ask InsightLens**.
- **Top bar**: Currently lacks global search, date range filter (`7d / 30d / 90d / custom`), and URL query persistence.
- **Theme default**: `src/App.tsx:64` defaults to `'light'`, whereas target design spec asks for `'dark'` default.
- **Font**: `index.html` currently loads `Plus Jakarta Sans` + `JetBrains Mono` rather than `Inter`.
- **Demo dataset preload**: `server.ts:28` auto-loads `sample_reviews.csv` at startup rather than showing an empty state (`"Upload a dataset to see insights"`) when no user data is in the DB.
- **Model wording**: `server/nlpEngine.ts:412,480,603` contains the word `'fake'` as a *keyword* for detecting user claims (acceptable as input vocabulary, never shown as a verdict claiming a review is fake). We must ensure any future Review Integrity page uses `"flagged for review"` exclusively.

---

## 2. Hardcoded / Mock Numbers Found in the UI

**No fabricated KPI numbers, mock chart series, or fake benchmark scores were found in any UI page.** Every KPI, percentage, chart, and table cell comes from `/api/*` responses computed from the active dataset.

However, the following **hardcoded constants / presets / thresholds** exist and should be acknowledged honestly:

| File | Line(s) | Item | Impact |
| --- | --- | --- | --- |
| `src/pages/LiveAnalyzerPage.tsx` | 5–36 | `PRESETS` array (6 sample review texts with ratings `4, 3, 4, 5, 2, 3`) | Intentional quick-test buttons, not dashboard KPIs |
| `src/pages/RecommendationsPage.tsx` | 15, 55 | Default `minMentions` state = `3` | Hardcoded UI default (should come from `/api/settings`) |
| `server/analytics.ts` | 564 | Recommendation formula weights: `45*negShare + 25*logVol + 15*emotionSeverity + 15*trendPenalty`, confidence dampener `0.7 + 0.3*confidence` | Domain heuristic weights (transparently displayed in UI) |
| `server/analytics.ts` | 16–29 | `EMOTION_SEVERITY` weights (`Anger: 1.0`, `Fear: 0.95`, … `Excitement: 0.0`) | Fixed scoring constants |
| `server/store.ts` | 172–173 | `minMentionsForRecommendation: 3`, `confidenceThreshold: 0.45` | Default config values |
| `server/store.ts` | 190 | `DATASET_MAX_ROWS` fallback = `50000` | Silently truncates uploads over 50k rows |
| `server/store.ts` | 28, 380–406 | Demo dataset (`sample_reviews.csv`, 200 rows) preloaded on startup | Labeled `"Demo Dataset"`, not hidden |
| `server/nlpEngine.ts` | Multiple | Fixed lexicon scores (e.g. `amazing: 0.92`, `horrible: -0.95`), threshold `±0.18`, confidence formula constants | Rule-based model parameters |

---

## 3. How `server/nlpEngine.ts` Works & Measured Weaknesses

### 3.1 Exact Pipeline (11 steps)
1. **Normalize & Clean (`normalizeText`, line 30)**: Unicode NFC, strips zero-width chars, URLs, HTML tags, maps emojis (`👍→excellent_emoji`, `😡→terrible_emoji`, `😕→average_emoji`, `😱→fear_emoji`).
2. **Language Detection (`detectLanguage`, line 129)**: Counts Unicode script ranges (`te, ta, kn, ml, bn, ur, hi`). Distinguishes Marathi from Hindi via `MARATHI_MARKERS` (`mrHits >= 1`). Flags script+Latin mixing (`isCodeMixed` if `latinCount >= 3` and ratio `>= 0.15`). For Latin-only text, checks `TE_EN_MARKERS` / `HINGLISH_MARKERS` (`>= 2` hits).
3. **Clause Segmentation (`segmentClauses`, line 638)**: Splits text on `. ! ? । ; \n`, contrastive words (`but, however, although, though, yet, whereas, except, lekin, magar, parantu, kaani, kani, kintu, aanaal, pakshe, aadare` + Indic scripts), comma-before-contrast, and `and (the|my|its|<aspect>)`.
4. **Aspect Extraction (`extractAspectsFromText`, line 836)**: Matches 25 taxonomy aspects across 9 domains (`electronics, ecommerce, restaurants, hotels, healthcare, automotive, banking, education, general`). Uses `\bkeyword\b` for ASCII and substring search for non-ASCII. If no taxonomy keyword matches, applies a single English regex pattern `/(?:the|my|its)\s+([a-z]{3,18})\s+(?:is|are|was|were|feels|seems|looks)/gi`.
5. **Clause Sentiment Scoring (`scoreClause`, line 661)**:
   - Checks multi-word `PHRASE_SENTIMENTS` first (recording character spans).
   - Tokenizes via `/[\p{L}\p{M}\p{N}'_-]+/gu`.
   - Looks up exact token matches in `POSITIVE_WORDS`, `NEGATIVE_WORDS`, `NEUTRAL_WORDS`.
   - Scans up to **3 tokens before** for `NEGATION_WORDS` / `INTENSIFIERS` / `DIMINISHERS`.
   - Scans up to **2 tokens after** for Indic post-positional negations (`nahi, nhi, नहीं, नाही, ledhu, ledu, లేదు, இல்லை, ಇಲ್ಲ, না, নয়, نہیں`).
   - Combines via `totalScore / Math.sqrt(signalCount)` clamped to `[-1, 1]`. Thresholds: `>= 0.18` positive, `<= -0.18` negative, else neutral.
   - Assigns heuristic confidence `0.48 + min(0.44, |score|*0.42 + min(signalCount, 3)*0.06)` (or `0.78` for explicit neutral words; `0.32` if no signal found).
6. **Emotion Inference (`inferEmotion`, line 945)**: Exact keyword counts across 11 emotions (`Satisfaction, Happiness, Excitement, Trust, Frustration, Anger, Disappointment, Sadness, Confusion, Fear, Indifference`) + `Unknown`. Includes one special regex for `"not/never/hardly (happy|satisfied|pleased|impressed|good|great)"`.
7. **Overall Sentiment (`analyzeReviewText`, line 1038)**: Averages aspect scores (or clause scores if no aspects). Marks `mixed` if both positive and negative aspects/clauses exist.
8. **Post-hoc Star-Rating Mismatch Flag (line 1092)**: **Never alters aspect sentiment or emotion** (`aspectSentimentUsesRating: false`). Only flags `hasMismatch = true` when star rating polarity conflicts with text sentiment.

### 3.2 Measured Weaknesses (Real Test Output)

| Case | Test Input (Star Rating) | Actual Output | Why It Fails |
| --- | --- | --- | --- |
| **Sarcasm 1** | *"Oh great, the battery died in 2 hours again. Amazing product!"* (1★) | **Battery: positive (+0.80, conf 0.876)**, overall: positive | Lexicon matches `"great"` literally; `"died"` is absent from `NEGATIVE_WORDS`; zero sarcasm/pragmatic detection |
| **Sarcasm 2** | *"Yeah right, super fast charging — only takes 5 hours to reach 50%."* (1★) | **Charging: positive (+1.00, conf 0.92)**, **Performance: positive (+1.00, conf 0.92)** | `"super"` + `"fast"` both scored positive; `"fast"` also falsely triggers the `Performance` aspect keyword |
| **Contraction Negation** | *"The camera isn't bad at all."* (4★) | **Camera: negative (-0.75, conf 0.855)** | **CRITICAL BUG:** `tokenizeClause` emits `"isn't"` as a single token, but `NEGATION_WORDS` only lists `"not"` and `"n't"` — NOT `"isn't"`, `"wasn't"`, `"aren't"`, `"don't"`, `"doesn't"`, `"didn't"`, `"won't"`, `"can't"`, `"couldn't"` |
| **Double Negation / Missing Neg. Word** | *"I am not unhappy with the battery life."* (4★) | **Battery: neutral (0.00, conf 0.32)** | `"unhappy"` is in `EMOTION_LEXICON.Sadness` but missing from `NEGATIVE_WORDS` |
| **Comparisons** | *"The camera is much better than the old model, though still worse than iPhone."* (4★) | **Camera: neutral (0.00, conf 0.32)** | `"better"` and `"worse"` are missing from lexicons; no comparative target-entity resolution (`old model` vs `iPhone`) |
| **Telugu-English Code-Mixing** | *"Camera super ga ledhu, heating issue undi."* (2★) | **Camera: negative (-0.802)**, **Heating: negative (-0.802)** | Bare comma without a conjunction does not split clauses, so `"super"` + `"ledhu"` leak across **both** `Camera` and `Heating`. In *"Display chala bagundi kaani battery backup koncham weak ga undi"*, it succeeded (`Display: +0.88`, `Battery: -0.68`) |
| **Hindi-English Code-Mixing** | *"Performance theek hai par heating problem zyada hai."* (3★) | **Performance: neutral (0.00)**, **Heating: neutral (0.00)** | `"par"` (very common Hinglish "but") is missing from `CLAUSE_SPLIT_RE`! `"problem"` and `"zyada"` are missing from `NEGATIVE_WORDS`. In *"Camera mast hai lekin battery bahut jaldi drain hoti hai"*, it succeeded (`Camera: +0.85`, `Battery: -0.91`) |

### 3.3 Additional Subtle Weaknesses
- **Aspect keyword collisions**: `"fast"` triggers `Performance` even in *"fast charging"* or *"fast delivery"*; `"warm"` triggers `Heating` even in *"warm customer service"*.
- **Clause scoring bleed**: When 2 aspects share a single clause, both receive the identical clause sentiment score.
- **Marathi vs. Hindi heuristic**: `mrHits >= 1` using shared words (like `नाही` in some contexts) can misclassify short Hindi/Marathi reviews.
- **Overconfident wrong predictions**: Sarcasm and missed contractions still emit `conf 0.85–0.92` because confidence is derived purely from score magnitude rather than calibrated probability.

---

## 4. Scale Benchmark Results (Measured)

Run via: `npx tsx scripts/benchmark_scale.ts`

| Target Rows | CSV Size (MB) | Parse Time | Rows Processed | Ingest + NLP Time | Throughput | Heap Delta | RSS Memory | Event Loop Blocked? |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **1,000** | 0.13 MB | 14.3 ms | 1,000 | **1,525.5 ms** (~1.5 s) | 656 rows/s | +2.96 MB | 185.86 MB | **YES** (1.5 s freeze) |
| **10,000** | 1.27 MB | 68.4 ms | 10,000 | **10,831.9 ms** (~10.8 s) | 923 rows/s | +29.76 MB | 229.56 MB | **YES** (10.8 s freeze) |
| **50,000** | 6.45 MB | 282.9 ms | 50,000 | **48,703.7 ms** (~48.7 s) | 1,027 rows/s | +145.76 MB | 372.65 MB | **YES** (48.7 s freeze) |
| **100,000** | 12.93 MB | 413.9 ms | **50,000*** (capped) | **49,934.6 ms** (~49.9 s) | 1,001 rows/s | +198.36 MB | 576.95 MB | **YES** (49.9 s freeze) |

*\*100,000 rows were **silently truncated to 50,000 rows** by `DATASET_MAX_ROWS=50000` (`server/store.ts:190`). Uncapped raw `analyzeReviewText()` for the full 100,000 rows took **92,397.4 ms (~92.4 s)**.*

### Bottlenecks Identified
1. **Synchronous ingestion on Node.js main thread**: `POST /api/datasets/upload` blocks **every** HTTP request (including `/api/health`, filter changes, and UI polling) for the entire duration — 48.7 s at 50k rows.
2. **Duplicate CSV parsing on preview**: `POST /api/datasets/preview` calls `parseCsv(content)` twice (`server.ts:158` and `server.ts:166`).
3. **JSON base-string upload limit**: Uploading CSV as JSON string hits `express.json({ limit: '25mb' })` — real-world 100k-row CSVs with longer review text (300+ chars each) will exceed 25 MB and fail with `413 Payload Too Large`.
4. **In-memory linear scans on every GET**: `computeAspectAggregates`, `computeTrends`, and `computeRecommendations` re-scan all 50,000+ `ReviewRecord` objects on every page load without caching or SQL indexes.
5. **High per-row object retention**: Each `ReviewRecord` stores full `originalText`, `normalizedText`, 12-key `emotionScores`, and nested `aspects[].opinions[]` (~3 KB/row in heap → ~146 MB for 50k rows, ~300 MB+ for 100k rows).
6. **Regex recompilation**: `matchesWholePhrase` (`server/nlpEngine.ts:831`) compiles a new `RegExp` on every aspect keyword for every clause (~1,000+ regex creations per review).

### Recommended Remediation Order (for Next Tasks)
1. **Wire real MySQL 8 persistence** (or persistent DB adapter) with parameterized queries, precomputed summary views/indexes, and no silent data loss on restart.
2. **Move dataset ingestion to async chunked background jobs** (multipart streaming upload + batched `setImmediate`/worker thread + real `GET /api/jobs/:id` polling in the UI).
3. **Fix critical rule-based fallback bugs** (contraction negations `isn't`/`don't`/`can't`, `par` clause splitter, comma-only Indic clause splitter, precompiled regex cache, comparative words `better`/`worse`).
4. **Add real model/transformer upgrade path** via optional Python FastAPI service with confidence calibration and sarcasm/comparison handling, while keeping `server/nlpEngine.ts` as the fast fallback.
5. **Align UI to Design System & 5-group Navigation**: dark mode default, `Inter` font, `indigo-500` accent, URL-persisted global search + product + date range filters, clickable KPIs/numbers, and the 5 new pages (`Languages`, `Emerging Issues`, `Review Integrity`, `Action Tracker`, `Ask InsightLens`).
