# FINAL MASTER UPDATE: InsightLens engine 2.4.0

You are editing the InsightLens repository (Express + Vite + React + TypeScript, plus a Python FastAPI service in `nlp-service/`).
Apply **exactly** the changes below. They were written and tested outside AI Studio against the current GitHub `main`
(commit c0bcf49): 7 Node test suites + 6 Python tests pass, `npx tsc --noEmit` and `npm run build` succeed.

Rules:
- Copy code **verbatim**. Do not reformat, rename, reorder or "improve" anything. Do not touch files not listed here.
- Each EDIT gives a FIND block and a REPLACE block. The FIND block occurs exactly once in the file. Replace it with the REPLACE block.
  Apply a file's edits in the order given.
- NEW FILE: create it with exactly the given content. DELETE: remove the file.
- Do **not** edit `seed/demo_seed.json`; the server rebuilds the demo data automatically because the engine version changes.
- If any FIND block is not found exactly, stop and tell me the file and edit number instead of guessing.

What this update does: better English and Indian-language opinion words, a new hotel aspect (Room & Amenities),
fixes for false aspect matches and cross-language keyword clashes, short-review language detection, sarcasm detection,
fewer "Unknown" emotions, a real multilingual transformer model (Hugging Face Space) combined with the rule engine,
TLS support for hosted MySQL, and removal of a stray prompt file from `public/`.

## Step 1: `.env.example` (3 edits)

### .env.example — EDIT 1
FIND:
```text
# GEMINI_API_KEY: Optional runtime key (InsightLens core NLP runs 100% locally without paid APIs)
GEMINI_API_KEY="MY_GEMINI_API_KEY"
```
REPLACE WITH:
```text
# GEMINI_MODEL: optional override of the Gemini model name
GEMINI_MODEL=""

# GEMINI_API_KEY: Optional runtime key (InsightLens core NLP runs 100% locally without paid APIs)
GEMINI_API_KEY="MY_GEMINI_API_KEY"
```

### .env.example — EDIT 2
FIND:
```text
FASTAPI_NLP_URL="http://localhost:8000"
NLP_REQUEST_TIMEOUT_MS=8000

# Database Configuration
```
REPLACE WITH:
```text
FASTAPI_NLP_URL="http://localhost:8000"
NLP_REQUEST_TIMEOUT_MS=8000
# Remote NLP service (e.g. Hugging Face Space): health-check timeout and cache
NLP_HEALTH_TIMEOUT_MS=2500
NLP_HEALTH_CACHE_MS=60000

# Database Configuration
```

### .env.example — EDIT 3
FIND:
```text
MYSQL_USER="insightlens_user"
MYSQL_PASSWORD=""

# Processing Limits
```
REPLACE WITH:
```text
MYSQL_USER="insightlens_user"
MYSQL_PASSWORD=""
# Hosted MySQL (Aiven / TiDB Cloud free tiers) needs TLS: set MYSQL_SSL="true".
# If the provider gives a CA certificate, paste its PEM text into MYSQL_SSL_CA (\n for line breaks is fine).
MYSQL_SSL="false"
MYSQL_SSL_CA=""
MYSQL_CONNECT_TIMEOUT_MS=10000

# Processing Limits
```

## Step 2: `CHANGES.md` (2 edits)

### CHANGES.md — EDIT 1
FIND:
```markdown
# Changes in this update (engine 2.3.0)
```
REPLACE WITH:
```markdown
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
```

### CHANGES.md — EDIT 2
FIND:
```markdown
## Demo data
- Demo seed is self-healing: if `seed/demo_seed.json` was made by an older engine or has fewer
  reviews than the demo CSV, the server re-analyses the CSV at start-up (~0.5 s, 0 Gemini calls). 121 reviews added: 12 each for es/fr/de/pt/ar/zh/ja and top-ups so
  ta/kn/ml have 20 each. Now 321 reviews, 13 languages. Regenerate any time with `npm run seed`.
```
REPLACE WITH:
```markdown
## Demo data
- Demo seed is self-healing: if `seed/demo_seed.json` was made by an older engine or has fewer
  reviews than the demo CSV, the server re-analyses the CSV at start-up (~0.5 s, 0 Gemini calls).
- 121 reviews added: 12 each for es/fr/de/pt/ar/zh/ja and top-ups so
  ta/kn/ml have 20 each. Now 321 reviews, 13 languages. Regenerate any time with `npm run seed`.
```

## Step 3: NEW FILE `nlp-service/Dockerfile`

```text
# InsightLens NLP service for Hugging Face Spaces (Docker SDK, free CPU tier) or any Docker host.
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HOME=/tmp/hf-cache \
    TRANSFORMER_MODEL=cardiffnlp/twitter-xlm-roberta-base-sentiment \
    PORT=7860

WORKDIR /app

# CPU-only PyTorch keeps the image small enough for free hosting
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 7860
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-7860}"]
```

## Step 4: NEW FILE `nlp-service/README.md`

```markdown
---
title: InsightLens NLP
emoji: 🔎
colorFrom: indigo
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

# InsightLens NLP service

Multilingual transformer sentiment scoring for the InsightLens app.

- Default model: `cardiffnlp/twitter-xlm-roberta-base-sentiment` (3-class, multilingual).
  Change it with the `TRANSFORMER_MODEL` variable in the Space settings.
- `GET /health`: status and whether the model is loaded.
- `POST /api/nlp/clause-sentiment`: `{"items":[{"aspect":"Battery","text":"the battery drains fast"}]}`.
  The InsightLens server sends each aspect clause here and combines the result with its rule engine.

## Deploy on Hugging Face Spaces (free)
1. Create a new Space: SDK **Docker**, hardware **CPU basic (free)**.
2. Upload every file in this `nlp-service/` folder (including this README and the Dockerfile) to the Space.
3. Wait for the build to finish (first start downloads the model, about 1 GB, and takes a few minutes).
4. Open `https://<your-username>-<space-name>.hf.space/health`. It should show `"model_loaded": true`.
5. On Render, set `FASTAPI_NLP_URL=https://<your-username>-<space-name>.hf.space` and redeploy.

Free Spaces sleep after about 48 hours without traffic; the first request after that wakes it up.
```

## Step 5: `nlp-service/main.py` (10 edits)

### nlp-service/main.py — EDIT 1
FIND:
```python

MODEL_VERSION = "insightlens-fastapi-absa-3.0.0"
DEFAULT_TRANSFORMER_MODEL = os.environ.get("TRANSFORMER_MODEL", "xlm-roberta-base")
FINETUNED_MODEL_DIR = Path(
    os.environ.get("FINETUNED_MODEL_DIR", str(Path(__file__).resolve().parent / "models" / "finetuned_absa"))
```
REPLACE WITH:
```python

MODEL_VERSION = "insightlens-fastapi-absa-3.0.0"
# Default: a multilingual model already fine-tuned for 3-class sentiment (negative/neutral/positive).
# A bare backbone such as xlm-roberta-base has an untrained classification head and must be fine-tuned first.
DEFAULT_TRANSFORMER_MODEL = os.environ.get("TRANSFORMER_MODEL", "cardiffnlp/twitter-xlm-roberta-base-sentiment")
FINETUNED_MODEL_DIR = Path(
    os.environ.get("FINETUNED_MODEL_DIR", str(Path(__file__).resolve().parent / "models" / "finetuned_absa"))
```

### nlp-service/main.py — EDIT 2
FIND:
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
```
REPLACE WITH:
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
```

### nlp-service/main.py — EDIT 3
FIND:
```python
# Lazy Transformer Engine Wrapper
# ---------------------------------------------------------------------------
class TransformerEngine:
    """Lazy-loads a multilingual sequence classifier (e.g. XLM-RoBERTa / MuRIL)."""
```
REPLACE WITH:
```python
# Lazy Transformer Engine Wrapper
# ---------------------------------------------------------------------------
def resolve_label_indices(id2label: Optional[Dict[Any, Any]]) -> Optional[Dict[str, int]]:
    """Map a model's own id2label (e.g. {0: 'negative', 1: 'neutral', 2: 'positive'} or
    {0: 'NEG', 1: 'NEU', 2: 'POS'}) to logit indices. Returns None for generic LABEL_0..2 heads."""
    if not id2label or len(id2label) != 3:
        return None
    aliases = {
        "negative": ("negative", "neg"),
        "neutral": ("neutral", "neu"),
        "positive": ("positive", "pos"),
    }
    mapping: Dict[str, int] = {}
    for raw_idx, raw_name in id2label.items():
        name = str(raw_name).strip().lower()
        for label, names in aliases.items():
            if name in names or name.startswith(names[0]):
                mapping[label] = int(raw_idx)
    if len(mapping) == 3 and len(set(mapping.values())) == 3:
        return mapping
    return None


class TransformerEngine:
    """Lazy-loads a multilingual sequence classifier (e.g. XLM-RoBERTa / MuRIL)."""
```

### nlp-service/main.py — EDIT 4
FIND:
```python
        self.load_error: Optional[str] = None
        self.is_finetuned: bool = False

    def _has_finetuned_checkpoint(self) -> bool:
```
REPLACE WITH:
```python
        self.load_error: Optional[str] = None
        self.is_finetuned: bool = False
        # Index of each sentiment class in the model's output logits
        self.label_index: Dict[str, int] = dict(LABEL2ID)
        self.pretrained_sentiment_head: bool = False

    def _has_finetuned_checkpoint(self) -> bool:
```

### nlp-service/main.py — EDIT 5
FIND:
```python
            "device": self.device,
            "load_error": self.load_error,
        }
```
REPLACE WITH:
```python
            "device": self.device,
            "load_error": self.load_error,
            "pretrained_sentiment_head": self.pretrained_sentiment_head,
        }
```

### nlp-service/main.py — EDIT 6
FIND:
```python
            self.device = "cuda" if torch.cuda.is_available() else "cpu"
            self.tokenizer = AutoTokenizer.from_pretrained(target)
            self.model = AutoModelForSequenceClassification.from_pretrained(
                target,
                num_labels=len(SENTIMENT_LABELS),
                id2label=ID2LABEL,
                label2id=LABEL2ID,
                ignore_mismatched_sizes=True,
            )
            self.model.to(self.device)
            self.model.eval()
```
REPLACE WITH:
```python
            self.device = "cuda" if torch.cuda.is_available() else "cpu"
            self.tokenizer = AutoTokenizer.from_pretrained(target)
            from transformers import AutoConfig  # type: ignore

            config = AutoConfig.from_pretrained(target)
            mapping = resolve_label_indices(getattr(config, "id2label", None))
            if mapping is not None:
                # Model already has a trained negative/neutral/positive head: keep its own label order
                self.model = AutoModelForSequenceClassification.from_pretrained(target)
                self.label_index = mapping
                self.pretrained_sentiment_head = True
            else:
                # Bare backbone: attach a fresh 3-class head (only meaningful after /api/nlp/finetune)
                self.model = AutoModelForSequenceClassification.from_pretrained(
                    target,
                    num_labels=len(SENTIMENT_LABELS),
                    id2label=ID2LABEL,
                    label2id=LABEL2ID,
                    ignore_mismatched_sizes=True,
                )
                self.label_index = dict(LABEL2ID)
                self.pretrained_sentiment_head = False
            self.model.to(self.device)
            self.model.eval()
```

### nlp-service/main.py — EDIT 7
FIND:
```python
            return None
        try:
            encoded = self.tokenizer(
                aspect,
                clause_text,
                return_tensors="pt",
                truncation=True,
                max_length=256,
                padding=True,
            )
            encoded = {k: v.to(self.device) for k, v in encoded.items()}
            with torch.no_grad():
```
REPLACE WITH:
```python
            return None
        try:
            if self.is_finetuned:
                # Fine-tuned ABSA checkpoints were trained on (aspect, clause) pairs
                encoded = self.tokenizer(
                    aspect, clause_text, return_tensors="pt", truncation=True, max_length=256, padding=True
                )
            else:
                # Pretrained sentence-level sentiment models expect the clause alone
                encoded = self.tokenizer(
                    clause_text, return_tensors="pt", truncation=True, max_length=256, padding=True
                )
            encoded = {k: v.to(self.device) for k, v in encoded.items()}
            with torch.no_grad():
```

### nlp-service/main.py — EDIT 8
FIND:
```python
                probs = torch.softmax(logits, dim=-1).squeeze(0).cpu().tolist()

            best_idx = int(max(range(len(probs)), key=lambda i: probs[i]))
            sentiment = ID2LABEL[best_idx]
            confidence = round(float(probs[best_idx]), 4)
            # Signed polarity score in [-1, 1] from expected class probabilities
            signed_score = round(float(probs[2] - probs[0]), 4)
            return {
                "sentiment": sentiment,
                "score": signed_score,
                "confidence": confidence,
                "probs": {SENTIMENT_LABELS[i]: round(float(probs[i]), 4) for i in range(3)},
                "model": self.active_model_name,
            }
```
REPLACE WITH:
```python
                probs = torch.softmax(logits, dim=-1).squeeze(0).cpu().tolist()

            p = {label: float(probs[self.label_index[label]]) for label in SENTIMENT_LABELS}
            sentiment = max(SENTIMENT_LABELS, key=lambda label: p[label])
            confidence = round(p[sentiment], 4)
            # Signed polarity score in [-1, 1] from class probabilities
            signed_score = round(p["positive"] - p["negative"], 4)
            return {
                "sentiment": sentiment,
                "score": signed_score,
                "confidence": confidence,
                "probs": {label: round(p[label], 4) for label in SENTIMENT_LABELS},
                "model": self.active_model_name,
            }
```

### nlp-service/main.py — EDIT 9
FIND:
```python


@app.get("/api/nlp/info")
def api_info() -> Dict[str, Any]:
```
REPLACE WITH:
```python


class ClauseItem(BaseModel):
    aspect: str = Field("Overall", max_length=80)
    text: str = Field(..., min_length=1, max_length=2000)


class ClauseSentimentRequest(BaseModel):
    items: List[ClauseItem] = Field(..., min_length=1, max_length=40)


@app.post("/api/nlp/clause-sentiment")
def api_clause_sentiment(req: ClauseSentimentRequest) -> Dict[str, Any]:
    """Score the sentiment of each (aspect, clause) pair with the transformer only.
    The Express gateway does aspect extraction itself and fuses these scores with its rule engine."""
    if not transformer_engine.load():
        raise HTTPException(status_code=503, detail=f"Transformer model not loaded: {transformer_engine.load_error}")
    started = time.perf_counter()
    results = []
    for item in req.items:
        pred = transformer_engine.predict_aspect_pair(item.aspect, item.text)
        if pred is None:
            raise HTTPException(status_code=503, detail=f"Transformer inference failed: {transformer_engine.load_error}")
        results.append({"aspect": item.aspect, **pred})
    return {
        "model": transformer_engine.active_model_name,
        "pretrainedSentimentHead": transformer_engine.pretrained_sentiment_head,
        "latencyMs": round((time.perf_counter() - started) * 1000, 2),
        "results": results,
    }


@app.on_event("startup")
def warm_model() -> None:
    """Load the model in the background at start-up so the first request is not slow."""
    if os.environ.get("WARM_MODEL_ON_START", "true").lower() in ("0", "false", "no"):
        return
    import threading

    threading.Thread(target=transformer_engine.load, daemon=True).start()


@app.get("/api/nlp/info")
def api_info() -> Dict[str, Any]:
```

### nlp-service/main.py — EDIT 10
FIND:
```python
        "supported_languages": SUPPORTED_LANGUAGES,
        "supported_models": [
            "xlm-roberta-base",
            "google/muril-base-cased",
```
REPLACE WITH:
```python
        "supported_languages": SUPPORTED_LANGUAGES,
        "supported_models": [
            "cardiffnlp/twitter-xlm-roberta-base-sentiment",
            "xlm-roberta-base",
            "google/muril-base-cased",
```

## Step 6: `nlp-service/requirements.txt` (1 edit)

### nlp-service/requirements.txt — EDIT 1
FIND:
```text
# Install on GPU/high-RAM hosts (e.g. >=4 GB RAM) to enable XLM-RoBERTa / MuRIL / mDeBERTa:
transformers>=4.45.0
torch>=2.3.0
sentencepiece>=0.2.0
```
REPLACE WITH:
```text
# Install on GPU/high-RAM hosts (e.g. >=4 GB RAM) to enable XLM-RoBERTa / MuRIL / mDeBERTa:
transformers>=4.45.0
# torch is installed separately in the Dockerfile (CPU build); locally: pip install torch
torch>=2.3.0
sentencepiece>=0.2.0
```

## Step 7: `package.json`

In `"scripts"`, set this entry (replace the existing `test` value):

```json
"test": "tsx tests/api_smoke.test.ts && tsx tests/nlp_pipeline.test.ts && tsx tests/task1_regressions.test.ts && tsx tests/task2_product_eval.test.ts && tsx tests/task3_i18n.test.ts && tsx tests/task5_generalization.test.ts && tsx tests/task6_final.test.ts"
```

## Step 8: DELETE `public/assets/aistudio/AI_STUDIO_PROMPT_InsightLens_2.3.0_d5b7a515.md`

Delete this file from the repository.

## Step 9: `server.ts` (4 edits)

### server.ts — EDIT 1
FIND:
```ts
import { BUILD_INFO, GEMINI_MODEL, createRateLimiter } from './server/runtimeConfig.ts';
import { buildSeedFromCsv, SEED_CSV_PATH } from './server/seedBuilder.ts';
import { PIPELINE_VERSION } from './server/nlpPipeline.ts';
import { autoDetectColumns, parseCsv, toCsvCell } from './server/store.ts';
import type { ActionItem, AppSettings, FilterParams, NlpEngineMode, TaxonomyDomain } from './server/types.ts';
```
REPLACE WITH:
```ts
import { BUILD_INFO, GEMINI_MODEL, createRateLimiter } from './server/runtimeConfig.ts';
import { buildSeedFromCsv, SEED_CSV_PATH } from './server/seedBuilder.ts';
import { PIPELINE_VERSION, shouldProbeFastApi } from './server/nlpPipeline.ts';
import { autoDetectColumns, parseCsv, toCsvCell } from './server/store.ts';
import type { ActionItem, AppSettings, FilterParams, NlpEngineMode, TaxonomyDomain } from './server/types.ts';
```

### server.ts — EDIT 2
FIND:
```ts
  if (!url || !/^https?:\/\//i.test(url)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const resp = await fetch(`${url.replace(/\/$/, '')}/health`, { signal: controller.signal });
```
REPLACE WITH:
```ts
  if (!url || !/^https?:\/\//i.test(url)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(process.env.NLP_HEALTH_TIMEOUT_MS || 2500));
  try {
    const resp = await fetch(`${url.replace(/\/$/, '')}/health`, { signal: controller.signal });
```

### server.ts — EDIT 3
FIND:
```ts
  app.get('/api/health', async (_req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const fastApiOk = process.env.RENDER === 'true' ? false : await checkFastApiHealth(settings.fastApiUrl);
    const hasGemini = Boolean(process.env.GEMINI_API_KEY);
    const activeEngine = fastApiOk
```
REPLACE WITH:
```ts
  app.get('/api/health', async (_req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const fastApiOk = shouldProbeFastApi(settings.fastApiUrl) ? await checkFastApiHealth(settings.fastApiUrl) : false;
    const hasGemini = Boolean(process.env.GEMINI_API_KEY);
    const activeEngine = fastApiOk
```

### server.ts — EDIT 4
FIND:
```ts
  app.get('/api/settings', async (_req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const fastApiOk = process.env.RENDER === 'true' ? false : await checkFastApiHealth(settings.fastApiUrl);
    const hasGemini = Boolean(process.env.GEMINI_API_KEY);
    settings.fastApiConnected = fastApiOk;
```
REPLACE WITH:
```ts
  app.get('/api/settings', async (_req: Request, res: Response) => {
    const settings = await db.getAppSettings();
    const fastApiOk = shouldProbeFastApi(settings.fastApiUrl) ? await checkFastApiHealth(settings.fastApiUrl) : false;
    const hasGemini = Boolean(process.env.GEMINI_API_KEY);
    settings.fastApiConnected = fastApiOk;
```

## Step 10: `server/db.ts` (1 edit)

### server/db.ts — EDIT 1
FIND:
```ts
          connectionLimit: 10,
          queueLimit: 0,
          connectTimeout: 2500,
        });
        await pool.query('SELECT 1');
```
REPLACE WITH:
```ts
          connectionLimit: 10,
          queueLimit: 0,
          connectTimeout: Number(process.env.MYSQL_CONNECT_TIMEOUT_MS || 10000),
          // Hosted MySQL (Aiven, TiDB Cloud, PlanetScale-compatible, etc.) requires TLS.
          // MYSQL_SSL=true enables it; MYSQL_SSL_CA may hold the provider's CA certificate (PEM text).
          ...(String(process.env.MYSQL_SSL || '').toLowerCase() === 'true'
            ? {
                ssl: {
                  minVersion: 'TLSv1.2',
                  rejectUnauthorized: true,
                  ...(process.env.MYSQL_SSL_CA ? { ca: process.env.MYSQL_SSL_CA.replace(/\\n/g, '\n') } : {}),
                },
              }
            : {}),
        });
        await pool.query('SELECT 1');
```

## Step 11: `server/evaluationEngine.ts` (1 edit)

### server/evaluationEngine.ts — EDIT 1
FIND:
```ts
  // 4th model: FastAPI Transformer (honestly check availability)
  const transformerProvider = new TransformerProvider(params.fastApiUrl);
  const transformerAvailable = process.env.RENDER === 'true' ? false : await transformerProvider.isAvailable();
  let transformerRow: ModelComparisonRow = {
    modelKey: 'transformer_xlmr',
```
REPLACE WITH:
```ts
  // 4th model: FastAPI Transformer (honestly check availability)
  const transformerProvider = new TransformerProvider(params.fastApiUrl);
  const transformerAvailable = await transformerProvider.isAvailable();
  let transformerRow: ModelComparisonRow = {
    modelKey: 'transformer_xlmr',
```

## Step 12: `server/languageRegistry.ts` (17 edits)

### server/languageRegistry.ts — EDIT 1
FIND:
```ts
    group: 'international',
    clauseMarkers: ['pero', 'sin embargo', 'aunque', 'mientras que', 'excepto'],
    langMarkers: ['el', 'la', 'los', 'las', 'un', 'una', 'muy', 'mucho', 'pero', 'está', 'esta', 'con', 'para', 'por', 'que', 'se', 'batería', 'cámara', 'pantalla', 'calidad', 'precio', 'teléfono', 'sonido', 'rendimiento', 'entrega', 'servicio', 'excelente', 'mala', 'malo', 'buena', 'bueno', 'rápido', 'lento', 'promedio', 'nada', 'especial', 'calienta', 'durante', 'dura', 'no', 'es', 'todo', 'y'],
    aspectKeywords: {
      Display: ['pantalla', 'brillo', 'resolución', 'amoled'],
```
REPLACE WITH:
```ts
    group: 'international',
    clauseMarkers: ['pero', 'sin embargo', 'aunque', 'mientras que', 'excepto'],
    langMarkers: ['el', 'la', 'los', 'las', 'un', 'una', 'muy', 'mucho', 'pero', 'está', 'esta', 'con', 'para', 'por', 'que', 'se', 'batería', 'cámara', 'pantalla', 'calidad', 'precio', 'teléfono', 'sonido', 'rendimiento', 'entrega', 'servicio', 'excelente', 'mala', 'malo', 'buena', 'bueno', 'rápido', 'lento', 'promedio', 'nada', 'especial', 'calienta', 'durante', 'dura', 'no', 'es', 'todo', 'y', 'del', 'mi', 'su', 'producto', 'perfecto', 'perfecta', 'recomiendo', 'fue', 'llegó', 'comida', 'habitación'],
    aspectKeywords: {
      Display: ['pantalla', 'brillo', 'resolución', 'amoled'],
```

### server/languageRegistry.ts — EDIT 2
FIND:
```ts
      'Delivery & Shipping': ['entrega', 'envío', 'envio', 'paquetería', 'llegó'],
      Packaging: ['empaque', 'embalaje', 'caja', 'paquete'],
      'Customer Service': ['servicio al cliente', 'atención al cliente', 'soporte', 'garantía', 'servicio', 'atención'],
      'Food & Taste': ['comida', 'sabor', 'porción', 'plato', 'restaurante'],
      Ambience: ['ambiente', 'atmósfera', 'música', 'decoración'],
      Cleanliness: ['limpieza', 'higiene', 'limpio', 'sucio'],
      Location: ['ubicación', 'estacionamiento', 'cerca'],
      'Doctor & Care': ['doctor', 'médico', 'consulta', 'enfermera'],
```
REPLACE WITH:
```ts
      'Delivery & Shipping': ['entrega', 'envío', 'envio', 'paquetería', 'llegó'],
      Packaging: ['empaque', 'embalaje', 'caja', 'paquete'],
      'Customer Service': ['servicio al cliente', 'atención al cliente', 'soporte', 'garantía', 'servicio', 'atención', 'el personal', 'camarero', 'mesero', 'recepción'],
      'Food & Taste': ['comida', 'sabor', 'porción', 'plato', 'restaurante'],
      Ambience: ['ambiente', 'atmósfera', 'música', 'decoración'],
      Cleanliness: ['limpieza', 'higiene', 'limpio', 'sucio'],
      'Room & Amenities': ['habitación', 'cuarto', 'cama', 'baño', 'ducha', 'piscina', 'toallas'],
      Location: ['ubicación', 'estacionamiento', 'cerca'],
      'Doctor & Care': ['doctor', 'médico', 'consulta', 'enfermera'],
```

### server/languageRegistry.ts — EDIT 3
FIND:
```ts
    group: 'international',
    clauseMarkers: ['mais', 'cependant', 'pourtant', 'toutefois', 'bien que'],
    langMarkers: ['le', 'la', 'les', 'un', 'une', 'des', 'et', 'ce', 'très', 'vraiment', 'beaucoup', 'trop', 'vite', 'mais', 'est', 'pas', 'ne', 'avec', 'pour', 'par', 'batterie', 'décharge', 'caméra', 'écran', 'qualité', 'prix', 'téléphone', 'produit', 'son', 'performance', 'livraison', 'service', 'excellent', 'mauvais', 'mauvaise', 'bon', 'bonne', 'rapide', 'lent', 'moyen', 'surchauffe', 'fonctionne', 'retard'],
    aspectKeywords: {
      Display: ['écran', 'ecran', 'affichage', 'luminosité', 'résolution', 'amoled'],
```
REPLACE WITH:
```ts
    group: 'international',
    clauseMarkers: ['mais', 'cependant', 'pourtant', 'toutefois', 'bien que'],
    langMarkers: ['le', 'la', 'les', 'un', 'une', 'des', 'et', 'ce', 'très', 'vraiment', 'beaucoup', 'trop', 'vite', 'mais', 'est', 'pas', 'ne', 'avec', 'pour', 'par', 'batterie', 'décharge', 'caméra', 'écran', 'qualité', 'prix', 'téléphone', 'produit', 'son', 'performance', 'livraison', 'service', 'excellent', 'mauvais', 'mauvaise', 'bon', 'bonne', 'rapide', 'lent', 'moyen', 'surchauffe', 'fonctionne', 'retard', 'sont', 'je', 'il', 'elle', 'du', 'au', 'aux', 'sur', 'dans', 'mon', 'ma', 'mes', 'cette', 'bien', 'fluide', 'recommande', 'déçu', 'nul', 'parfait', 'génial', 'chambre', 'nourriture', 'été', 'était', 'ai', 'avons'],
    aspectKeywords: {
      Display: ['écran', 'ecran', 'affichage', 'luminosité', 'résolution', 'amoled'],
```

### server/languageRegistry.ts — EDIT 4
FIND:
```ts
      Heating: ['chauffe', 'surchauffe', 'chaleur', 'température'],
      Performance: ['performance', 'performances', 'vitesse', 'rapidité', 'fluidité', 'jeux', 'lent'],
      'Audio & Sound': ['son', 'audio', 'haut-parleur', 'enceinte', 'microphone'],
      'Build & Design': ['design', 'finition', 'fabrication', 'matériaux', 'poids', 'léger'],
      'Software & UI': ['logiciel', 'interface', 'mise à jour', 'système', 'application', 'bug'],
```
REPLACE WITH:
```ts
      Heating: ['chauffe', 'surchauffe', 'chaleur', 'température'],
      Performance: ['performance', 'performances', 'vitesse', 'rapidité', 'fluidité', 'jeux', 'lent'],
      'Audio & Sound': ['le son', 'du son', 'son est', 'audio', 'haut-parleur', 'enceinte', 'microphone'],
      'Build & Design': ['design', 'finition', 'fabrication', 'matériaux', 'poids', 'léger'],
      'Software & UI': ['logiciel', 'interface', 'mise à jour', 'système', 'application', 'bug'],
```

### server/languageRegistry.ts — EDIT 5
FIND:
```ts
      'Delivery & Shipping': ['livraison', 'expédition', 'colis', 'délai'],
      Packaging: ['emballage', 'boîte', 'boite', 'paquet'],
      'Customer Service': ['service client', 'support', 'assistance', 'garantie', 'service'],
      'Food & Taste': ['nourriture', 'goût', 'repas', 'plat', 'restaurant'],
      Ambience: ['ambiance', 'atmosphère', 'musique', 'décor'],
      Cleanliness: ['propreté', 'hygiène', 'propre', 'sale'],
      Location: ['emplacement', 'localisation', 'parking'],
      'Doctor & Care': ['médecin', 'docteur', 'soin', 'consultation'],
```
REPLACE WITH:
```ts
      'Delivery & Shipping': ['livraison', 'expédition', 'colis', 'délai'],
      Packaging: ['emballage', 'boîte', 'boite', 'paquet'],
      'Customer Service': ['service client', 'support', 'assistance', 'garantie', 'service', 'personnel', 'serveur', 'réception'],
      'Food & Taste': ['nourriture', 'goût', 'repas', 'plat', 'restaurant'],
      Ambience: ['ambiance', 'atmosphère', 'musique', 'décor'],
      Cleanliness: ['propreté', 'hygiène', 'propre', 'chambre sale', 'est sale', 'très sale', 'était sale'],
      'Room & Amenities': ['chambre', 'le lit', 'salle de bain', 'douche', 'piscine', 'serviettes', 'climatisation'],
      Location: ['emplacement', 'localisation', 'parking'],
      'Doctor & Care': ['médecin', 'docteur', 'soin', 'consultation'],
```

### server/languageRegistry.ts — EDIT 6
FIND:
```ts
    group: 'international',
    clauseMarkers: ['aber', 'jedoch', 'allerdings', 'obwohl', 'doch'],
    langMarkers: ['der', 'die', 'das', 'ein', 'eine', 'sehr', 'aber', 'ist', 'war', 'nicht', 'und', 'mit', 'für', 'akku', 'kamera', 'bildschirm', 'display', 'qualität', 'preis', 'handy', 'ton', 'leistung', 'lieferung', 'service', 'gut', 'schlecht', 'schnell', 'langsam', 'durchschnittlich', 'überhitzt', 'entlädt', 'zu'],
    aspectKeywords: {
      Display: ['bildschirm', 'display', 'helligkeit', 'auflösung', 'amoled'],
```
REPLACE WITH:
```ts
    group: 'international',
    clauseMarkers: ['aber', 'jedoch', 'allerdings', 'obwohl', 'doch'],
    langMarkers: ['der', 'die', 'das', 'ein', 'eine', 'sehr', 'aber', 'ist', 'war', 'nicht', 'und', 'mit', 'für', 'akku', 'kamera', 'bildschirm', 'display', 'qualität', 'preis', 'handy', 'ton', 'leistung', 'lieferung', 'service', 'gut', 'schlecht', 'schnell', 'langsam', 'durchschnittlich', 'überhitzt', 'entlädt', 'zu', 'produkt', 'empfehlen', 'empfehlenswert', 'toll', 'leider', 'hält', 'zimmer', 'essen', 'kam'],
    aspectKeywords: {
      Display: ['bildschirm', 'display', 'helligkeit', 'auflösung', 'amoled'],
```

### server/languageRegistry.ts — EDIT 7
FIND:
```ts
      Camera: ['kamera', 'foto', 'fotos', 'video', 'selfie'],
      Charging: ['laden', 'ladegerät', 'schnellladen', 'ladezeit'],
      Heating: ['überhitzt', 'überhitzung', 'warm', 'heiß', 'temperatur', 'hitze'],
      Performance: ['leistung', 'geschwindigkeit', 'performance', 'flüssig', 'gaming', 'ruckelt', 'langsam'],
      'Audio & Sound': ['ton', 'sound', 'audio', 'lautsprecher', 'klang', 'mikrofon'],
```
REPLACE WITH:
```ts
      Camera: ['kamera', 'foto', 'fotos', 'video', 'selfie'],
      Charging: ['laden', 'ladegerät', 'schnellladen', 'ladezeit'],
      Heating: ['überhitzt', 'überhitzung', 'wird warm', 'zu warm', 'heiß', 'temperatur', 'hitze'],
      Performance: ['leistung', 'geschwindigkeit', 'performance', 'flüssig', 'gaming', 'ruckelt', 'langsam'],
      'Audio & Sound': ['ton', 'sound', 'audio', 'lautsprecher', 'klang', 'mikrofon'],
```

### server/languageRegistry.ts — EDIT 8
FIND:
```ts
      'Delivery & Shipping': ['lieferung', 'versand', 'paket', 'zustellung'],
      Packaging: ['verpackung', 'karton', 'schachtel'],
      'Customer Service': ['kundenservice', 'service', 'support', 'garantie', 'hilfe'],
      'Food & Taste': ['essen', 'geschmack', 'portion', 'gericht', 'restaurant'],
      Ambience: ['ambiente', 'atmosphäre', 'musik', 'einrichtung'],
      Cleanliness: ['sauberkeit', 'hygiene', 'sauber', 'schmutzig'],
      Location: ['lage', 'standort', 'parkplatz'],
      'Doctor & Care': ['arzt', 'behandlung', 'praxis', 'pflege'],
```
REPLACE WITH:
```ts
      'Delivery & Shipping': ['lieferung', 'versand', 'paket', 'zustellung'],
      Packaging: ['verpackung', 'karton', 'schachtel'],
      'Customer Service': ['kundenservice', 'service', 'support', 'garantie', 'hilfe', 'das personal', 'kellner', 'rezeption', 'mitarbeiter'],
      'Food & Taste': ['essen', 'geschmack', 'portion', 'gericht', 'restaurant'],
      Ambience: ['ambiente', 'atmosphäre', 'musik', 'einrichtung'],
      Cleanliness: ['sauberkeit', 'hygiene', 'sauber', 'schmutzig'],
      'Room & Amenities': ['zimmer', 'bett', 'badezimmer', 'dusche', 'pool', 'klimaanlage', 'handtücher'],
      Location: ['lage', 'standort', 'parkplatz'],
      'Doctor & Care': ['arzt', 'behandlung', 'praxis', 'pflege'],
```

### server/languageRegistry.ts — EDIT 9
FIND:
```ts
    },
    positiveWords: {
      ausgezeichnet: 0.9, fantastisch: 0.88, großartig: 0.88, hervorragend: 0.9,
      gut: 0.72, super: 0.82, toll: 0.8, perfekt: 0.9, schnell: 0.75, flüssig: 0.75,
```
REPLACE WITH:
```ts
    },
    positiveWords: {
      freundlich: 0.75, hilfsbereit: 0.75, bequem: 0.7, ruhig: 0.55,
      ausgezeichnet: 0.9, fantastisch: 0.88, großartig: 0.88, hervorragend: 0.9,
      gut: 0.72, super: 0.82, toll: 0.8, perfekt: 0.9, schnell: 0.75, flüssig: 0.75,
```

### server/languageRegistry.ts — EDIT 10
FIND:
```ts
    group: 'international',
    clauseMarkers: ['mas', 'porém', 'porem', 'contudo', 'embora', 'entretanto'],
    langMarkers: ['o', 'a', 'os', 'as', 'um', 'uma', 'e', 'é', 'em', 'muito', 'demais', 'mas', 'porém', 'está', 'não', 'nao', 'com', 'para', 'bateria', 'câmera', 'camera', 'tela', 'qualidade', 'preço', 'celular', 'som', 'desempenho', 'entrega', 'atendimento', 'frete', 'excelente', 'ruim', 'bom', 'boa', 'rápido', 'lento', 'regular', 'normal', 'esquenta', 'trava', 'descarrega'],
    aspectKeywords: {
      Display: ['tela', 'display', 'brilho', 'resolução', 'amoled'],
```
REPLACE WITH:
```ts
    group: 'international',
    clauseMarkers: ['mas', 'porém', 'porem', 'contudo', 'embora', 'entretanto'],
    langMarkers: ['o', 'a', 'os', 'as', 'um', 'uma', 'e', 'é', 'em', 'muito', 'demais', 'mas', 'porém', 'está', 'não', 'nao', 'com', 'para', 'bateria', 'câmera', 'camera', 'tela', 'qualidade', 'preço', 'celular', 'som', 'desempenho', 'entrega', 'atendimento', 'frete', 'excelente', 'ruim', 'bom', 'boa', 'rápido', 'lento', 'regular', 'normal', 'esquenta', 'trava', 'descarrega', 'ótimo', 'ótima', 'péssimo', 'produto', 'recomendo', 'custo', 'benefício', 'chegou', 'veio', 'gostei', 'adorei', 'meu', 'minha', 'quarto', 'comida', 'foi', 'são'],
    aspectKeywords: {
      Display: ['tela', 'display', 'brilho', 'resolução', 'amoled'],
```

### server/languageRegistry.ts — EDIT 11
FIND:
```ts
      'Delivery & Shipping': ['entrega', 'frete', 'envio', 'chegou'],
      Packaging: ['embalagem', 'caixa', 'pacote'],
      'Customer Service': ['atendimento', 'suporte', 'serviço', 'garantia'],
      'Food & Taste': ['comida', 'sabor', 'porção', 'prato', 'restaurante'],
      Ambience: ['ambiente', 'atmosfera', 'música'],
      Cleanliness: ['limpeza', 'higiene', 'limpo', 'sujo'],
      Location: ['localização', 'estacionamento'],
      'Doctor & Care': ['médico', 'doutor', 'consulta', 'enfermeira'],
```
REPLACE WITH:
```ts
      'Delivery & Shipping': ['entrega', 'frete', 'envio', 'chegou'],
      Packaging: ['embalagem', 'caixa', 'pacote'],
      'Customer Service': ['atendimento', 'suporte', 'serviço', 'garantia', 'funcionários', 'garçom', 'recepção'],
      'Food & Taste': ['comida', 'sabor', 'porção', 'prato', 'restaurante'],
      Ambience: ['ambiente', 'atmosfera', 'música'],
      Cleanliness: ['limpeza', 'higiene', 'limpo', 'sujo'],
      'Room & Amenities': ['quarto', 'cama', 'banheiro', 'chuveiro', 'piscina', 'toalhas', 'ar condicionado'],
      Location: ['localização', 'estacionamento'],
      'Doctor & Care': ['médico', 'doutor', 'consulta', 'enfermeira'],
```

### server/languageRegistry.ts — EDIT 12
FIND:
```ts
      'Delivery & Shipping': ['التوصيل', 'توصيل', 'الشحن', 'الطلب'],
      Packaging: ['التغليف', 'العلبة', 'الصندوق'],
      'Customer Service': ['خدمة العملاء', 'الخدمة', 'الدعم', 'الضمان'],
      'Food & Taste': ['الطعام', 'الأكل', 'الطعم', 'الوجبة', 'المطعم'],
      Ambience: ['الأجواء', 'المكان', 'الموسيقى'],
      Cleanliness: ['النظافة', 'نظيف', 'متسخ'],
      Location: ['الموقع', 'المواقف'],
      'Doctor & Care': ['الطبيب', 'الدكتور', 'العلاج', 'الموعد'],
```
REPLACE WITH:
```ts
      'Delivery & Shipping': ['التوصيل', 'توصيل', 'الشحن', 'الطلب'],
      Packaging: ['التغليف', 'العلبة', 'الصندوق'],
      'Customer Service': ['خدمة العملاء', 'الخدمة', 'الدعم', 'الضمان', 'الموظفون', 'الموظفين', 'النادل', 'الاستقبال'],
      'Food & Taste': ['الطعام', 'الأكل', 'الطعم', 'الوجبة', 'المطعم'],
      Ambience: ['الأجواء', 'المكان', 'الموسيقى'],
      Cleanliness: ['النظافة', 'نظيف', 'متسخ'],
      'Room & Amenities': ['الغرفة', 'غرفة', 'السرير', 'الحمام', 'المسبح', 'التكييف'],
      Location: ['الموقع', 'المواقف'],
      'Doctor & Care': ['الطبيب', 'الدكتور', 'العلاج', 'الموعد'],
```

### server/languageRegistry.ts — EDIT 13
FIND:
```ts
      'Delivery & Shipping': ['物流', '发货', '配送', '快递', '送货'],
      Packaging: ['包装', '盒子', '外箱'],
      'Customer Service': ['客服', '售后', '服务', '保修'],
      'Food & Taste': ['味道', '食物', '口感', '分量', '餐厅'],
      Ambience: ['环境', '氛围', '装修'],
      Cleanliness: ['卫生', '干净', '清洁', '脏'],
      Location: ['位置', '交通', '停车'],
      'Doctor & Care': ['医生', '态度', '护士', '看诊'],
```
REPLACE WITH:
```ts
      'Delivery & Shipping': ['物流', '发货', '配送', '快递', '送货'],
      Packaging: ['包装', '盒子', '外箱'],
      'Customer Service': ['客服', '售后', '服务', '保修', '服务员', '员工', '前台'],
      'Food & Taste': ['味道', '食物', '口感', '分量', '餐厅'],
      Ambience: ['环境', '氛围', '装修'],
      Cleanliness: ['卫生', '干净', '清洁', '脏'],
      'Room & Amenities': ['房间', '床', '浴室', '卫生间', '空调', '泳池'],
      Location: ['位置', '交通', '停车'],
      'Doctor & Care': ['医生', '态度', '护士', '看诊'],
```

### server/languageRegistry.ts — EDIT 14
FIND:
```ts
      'Delivery & Shipping': ['配送', '発送', '到着', '梱包'],
      Packaging: ['梱包', '箱', 'パッケージ'],
      'Customer Service': ['カスタマー', 'サポート', '対応', '保証', 'サービス'],
      'Food & Taste': ['味', '料理', '量', '食事', '店'],
      Ambience: ['雰囲気', '内装', '音楽'],
      Cleanliness: ['清潔', 'きれい', '汚れ', '汚い'],
      Location: ['立地', '場所', 'アクセス', '駐車場'],
      'Doctor & Care': ['先生', '医師', '診察', '看護師'],
```
REPLACE WITH:
```ts
      'Delivery & Shipping': ['配送', '発送', '到着', '梱包'],
      Packaging: ['梱包', '箱', 'パッケージ'],
      'Customer Service': ['カスタマー', 'サポート', '対応', '保証', 'サービス', 'スタッフ', '店員', 'フロント'],
      'Food & Taste': ['味', '料理', '量', '食事', '店'],
      Ambience: ['雰囲気', '内装', '音楽'],
      Cleanliness: ['清潔', 'きれい', '汚れ', '汚い'],
      'Room & Amenities': ['部屋', 'ベッド', '浴室', 'バスルーム', 'エアコン', 'プール'],
      Location: ['立地', '場所', 'アクセス', '駐車場'],
      'Doctor & Care': ['先生', '医師', '診察', '看護師'],
```

### server/languageRegistry.ts — EDIT 15
FIND:
```ts

  const latinPacks = INTERNATIONAL_LANGUAGE_PACKS.filter((p) => p.script === 'Latin');
  const enStop = new Set(['the', 'is', 'are', 'was', 'were', 'and', 'but', 'with', 'for', 'this', 'that', 'not', 'very', 'good', 'bad', 'great', 'phone', 'battery', 'camera', 'display', 'screen', 'price']);
  const enHits = tokens.filter((t) => enStop.has(t)).length;

  let best: { pack: LanguagePackConfig; score: number } | null = null;
```
REPLACE WITH:
```ts

  const latinPacks = INTERNATIONAL_LANGUAGE_PACKS.filter((p) => p.script === 'Latin');
  const enStop = new Set(['the', 'is', 'are', 'was', 'were', 'and', 'but', 'with', 'for', 'this', 'that', 'not', 'very', 'good', 'bad', 'great', 'phone', 'battery', 'camera', 'display', 'screen', 'price',
    'it', 'its', "it's", 'i', 'my', 'of', 'to', 'in', 'on', 'nice', 'awesome', 'worst', 'best', 'product', 'quality', 'delivery', 'fast', 'slow', 'love', 'poor', 'waste', 'value', 'money', 'too', 'so', 'really', 'works', 'working']);
  const enHits = tokens.filter((t) => enStop.has(t)).length;
  // Words spelled the same in English and these languages count only a little, so short English
  // reviews such as "Excellent service." are not mistaken for French/Spanish.
  const sharedLatinWords = new Set(['a', 'o', 'e', 'as', 'son', 'excellent', 'service', 'performance', 'camera', 'super', 'normal', 'regular', 'total', 'final', 'original', 'design', 'display', 'app', 'update', 'gaming', 'video', 'sound', 'top', 'ok']);

  let best: { pack: LanguagePackConfig; score: number } | null = null;
```

### server/languageRegistry.ts — EDIT 16
FIND:
```ts
    let score = 0;
    for (const tok of tokens) {
      if (markerSet.has(tok)) score += 1;
      // Distinct diacritic bonuses (language-unique chars weighted higher than shared accents)
      if (pack.code === 'es') {
```
REPLACE WITH:
```ts
    let score = 0;
    for (const tok of tokens) {
      // Also accept simple plurals (rapides -> rapide, buenos -> bueno)
      const singular = tok.length > 4 && tok.endsWith('s') ? tok.slice(0, -1) : tok;
      if (markerSet.has(tok) || (pack.code !== 'de' && markerSet.has(singular))) {
        score += sharedLatinWords.has(tok) ? 0.3 : 1;
      }
      // Distinct diacritic bonuses (language-unique chars weighted higher than shared accents)
      if (pack.code === 'es') {
```

### server/languageRegistry.ts — EDIT 17
FIND:
```ts
  }

  // Require clear signal over English stopwords
  if (best && best.score >= 2.2 && best.score >= enHits + 0.5) {
    const isCodeMixed = enHits >= 2 && best.score >= 2.5;
    return {
```
REPLACE WITH:
```ts
  }

  // Require clear signal over English stopwords. Short reviews (2-8 words) cannot reach the
  // long-text threshold, so the bar scales with length but English words must be absent or outweighed.
  const minScore = tokens.length <= 4 ? 1.0 : tokens.length <= 8 ? 1.8 : 2.2;
  if (best && best.score >= minScore && best.score >= enHits + 0.5 && (tokens.length > 8 || enHits === 0 || best.score >= enHits * 2)) {
    const isCodeMixed = enHits >= 2 && best.score >= 2.5;
    return {
```

## Step 13: `server/nlpEngine.ts` (13 edits)

### server/nlpEngine.ts — EDIT 1
FIND:
```ts
} from './languageRegistry.ts';

export const MODEL_VERSION = 'insightlens-clause-absa-2.3.0';

// Mapping from 12-class emotion taxonomy to 7-class Ekman + Neutral
```
REPLACE WITH:
```ts
} from './languageRegistry.ts';

export const MODEL_VERSION = 'insightlens-clause-absa-2.4.0';

// Mapping from 12-class emotion taxonomy to 7-class Ekman + Neutral
```

### server/nlpEngine.ts — EDIT 2
FIND:
```ts
    domain: 'electronics',
    keywords: [
      'heating', 'overheating', 'overheat', 'gets hot', 'heats up', 'heats', 'thermal', 'warm', 'heat',
      'हीटिंग', 'गर्म', 'వేడి', 'వేడెక్కుతోంది', 'వేడెక్కు', 'சூடு', 'சூடாகுது', 'சூடாகிறது',
      'ಬಿಸಿ', 'ಬಿಸಿಯಾಗುತ್ತದೆ', 'ചൂട്', 'ചൂടാകുന്നു', 'ചൂടാവുന്നു',
```
REPLACE WITH:
```ts
    domain: 'electronics',
    keywords: [
      'heating', 'overheating', 'overheat', 'gets hot', 'heats up', 'heats', 'thermal', 'gets warm', 'runs warm', 'feels warm', 'heat',
      'हीटिंग', 'गर्म', 'వేడి', 'వేడెక్కుతోంది', 'వేడెక్కు', 'சூடு', 'சூடாகுது', 'சூடாகிறது',
      'ಬಿಸಿ', 'ಬಿಸಿಯಾಗುತ್ತದೆ', 'ചൂട്', 'ചൂടാകുന്നു', 'ചൂടാവുന്നു',
```

### server/nlpEngine.ts — EDIT 3
FIND:
```ts
    keywords: [
      'delivery', 'shipping', 'delivered', 'dispatch', 'courier', 'late delivery',
      'fast delivery', 'on time', 'tracking', 'shipment',
      'डिलीवरी', 'शिपिंग', 'డెలివరీ', 'டெலிவரி', 'ಡೆಲಿವರಿ', 'ഡെലിവറി', 'ডেলিভারি', 'ڈیلیوری',
    ],
```
REPLACE WITH:
```ts
    keywords: [
      'delivery', 'shipping', 'delivered', 'dispatch', 'courier', 'late delivery',
      'fast delivery', 'on time', 'order tracking', 'tracking number', 'tracking id', 'shipment',
      'डिलीवरी', 'शिपिंग', 'డెలివరీ', 'டெலிவரி', 'ಡೆಲಿವರಿ', 'ഡെലിവറി', 'ডেলিভারি', 'ڈیلیوری',
    ],
```

### server/nlpEngine.ts — EDIT 4
FIND:
```ts
      'service', 'customer service', 'support', 'customer support', 'warranty', 'replacement',
      'return', 'returns', 'staff', 'response', 'seller', 'representative', 'helpdesk',
      'सर्विस', 'सपोर्ट', 'कस्टमर सपोर्ट', 'कस्टमर सर्विस', 'सेवा', 'ग्राहक सेवा',
      'సేవ', 'సపోర్ట్', 'సర్వీస్', 'కస్టమర్ సర్వీస్', 'కస్టమర్ సపోర్ట్', 'వారంటీ',
```
REPLACE WITH:
```ts
      'service', 'customer service', 'support', 'customer support', 'warranty', 'replacement',
      'return', 'returns', 'staff', 'response', 'seller', 'representative', 'helpdesk',
      'waiter', 'waitress', 'manager', 'concierge', 'front desk', 'receptionist', 'valet', 'host',
      'कर्मचारी', 'कर्मचारियों', 'వెయిటర్', 'సిబ్బంది', 'ஊழியர்கள்', 'பணியாளர்', 'ಸಿಬ್ಬಂದಿ', 'ജീവനക്കാർ',
      'सर्विस', 'सपोर्ट', 'कस्टमर सपोर्ट', 'कस्टमर सर्विस', 'सेवा', 'ग्राहक सेवा',
      'సేవ', 'సపోర్ట్', 'సర్వీస్', 'కస్టమర్ సర్వీస్', 'కస్టమర్ సపోర్ట్', 'వారంటీ',
```

### server/nlpEngine.ts — EDIT 5
FIND:
```ts
      'food', 'taste', 'tasty', 'flavor', 'flavour', 'dish', 'meal', 'biryani', 'menu',
      'fresh', 'spicy', 'delicious', 'portion', 'serving', 'breakfast', 'dinner', 'lunch',
      'खाना', 'स्वाद', 'భోజనం', 'ఆహారం', 'రుచి', 'உணவு', 'சுவை', 'ಆಹಾರ', 'ರುಚಿ', 'ഭക്ഷണം', 'രുചി',
    ],
```
REPLACE WITH:
```ts
      'food', 'taste', 'tasty', 'flavor', 'flavour', 'dish', 'meal', 'biryani', 'menu',
      'fresh', 'spicy', 'delicious', 'portion', 'serving', 'breakfast', 'dinner', 'lunch',
      'soup', 'salad', 'dessert', 'buffet', 'starter', 'starters', 'curry', 'pizza', 'pasta', 'coffee', 'tea', 'drinks',
      'platter', 'souffle', 'dosa', 'idli', 'thali', 'cuisine', 'chef',
      'भोजन', 'சாப்பாடு', 'ಊಟ', 'ತಿಂಡಿ', 'ഊണ്',
      'खाना', 'स्वाद', 'భోజనం', 'ఆహారం', 'రుచి', 'உணவு', 'சுவை', 'ಆಹಾರ', 'ರುಚಿ', 'ഭക്ഷണം', 'രുചി',
    ],
```

### server/nlpEngine.ts — EDIT 6
FIND:
```ts
    domain: 'restaurants',
    keywords: [
      'ambience', 'ambiance', 'atmosphere', 'decor', 'music', 'seating', 'interior', 'crowded',
      'వాతావరణం', 'माहौल', 'சூழல்', 'ವಾತಾವರಣ', 'അന്തരീക്ഷം',
    ],
```
REPLACE WITH:
```ts
    domain: 'restaurants',
    keywords: [
      'ambience', 'ambiance', 'atmosphere', 'decor', 'music', 'seating', 'interior', 'crowded', 'vibe',
      'వాతావరణం', 'माहौल', 'சூழல்', 'ವಾತಾವರಣ', 'അന്തരീക്ഷം',
    ],
```

### server/nlpEngine.ts — EDIT 7
FIND:
```ts
    domain: 'hotels',
    keywords: [
      'clean', 'cleanliness', 'hygiene', 'dirty', 'hygienic', 'bathroom', 'room', 'rooms',
      'bed', 'linen', 'housekeeping', 'smell', 'dust', 'saaf', 'ganda',
      'सफाई', 'साफ', 'गंदा', 'శుభ్రత', 'గది', 'சுத்தம்', 'ಅಚ್ಚುಕಟ್ಟು', 'ಸ್ವಚ್ಛತೆ', 'വൃത്തി',
    ],
  },
```
REPLACE WITH:
```ts
    domain: 'hotels',
    keywords: [
      'clean', 'cleanliness', 'hygiene', 'dirty', 'hygienic', 'spotless', 'filthy',
      'linen', 'housekeeping', 'smell', 'dust', 'saaf', 'ganda',
      'सफाई', 'साफ', 'गंदा', 'साफ-सुथरे', 'శుభ్రత', 'శుభ్రంగా', 'சுத்தம்', 'சுத்தமாக', 'ಅಚ್ಚುಕಟ್ಟು', 'ಸ್ವಚ್ಛತೆ', 'ಸ್ವಚ್ಛವಾಗಿತ್ತು', 'വൃത്തി', 'വൃത്തിയുള്ളതായിരുന്നു',
    ],
  },
  {
    aspect: 'Room & Amenities',
    domain: 'hotels',
    keywords: [
      'room', 'rooms', 'bathroom', 'bed', 'beds', 'mattress', 'pillow', 'towel', 'towels', 'shower', 'balcony',
      'amenities', 'air conditioning', 'air conditioner', 'pool', 'suite', 'minibar', 'room service',
      'कमरा', 'कमरे', 'గది', 'రూమ్', 'அறை', 'ರೂಮ್', 'ಕೊಠಡಿ', 'മുറി',
    ],
  },
```

### server/nlpEngine.ts — EDIT 8
FIND:
```ts
  // General transliterated
  super: 0.82, top: 0.62, fabulous: 0.88, phenomenal: 0.92,
};
```
REPLACE WITH:
```ts
  // General transliterated
  super: 0.82, top: 0.62, fabulous: 0.88, phenomenal: 0.92,
  // v2.4.0: common product/hospitality review opinion words (VADER-informed valences)
  loves: 0.82, adore: 0.85,
  accurate: 0.7, precise: 0.72, magical: 0.85, punchy: 0.7, impeccable: 0.92, breathtaking: 0.92,
  rapid: 0.65, heavenly: 0.9, courteous: 0.8, exceptional: 0.92, delightful: 0.88, joy: 0.85,
  comfortably: 0.7, dependable: 0.78, prompt: 0.7, rich: 0.65, immersive: 0.8, pristine: 0.85,
  spectacular: 0.9, effortless: 0.78, tactile: 0.55, crystal: 0.6, elegant: 0.75, attentive: 0.75,
  cozy: 0.72, spacious: 0.72, scenic: 0.72, flavorful: 0.8, flavourful: 0.8, yummy: 0.82, spotless: 0.88,
  hygienic: 0.72, quiet: 0.55, peaceful: 0.72, secure: 0.55, smoothly: 0.68, quickly: 0.3, early: 0.45,
  enjoyable: 0.8, incredible: 0.88, remarkable: 0.82, remarkably: 0.6, pleased: 0.75, impressed: 0.8,
  'स्वादिष्ट': 0.85, 'विनम्र': 0.78, 'सुथरे': 0.7, 'साफ़': 0.62, 'జీవంత': 0.6, 'శుభ్రంగా': 0.75,
  'రుచికరమైన': 0.85, 'சுத்தமாக': 0.75, 'சுவையான': 0.85, 'ಸ್ವಚ್ಛವಾಗಿತ್ತು': 0.78, 'ಸ್ವಚ್ಛವಾಗಿದೆ': 0.78,
  'ರುಚಿಕರ': 0.85, 'ರುಚಿಯಾಗಿತ್ತು': 0.85, 'വൃത്തിയുള്ളതായിരുന്നു': 0.78, 'വൃത്തിയുള്ള': 0.75, 'രുചികരം': 0.85,
  'രുചികരമായ': 0.85,
};
```

### server/nlpEngine.ts — EDIT 9
FIND:
```ts
  // Urdu
  خراب: -0.82, بیکار: -0.88, مایوس: -0.82,
};
```
REPLACE WITH:
```ts
  // Urdu
  خراب: -0.82, بیکار: -0.88, مایوس: -0.82,
  // v2.4.0: common product/hospitality review opinion words (VADER-informed valences)
  inaccurate: -0.75, leaking: -0.78, leaks: -0.75, ignored: -0.7, broke: -0.8, disgusting: -0.92,
  wrong: -0.7, sticky: -0.65, crushed: -0.8, shattered: -0.85, degrade: -0.65, degrades: -0.65, loose: -0.55,
  died: -0.82, refused: -0.7, inattentive: -0.72, unsatisfactory: -0.78, torn: -0.72, missing: -0.65,
  rash: -0.6, cramped: -0.6, lack: -0.5, lacks: -0.55, lacking: -0.55, buzzing: -0.6, crackling: -0.62,
  restarting: -0.7, restarts: -0.7, unresponsive: -0.78, glitchy: -0.75, scratched: -0.7, dented: -0.7,
  unprofessional: -0.8, filthy: -0.9, smelly: -0.78, stinks: -0.8, soggy: -0.7, overcooked: -0.7,
  undercooked: -0.75, burnt: -0.7, salty: -0.45, greasy: -0.6, pricey: -0.45, lost: -0.65, mediocre: -0.45,
  meh: -0.3, washed: -0.3, 'असभ्य': -0.82, 'बदतमीज': -0.85, 'गंदे': -0.8, 'ठंडा': -0.4, 'మురికి': -0.8,
  'அழுக்கு': -0.8, 'ಕೊಳಕು': -0.8, 'വൃത്തികെട്ട': -0.82,
};
```

### server/nlpEngine.ts — EDIT 10
FIND:
```ts
  { phrase: 'no solution', score: -0.78, polarity: 'negative' },
  { phrase: 'battery life is short', score: -0.8, polarity: 'negative' },
  { phrase: 'battery life is too short', score: -0.84, polarity: 'negative' },
  { phrase: 'short battery life', score: -0.8, polarity: 'negative' },
```
REPLACE WITH:
```ts
  { phrase: 'no solution', score: -0.78, polarity: 'negative' },
  { phrase: 'battery life is short', score: -0.8, polarity: 'negative' },
  { phrase: 'connection drops', score: -0.75, polarity: 'negative' },
  { phrase: 'keeps dropping', score: -0.78, polarity: 'negative' },
  { phrase: 'keeps restarting', score: -0.82, polarity: 'negative' },
  { phrase: 'could be improved', score: -0.35, polarity: 'negative' },
  { phrase: 'needs improvement', score: -0.45, polarity: 'negative' },
  { phrase: 'never showed up', score: -0.8, polarity: 'negative' },
  { phrase: 'did not respond', score: -0.72, polarity: 'negative' },
  { phrase: 'no response', score: -0.72, polarity: 'negative' },
  { phrase: 'took forever', score: -0.75, polarity: 'negative' },
  { phrase: 'ahead of schedule', score: 0.72, polarity: 'positive' },
  { phrase: 'before schedule', score: 0.7, polarity: 'positive' },
  { phrase: 'top notch', score: 0.9, polarity: 'positive' },
  { phrase: 'melted in', score: 0.6, polarity: 'positive' },
  { phrase: 'battery life is too short', score: -0.84, polarity: 'negative' },
  { phrase: 'short battery life', score: -0.8, polarity: 'negative' },
```

### server/nlpEngine.ts — EDIT 11
FIND:
```ts
function lookupLexiconToken(tok: string): { score: number | null; isNeutral: boolean } {
  const candidates = [tok, stripIndicSuffix(tok)];
  for (const cand of candidates) {
    if (Object.prototype.hasOwnProperty.call(POSITIVE_WORDS, cand)) {
```
REPLACE WITH:
```ts
function lookupLexiconToken(tok: string): { score: number | null; isNeutral: boolean } {
  const candidates = [tok, stripIndicSuffix(tok)];
  // Spanish/Portuguese gender & plural variants (sucia -> sucio, buenas -> bueno) for Latin-script tokens
  if (tok.length > 3 && /^[a-záéíóúñãõâêôç]+$/.test(tok)) {
    if (tok.endsWith('as')) candidates.push(tok.slice(0, -2) + 'o', tok.slice(0, -1));
    else if (tok.endsWith('os')) candidates.push(tok.slice(0, -1));
    else if (tok.endsWith('a')) candidates.push(tok.slice(0, -1) + 'o');
  }
  for (const cand of candidates) {
    if (Object.prototype.hasOwnProperty.call(POSITIVE_WORDS, cand)) {
```

### server/nlpEngine.ts — EDIT 12
FIND:
```ts
// 10. Emotion Inference (Text-derived, NO rating fallback)
// ---------------------------------------------------------------------------
export function inferEmotion(
  text: string,
```
REPLACE WITH:
```ts
// 10. Emotion Inference (Text-derived, NO rating fallback)
// ---------------------------------------------------------------------------
export function applySentimentPriorEmotion(
  base: EmotionPrediction,
  sentiment: 'positive' | 'negative',
  emotionLabelSet: EmotionTaxonomyMode = '12-class'
): EmotionPrediction {
  const primary: EmotionLabel = sentiment === 'positive' ? 'Satisfaction' : 'Disappointment';
  const scores = { ...base.scores, Unknown: 0, [primary]: 1 } as Record<EmotionLabel, number>;
  const ekman = mapEmotionToEkman(primary, scores, '');
  return {
    ...base,
    primaryEmotion: primary,
    secondaryEmotions: [],
    scores,
    confidence: 0.4,
    uncertain: true,
    evidenceTerms: [],
    method: 'sentiment_prior',
    emotionLabelSet,
    ekmanEmotion: ekman.ekmanEmotion,
    ekmanScores: ekman.ekmanScores,
  };
}

export function inferEmotion(
  text: string,
```

### server/nlpEngine.ts — EDIT 13
FIND:
```ts
  }

  const emotion = inferEmotion(cleaned, options?.emotionLabelSet ?? '12-class');
  const totalOpinions = aspects.reduce((s, a) => s + a.opinions.length, 0);
  const clauseScored = clauses.map((c) => scoreClause(c));
```
REPLACE WITH:
```ts
  }

  let emotion = inferEmotion(cleaned, options?.emotionLabelSet ?? '12-class');
  // v2.4.0: when no emotion cue word is present but text sentiment is clearly one-sided, fall back to
  // the typical review emotion (positive -> Satisfaction, negative -> Disappointment). Marked as a
  // low-confidence, uncertain "sentiment_prior" so analytics can separate it from cue-based emotions.
  if (emotion.primaryEmotion === 'Unknown' && (overallSentiment === 'positive' || overallSentiment === 'negative') && overallConfidence >= 0.5) {
    emotion = applySentimentPriorEmotion(emotion, overallSentiment, options?.emotionLabelSet ?? '12-class');
  }
  const totalOpinions = aspects.reduce((s, a) => s + a.opinions.length, 0);
  const clauseScored = clauses.map((c) => scoreClause(c));
```

## Step 14: `server/nlpPipeline.ts` (9 edits)

### server/nlpPipeline.ts — EDIT 1
FIND:
```ts
// ---------------------------------------------------------------------------
const SARCASM_PRAISE_RE = /\b(amazing|awesome|great|fantastic|wonderful|superb|best|love how|loved how|brilliant|perfect)\b/i;
const NUM_WORD = '(?:\\d+|one|two|three|four|five|six|ten|half|couple|few|a)';
const SARCASM_FAILURE_RE = new RegExp(
```
REPLACE WITH:
```ts
// ---------------------------------------------------------------------------
const SARCASM_PRAISE_RE = /\b(amazing|awesome|great|fantastic|wonderful|superb|best|love how|loved how|brilliant|perfect)\b/i;
// Strong ironic markers: count as sarcasm when the review also reports a failure or a negative event
const SARCASM_STRONG_RE = /\b(oh\s+great|just\s+(?:perfect|great|wonderful|brilliant|what\s+i\s+needed)|yeah\s+right|thanks\s+for\s+nothing|what\s+a\s+joke|great,?\s+another|so[-\s]called|love\s+how\s+it|wow,?\s+(?:just\s+)?great)\b/i;
const SARCASM_NEG_EVENT_RE = /\b(again|another|broke|broken|dead|died|dies|crash(?:es|ed)?|stopped|never|late|lost|missing|refused|hours?|minutes?|days?|weeks?|took|forever)\b/i;
const NUM_WORD = '(?:\\d+|one|two|three|four|five|six|ten|half|couple|few|a)';
const SARCASM_FAILURE_RE = new RegExp(
```

### server/nlpPipeline.ts — EDIT 2
FIND:
```ts

function detectNuances(rawText: string, expandedText: string, hadContractionNegation: boolean): NlpNuanceFlags {
  const sarcasm = SARCASM_PRAISE_RE.test(rawText) && SARCASM_FAILURE_RE.test(rawText);
  const negation =
    hadContractionNegation ||
```
REPLACE WITH:
```ts

function detectNuances(rawText: string, expandedText: string, hadContractionNegation: boolean): NlpNuanceFlags {
  const sarcasm =
    (SARCASM_PRAISE_RE.test(rawText) && SARCASM_FAILURE_RE.test(rawText)) ||
    (SARCASM_STRONG_RE.test(rawText) && (SARCASM_FAILURE_RE.test(rawText) || SARCASM_NEG_EVENT_RE.test(rawText)));
  const negation =
    hadContractionNegation ||
```

### server/nlpPipeline.ts — EDIT 3
FIND:
```ts
    // 1. Sarcasm override (e.g., "Amazing battery! Dies in just two hours.")
    if (nuances.sarcasm) {
      const hasBattery = /\bbattery|charge|backup\b/i.test(lower);
      const targetAspect = hasBattery ? 'Battery' : aspects[0]?.aspect || 'Quality';
      const existing = aspects.find((a) => a.aspect === targetAspect);
```
REPLACE WITH:
```ts
    // 1. Sarcasm override (e.g., "Amazing battery! Dies in just two hours.")
    if (nuances.sarcasm) {
      const hasBattery = /\b(?:battery|charge|charging|backup|dies|died|dead|lasts?|lasted)\b/i.test(lower);
      const targetAspect = hasBattery ? 'Battery' : aspects[0]?.aspect || 'Quality';
      const existing = aspects.find((a) => a.aspect === targetAspect);
```

### server/nlpPipeline.ts — EDIT 4
FIND:
```ts
        overallSentiment = 'mixed';
        nuances.mixedSentiment = true;
      } else if (overallScore >= 0.18) {
        overallSentiment = 'positive';
```
REPLACE WITH:
```ts
        overallSentiment = 'mixed';
        nuances.mixedSentiment = true;
      } else if (negCount > 0 && posCount === 0) {
        overallSentiment = 'negative';
      } else if (posCount > 0 && negCount === 0) {
        overallSentiment = 'positive';
      } else if (overallScore >= 0.18) {
        overallSentiment = 'positive';
```

### server/nlpPipeline.ts — EDIT 5
FIND:
```ts
// Provider 2: TransformerProvider (external Python FastAPI multilingual XLM-R)
// ---------------------------------------------------------------------------
export class TransformerProvider implements NlpProvider {
  readonly name = 'TransformerProvider (FastAPI)';
```
REPLACE WITH:
```ts
// Provider 2: TransformerProvider (external Python FastAPI multilingual XLM-R)
// ---------------------------------------------------------------------------
/** Skip probing a localhost FastAPI URL on Render (nothing runs there); probe any real remote URL. */
export function shouldProbeFastApi(url?: string | null): boolean {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  const isLocal = /\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::|\/|$)/i.test(url);
  return !(isLocal && process.env.RENDER === 'true');
}

/**
 * Hybrid fusion: the rule engine finds aspects and clauses; the transformer scores each clause.
 * - Rule found opinion words: final score = average of rule score and transformer score.
 * - Rule found no opinion words: transformer decides if it is confident (>= minConf).
 * - Sarcasm overrides from the rule engine are kept as they are.
 */
export function fuseRuleAndTransformer(
  rule: TextAnalysisResult,
  scored: Array<{ aspect: string; sentiment: AspectSentimentLabel; score: number; confidence: number }>,
  opts?: { minConf?: number; ruleWeight?: number; modelName?: string | null }
): TextAnalysisResult {
  const minConf = opts?.minConf ?? 0.6;
  const w = opts?.ruleWeight ?? 0.5;
  const label = (x: number): AspectSentimentLabel => (x >= 0.18 ? 'positive' : x <= -0.18 ? 'negative' : 'neutral');
  const aspects = rule.aspects.map((a, i) => {
    const t = scored[i];
    if (!t || a.method === 'rule_sarcasm_detector') return a;
    const ruleHasOpinion = Array.isArray(a.opinions) && a.opinions.length > 0;
    if (!ruleHasOpinion) {
      if (t.confidence < minConf) return a;
      return { ...a, sentiment: t.sentiment, score: Number(t.score.toFixed(3)), confidence: Number(t.confidence.toFixed(3)), method: 'transformer_clause' };
    }
    const fused = w * a.score + (1 - w) * t.score;
    return {
      ...a,
      sentiment: label(fused),
      score: Number(fused.toFixed(3)),
      confidence: Number(Math.min(0.97, (a.confidence + t.confidence) / 2 + (label(a.score) === t.sentiment ? 0.05 : 0)).toFixed(3)),
      method: 'hybrid_rule_transformer',
    };
  });
  let overallSentiment = rule.overallSentiment;
  let overallScore = rule.overallScore;
  let overallConfidence = rule.overallConfidence;
  if (aspects.length > 0) {
    const pos = aspects.filter((a) => a.sentiment === 'positive').length;
    const neg = aspects.filter((a) => a.sentiment === 'negative').length;
    overallScore = Number(Math.max(-1, Math.min(1, aspects.reduce((s2, a) => s2 + a.score, 0) / aspects.length)).toFixed(3));
    overallConfidence = Number(Math.min(0.95, aspects.reduce((s2, a) => s2 + a.confidence, 0) / aspects.length).toFixed(3));
    overallSentiment = pos > 0 && neg > 0 ? 'mixed' : neg > 0 ? 'negative' : pos > 0 ? 'positive' : label(overallScore);
  } else if (scored[0] && scored[0].confidence >= minConf) {
    overallSentiment = scored[0].sentiment;
    overallScore = Number(scored[0].score.toFixed(3));
    overallConfidence = Number(scored[0].confidence.toFixed(3));
  }
  return {
    ...rule,
    aspects,
    overallSentiment,
    overallScore,
    overallConfidence,
    noOpinionFound: aspects.length > 0 ? aspects.every((a) => a.sentiment === 'neutral' && (!a.opinions || a.opinions.length === 0)) && rule.noOpinionFound : rule.noOpinionFound && !(scored[0] && scored[0].confidence >= minConf),
    engine: 'fastapi_transformer',
    modelVersion: `${rule.modelVersion}+${opts?.modelName || 'transformer'}`,
  };
}

export class TransformerProvider implements NlpProvider {
  readonly name = 'TransformerProvider (FastAPI)';
```

### server/nlpPipeline.ts — EDIT 6
FIND:
```ts
  }

  async isAvailable(): Promise<boolean> {
    if (!this.url || !/^https?:\/\//i.test(this.url)) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    try {
      const resp = await fetch(`${this.url}/health`, { signal: controller.signal });
      if (!resp.ok) return false;
      const text = await resp.text();
      try {
        const data = JSON.parse(text) as { service?: string; status?: string; model?: string; model_loaded?: boolean };
        return data?.service === 'InsightLens FastAPI NLP' || (data?.status === 'ok' && Boolean(data?.model || data?.service));
      } catch {
        return false;
      }
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
```
REPLACE WITH:
```ts
  }

  // Health results are cached so a slow or sleeping remote service (e.g. a Hugging Face Space)
  // does not add a network round-trip to every single analysis.
  private healthCache: { url: string; ok: boolean; modelLoaded: boolean; checkedAt: number } | null = null;

  async isAvailable(): Promise<boolean> {
    if (!shouldProbeFastApi(this.url)) return false;
    const ttlMs = Number(process.env.NLP_HEALTH_CACHE_MS || 60_000);
    if (this.healthCache && this.healthCache.url === this.url && Date.now() - this.healthCache.checkedAt < ttlMs) {
      return this.healthCache.ok;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Number(process.env.NLP_HEALTH_TIMEOUT_MS || 2500));
    let ok = false;
    let modelLoaded = false;
    try {
      const resp = await fetch(`${this.url}/health`, { signal: controller.signal });
      if (resp.ok) {
        const data = (await resp.json()) as { service?: string; status?: string; model?: string; model_loaded?: boolean };
        ok = data?.service === 'InsightLens FastAPI NLP' || (data?.status === 'ok' && Boolean(data?.model || data?.service));
        modelLoaded = Boolean(data?.model_loaded);
      }
    } catch {
      ok = false;
    } finally {
      clearTimeout(timer);
    }
    this.healthCache = { url: this.url, ok, modelLoaded, checkedAt: Date.now() };
    return ok;
  }

  /** Transformer-only sentiment for each (aspect, clause) pair. Throws if the service or model is unavailable. */
  async clauseSentiment(
    items: Array<{ aspect: string; text: string }>
  ): Promise<{ model: string | null; results: Array<{ aspect: string; sentiment: AspectSentimentLabel; score: number; confidence: number }> }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Number(process.env.NLP_REQUEST_TIMEOUT_MS || 4000));
    try {
      const resp = await fetch(`${this.url}/api/nlp/clause-sentiment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: items.slice(0, 40).map((i) => ({ aspect: i.aspect.slice(0, 80), text: i.text.slice(0, 2000) })) }),
        signal: controller.signal,
      });
      if (!resp.ok) throw new Error(`Transformer clause scoring returned HTTP ${resp.status}`);
      const data = (await resp.json()) as { model?: string; results?: Array<{ aspect: string; sentiment: AspectSentimentLabel; score: number; confidence: number }> };
      if (!Array.isArray(data.results) || data.results.length !== Math.min(items.length, 40)) {
        throw new Error('Invalid transformer clause scoring payload');
      }
      return { model: data.model ?? null, results: data.results };
    } finally {
      clearTimeout(timer);
```

### server/nlpPipeline.ts — EDIT 7
FIND:
```ts

    // AUTO (Hybrid Router):
    // 1. Primary: TransformerProvider if reachable, else RuleBasedProvider
    let primaryResult: TextAnalysisResult;
    let primaryProviderName: string;
```
REPLACE WITH:
```ts

    // AUTO (Hybrid Router):
    // 1. RuleBasedProvider always extracts aspects/clauses; if the transformer service is reachable,
    //    it re-scores each clause and the two scores are fused (see fuseRuleAndTransformer).
    let primaryResult: TextAnalysisResult;
    let primaryProviderName: string;
```

### server/nlpPipeline.ts — EDIT 8
FIND:
```ts
    const transformerAvailable = await this.transformer.isAvailable();
    if (transformerAvailable) {
      try {
        primaryResult = await this.transformer.analyze(text, options);
        primaryProviderName = this.transformer.name;
      } catch {
        trace.push({
          provider: this.transformer.name,
```
REPLACE WITH:
```ts
    const transformerAvailable = await this.transformer.isAvailable();
    if (transformerAvailable) {
      const ruleRes = await this.ruleBased.analyze(text, options);
      try {
        const t0 = performance.now();
        const items = ruleRes.aspects.length > 0
          ? ruleRes.aspects.map((a) => ({ aspect: a.aspect, text: a.clauseText || text }))
          : [{ aspect: 'Overall', text }];
        const scored = await this.transformer.clauseSentiment(items);
        primaryResult = fuseRuleAndTransformer(ruleRes, scored.results, { modelName: scored.model });
        primaryResult = { ...primaryResult, processingMs: Number((ruleRes.processingMs + (performance.now() - t0)).toFixed(2)) };
        primaryProviderName = `${this.ruleBased.name} + ${this.transformer.name}`;
      } catch (err) {
        trace.push({
          provider: this.transformer.name,
```

### server/nlpPipeline.ts — EDIT 9
FIND:
```ts
          confidence: null,
          latencyMs: 0,
          reason: 'FastAPI call failed; using RuleBasedProvider.',
        });
        primaryResult = await this.ruleBased.analyze(text, options);
        primaryProviderName = this.ruleBased.name;
      }
```
REPLACE WITH:
```ts
          confidence: null,
          latencyMs: 0,
          reason: `Transformer clause scoring failed (${err instanceof Error ? err.message : 'error'}); using RuleBasedProvider.`,
        });
        primaryResult = ruleRes;
        primaryProviderName = this.ruleBased.name;
      }
```

## Step 15: `src/pages/SettingsPage.tsx` (2 edits)

### src/pages/SettingsPage.tsx — EDIT 1
FIND:
```tsx
            <label className="space-y-1 sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Optional Local Python FastAPI NLP URL
              </span>
              <input
```
REPLACE WITH:
```tsx
            <label className="space-y-1 sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Transformer NLP Service URL (FastAPI or Hugging Face Space)
              </span>
              <input
```

### src/pages/SettingsPage.tsx — EDIT 2
FIND:
```tsx
              <div className="text-slate-500">FastAPI Service</div>
              <div className={`font-semibold mt-0.5 ${settings.fastApiConnected ? 'text-emerald-500' : 'text-slate-500'}`}>
                {settings.fastApiConnected ? 'Connected' : 'Fallback Active (Built-in ABSA)'}
              </div>
            </div>
```
REPLACE WITH:
```tsx
              <div className="text-slate-500">FastAPI Service</div>
              <div className={`font-semibold mt-0.5 ${settings.fastApiConnected ? 'text-emerald-500' : 'text-slate-500'}`}>
                {settings.fastApiConnected ? 'Connected' : 'Not connected (rule engine only)'}
              </div>
            </div>
```

## Step 16: NEW FILE `tests/task6_final.test.ts`

```ts
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { analyzeReviewText } from '../server/nlpEngine.ts';
import { HybridNlpPipeline, fuseRuleAndTransformer, shouldProbeFastApi } from '../server/nlpPipeline.ts';

const aspectsOf = (r: { aspects: Array<{ aspect: string; sentiment: string }> }) =>
  Object.fromEntries(r.aspects.map((a) => [a.aspect, a.sentiment]));

async function main() {
  // ---- 1. Short-review language detection (both directions) ----
  const foreign: Array<[string, string]> = [
    ['Les performances sont rapides et fluides.', 'fr'], ['Ótimo custo-benefício.', 'pt'], ['Muy bueno.', 'es'],
    ['Sehr gut!', 'de'], ['Bon produit.', 'fr'], ['Pantalla perfecta.', 'es'], ['Produto excelente, recomendo.', 'pt'],
  ];
  for (const [t, l] of foreign) assert.equal(analyzeReviewText(t).language.code, l, `language for "${t}"`);
  for (const t of ['Excellent service.', 'Great performance.', 'Normal product.', 'A good phone.', 'Super fast delivery.', 'Nice design.', 'Original product.', 'Sound is ok.']) {
    assert.equal(analyzeReviewText(t).language.code, 'en', `English short review misdetected: "${t}"`);
  }

  // ---- 2. Cross-language keyword clashes must not create aspects ----
  assert.equal(aspectsOf(analyzeReviewText('Not bad at all, the sound quality is decent.'))['Room & Amenities'], undefined);
  assert.equal(aspectsOf(analyzeReviewText('Superb summer sale discounts and delivery arrived two days early.')).Cleanliness, undefined);
  assert.equal(aspectsOf(analyzeReviewText('Ambiance is warm and cozy.')).Heating, undefined);
  assert.equal(aspectsOf(analyzeReviewText('Sleep tracking insights are accurate.'))['Delivery & Shipping'], undefined);
  assert.equal(analyzeReviewText('My son loves this tablet.').aspects.length, 0);

  // ---- 3. Hospitality aspects (English, Indic, international) ----
  const h1 = aspectsOf(analyzeReviewText('The room was spotless and the staff were very helpful.'));
  assert.equal(h1['Room & Amenities'], 'positive'); assert.equal(h1['Customer Service'], 'positive');
  const h2 = aspectsOf(analyzeReviewText('Food was cold and the waiter was rude.'));
  assert.equal(h2['Food & Taste'], 'negative'); assert.equal(h2['Customer Service'], 'negative');
  assert.equal(aspectsOf(analyzeReviewText('कमरा बहुत साफ था और खाना स्वादिष्ट था'))['Food & Taste'], 'positive');
  assert.equal(aspectsOf(analyzeReviewText('அறை மிகவும் சுத்தமாக இருந்தது'))['Room & Amenities'], 'positive');
  assert.equal(aspectsOf(analyzeReviewText('La habitación estaba sucia.'))['Room & Amenities'], 'negative');

  // ---- 4. English opinion coverage ----
  assert.equal(analyzeReviewText('Room hygiene was impeccable.').overallSentiment, 'positive');
  assert.equal(analyzeReviewText('Package arrived completely crushed and items were shattered.').overallSentiment, 'negative');

  // ---- 5. Sarcasm (pipeline, rule mode) ----
  const pipe = new HybridNlpPipeline();
  const sarc = async (t: string) => pipe.analyze(t, { engineMode: 'rule_based' } as never);
  const s1 = await sarc('Great, another phone that dies in two hours. Just perfect.');
  assert.equal(s1.overallSentiment, 'negative'); assert.equal(aspectsOf(s1).Battery, 'negative'); assert.equal(s1.nuances?.sarcasm, true);
  assert.equal((await sarc('Oh great, the update broke the camera again.')).overallSentiment, 'negative');
  assert.equal((await sarc('Yeah right, "fast delivery". It took three weeks.')).overallSentiment, 'negative');
  const notSarc = await sarc('Just what I needed, a great laptop for college.');
  assert.equal(notSarc.nuances?.sarcasm, false); assert.equal(notSarc.overallSentiment, 'positive');

  // ---- 6. Emotion: sentiment prior when no emotion word is present ----
  const e1 = analyzeReviewText('Package arrived completely crushed and items were shattered.');
  assert.notEqual(e1.emotion.primaryEmotion, 'Unknown');
  const e2 = analyzeReviewText('The camera sensor captures vivid colors.');
  if (e2.emotion.method === 'sentiment_prior') { assert.equal(e2.emotion.primaryEmotion, 'Satisfaction'); assert.equal(e2.emotion.uncertain, true); }

  // ---- 7. Transformer fusion (pure function) ----
  const rule = analyzeReviewText('The battery is okay and the camera is great.');
  const fused = fuseRuleAndTransformer(rule as never, rule.aspects.map((a) => ({ aspect: a.aspect, sentiment: a.aspect === 'Battery' ? 'negative' : 'positive', score: a.aspect === 'Battery' ? -0.9 : 0.9, confidence: 0.9 })) as never, { modelName: 'stub' });
  assert.equal(aspectsOf(fused).Camera, 'positive');
  assert.equal(fused.engine, 'fastapi_transformer');

  // ---- 8. Transformer service integration with a stub server (up, then down) ----
  assert.equal(shouldProbeFastApi('http://localhost:8000'), process.env.RENDER === 'true' ? false : true);
  assert.equal(shouldProbeFastApi('https://user-insightlens.hf.space'), true);
  let calls = 0;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/health') return res.end(JSON.stringify({ status: 'ok', service: 'InsightLens FastAPI NLP', model: 'stub', model_loaded: true }));
      if (req.url === '/api/nlp/clause-sentiment') {
        calls++;
        const items = JSON.parse(body).items as Array<{ aspect: string; text: string }>;
        return res.end(JSON.stringify({ model: 'stub-xlmr', results: items.map((i) => {
          const neg = /terrible|slow|bad|worst/i.test(i.text);
          return { aspect: i.aspect, sentiment: neg ? 'negative' : 'positive', score: neg ? -0.9 : 0.85, confidence: 0.92 };
        }) }));
      }
      res.statusCode = 404; res.end('{}');
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const hp = new HybridNlpPipeline();
  const up = await hp.analyze('The camera is great but the battery is terrible.', { fastApiUrl: url, confidenceThreshold: 0.45 } as never);
  assert.ok(calls >= 1, 'transformer clause endpoint should be called');
  assert.equal(up.engine, 'fastapi_transformer');
  assert.equal(aspectsOf(up).Battery, 'negative'); assert.equal(aspectsOf(up).Camera, 'positive');
  await new Promise<void>((r) => server.close(() => r()));
  // Service now down: health is cached for 60 s, so the clause call fails and the rule result is used
  const down = await hp.analyze('The camera is great but the battery is terrible.', { fastApiUrl: url, confidenceThreshold: 0.45 } as never);
  assert.equal(aspectsOf(down).Battery, 'negative');
  assert.notEqual(down.engine, 'fastapi_transformer');

  console.log('ALL TASK 6 FINAL TESTS PASSED (language ID, keyword clashes, hospitality, opinions, sarcasm, emotion prior, transformer fusion)');
}

main().catch((e) => { console.error(e); process.exit(1); });
```

## Step 17: Verify
Run `npx tsc --noEmit`, `npm test` and `npm run build`. All must succeed; `npm test` must end with
`ALL TASK 6 FINAL TESTS PASSED`. Then report: (1) files created/changed/deleted, (2) the `npm test` output,
(3) any edit that could not be applied exactly. Then commit with the message
"feat(nlp): engine 2.4.0 final update" and push to GitHub.
