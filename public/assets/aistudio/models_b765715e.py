from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class ProductSearchItem(BaseModel):
    product_id: str = Field(..., description="ASIN or canonical product identifier")
    product_title: str = Field(..., description="Full title or name of the product")
    product_category: str = Field(default="General", description="Category of the product")
    marketplace: str = Field(default="Amazon.com (US)", description="Source marketplace")
    review_count: int = Field(default=0, description="Total number of reviews for this product")
    rating: Optional[float] = Field(default=None, description="Average star rating (1.0 to 5.0)")
    brand: Optional[str] = Field(default=None, description="Brand name if detected")


class ProductSearchResponse(BaseModel):
    products: List[ProductSearchItem]
    total: int
    query: str


class ReviewItem(BaseModel):
    review_id: str
    product_id: str
    product_title: str
    rating: float
    review_headline: str
    review_body: str
    review_date: str
    marketplace: str = "Amazon.com (US)"
    customer_name: Optional[str] = "Amazon Customer"
    verified_purchase: Optional[bool] = True
    helpful_votes: Optional[int] = 0


class ReviewsResponse(BaseModel):
    reviews: List[ReviewItem]
    total: int


class ProductDetail(BaseModel):
    product_id: str
    product_title: str
    product_category: str
    marketplace: str
    review_count: int
    rating: float
    brand: Optional[str] = None


class AspectItem(BaseModel):
    id: str
    name: str
    mentions: int
    positive: int
    neutral: int
    negative: int
    sentiment: str
    opinions: List[str]


class EmotionItem(BaseModel):
    emotion: str
    percentage: int
    count: int
    category: str


class ProductAnalysis(BaseModel):
    product_id: str
    product_title: str
    product_category: str
    brand: Optional[str] = None
    rating: float
    review_count: int
    marketplace: str
    overall_sentiment: Dict[str, int]
    dominant_emotion: str
    aspects: List[AspectItem]
    emotions: List[EmotionItem]
    trends: List[Dict[str, Any]]
    insights: Dict[str, List[str]]
    summary: Optional[str] = None


class HealthResponse(BaseModel):
    backend_running: bool = True
    dataset_path: str
    dataset_file_exists: bool
    detected_columns: List[str]
    dataset_loaded: bool
    total_products: int
    total_reviews: int
    message: str
