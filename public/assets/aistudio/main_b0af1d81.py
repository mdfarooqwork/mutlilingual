import os
import sys
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from .config import AMAZON_REVIEWS_DATASET_PATH, BACKEND_HOST, BACKEND_PORT, CORS_ORIGINS
from .data_loader import data_loader
from .models import (
    HealthResponse,
    ProductSearchResponse,
    ProductDetail,
    ReviewsResponse,
    ProductAnalysis,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Load dataset and output clear startup health diagnostics
    print("=" * 70)
    print(" InsightLens FastAPI Reviews Backend Initializing...")
    print("=" * 70)
    print(f"[*] Backend Status: RUNNING")
    print(f"[*] Configured Dataset Path (AMAZON_REVIEWS_DATASET_PATH): '{AMAZON_REVIEWS_DATASET_PATH}'")

    # Attempt dataset loading
    loaded_successfully = data_loader.load_dataset()

    print(f"[*] Resolved File Path: {data_loader.resolved_file or 'None'}")
    print(f"[*] Dataset File Exists: {data_loader.file_exists}")
    print(f"[*] Detected Columns: {data_loader.detected_columns if data_loader.detected_columns else 'None detected'}")
    print(f"[*] Dataset Loaded Successfully: {loaded_successfully}")
    print(f"[*] Total Indexed Products: {data_loader.total_products:,}")
    print(f"[*] Total Indexed Reviews: {data_loader.total_reviews:,}")
    print(f"[*] Status: {data_loader.status_message}")
    print("=" * 70)

    yield

    # Teardown
    print("[*] InsightLens FastAPI Backend shutting down.")


app = FastAPI(
    title="InsightLens Product Reviews API",
    description="FastAPI REST service querying Kaggle Amazon Customer Reviews dataset.",
    version="1.0.0",
    lifespan=lifespan,
)

# Enable CORS for all origins so any frontend client or preview can query it
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=HealthResponse)
async def get_health():
    """
    Startup and runtime health check reporting dataset status, file existence, and columns.
    """
    return HealthResponse(
        backend_running=True,
        dataset_path=data_loader.dataset_path or "NOT_SET",
        dataset_file_exists=data_loader.file_exists,
        detected_columns=data_loader.detected_columns,
        dataset_loaded=data_loader.is_loaded,
        total_products=data_loader.total_products,
        total_reviews=data_loader.total_reviews,
        message=data_loader.status_message,
    )


@app.get("/api/products/search", response_model=ProductSearchResponse)
async def search_products(
    q: str = Query(..., description="Search query matching product title or product ID"),
    limit: int = Query(50, ge=1, le=200, description="Max results to return")
):
    """
    Searches indexed products by product_title or product_id (case-insensitive).
    Returns real products from the loaded dataset.
    """
    if not data_loader.is_loaded:
        # Return empty list with diagnostic message if dataset not loaded
        return ProductSearchResponse(
            products=[],
            total=0,
            query=q
        )

    results = data_loader.search_products(query=q, limit=limit)
    return ProductSearchResponse(
        products=results,
        total=len(results),
        query=q
    )


@app.get("/api/products/{product_id}", response_model=ProductDetail)
async def get_product(product_id: str):
    """
    Retrieves metadata for a specific product ID.
    """
    if not data_loader.is_loaded:
        raise HTTPException(
            status_code=503,
            detail=f"Dataset is not loaded: {data_loader.status_message}"
        )

    product = data_loader.get_product(product_id)
    if not product:
        raise HTTPException(status_code=404, detail=f"Product '{product_id}' not found in dataset.")

    return product


@app.get("/api/products/{product_id}/reviews", response_model=ReviewsResponse)
async def get_product_reviews(
    product_id: str,
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(50, ge=1, le=200, description="Reviews per page"),
    sentiment: Optional[str] = Query("All", description="Sentiment filter: All | Positive | Neutral | Negative")
):
    """
    Retrieves real reviews for a product from the dataset.
    """
    if not data_loader.is_loaded:
        return ReviewsResponse(reviews=[], total=0)

    reviews, total = data_loader.get_reviews(
        product_id=product_id, page=page, limit=limit, sentiment=sentiment
    )
    return ReviewsResponse(reviews=reviews, total=total)


@app.get("/api/products/{product_id}/analysis", response_model=ProductAnalysis)
async def get_product_analysis(product_id: str):
    """
    Computes aspect extraction, sentiment analysis, and emotion breakdown
    grounded in real customer reviews.
    """
    if not data_loader.is_loaded:
        raise HTTPException(
            status_code=503,
            detail=f"Dataset is not loaded: {data_loader.status_message}"
        )

    analysis = data_loader.get_analysis(product_id)
    if not analysis:
        raise HTTPException(status_code=404, detail=f"No analysis available for product '{product_id}'.")

    return analysis


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host=BACKEND_HOST, port=BACKEND_PORT, reload=True)
