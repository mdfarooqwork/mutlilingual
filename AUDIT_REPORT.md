# InsightLens Audit Report

Audit of the two uploaded implementations (**F55 Project** — Python/Streamlit/SQLite, and **InsightLens ZIP** — React/TypeScript/FastAPI) performed prior to consolidation.

## 1. Critical Defects Found & Fixed

| Source | File | Defect | Resolution |
| --- | --- | --- | --- |
| InsightLens ZIP | `backend/data_loader.py` | **Star-rating leakage**: assigned aspect sentiment from overall star rating (`>=4` positive, `==3` neutral, `<=2` negative). | Replaced with strict text-only clause-level ABSA (`server/nlpEngine.ts` and `nlp-service/main.py`). Enforced regression test verifying 1★ vs 5★ yield identical aspect sentiment. |
| InsightLens ZIP | `backend/data_loader.py` | Only 5 fixed keyword categories (`quality`, `performance`, `value`, `usability`, `reliability`); missed `display`, `battery`, `camera`, `heating`, `charging`, `delivery`, `food`, `cleanliness`. | Replaced with extensible multi-domain taxonomy (25+ aspects across 9 domains) plus dynamic clause pattern discovery. |
| InsightLens ZIP | `backend/data_loader.py` | Hardcoded identical trend buckets (`Jan`, `Feb`, `Mar`). | Replaced with real timestamp bucketing (`daily`/`weekly`/`monthly`/`yearly`); shows `"Insufficient historical data"` when timestamps are missing. |
| InsightLens ZIP | `backend/data_loader.py` | Emotion distribution estimated heuristically from star rating. | Replaced with text-derived 11-class + `Unknown` emotion inference with uncertainty tracking. |
| InsightLens ZIP | `ModelEvaluationView.tsx` | Static/hardcoded benchmark metrics. | Replaced with real evaluator requiring uploaded ground-truth labeled CSV/JSON; displays `"Not evaluated"` otherwise. |
| F55 Project | `aspect_analysis/aspect_extractor.py` | Line 179 called `.lower()` on a Python `list` (`AttributeError`). | Rewritten safely using Unicode-aware regex matching. |
| F55 Project | `trend/trend_analyzer.py` | Line 153 passed `reverse=True` to `pandas.sort_values` (`TypeError`). | Fixed with proper descending sort. |
| F55 Project | `preprocessing/language_detection.py` | Missing Marathi (`mr`), Bengali (`bn`), Urdu (`ur`), Hinglish (`hi-en`), and Telugu-English (`te-en`) detection. | Added full script + code-mixed token detection. |
| F55 Project | `utils/helpers.py` | Fabricated sequential historical dates when `date` column was missing. | Removed; undated reviews are excluded from time-series and flagged transparently. |
| F55 Project | `database/database.py` | SQLite single-file schema. | Added normalized MySQL 8 UTF8MB4 schema (`database/schema.sql`) covering 13 relational tables. |
| InsightLens ZIP | `AnalyticalContextBar.tsx` | Duplicate Language filter chip rendered twice. | Replaced with unified global header filters in `src/App.tsx`. |

## 2. Missing Files Noted in Upload

The following imports referenced by the original InsightLens ZIP were not present in the uploaded attachments and were re-implemented cleanly:
- `src/types.ts`
- `src/services/productService.ts` (replaced by `src/api.ts`)
- `src/utils/analysis.ts` (replaced by server-side `server/analytics.ts`)
- `src/utils/nlpPipeline.ts` (replaced by `server/nlpEngine.ts`)
