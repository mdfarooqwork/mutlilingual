# InsightLens FastAPI Backend

Production-ready FastAPI backend service that indexes and serves customer reviews directly from the Kaggle Amazon Customer Reviews dataset (`cynthiarempel/amazon-us-customer-reviews-dataset` or any standard Amazon review TSV/CSV files).

---

## 1. Installation

In your Python environment (Python 3.10+ recommended):

```bash
pip install -r backend/requirements.txt
```

---

## 2. Dataset Configuration

The backend does **not** hardcode paths. Provide the path to your dataset file or directory using the environment variable `AMAZON_REVIEWS_DATASET_PATH`.

### Option A: Export in your terminal
```bash
# Pointing directly to a review file (TSV, TSV.GZ, CSV, or CSV.GZ):
export AMAZON_REVIEWS_DATASET_PATH="/path/to/amazon_reviews_us_Electronics_v1_00.tsv.gz"

# OR pointing to a folder containing downloaded Kaggle files:
export AMAZON_REVIEWS_DATASET_PATH="/path/to/downloaded_kaggle_reviews_folder"
```

### Option B: Using `.env` file
Create a `.env` file in the project root or `backend/` folder:
```env
AMAZON_REVIEWS_DATASET_PATH=/path/to/amazon_reviews_us_Electronics_v1_00.tsv.gz
DATASET_MAX_ROWS=200000
```

---

## 3. Starting the Backend

Start the FastAPI server using `uvicorn`:

```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

### Expected Startup Console Output
Upon startup, the backend automatically performs a health check and prints:
```text
======================================================================
 InsightLens FastAPI Reviews Backend Initializing...
======================================================================
[*] Backend Status: RUNNING
[*] Configured Dataset Path (AMAZON_REVIEWS_DATASET_PATH): '/path/to/dataset'
[*] Resolved File Path: /path/to/amazon_reviews_us_Electronics_v1_00.tsv.gz
[*] Dataset File Exists: True
[*] Detected Columns: ['marketplace', 'customer_id', 'review_id', 'product_id', 'product_parent', 'product_title', 'product_category', 'star_rating', 'helpful_votes', 'total_votes', 'vine', 'verified_purchase', 'review_headline', 'review_body', 'review_date']
[*] Dataset Loaded Successfully: True
[*] Total Indexed Products: 14,210
[*] Total Indexed Reviews: 200,000
[*] Status: Successfully loaded 200,000 reviews across 14,210 unique products...
======================================================================
```

---

## 4. API Endpoints

### 4.1 Health & Diagnostic Check
```bash
curl http://localhost:8000/api/health
```
**Response**:
```json
{
  "backend_running": true,
  "dataset_path": "/path/to/dataset",
  "dataset_file_exists": true,
  "detected_columns": ["product_id", "product_title", "star_rating", "review_body", ...],
  "dataset_loaded": true,
  "total_products": 14210,
  "total_reviews": 200000,
  "message": "Successfully loaded..."
}
```

### 4.2 Product Search
```bash
# Search for Samsung
curl "http://localhost:8000/api/products/search?q=Samsung"

# Search for 48 Laws of Power
curl "http://localhost:8000/api/products/search?q=48%20Laws%20of%20Power"
```
**Response**:
```json
{
  "products": [
    {
      "product_id": "B00HPM1G8Q",
      "product_title": "Samsung Electronics 840 EVO-Series 2.5-Inch SATA III Single Unit Version Internal Solid State Drive MZ-7TE500BW",
      "product_category": "PC",
      "marketplace": "Amazon.com (US)",
      "review_count": 8420,
      "rating": 4.8,
      "brand": "Samsung"
    }
  ],
  "total": 1,
  "query": "Samsung"
}
```

### 4.3 Product Reviews
```bash
curl "http://localhost:8000/api/products/{productId}/reviews?page=1&limit=50"
```

### 4.4 Aspect Sentiment & Emotion Analysis
```bash
curl "http://localhost:8000/api/products/{productId}/analysis"
```

---

## 5. Connecting Frontend to Backend

Once your backend is running:
1. Copy the public or local URL where your backend is accessible (e.g. `http://localhost:8000` or a tunneled URL like `https://xxxx.ngrok-free.app`).
2. Set `VITE_API_BASE_URL` in your environment.
3. The InsightLens frontend will immediately fetch and display live search results and aspect analysis from your real Kaggle dataset.
