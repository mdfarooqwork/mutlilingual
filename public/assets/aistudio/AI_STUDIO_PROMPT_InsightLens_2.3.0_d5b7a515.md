# Task: InsightLens engine 2.3.0 update

You are editing the InsightLens repository (Express + Vite + React + TypeScript). Make **exactly** the changes below, in order.
These changes were already written and tested outside AI Studio (all 6 test suites pass and `npm run build` succeeds).
Copy code **verbatim**. Do not rename, reformat, or "improve" anything else, and do not remove existing features.
If a "FIND" snippet is not found exactly, stop and tell me which step failed instead of guessing.

When finished, list every file you created or changed.

---

## Step 1: Create `server/runtimeConfig.ts` (new file)

```ts
// Runtime configuration shared across the API gateway.
// GEMINI_MODEL lets you switch the Gemini model without code changes (set it in Render env vars).
export const GEMINI_MODEL: string = (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim();

// Build metadata. Render sets RENDER_GIT_COMMIT automatically on every deploy.
export const BUILD_INFO = {
  gitCommit: (process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'local').slice(0, 12),
  startedAt: new Date().toISOString(),
};

// Simple in-memory fixed-window rate limiter (per IP). Good enough for a single Render instance.
export function createRateLimiter(opts: { windowMs: number; max: number; message?: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: any, res: any, next: () => void) => {
    const fwd = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = fwd || req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = hits.get(ip);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + opts.windowMs };
      hits.set(ip, entry);
    }
    entry.count++;
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now >= v.resetAt) hits.delete(k);
    }
    if (entry.count > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({ error: opts.message || 'Too many requests. Please wait a minute and try again.' });
      return;
    }
    next();
  };
}
```


## Step 2: Make the Gemini model configurable

In **each** of `server/askEngine.ts`, `server/intelligence.ts` and `server/nlpPipeline.ts`, add this import directly above the first existing `import` line:
```ts
import { GEMINI_MODEL } from './runtimeConfig.ts';
```
Then make these replacements (every occurrence, in those three files):

| FIND | REPLACE WITH |
|---|---|
| `model: 'gemini-4-hydrogen',` | `model: GEMINI_MODEL,` |
| `engine: 'gemini-4-hydrogen (function calling)',` | ``engine: `${GEMINI_MODEL} (function calling)`,`` |
| `readonly name = 'GeminiProvider (gemini-4-hydrogen)';` | ``readonly name = `GeminiProvider (${GEMINI_MODEL})`;`` |
| ``modelVersion: `gemini-4-hydrogen+${PIPELINE_VERSION}`,`` | ``modelVersion: `${GEMINI_MODEL}+${PIPELINE_VERSION}`,`` |
| `let briefingEngine: 'gemini-4-hydrogen' \| 'deterministic' = 'deterministic';` | `let briefingEngine: 'gemini' \| 'deterministic' = 'deterministic';` |
| `briefingEngine = 'gemini-4-hydrogen';` | `briefingEngine = 'gemini';` |

In `src/pages/LiveAnalyzerPage.tsx` replace
`<option value="gemini">GeminiProvider (gemini-4-hydrogen)</option>` with
`<option value="gemini">GeminiProvider (Gemini LLM)</option>`.

After this step, the string `gemini-4-hydrogen` must appear **only** in `server/runtimeConfig.ts`.

## Step 3: Engine fixes in `server/nlpEngine.ts`

3a. Change the version line to:
```ts
export const MODEL_VERSION = 'insightlens-clause-absa-2.3.0';
```

3b. Overall sentiment must agree with aspect labels. FIND:
```ts
  let overallSentiment: SentimentLabel = 'neutral';
  if (posClauses > 0 && negClauses > 0) {
    overallSentiment = 'mixed';
  } else if (overallScore >= 0.18) {
```
REPLACE WITH:
```ts
  let overallSentiment: SentimentLabel = 'neutral';
  if (posClauses > 0 && negClauses > 0) {
    overallSentiment = 'mixed';
  } else if (negClauses > 0 && posClauses === 0) {
    // Only negative (and possibly neutral) aspects/clauses: overall must not read as neutral/positive
    overallSentiment = 'negative';
  } else if (posClauses > 0 && negClauses === 0) {
    overallSentiment = 'positive';
  } else if (overallScore >= 0.18) {
```

3c. Hinglish "par" (= but) clause split. Inside the `CLAUSE_SPLIT_RE` template, FIND this line:
```ts
    `|\\s+\\band\\s+(?=(?:the|my|its|battery|camera|display|screen|sound|charging|heating|delivery|price|service|quality|food|room|build|software|performance)\\b))`,
```
and insert this new line **directly above it** (keep the existing line unchanged):
```ts
    `|(?<=\\b(?:hai|hain|he|tha|thi|the|h)),?\\s+(?:par|pr)\\b\\s*` +
```

3d. Lexicon additions inside `NEGATIVE_WORDS` (add to the existing lines shown):
- After `kharab: -0.82, bekar: -0.88,` add ` bekaar: -0.88, faltu: -0.8,`
- After `महंगा: -0.62, देरी: -0.68,` add ` देर: -0.66,`
- After `ఎక్కువ: -0.45,` add ` ఆలస్యంగా: -0.72, ఆలస్యం: -0.7, అయిపోతుంది: -0.55,`
- After `சூடாகிறது: -0.8, அதிகம்: -0.42,` add ` தாமதமாக: -0.72, தாமதம்: -0.7,`
- After `ಸಮಸ್ಯೆ: -0.7, ದುಬಾರಿ: -0.62,` add ` ಚೆನ್ನಾಗಿಲ್ಲ: -0.8, ತಡವಾಗಿ: -0.7,`
- After `ചൂടാകുന്നു: -0.82,` add ` വൈകി: -0.7, നല്ലതല്ല: -0.8,`

3e. `PHRASE_SENTIMENTS` additions:
- Directly after `{ phrase: 'no solution', score: -0.78, polarity: 'negative' },` add:
```ts
  { phrase: 'battery life is short', score: -0.8, polarity: 'negative' },
  { phrase: 'battery life is too short', score: -0.84, polarity: 'negative' },
  { phrase: 'short battery life', score: -0.8, polarity: 'negative' },
  { phrase: 'battery is short', score: -0.75, polarity: 'negative' },
  { phrase: 'does not last', score: -0.8, polarity: 'negative' },
  { phrase: "doesn't last", score: -0.8, polarity: 'negative' },
```
- Directly after `{ phrase: 'जल्दी खत्म', score: -0.84, polarity: 'negative' },` add:
```ts
  { phrase: 'बहुत देर से', score: -0.8, polarity: 'negative' },
  { phrase: 'देर से', score: -0.72, polarity: 'negative' },
```
- Directly after `{ phrase: 'త్వరగా డ్రైన్', score: -0.85, polarity: 'negative' },` add:
```ts
  { phrase: 'త్వరగా అయిపోతుంది', score: -0.86, polarity: 'negative' },
```
- Directly after `{ phrase: 'நன்றாக உள்ளது', score: 0.8, polarity: 'positive' },` add:
```ts
  { phrase: 'நன்றாக இல்லை', score: -0.8, polarity: 'negative' },
```

## Step 4: German phrases in `server/languageRegistry.ts`
In the German (`code: 'de'`) `phrases` list, directly after
`{ phrase: 'nicht gut', score: -0.74, polarity: 'negative' },` add:
```ts
      { phrase: 'hält nicht lange', score: -0.82, polarity: 'negative' },
      { phrase: 'nicht lange', score: -0.7, polarity: 'negative' },
```

## Step 5: Create `server/seedBuilder.ts` (new file)

```ts
import fs from 'node:fs';
import path from 'node:path';
import { hashReviewText } from './db.ts';
import { analyzeReviewText, MODEL_VERSION } from './nlpEngine.ts';
import { parseCsv } from './store.ts';
import type { DatasetRecord, ReviewRecord } from './types.ts';

export const SEED_CSV_PATH = path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'sample_reviews_29cd5cf6.csv');

export type SeedReview = ReviewRecord & { textHash: string; mismatchExplanation: string | null };

// Analyse the demo CSV with the CURRENT engine. Used by scripts/generate_seed.ts and,
// at server start-up, whenever seed/demo_seed.json is missing or was produced by an older engine.
export function buildSeedFromCsv(csvPath: string = SEED_CSV_PATH): { dataset: DatasetRecord; reviews: SeedReview[] } {
  if (!fs.existsSync(csvPath)) {
    throw new Error(`Sample CSV not found at ${csvPath}`);
  }
  const content = fs.readFileSync(csvPath, 'utf-8');
  const { headers, rows } = parseCsv(content);

  const datasetId = 'ds-demo-seed';
  const seenHashes = new Set<string>();
  const reviews: SeedReview[] = [];
  const products = new Set<string>();
  const languages = new Set<string>();
  let minDate: string | null = null;
  let maxDate: string | null = null;
  let dupCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rawText = (row.review || '').trim();
    if (!rawText) continue;
    const productName = (row.product || 'Unknown Product').trim();
    const productId = productName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
    const reviewDate = (row.date || '').trim() || null;
    const rating = row.rating ? Number(row.rating) : null;

    const analysis = analyzeReviewText(rawText, {
      rating: rating !== null && !Number.isNaN(rating) ? rating : null,
      domain: 'electronics',
    });

    const textHash = hashReviewText(productName, analysis.normalizedText);
    const isDuplicate = seenHashes.has(textHash);
    if (isDuplicate) dupCount++;
    seenHashes.add(textHash);

    products.add(productId);
    languages.add(analysis.language.name);
    if (reviewDate) {
      if (!minDate || reviewDate < minDate) minDate = reviewDate;
      if (!maxDate || reviewDate > maxDate) maxDate = reviewDate;
    }

    reviews.push({
      id: `seed-${row.review_id || i + 1}`,
      datasetId,
      externalId: row.review_id || null,
      productId,
      productName,
      category: 'Electronics',
      brand: null,
      source: 'Demo Seed',
      reviewDate,
      hasRealTimestamp: Boolean(reviewDate),
      rating: rating !== null && !Number.isNaN(rating) ? rating : null,
      originalText: rawText,
      normalizedText: analysis.normalizedText,
      languageCode: analysis.language.code,
      languageName: analysis.language.name,
      isCodeMixed: analysis.language.isCodeMixed,
      overallSentiment: analysis.overallSentiment,
      overallScore: analysis.overallScore,
      overallConfidence: analysis.overallConfidence,
      primaryEmotion: analysis.emotion.primaryEmotion,
      emotionConfidence: analysis.emotion.confidence,
      emotionUncertain: analysis.emotion.uncertain,
      emotionScores: analysis.emotion.scores,
      aspects: analysis.aspects,
      hasRatingMismatch: analysis.ratingMismatch.hasMismatch,
      mismatchExplanation: analysis.ratingMismatch.explanation,
      analysisEngine: 'rule_based',
      modelVersion: MODEL_VERSION,
      verifiedPurchase: null,
      location: null,
      isDuplicate,
      textHash,
    });
  }

  const dataset: DatasetRecord = {
    id: datasetId,
    workspaceId: 'ws-default',
    name: 'F55 Multilingual Electronics (Pre-computed Demo)',
    filename: 'demo_seed.json',
    isDemo: true,
    domain: 'electronics',
    uploadedAt: new Date().toISOString(),
    rowCount: rows.length,
    validRowCount: reviews.length,
    invalidRowCount: rows.length - reviews.length,
    duplicateRowCount: dupCount,
    skippedUnchangedCount: 0,
    hasTimestamps: Boolean(minDate),
    dateRangeStart: minDate,
    dateRangeEnd: maxDate,
    productCount: products.size,
    languages: Array.from(languages).sort(),
    columnsDetected: headers,
    columnMapping: {
      reviewId: 'review_id',
      reviewText: 'review',
      productName: 'product',
      reviewDate: 'date',
      rating: 'rating',
      language: 'language',
    },
    analysisEngine: 'rule_based',
    status: 'ready',
    notes: 'Pre-computed rule-based ABSA seed loaded directly into the database with zero Gemini calls.',
  };


  return { dataset, reviews };
}
```


## Step 6: Replace `scripts/generate_seed.ts` entirely with:

```ts
import fs from 'node:fs';
import path from 'node:path';
import { buildSeedFromCsv } from '../server/seedBuilder.ts';

const outDir = path.resolve(process.cwd(), 'seed');
const outPath = path.join(outDir, 'demo_seed.json');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const { dataset, reviews } = buildSeedFromCsv();
fs.writeFileSync(outPath, JSON.stringify({ dataset, reviews }, null, 2), 'utf-8');
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`Generated ${outPath}: ${reviews.length} pre-analyzed reviews (${kb} KB)`);
```


## Step 7: `server.ts` changes

7a. Directly below the line `import { listSupportedLanguages } from './server/languageRegistry.ts';` add:
```ts
import { BUILD_INFO, GEMINI_MODEL, createRateLimiter } from './server/runtimeConfig.ts';
import { buildSeedFromCsv, SEED_CSV_PATH } from './server/seedBuilder.ts';
import { PIPELINE_VERSION } from './server/nlpPipeline.ts';
```
(If `PIPELINE_VERSION` is already imported from `./server/nlpPipeline.ts`, don't import it twice.)

7b. Replace the whole `async function loadPrecomputedSeed()` function (from `async function loadPrecomputedSeed` up to, but not including, `const IS_DEMO_MODE`) with:

```ts
async function loadPrecomputedSeed(): Promise<{ datasetId: string; count: number; ms: number } | null> {
  const seedPath = path.resolve(process.cwd(), 'seed', 'demo_seed.json');
  const started = Date.now();
  type SeedFile = {
    dataset: import('./server/types.ts').DatasetRecord;
    reviews: Array<import('./server/types.ts').ReviewRecord & { textHash: string; mismatchExplanation?: string | null }>;
  };
  let raw: SeedFile | null = null;
  let source = 'pre-computed seed/demo_seed.json';
  if (fs.existsSync(seedPath)) {
    raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8')) as SeedFile;
  }
  // Self-healing: if the JSON is missing, was produced by an older engine version, or has fewer
  // reviews than the demo CSV, re-analyse the CSV with the current engine (local rules, 0 Gemini calls).
  let csvRowCount = 0;
  try {
    csvRowCount = Math.max(0, fs.readFileSync(SEED_CSV_PATH, 'utf-8').split(/\r?\n/).filter((l) => l.trim()).length - 1);
  } catch {
    csvRowCount = 0;
  }
  const stale =
    !raw ||
    raw.reviews.some((r) => r.modelVersion !== MODEL_VERSION) ||
    (csvRowCount > 0 && raw.reviews.length < csvRowCount);
  if (stale && fs.existsSync(SEED_CSV_PATH)) {
    raw = buildSeedFromCsv(SEED_CSV_PATH) as SeedFile;
    source = `demo CSV re-analysed with engine ${MODEL_VERSION}`;
  }
  if (!raw) return null;
  await db.insertDataset(raw.dataset);
  for (const rev of raw.reviews) {
    await db.insertReviewWithAnalysis(rev);
  }
  await db.setActiveDatasetId(raw.dataset.id);
  const ms = Date.now() - started;
  console.log(`[Seed] Loaded ${raw.reviews.length} demo reviews (${source}) into DB in ${ms}ms (0 Gemini calls).`);
  return { datasetId: raw.dataset.id, count: raw.reviews.length, ms };
}
```


7c. FIND `  app.use(express.json({ limit: '50mb' }));` and REPLACE WITH:
```ts
  app.use(express.json({ limit: '50mb' }));
  app.set('trust proxy', 1);

  // Public, quota-consuming endpoints: per-IP rate limits
  const analyzeLimiter = createRateLimiter({ windowMs: 60_000, max: Number(process.env.ANALYZE_RATE_LIMIT || 20) });
  const askLimiter = createRateLimiter({ windowMs: 60_000, max: Number(process.env.ASK_RATE_LIMIT || 10) });
  const MAX_SINGLE_TEXT_CHARS = Number(process.env.MAX_SINGLE_TEXT_CHARS || 2000);
  const MAX_QUESTION_CHARS = 500;
```

7d. In the `/api/health` handler, FIND
```ts
      modelVersion: MODEL_VERSION,
      activeEngine,
```
REPLACE WITH:
```ts
      modelVersion: MODEL_VERSION,
      pipelineVersion: PIPELINE_VERSION,
      build: {
        gitCommit: BUILD_INFO.gitCommit,
        serverStartedAt: BUILD_INFO.startedAt,
      },
      supportedLanguages: listSupportedLanguages().map((l: { code: string }) => l.code),
      geminiModel: hasGemini ? GEMINI_MODEL : null,
      transformerStatus: fastApiOk ? 'connected' : 'not deployed',
      activeEngine,
```

7e. Change `app.post('/api/analyze/single', async (req: Request, res: Response) => {`
to `app.post('/api/analyze/single', analyzeLimiter, async (req: Request, res: Response) => {`.
In that handler, directly after the block that returns `'Review text is required.'`, add:
```ts
    if (text.length > MAX_SINGLE_TEXT_CHARS) {
      res.status(413).json({ error: `Review text is too long (max ${MAX_SINGLE_TEXT_CHARS} characters).` });
      return;
    }
```

7f. Change `app.post('/api/ask', async (req: Request, res: Response) => {`
to `app.post('/api/ask', askLimiter, async (req: Request, res: Response) => {`.
In that handler, directly after the block that returns `'Please enter a question.'`, add:
```ts
      if (question.length > MAX_QUESTION_CHARS) {
        res.status(413).json({ error: `Question is too long (max ${MAX_QUESTION_CHARS} characters).` });
        return;
      }
```

## Step 8: Frontend wake-up retry

8a. In `src/api.ts`, FIND:
```ts
async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
```
REPLACE WITH:

```ts
// Render's free tier sleeps; the first requests after waking can return 502/503/504.
// Retry idempotent GETs with backoff and broadcast a "waking up" event for the UI banner.
const WAKE_RETRY_DELAYS_MS = [2000, 4000, 8000, 12000, 15000];
function emitServerWaking(waking: boolean) {
  try {
    window.dispatchEvent(new CustomEvent('insightlens:server-waking', { detail: { waking } }));
  } catch {
    // non-browser context
  }
}
async function fetchWithWakeRetry(url: string, init?: RequestInit): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const retryable = method === 'GET';
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, init);
      if (retryable && [502, 503, 504].includes(res.status) && attempt < WAKE_RETRY_DELAYS_MS.length) {
        emitServerWaking(true);
        await new Promise((r) => setTimeout(r, WAKE_RETRY_DELAYS_MS[attempt]));
        continue;
      }
      if (attempt > 0) emitServerWaking(false);
      return res;
    } catch (err) {
      if (!retryable || attempt >= WAKE_RETRY_DELAYS_MS.length) {
        emitServerWaking(false);
        throw err;
      }
      emitServerWaking(true);
      await new Promise((r) => setTimeout(r, WAKE_RETRY_DELAYS_MS[attempt]));
    }
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithWakeRetry(url, init);
```


8b. In `src/App.tsx`, directly after `  const [filters, setFilters] = useState<FilterParams>({});` add:
```tsx
  const [serverWaking, setServerWaking] = useState(false);
  useEffect(() => {
    const onWaking = (e: Event) => setServerWaking(Boolean((e as CustomEvent<{ waking: boolean }>).detail?.waking));
    window.addEventListener('insightlens:server-waking', onWaking);
    return () => window.removeEventListener('insightlens:server-waking', onWaking);
  }, []);
```
and directly **above** the existing `{demoMode && (` banner block add:
```tsx
        {serverWaking && (
          <div role="status" className="bg-sky-50 dark:bg-sky-950/40 border-b border-sky-200 dark:border-sky-900 px-4 lg:px-6 py-1.5 text-[11px] text-sky-800 dark:text-sky-200 text-center">
            The server is waking up (free hosting sleeps when idle). Retrying automatically, usually under a minute.
          </div>
        )}

```

## Step 9: More demo reviews
Append these rows to the end of `public/assets/aistudio/sample_reviews_29cd5cf6.csv` (the file already has a header and 200 rows; make sure the last existing row ends with a newline first). Keep the text exactly as given: it is UTF-8 in many scripts.

```csv
REV-201,2025-10-03,Smartphone X,es,5,La cámara es excelente y las fotos salen muy nítidas.
REV-202,2025-11-09,Smartphone X,es,2,"La batería se descarga muy rápido, no dura ni medio día."
REV-203,2025-12-16,Smartphone X,es,3,La pantalla es preciosa pero el teléfono se calienta mucho.
REV-204,2026-01-22,ShopEasy E-Commerce,es,1,La entrega llegó tarde y el paquete estaba dañado.
REV-205,2026-02-28,Acoustic Buds 3,es,5,El sonido es increíble y muy claro.
REV-206,2026-04-06,UltraBook Pro,es,4,"El rendimiento es rápido y fluido, muy buena compra."
REV-207,2026-05-13,SmartWatch Elite,es,2,La correa es incómoda y la batería es mala.
REV-208,2026-06-19,Grand Horizon Hotel,es,5,La habitación estaba muy limpia y el personal fue amable.
REV-209,2026-07-26,Gourmet Bistro,es,2,La comida estaba fría y el servicio fue lento.
REV-210,2026-09-01,Smartphone X,es,3,"Buen precio, pero la cámara nocturna es mala."
REV-211,2026-10-08,ShopEasy E-Commerce,es,4,El servicio al cliente fue rápido y muy útil.
REV-212,2025-10-20,UltraBook Pro,es,3,El diseño es elegante pero el precio es caro.
REV-213,2025-11-26,Smartphone X,fr,5,L'écran est magnifique et très lumineux.
REV-214,2026-01-02,Smartphone X,fr,1,"La batterie se décharge trop vite, c'est décevant."
REV-215,2026-02-08,Acoustic Buds 3,fr,4,Le son est excellent mais le micro est moyen.
REV-216,2026-03-17,ShopEasy E-Commerce,fr,2,La livraison était en retard et le colis abîmé.
REV-217,2026-04-23,UltraBook Pro,fr,5,Les performances sont rapides et fluides.
REV-218,2026-05-30,SmartWatch Elite,fr,3,Le design est joli mais la batterie ne tient pas.
REV-219,2026-07-06,Grand Horizon Hotel,fr,2,La chambre était sale et bruyante.
REV-220,2026-08-12,Gourmet Bistro,fr,5,La nourriture était délicieuse et le service impeccable.
REV-221,2026-09-18,Smartphone X,fr,3,"Bon rapport qualité prix, mais le téléphone chauffe beaucoup."
REV-222,2026-10-25,ShopEasy E-Commerce,fr,1,"Le service client est horrible, aucune réponse."
REV-223,2025-11-06,UltraBook Pro,fr,4,Le clavier est confortable et l'écran est net.
REV-224,2025-12-13,Smartphone X,fr,4,La caméra est très bonne en plein jour.
REV-225,2026-01-19,Smartphone X,de,5,Die Kamera ist ausgezeichnet und die Fotos sind scharf.
REV-226,2026-02-25,Smartphone X,de,2,"Der Akku hält nicht lange, sehr enttäuschend."
REV-227,2026-04-03,UltraBook Pro,de,4,Die Leistung ist schnell und das Display ist hell.
REV-228,2026-05-10,ShopEasy E-Commerce,de,1,Die Lieferung kam zu spät und die Verpackung war beschädigt.
REV-229,2026-06-16,Acoustic Buds 3,de,3,"Der Klang ist gut, aber das Mikrofon ist schlecht."
REV-230,2026-07-23,SmartWatch Elite,de,5,Das Design ist toll und sehr leicht.
REV-231,2026-08-29,Grand Horizon Hotel,de,4,Das Zimmer war sauber und die Lage ist perfekt.
REV-232,2026-10-05,Gourmet Bistro,de,2,Das Essen war kalt und der Service langsam.
REV-233,2025-10-17,Smartphone X,de,2,Das Handy wird sehr heiß beim Spielen.
REV-234,2025-11-23,ShopEasy E-Commerce,de,4,Der Kundenservice war schnell und hilfsbereit.
REV-235,2025-12-30,UltraBook Pro,de,3,"Gute Qualität, aber der Preis ist zu teuer."
REV-236,2026-02-05,Smartphone X,de,3,"Das Display ist scharf, aber die Software hat viele Fehler."
REV-237,2026-03-14,Smartphone X,pt,5,A câmera é ótima e as fotos ficam lindas.
REV-238,2026-04-20,Smartphone X,pt,2,A bateria acaba muito rápido.
REV-239,2026-05-27,ShopEasy E-Commerce,pt,1,A entrega atrasou e a embalagem veio danificada.
REV-240,2026-07-03,Acoustic Buds 3,pt,5,O som é excelente e muito limpo.
REV-241,2026-08-09,UltraBook Pro,pt,4,O desempenho é rápido e a tela é bonita.
REV-242,2026-09-15,SmartWatch Elite,pt,2,A pulseira é desconfortável e a bateria é fraca.
REV-243,2026-10-22,Grand Horizon Hotel,pt,5,O quarto estava muito limpo e o atendimento foi ótimo.
REV-244,2025-11-03,Gourmet Bistro,pt,3,"A comida é boa, mas o preço é caro."
REV-245,2025-12-10,Smartphone X,pt,3,"A tela é linda, mas o celular esquenta muito."
REV-246,2026-01-16,ShopEasy E-Commerce,pt,4,O atendimento ao cliente foi rápido e eficiente.
REV-247,2026-02-22,UltraBook Pro,pt,2,O teclado é ruim e o computador é lento.
REV-248,2026-03-31,Smartphone X,pt,4,Ótimo custo-benefício.
REV-249,2026-05-07,Smartphone X,ar,5,الكاميرا ممتازة والصور واضحة جدا
REV-250,2026-06-13,Smartphone X,ar,1,البطارية سيئة جدا وتنفد بسرعة
REV-251,2026-07-20,ShopEasy E-Commerce,ar,2,التوصيل متأخر والتغليف تالف
REV-252,2026-08-26,Acoustic Buds 3,ar,4,الصوت رائع وواضح
REV-253,2026-10-02,UltraBook Pro,ar,5,الأداء سريع والشاشة جميلة
REV-254,2025-10-14,SmartWatch Elite,ar,3,التصميم جميل لكن البطارية ضعيفة
REV-255,2025-11-20,Grand Horizon Hotel,ar,4,الغرفة نظيفة والموظفون ودودون
REV-256,2025-12-27,Gourmet Bistro,ar,2,الطعام بارد والخدمة بطيئة
REV-257,2026-02-02,Smartphone X,ar,2,الهاتف يسخن كثيرا أثناء الألعاب
REV-258,2026-03-11,ShopEasy E-Commerce,ar,1,خدمة العملاء سيئة جدا
REV-259,2026-04-17,UltraBook Pro,ar,3,الجودة جيدة لكن السعر مرتفع
REV-260,2026-05-24,Smartphone X,ar,4,الشاشة رائعة
REV-261,2026-06-30,Smartphone X,zh,5,相机非常好，照片很清晰。
REV-262,2026-08-06,Smartphone X,zh,2,电池续航很差，半天就没电了。
REV-263,2026-09-12,ShopEasy E-Commerce,zh,1,快递太慢了，包装也破了。
REV-264,2026-10-19,Acoustic Buds 3,zh,5,音质很好，声音很清楚。
REV-265,2025-10-31,UltraBook Pro,zh,4,性能很快，屏幕也很亮。
REV-266,2025-12-07,SmartWatch Elite,zh,3,外观很漂亮，但是电池不耐用。
REV-267,2026-01-13,Grand Horizon Hotel,zh,4,房间很干净，服务也很好。
REV-268,2026-02-19,Gourmet Bistro,zh,2,菜是凉的，服务很慢。
REV-269,2026-03-28,Smartphone X,zh,2,玩游戏的时候手机很烫。
REV-270,2026-05-04,ShopEasy E-Commerce,zh,4,客服回复很快，很有帮助。
REV-271,2026-06-10,UltraBook Pro,zh,3,质量不错，但是价格太贵了。
REV-272,2026-07-17,Smartphone X,zh,3,屏幕很好，但是系统有很多问题。
REV-273,2026-08-23,Smartphone X,ja,5,カメラがとても良くて、写真がきれいです。
REV-274,2026-09-29,Smartphone X,ja,2,バッテリーの持ちが悪いです。
REV-275,2025-10-11,ShopEasy E-Commerce,ja,1,配送が遅くて、箱が壊れていました。
REV-276,2025-11-17,Acoustic Buds 3,ja,5,音質が素晴らしいです。
REV-277,2025-12-24,UltraBook Pro,ja,4,動作が速くて、画面も明るいです。
REV-278,2026-01-30,SmartWatch Elite,ja,3,デザインは良いけど、バッテリーが弱いです。
REV-279,2026-03-08,Grand Horizon Hotel,ja,4,部屋が清潔で、スタッフも親切でした。
REV-280,2026-04-14,Gourmet Bistro,ja,2,料理が冷たくて、サービスが遅かったです。
REV-281,2026-05-21,Smartphone X,ja,2,ゲーム中にスマホがとても熱くなります。
REV-282,2026-06-27,ShopEasy E-Commerce,ja,4,カスタマーサービスの対応が早かったです。
REV-283,2026-08-03,UltraBook Pro,ja,3,品質は良いけど、値段が高すぎます。
REV-284,2026-09-09,Smartphone X,ja,3,画面はきれいだけど、ソフトウェアに不具合が多いです。
REV-285,2026-10-16,Smartphone X,ta,5,கேமரா மிகவும் நன்றாக உள்ளது
REV-286,2025-10-28,Smartphone X,ta,2,பேட்டரி மிக வேகமாக குறைகிறது
REV-287,2025-12-04,ShopEasy E-Commerce,ta,1,டெலிவரி மிகவும் தாமதமாக வந்தது
REV-288,2026-01-10,Acoustic Buds 3,ta,4,சவுண்ட் தரம் நன்றாக உள்ளது
REV-289,2026-02-16,UltraBook Pro,ta,3,டிஸ்ப்ளே நன்றாக உள்ளது ஆனால் விலை அதிகம்
REV-290,2026-03-25,SmartWatch Elite,ta,2,பேட்டரி நன்றாக இல்லை
REV-291,2026-05-01,Grand Horizon Hotel,ta,5,அறை மிகவும் சுத்தமாக இருந்தது
REV-292,2026-06-07,Gourmet Bistro,ta,2,உணவு மிக மோசமாக இருந்தது
REV-293,2026-07-14,Smartphone X,ta,2,போன் மிகவும் சூடாகிறது
REV-294,2026-08-20,ShopEasy E-Commerce,ta,4,கஸ்டமர் சர்வீஸ் நன்றாக உள்ளது
REV-295,2026-09-26,UltraBook Pro,ta,5,செயல்திறன் மிகவும் வேகமாக உள்ளது
REV-296,2025-10-08,Smartphone X,kn,5,ಕ್ಯಾಮೆರಾ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ
REV-297,2025-11-14,Smartphone X,kn,2,ಬ್ಯಾಟರಿ ಬೇಗನೆ ಖಾಲಿಯಾಗುತ್ತದೆ
REV-298,2025-12-21,ShopEasy E-Commerce,kn,1,ಡೆಲಿವರಿ ತುಂಬಾ ತಡವಾಗಿ ಬಂತು
REV-299,2026-01-27,Acoustic Buds 3,kn,4,ಸೌಂಡ್ ಗುಣಮಟ್ಟ ಉತ್ತಮವಾಗಿದೆ
REV-300,2026-03-05,UltraBook Pro,kn,3,ಡಿಸ್ಪ್ಲೇ ಚೆನ್ನಾಗಿದೆ ಆದರೆ ಬೆಲೆ ದುಬಾರಿ
REV-301,2026-04-11,SmartWatch Elite,kn,2,ಬ್ಯಾಟರಿ ಚೆನ್ನಾಗಿಲ್ಲ
REV-302,2026-05-18,Grand Horizon Hotel,kn,5,ಕೊಠಡಿ ತುಂಬಾ ಸ್ವಚ್ಛವಾಗಿತ್ತು
REV-303,2026-06-24,Gourmet Bistro,kn,2,ಊಟ ತುಂಬಾ ಕೆಟ್ಟದಾಗಿದೆ
REV-304,2026-07-31,Smartphone X,kn,2,ಫೋನ್ ತುಂಬಾ ಬಿಸಿಯಾಗುತ್ತದೆ
REV-305,2026-09-06,ShopEasy E-Commerce,kn,4,ಗ್ರಾಹಕ ಸೇವೆ ಉತ್ತಮವಾಗಿದೆ
REV-306,2026-10-13,UltraBook Pro,kn,5,ಕಾರ್ಯಕ್ಷಮತೆ ಅತ್ಯುತ್ತಮವಾಗಿದೆ
REV-307,2025-10-25,Smartphone X,kn,3,ಕ್ಯಾಮೆರಾ ಚೆನ್ನಾಗಿದೆ ಆದರೆ ಬ್ಯಾಟರಿ ಕಳಪೆ
REV-308,2025-12-01,SmartWatch Elite,kn,4,ವಿನ್ಯಾಸ ಅದ್ಭುತವಾಗಿದೆ
REV-309,2026-01-07,Smartphone X,ml,5,ക്യാമറ വളരെ നല്ലതാണ്
REV-310,2026-02-13,Smartphone X,ml,2,ബാറ്ററി വേഗത്തിൽ തീരുന്നു
REV-311,2026-03-22,ShopEasy E-Commerce,ml,1,ഡെലിവറി വളരെ വൈകി
REV-312,2026-04-28,Acoustic Buds 3,ml,4,ശബ്ദം മികച്ചതാണ്
REV-313,2026-06-04,UltraBook Pro,ml,3,ഡിസ്പ്ലേ നല്ലതാണ് പക്ഷേ വില കൂടുതലാണ്
REV-314,2026-07-11,SmartWatch Elite,ml,2,ബാറ്ററി നല്ലതല്ല
REV-315,2026-08-17,Grand Horizon Hotel,ml,5,മുറി വളരെ വൃത്തിയുള്ളതായിരുന്നു
REV-316,2026-09-23,Gourmet Bistro,ml,2,ഭക്ഷണം മോശമാണ്
REV-317,2025-10-05,Smartphone X,ml,2,ഫോൺ പെട്ടെന്ന് ചൂടാകുന്നു
REV-318,2025-11-11,ShopEasy E-Commerce,ml,4,കസ്റ്റമർ സർവീസ് മികച്ചതാണ്
REV-319,2025-12-18,UltraBook Pro,ml,5,പെർഫോമൻസ് വളരെ വേഗത്തിലാണ്
REV-320,2026-01-24,Smartphone X,ml,3,ക്യാമറ നല്ലതാണ് പക്ഷേ ബാറ്ററി മോശമാണ്
REV-321,2026-03-02,SmartWatch Elite,ml,4,ഡിസൈൻ മികച്ചതാണ്
```


You do **not** need to edit `seed/demo_seed.json`: after Step 7b the server detects it was made by an older engine and rebuilds the demo data from this CSV on start-up.

## Step 10: Create `tests/task5_generalization.test.ts` (new file)

```ts
import assert from 'node:assert/strict';
import { analyzeReviewText } from '../server/nlpEngine.ts';

// Held-out sentences that were NOT used to write the Task 1-3 lexicon fixes.
// They check that overall sentiment agrees with aspect sentiment, and that common
// phrasings in each language generalise beyond the original regression cases.
const byAspect = (text: string) => {
  const r = analyzeReviewText(text);
  return { overall: r.overallSentiment, lang: r.language.code, aspects: Object.fromEntries(r.aspects.map((a) => [a.aspect, a.sentiment])) };
};

const cases: Array<{ text: string; lang?: string; overall: string; aspects: Record<string, string> }> = [
  { text: 'Battery life is short and the screen is very bright and clear.', overall: 'mixed', aspects: { Battery: 'negative', Display: 'positive' } },
  { text: 'डिलीवरी बहुत देर से हुई', lang: 'hi', overall: 'negative', aspects: { 'Delivery & Shipping': 'negative' } },
  { text: 'camera mast hai par battery bekaar hai', overall: 'mixed', aspects: { Camera: 'positive', Battery: 'negative' } },
  { text: 'కెమెరా చాలా బాగుంది కానీ బ్యాటరీ త్వరగా అయిపోతుంది', lang: 'te', overall: 'mixed', aspects: { Camera: 'positive', Battery: 'negative' } },
  { text: 'டெலிவரி மிகவும் தாமதமாக வந்தது', lang: 'ta', overall: 'negative', aspects: { 'Delivery & Shipping': 'negative' } },
  { text: 'ಬ್ಯಾಟರಿ ಚೆನ್ನಾಗಿಲ್ಲ', lang: 'kn', overall: 'negative', aspects: { Battery: 'negative' } },
  { text: 'Der Akku hält nicht lange.', lang: 'de', overall: 'negative', aspects: { Battery: 'negative' } },
  { text: 'La entrega fue muy lenta y el precio es caro.', lang: 'es', overall: 'negative', aspects: { 'Delivery & Shipping': 'negative', 'Price & Value': 'negative' } },
  { text: '电池续航很差，但是屏幕很好。', lang: 'zh', overall: 'mixed', aspects: { Battery: 'negative', Display: 'positive' } },
];

let failures = 0;
for (const c of cases) {
  const got = byAspect(c.text);
  try {
    if (c.lang) assert.equal(got.lang, c.lang, 'language');
    assert.equal(got.overall, c.overall, 'overall');
    for (const [k, v] of Object.entries(c.aspects)) assert.equal(got.aspects[k], v, `aspect ${k}`);
  } catch (e) {
    failures++;
    console.error(`FAIL: ${c.text}\n  expected ${JSON.stringify(c)}\n  got ${JSON.stringify(got)}\n  ${(e as Error).message}`);
  }
}

// Hinglish "par" must only split as "but" after a verb, not when it means "on"
const onCase = analyzeReviewText('screen par scratch aa gaya, bahut kharab');
assert.ok(onCase.aspects.some((a) => a.aspect === 'Display'), 'Display aspect expected for "screen par ..."');

assert.equal(failures, 0, `${failures} generalization case(s) failed`);
console.log(`ALL ${cases.length + 1} TASK 5 GENERALIZATION TESTS PASSED`);
```


## Step 11: `package.json` scripts
Add these two entries to `"scripts"` (keep the existing ones):
```json
"test": "tsx tests/api_smoke.test.ts && tsx tests/nlp_pipeline.test.ts && tsx tests/task1_regressions.test.ts && tsx tests/task2_product_eval.test.ts && tsx tests/task3_i18n.test.ts && tsx tests/task5_generalization.test.ts",
"seed": "tsx scripts/generate_seed.ts"
```

## Step 12: Repo hygiene
- Delete `data/insightlens.db-shm` and `data/insightlens.db-wal` from the repository.
- Append to `.gitignore`:
```
__pycache__/
*.pyc
data/*.db
data/*.db-shm
data/*.db-wal
```

## Step 13: Documentation (new files)
Create `docs/EVALUATION_PROTOCOL.md`:

```markdown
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
```

Create `eval/Aspect_Key_TEMPLATE.csv`:

```csv
review_id,product,language,review_text,aspect,sentiment,emotion,annotator
R0001,Smartphone X,en,"The camera is great but the battery drains by noon.",Camera,positive,Satisfaction,A1
R0001,Smartphone X,en,"The camera is great but the battery drains by noon.",Battery,negative,Frustration,A1
```

Create `CHANGES.md`:

```markdown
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
```


## Step 14: Verify
Run `npx tsc --noEmit`, `npm test` and `npm run build`. All must succeed. Then report:
1. The list of files created/changed.
2. Output of `npm test`.
3. Any step that could not be applied exactly.
