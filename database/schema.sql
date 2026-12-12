-- ============================================================================
-- InsightLens MySQL 8 Normalized Schema (UTF8MB4 for Multilingual + Emoji)
-- Tables: workspaces, datasets, reviews, review_analysis,
--         processing_jobs, actions, model_evaluations, app_settings
-- ============================================================================
CREATE DATABASE IF NOT EXISTS insightlens
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE insightlens;

-- 1. Workspaces
CREATE TABLE IF NOT EXISTS workspaces (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO workspaces (id, name, description)
VALUES ('ws-default', 'Default Workspace', 'Primary InsightLens customer feedback intelligence workspace');

-- 2. Datasets
CREATE TABLE IF NOT EXISTS datasets (
  id VARCHAR(64) PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL DEFAULT 'ws-default',
  name VARCHAR(255) NOT NULL,
  filename VARCHAR(255) NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  domain VARCHAR(64) NOT NULL DEFAULT 'auto',
  row_count INT NOT NULL DEFAULT 0,
  valid_row_count INT NOT NULL DEFAULT 0,
  invalid_row_count INT NOT NULL DEFAULT 0,
  duplicate_row_count INT NOT NULL DEFAULT 0,
  skipped_unchanged_count INT NOT NULL DEFAULT 0,
  has_timestamps BOOLEAN NOT NULL DEFAULT FALSE,
  date_range_start DATE NULL,
  date_range_end DATE NULL,
  column_mapping_json JSON NULL,
  columns_detected_json JSON NULL,
  languages_json JSON NULL,
  product_count INT NOT NULL DEFAULT 0,
  analysis_engine VARCHAR(64) NOT NULL,
  status ENUM('queued', 'processing', 'paused', 'ready', 'cancelled', 'failed') NOT NULL DEFAULT 'queued',
  notes TEXT NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_datasets_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  INDEX idx_datasets_workspace (workspace_id),
  INDEX idx_datasets_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Reviews (stores normalized text, SHA-256 hash for incremental processing, overall prediction & model_version)
CREATE TABLE IF NOT EXISTS reviews (
  id VARCHAR(64) PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL DEFAULT 'ws-default',
  dataset_id VARCHAR(64) NOT NULL,
  external_id VARCHAR(128) NULL,
  product_id VARCHAR(128) NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  category VARCHAR(128) NOT NULL DEFAULT 'General',
  brand VARCHAR(128) NULL,
  source VARCHAR(128) NOT NULL DEFAULT 'CSV Upload',
  review_date DATE NULL,
  has_real_timestamp BOOLEAN NOT NULL DEFAULT FALSE,
  rating DECIMAL(3,2) NULL,
  original_text MEDIUMTEXT NOT NULL,
  normalized_text MEDIUMTEXT NOT NULL,
  language_code VARCHAR(16) NOT NULL,
  language_name VARCHAR(64) NOT NULL,
  is_code_mixed BOOLEAN NOT NULL DEFAULT FALSE,
  overall_sentiment ENUM('positive', 'neutral', 'negative', 'mixed') NOT NULL,
  overall_score DECIMAL(5,3) NOT NULL DEFAULT 0,
  overall_confidence DECIMAL(5,3) NOT NULL DEFAULT 0,
  primary_emotion VARCHAR(32) NOT NULL DEFAULT 'Unknown',
  emotion_confidence DECIMAL(5,3) NOT NULL DEFAULT 0,
  emotion_uncertain BOOLEAN NOT NULL DEFAULT TRUE,
  emotion_scores_json JSON NULL,
  has_rating_mismatch BOOLEAN NOT NULL DEFAULT FALSE,
  mismatch_explanation TEXT NULL,
  analysis_engine VARCHAR(64) NOT NULL,
  model_version VARCHAR(64) NOT NULL,
  verified_purchase BOOLEAN NULL,
  location VARCHAR(128) NULL,
  is_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
  text_hash CHAR(64) NOT NULL,
  processed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reviews_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  -- Performance indexes for 100k+ review dashboards
  INDEX idx_reviews_dataset_product (dataset_id, product_id),
  INDEX idx_reviews_dataset_date (dataset_id, review_date),
  INDEX idx_reviews_dataset_lang (dataset_id, language_code),
  INDEX idx_reviews_dataset_sentiment (dataset_id, overall_sentiment),
  INDEX idx_reviews_dataset_emotion (dataset_id, primary_emotion),
  INDEX idx_reviews_hash_version (dataset_id, text_hash, model_version),
  INDEX idx_reviews_global_hash (text_hash, model_version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Review Analysis (granular per-aspect predictions: aspect, sentiment, emotion, confidence, model_version)
CREATE TABLE IF NOT EXISTS review_analysis (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL DEFAULT 'ws-default',
  dataset_id VARCHAR(64) NOT NULL,
  review_id VARCHAR(64) NOT NULL,
  aspect VARCHAR(128) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'general',
  domain VARCHAR(64) NOT NULL DEFAULT 'auto',
  matched_term VARCHAR(128) NOT NULL,
  clause_text TEXT NOT NULL,
  sentiment ENUM('positive', 'neutral', 'negative') NOT NULL,
  score DECIMAL(5,3) NOT NULL DEFAULT 0,
  emotion VARCHAR(32) NOT NULL DEFAULT 'Unknown',
  confidence DECIMAL(5,3) NOT NULL DEFAULT 0,
  evidence_start INT NOT NULL DEFAULT 0,
  evidence_end INT NOT NULL DEFAULT 0,
  opinions_json JSON NULL,
  is_discovered BOOLEAN NOT NULL DEFAULT FALSE,
  method VARCHAR(64) NOT NULL,
  model_version VARCHAR(64) NOT NULL,
  uses_star_rating BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ra_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_ra_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  CONSTRAINT fk_ra_review FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE CASCADE,
  -- Performance indexes for aspect aggregations & drill-downs at 100k+ scale
  INDEX idx_ra_dataset_aspect (dataset_id, aspect, sentiment),
  INDEX idx_ra_dataset_emotion (dataset_id, emotion),
  INDEX idx_ra_review (review_id),
  INDEX idx_ra_model_version (model_version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Processing Jobs (resumable batched background uploads)
CREATE TABLE IF NOT EXISTS processing_jobs (
  id VARCHAR(64) PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL DEFAULT 'ws-default',
  dataset_id VARCHAR(64) NOT NULL,
  status ENUM('queued', 'running', 'paused', 'completed', 'cancelled', 'failed') NOT NULL DEFAULT 'queued',
  total_rows INT NOT NULL DEFAULT 0,
  processed_rows INT NOT NULL DEFAULT 0,
  skipped_unchanged_rows INT NOT NULL DEFAULT 0,
  error_count INT NOT NULL DEFAULT 0,
  batch_size INT NOT NULL DEFAULT 250,
  last_offset INT NOT NULL DEFAULT 0,
  rows_per_sec DECIMAL(10,2) NOT NULL DEFAULT 0,
  eta_seconds INT NULL,
  error_log_json JSON NULL,
  staging_file_path VARCHAR(512) NULL,
  domain VARCHAR(64) NOT NULL DEFAULT 'auto',
  column_mapping_json JSON NULL,
  model_version VARCHAR(64) NOT NULL,
  message TEXT NULL,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  CONSTRAINT fk_jobs_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_jobs_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  INDEX idx_jobs_status (status),
  INDEX idx_jobs_dataset (dataset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Actions (Decision Centre action tracking tied to aspects/recommendations)
CREATE TABLE IF NOT EXISTS actions (
  id VARCHAR(64) PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL DEFAULT 'ws-default',
  dataset_id VARCHAR(64) NULL,
  recommendation_id VARCHAR(128) NULL,
  title VARCHAR(255) NOT NULL,
  aspect VARCHAR(128) NULL,
  product_name VARCHAR(255) NULL,
  priority ENUM('Critical', 'High', 'Medium', 'Low') NOT NULL DEFAULT 'Medium',
  status ENUM('open', 'in_progress', 'resolved', 'dismissed') NOT NULL DEFAULT 'open',
  owner VARCHAR(128) NULL,
  due_date DATE NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_actions_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_actions_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE SET NULL,
  INDEX idx_actions_status (status),
  INDEX idx_actions_dataset (dataset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Model Evaluations (genuine ground-truth benchmark results only)
CREATE TABLE IF NOT EXISTS model_evaluations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL DEFAULT 'ws-default',
  dataset_name VARCHAR(255) NOT NULL,
  task ENUM('sentiment', 'aspect_sentiment', 'emotion') NOT NULL,
  sample_count INT NOT NULL,
  accuracy DECIMAL(6,4) NOT NULL,
  macro_precision DECIMAL(6,4) NOT NULL,
  macro_recall DECIMAL(6,4) NOT NULL,
  macro_f1 DECIMAL(6,4) NOT NULL,
  weighted_f1 DECIMAL(6,4) NOT NULL,
  per_class_json JSON NOT NULL,
  confusion_matrix_json JSON NOT NULL,
  misclassified_json JSON NOT NULL,
  engine_used VARCHAR(64) NOT NULL,
  model_version VARCHAR(64) NOT NULL,
  evaluated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_evals_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  INDEX idx_evals_version (model_version),
  INDEX idx_evals_task (task)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. App Settings
CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  setting_value_json JSON NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
