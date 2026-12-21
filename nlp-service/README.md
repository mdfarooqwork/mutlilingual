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
