import os
from pathlib import Path
from dotenv import load_dotenv

# Load optional .env file from project root or backend folder
load_dotenv()

# Environment variable for the dataset path
# Can point to a specific file (e.g. /path/to/amazon_reviews_us_Electronics_v1_00.tsv.gz)
# or a folder containing downloaded Kaggle review files.
AMAZON_REVIEWS_DATASET_PATH: str = os.getenv("AMAZON_REVIEWS_DATASET_PATH", "").strip()

# Server configuration
BACKEND_HOST: str = os.getenv("BACKEND_HOST", "0.0.0.0")
BACKEND_PORT: int = int(os.getenv("BACKEND_PORT", "8000"))

# Maximum rows to load into memory for responsive search and aspect mining.
# Set to 0 or negative for unlimited (full file). Default is 200,000 rows.
DATASET_MAX_ROWS: int = int(os.getenv("DATASET_MAX_ROWS", "200000"))

# CORS allowed origins (default allows all for local & development previews)
CORS_ORIGINS: list[str] = ["*"]
