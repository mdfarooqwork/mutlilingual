# InsightLens Backend REST API Contract & FastAPI Integration Guide

This document defines the REST API contract implemented by the InsightLens frontend. The frontend communicates with an external FastAPI backend configured via `VITE_API_BASE_URL`.

---

## 1. Architecture Overview

- **Frontend Runtime**: React + Vite (Port 3000)
- **Backend Runtime**: FastAPI / Python (e.g. Port 8000)
- **Environment Variable**:
  ```env
  VITE_API_BASE_URL=http://localhost:8000
  ```
  If `VITE_API_BASE_URL` is empty or unconfigured, the frontend shows a clear development error in the search UI informing the developer to provide `VITE_API_BASE_URL`, without falling back to fake products or mock results.

---

## 2. Required Endpoints & Schemas

### 2.1 Health Check
- **Method**: `GET`
- **Path**: `/api/health`
- **Description**: Verifies backend availability and dataset status.
- **Response (200 OK)**:
  ```json
  {
    "status": "ok",
    "dataset_loaded": true,
    "dataset_name": "cynthiarempel/amazon-us-customer-reviews-dataset",
    "total_products": 45000,
    "total_reviews": 12000000,
    "service": "InsightLens FastAPI Backend"
  }
  ```

---

### 2.2 Product Search
- **Method**: `GET`
- **Path**: `/api/products/search`
- **Query Parameters**:
  - `q` (string, required): Partial query matching `product_title` or `product_id` (case-insensitive).
- **Required Response Format (200 OK)**:
  ```json
  {
    "products": [
      {
        "product_id": "0140280197",
        "product_title": "The 48 Laws of Power by Robert Greene",
        "product_category": "Books",
        "marketplace": "Amazon.com (US)",
        "review_count": 42180
      }
    ],
    "total": 1,
    "query": "48 Laws of Power"
  }
  ```
- **Empty State**: When no products match, the backend returns:
  ```json
  {
    "products": [],
    "total": 0,
    "query": "..."
  }
  ```
  The frontend UI displays:
  `"No matching products found in the current dataset."`

---

### 2.3 Product Details
- **Method**: `GET`
- **Path**: `/api/products/{productId}`
- **Path Parameters**:
  - `productId` (string, required): ASIN or unique product identifier.
- **Response (200 OK)**:
  ```json
  {
    "product_id": "0140280197",
    "product_title": "The 48 Laws of Power",
    "product_category": "Books",
    "marketplace": "Amazon.com (US)",
    "review_count": 42180,
    "rating": 4.7,
    "brand": "Robert Greene"
  }
  ```
- **Error (404 Not Found)**:
  ```json
  {
    "detail": "Product not found"
  }
  ```

---

### 2.4 Product Reviews
- **Method**: `GET`
- **Path**: `/api/products/{productId}/reviews`
- **Query Parameters**:
  - `page` (int, default: 1)
  - `limit` (int, default: 50)
  - `sentiment` (string, optional: `"Positive"`, `"Neutral"`, `"Negative"`, or `"All"`)
- **Required Response Format (200 OK)**:
  ```json
  {
    "reviews": [
      {
        "review_id": "R209X8A1Z",
        "product_id": "0140280197",
        "product_title": "The 48 Laws of Power",
        "rating": 5,
        "review_headline": "Essential reading for understanding power dynamics",
        "review_body": "Essential reading for navigating complex organizations...",
        "review_date": "2024-05-18",
        "marketplace": "Amazon.com (US)"
      }
    ],
    "total": 42180
  }
  ```

---

### 2.5 Aspect-Based Sentiment Analysis
- **Method**: `GET`
- **Path**: `/api/products/{productId}/analysis`
- **Path Parameters**:
  - `productId` (string, required): ASIN or product ID.
- **Response (200 OK)**:
  ```json
  {
    "product_id": "0140280197",
    "product_title": "The 48 Laws of Power",
    "product_category": "Books",
    "brand": "Robert Greene",
    "rating": 4.7,
    "review_count": 42180,
    "marketplace": "Amazon.com (US)",
    "overall_sentiment": {
      "positive": 86,
      "neutral": 9,
      "negative": 5
    },
    "dominant_emotion": "Admiration",
    "aspects": [
      {
        "id": "historical-depth",
        "name": "Historical Depth & Examples",
        "mentions": 8920,
        "positive": 88,
        "neutral": 8,
        "negative": 4,
        "sentiment": "Positive",
        "opinions": ["Fascinating historical parables and anecdotes."]
      }
    ],
    "emotions": [
      { "emotion": "Admiration", "percentage": 48, "count": 20246, "category": "Positive" }
    ],
    "trends": [
      { "month": "Jan", "positive": 84, "neutral": 10, "negative": 6 }
    ],
    "insights": {
      "whatCustomersLove": ["Rich historical depth and strategy."],
      "whatCustomersDislike": ["Moral ambiguity in modern workplaces."],
      "whatCouldBeImproved": ["Concise edition or workbook."]
    }
  }
  ```

---

## 3. Reference FastAPI Implementation (Pydantic Models & Router)

```python
from fastapi import FastAPI, APIRouter, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Optional

app = FastAPI(title="InsightLens Reviews API", version="1.0.0")

# Enable CORS for frontend running on port 3000
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ----------------- Models -----------------

class ProductSearchItem(BaseModel):
    product_id: str
    product_title: str
    product_category: str
    marketplace: str = "Amazon.com (US)"
    review_count: int = 0
    rating: Optional[float] = None

class ProductSearchResponse(BaseModel):
    products: List[ProductSearchItem]
    total: int
    query: str

class ReviewItem(BaseModel):
    review_id: str
    product_id: str
    product_title: str
    rating: int
    review_headline: str
    review_body: str
    review_date: str
    marketplace: str = "Amazon.com (US)"

class ReviewsResponse(BaseModel):
    reviews: List[ReviewItem]
    total: int

class HealthResponse(BaseModel):
    status: str = "ok"
    dataset_loaded: bool
    dataset_name: str
    total_products: int
    total_reviews: int

# ----------------- Endpoints -----------------

@app.get("/api/health", response_model=HealthResponse)
async def health_check():
    return {
        "status": "ok",
        "dataset_loaded": True,
        "dataset_name": "cynthiarempel/amazon-us-customer-reviews-dataset",
        "total_products": len(dataset_products),
        "total_reviews": len(dataset_reviews),
    }

@app.get("/api/products/search", response_model=ProductSearchResponse)
async def search_products(q: str = Query(..., min_length=1)):
    q_lower = q.lower().strip()
    # Filter dataset by product_title or product_id
    matches = [
        p for p in dataset_products
        if q_lower in p["product_title"].lower() or q_lower in p["product_id"].lower()
    ]
    return {
        "products": matches,
        "total": len(matches),
        "query": q
    }

@app.get("/api/products/{product_id}/reviews", response_model=ReviewsResponse)
async def get_reviews(
    product_id: str,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    sentiment: Optional[str] = "All"
):
    matching_reviews = [r for r in dataset_reviews if r["product_id"] == product_id]
    total = len(matching_reviews)
    start = (page - 1) * limit
    return {
        "reviews": matching_reviews[start:start + limit],
        "total": total
    }
```
