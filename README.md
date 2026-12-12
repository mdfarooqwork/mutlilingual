# InsightLens

**Multilingual Aspect-Based Sentiment, Emotion and Trend Analysis for Customer Feedback Intelligence.**

## Key Capabilities

- **Genuine Clause-Level ABSA (Zero Star-Rating Leakage)**: Splits contrastive clauses (`but`, `however`, `although`, `lekin`, `kaani`) and analyzes each aspect strictly from review text. Changing a review's star rating from 1★ to 5★ never changes its aspect sentiment.
- **Multilingual & Code-Mixed Support**: Detects English, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali, Urdu, Hinglish (`hi-en`), and Telugu-English (`te-en`).
- **13-Page Analytics Workspace**: Executive Overview, Product Intelligence, Dataset Management, Review Explorer, Aspect Intelligence, Sentiment Analysis, Emotion Analysis, Trend Analysis, Product Comparison, Business Recommendations, Live Review Analyzer, Model Evaluation, and Settings.
- **Honest Analytics**: Never fabricates historical dates, benchmark accuracy scores, ROI estimates, or root causes. Shows `"Insufficient historical data"` or `"Not evaluated"` when data is absent.
- **Local-First & Dual Stack**: Runs out of the box with Express + Vite (`server.ts`) on port 3000 with zero paid APIs required. Includes optional local Python FastAPI (`nlp-service/`) and MySQL 8 UTF8MB4 schema (`database/schema.sql`).

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Run Automated Regression Tests

```bash
npm run test:smoke
```

### Optional Local Python FastAPI NLP Service

```bash
cd nlp-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

When FastAPI is running on `http://localhost:8000`, the Express gateway automatically routes analysis requests to it; otherwise it transparently uses the built-in clause-level ABSA engine (`express_hybrid_clause_absa`).

### Optional MySQL 8 Setup

Apply `database/schema.sql` to your local MySQL 8 server and configure `MYSQL_*` in `.env` (see `.env.example`).
