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
