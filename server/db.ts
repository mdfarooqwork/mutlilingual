import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
import { MODEL_VERSION } from './nlpEngine.ts';
import type {
  ActionItem,
  AnalysisEngine,
  AppSettings,
  AspectMention,
  DatasetRecord,
  DbStatus,
  EmotionLabel,
  EvaluationMetrics,
  FilterParams,
  ProcessingJob,
  ReviewRecord,
  TaxonomyDomain,
} from './types.ts';

// ---------------------------------------------------------------------------
// Unified Relational SQL Persistence Layer
// Primary: Real MySQL 8 via mysql2/promise (when MYSQL_HOST is reachable)
// Fallback: Real disk-persisted SQLite via Node 22 node:sqlite (data/insightlens.db)
// Zero in-memory storage of datasets, reviews, predictions, jobs, or evaluations.
// ---------------------------------------------------------------------------

export const DEFAULT_WORKSPACE_ID = 'ws-default';
export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const STAGING_DIR = path.join(DATA_DIR, 'staging');
const SQLITE_PATH = path.join(DATA_DIR, 'insightlens.db');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(STAGING_DIR)) fs.mkdirSync(STAGING_DIR, { recursive: true });

export function hashReviewText(productName: string, normalizedText: string): string {
  return crypto
    .createHash('sha256')
    .update(`${productName.trim().toLowerCase()}::${normalizedText.trim().toLowerCase()}`)
    .digest('hex');
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'object') return raw as T;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function toDateOnly(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const s = String(val);
  return s.length >= 10 ? s.slice(0, 10) : null;
}

// SQLite wrapper interface (minimal typed subset for Node 22 built-in node:sqlite)
interface SqliteStmt {
  run: (...params: unknown[]) => { changes: number; lastInsertRowid: number | bigint };
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Record<string, unknown>[];
}
interface SqliteDb {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStmt;
  close: () => void;
}

const SQLITE_SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS datasets (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL DEFAULT 'ws-default',
  name TEXT NOT NULL,
  filename TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  domain TEXT NOT NULL DEFAULT 'auto',
  row_count INTEGER NOT NULL DEFAULT 0,
  valid_row_count INTEGER NOT NULL DEFAULT 0,
  invalid_row_count INTEGER NOT NULL DEFAULT 0,
  duplicate_row_count INTEGER NOT NULL DEFAULT 0,
  skipped_unchanged_count INTEGER NOT NULL DEFAULT 0,
  has_timestamps INTEGER NOT NULL DEFAULT 0,
  date_range_start TEXT,
  date_range_end TEXT,
  column_mapping_json TEXT,
  columns_detected_json TEXT,
  languages_json TEXT,
  product_count INTEGER NOT NULL DEFAULT 0,
  analysis_engine TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  notes TEXT,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL DEFAULT 'ws-default',
  dataset_id TEXT NOT NULL,
  external_id TEXT,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  brand TEXT,
  source TEXT NOT NULL DEFAULT 'CSV Upload',
  review_date TEXT,
  has_real_timestamp INTEGER NOT NULL DEFAULT 0,
  rating REAL,
  original_text TEXT NOT NULL,
  normalized_text TEXT NOT NULL,
  language_code TEXT NOT NULL,
  language_name TEXT NOT NULL,
  is_code_mixed INTEGER NOT NULL DEFAULT 0,
  overall_sentiment TEXT NOT NULL,
  overall_score REAL NOT NULL DEFAULT 0,
  overall_confidence REAL NOT NULL DEFAULT 0,
  primary_emotion TEXT NOT NULL DEFAULT 'Unknown',
  emotion_confidence REAL NOT NULL DEFAULT 0,
  emotion_uncertain INTEGER NOT NULL DEFAULT 1,
  emotion_scores_json TEXT,
  has_rating_mismatch INTEGER NOT NULL DEFAULT 0,
  mismatch_explanation TEXT,
  analysis_engine TEXT NOT NULL,
  model_version TEXT NOT NULL,
  verified_purchase INTEGER,
  location TEXT,
  is_duplicate INTEGER NOT NULL DEFAULT 0,
  text_hash TEXT NOT NULL,
  processed_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_reviews_dataset_product ON reviews(dataset_id, product_id);
CREATE INDEX IF NOT EXISTS idx_reviews_dataset_date ON reviews(dataset_id, review_date);
CREATE INDEX IF NOT EXISTS idx_reviews_dataset_lang ON reviews(dataset_id, language_code);
CREATE INDEX IF NOT EXISTS idx_reviews_dataset_sentiment ON reviews(dataset_id, overall_sentiment);
CREATE INDEX IF NOT EXISTS idx_reviews_dataset_emotion ON reviews(dataset_id, primary_emotion);
CREATE INDEX IF NOT EXISTS idx_reviews_hash_version ON reviews(dataset_id, text_hash, model_version);
CREATE INDEX IF NOT EXISTS idx_reviews_global_hash ON reviews(text_hash, model_version);

CREATE TABLE IF NOT EXISTS review_analysis (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id TEXT NOT NULL DEFAULT 'ws-default',
  dataset_id TEXT NOT NULL,
  review_id TEXT NOT NULL,
  aspect TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  domain TEXT NOT NULL DEFAULT 'auto',
  matched_term TEXT NOT NULL,
  clause_text TEXT NOT NULL,
  sentiment TEXT NOT NULL,
  score REAL NOT NULL DEFAULT 0,
  emotion TEXT NOT NULL DEFAULT 'Unknown',
  confidence REAL NOT NULL DEFAULT 0,
  evidence_start INTEGER NOT NULL DEFAULT 0,
  evidence_end INTEGER NOT NULL DEFAULT 0,
  opinions_json TEXT,
  is_discovered INTEGER NOT NULL DEFAULT 0,
  method TEXT NOT NULL,
  model_version TEXT NOT NULL,
  uses_star_rating INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ra_dataset_aspect ON review_analysis(dataset_id, aspect, sentiment);
CREATE INDEX IF NOT EXISTS idx_ra_dataset_emotion ON review_analysis(dataset_id, emotion);
CREATE INDEX IF NOT EXISTS idx_ra_review ON review_analysis(review_id);
CREATE INDEX IF NOT EXISTS idx_ra_model_version ON review_analysis(model_version);

CREATE TABLE IF NOT EXISTS processing_jobs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL DEFAULT 'ws-default',
  dataset_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  total_rows INTEGER NOT NULL DEFAULT 0,
  processed_rows INTEGER NOT NULL DEFAULT 0,
  skipped_unchanged_rows INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  batch_size INTEGER NOT NULL DEFAULT 250,
  last_offset INTEGER NOT NULL DEFAULT 0,
  rows_per_sec REAL NOT NULL DEFAULT 0,
  eta_seconds INTEGER,
  error_log_json TEXT,
  staging_file_path TEXT,
  domain TEXT NOT NULL DEFAULT 'auto',
  column_mapping_json TEXT,
  model_version TEXT NOT NULL,
  message TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON processing_jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_dataset ON processing_jobs(dataset_id);

CREATE TABLE IF NOT EXISTS actions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL DEFAULT 'ws-default',
  dataset_id TEXT,
  recommendation_id TEXT,
  title TEXT NOT NULL,
  aspect TEXT,
  product_name TEXT,
  priority TEXT NOT NULL DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'open',
  owner TEXT,
  due_date TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_actions_status ON actions(status);

CREATE TABLE IF NOT EXISTS model_evaluations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id TEXT NOT NULL DEFAULT 'ws-default',
  dataset_name TEXT NOT NULL,
  task TEXT NOT NULL,
  sample_count INTEGER NOT NULL,
  accuracy REAL NOT NULL,
  macro_precision REAL NOT NULL,
  macro_recall REAL NOT NULL,
  macro_f1 REAL NOT NULL,
  weighted_f1 REAL NOT NULL,
  per_class_json TEXT NOT NULL,
  confusion_matrix_json TEXT NOT NULL,
  misclassified_json TEXT NOT NULL,
  engine_used TEXT NOT NULL,
  model_version TEXT NOT NULL,
  evaluated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

// Suppress ONLY the Node.js ExperimentalWarning emitted by node:sqlite.
// All other warnings continue to print normally.
const origEmitWarning = process.emitWarning.bind(process);
process.emitWarning = ((warning: string | Error, ...args: unknown[]) => {
  const name = typeof warning === 'object' && warning !== null ? warning.name : args[0];
  const msg = typeof warning === 'string' ? warning : warning?.message ?? '';
  if (name === 'ExperimentalWarning' && /SQLite is an experimental feature/i.test(msg)) {
    return;
  }
  return (origEmitWarning as (...a: unknown[]) => void)(warning, ...args);
}) as typeof process.emitWarning;

class DatabaseManager {
  driver: 'mysql' | 'sqlite_fallback' = 'sqlite_fallback';
  requestedClient: 'mysql' | 'sqlite' | 'auto' = 'auto';
  fallbackReason: string | null = null;
  mysqlPool: Pool | null = null;
  sqlite: SqliteDb | null = null;
  initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;

    const rawClient = (process.env.DB_CLIENT || 'auto').trim().toLowerCase();
    this.requestedClient =
      rawClient === 'mysql' ? 'mysql' : rawClient === 'sqlite' ? 'sqlite' : 'auto';

    const host = process.env.MYSQL_HOST?.trim();
    const user = process.env.MYSQL_USER?.trim();
    const password = process.env.MYSQL_PASSWORD ?? '';
    const database = process.env.MYSQL_DATABASE?.trim() || 'insightlens';
    const port = Number(process.env.MYSQL_PORT || 3306);

    if (this.requestedClient === 'sqlite') {
      this.fallbackReason = 'DB_CLIENT is explicitly set to "sqlite".';
    } else if (!host || !user) {
      this.fallbackReason = 'MYSQL_HOST and/or MYSQL_USER environment variables are not configured.';
    } else {
      try {
        const pool = mysql.createPool({
          host,
          port,
          user,
          password,
          database,
          charset: 'utf8mb4',
          waitForConnections: true,
          connectionLimit: 10,
          queueLimit: 0,
          connectTimeout: Number(process.env.MYSQL_CONNECT_TIMEOUT_MS || 10000),
          // Hosted MySQL (Aiven, TiDB Cloud, PlanetScale-compatible, etc.) requires TLS.
          // MYSQL_SSL=true enables it; MYSQL_SSL_CA may hold the provider's CA certificate (PEM text).
          ...(String(process.env.MYSQL_SSL || '').toLowerCase() === 'true'
            ? {
                ssl: {
                  minVersion: 'TLSv1.2',
                  rejectUnauthorized: true,
                  ...(process.env.MYSQL_SSL_CA ? { ca: process.env.MYSQL_SSL_CA.replace(/\\n/g, '\n') } : {}),
                },
              }
            : {}),
        });
        await pool.query('SELECT 1');
        this.mysqlPool = pool;
        this.driver = 'mysql';
        this.fallbackReason = null;
        await this.ensureMysqlSchema();
        this.initialized = true;
        console.log(`[DB] Active database: MySQL (${host}:${port}/${database}) [DB_CLIENT=${this.requestedClient}]`);
        return;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        this.fallbackReason = `MySQL connection failed (${errMsg}).`;
      }
    }

    // Use Node 22 built-in node:sqlite (real disk persistence across restarts)
    const sqliteMod = (await import('node:sqlite' as string)) as {
      DatabaseSync: new (filePath: string) => SqliteDb;
    };
    this.sqlite = new sqliteMod.DatabaseSync(SQLITE_PATH);
    this.sqlite.exec(SQLITE_SCHEMA);
    this.sqlite
      .prepare('INSERT OR IGNORE INTO workspaces (id, name, description) VALUES (?, ?, ?)')
      .run(
        DEFAULT_WORKSPACE_ID,
        'Default Workspace',
        'Primary InsightLens customer feedback intelligence workspace'
      );
    this.driver = 'sqlite_fallback';
    this.initialized = true;
    console.log(
      `[DB] Active database: SQLite (${SQLITE_PATH}) [DB_CLIENT=${this.requestedClient}] — MySQL not used because: ${this.fallbackReason}`
    );
  }

  private async ensureMysqlSchema(): Promise<void> {
    if (!this.mysqlPool) return;
    const schemaPath = path.resolve(process.cwd(), 'database', 'schema.sql');
    if (!fs.existsSync(schemaPath)) return;
    const sql = fs.readFileSync(schemaPath, 'utf-8');
    // Execute CREATE/INSERT statements safely one by one (skip CREATE DATABASE / USE)
    const statements = sql
      .split(/;\s*\n/)
      .map((s) => s.trim())
      .filter((s) => s && !/^--/.test(s) && !/^(CREATE DATABASE|USE)\b/i.test(s));
    for (const stmt of statements) {
      await this.mysqlPool.query(stmt);
    }
  }

  // Generic parameterized query helpers
  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    await this.init();
    if (this.driver === 'mysql' && this.mysqlPool) {
      const [rows] = await this.mysqlPool.query<RowDataPacket[]>(sql, params);
      return rows as unknown as T[];
    }
    const stmt = this.sqlite!.prepare(sql);
    return stmt.all(...(params as unknown[])) as T[];
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    await this.init();
    if (this.driver === 'mysql' && this.mysqlPool) {
      const [res] = await this.mysqlPool.execute(sql, params as never[]);
      const affected = (res as { affectedRows?: number }).affectedRows ?? 0;
      return { changes: affected };
    }
    const stmt = this.sqlite!.prepare(sql);
    const res = stmt.run(...(params as unknown[]));
    return { changes: res.changes };
  }

  async getStatus(): Promise<DbStatus> {
    await this.init();
    const tables = [
      'workspaces',
      'datasets',
      'reviews',
      'review_analysis',
      'processing_jobs',
      'actions',
      'model_evaluations',
    ] as const;

    const counts: Record<string, number> = {};
    for (const t of tables) {
      const rows = await this.query<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM ${t}`);
      counts[t] = Number(rows[0]?.cnt ?? 0);
    }

    const mysqlConfigured = Boolean(process.env.MYSQL_HOST && process.env.MYSQL_USER);
    return {
      driver: this.driver,
      driverLabel:
        this.driver === 'mysql'
          ? `MySQL 8 (${process.env.MYSQL_HOST}:${process.env.MYSQL_PORT || 3306}/${process.env.MYSQL_DATABASE || 'insightlens'})`
          : 'SQLite Disk Persistence (data/insightlens.db)',
      requestedClient: this.requestedClient,
      fallbackReason: this.fallbackReason,
      persistent: true,
      database:
        this.driver === 'mysql'
          ? process.env.MYSQL_DATABASE || 'insightlens'
          : 'data/insightlens.db',
      mysqlConfigured,
      tableCounts: counts as DbStatus['tableCounts'],
    };
  }

  // -------------------------------------------------------------------------
  // Settings & Active Dataset ID
  // -------------------------------------------------------------------------
  async getSetting<T>(key: string, fallback: T): Promise<T> {
    const rows = await this.query<{ setting_value_json: string }>(
      'SELECT setting_value_json FROM app_settings WHERE setting_key = ?',
      [key]
    );
    if (rows.length === 0) return fallback;
    return safeJsonParse<T>(rows[0].setting_value_json, fallback);
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    const json = JSON.stringify(value);
    if (this.driver === 'mysql') {
      await this.execute(
        'INSERT INTO app_settings (setting_key, setting_value_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value_json = VALUES(setting_value_json)',
        [key, json]
      );
    } else {
      await this.execute(
        'INSERT INTO app_settings (setting_key, setting_value_json, updated_at) VALUES (?, ?, datetime(\'now\')) ON CONFLICT(setting_key) DO UPDATE SET setting_value_json = excluded.setting_value_json, updated_at = datetime(\'now\')',
        [key, json]
      );
    }
  }

  async getAppSettings(): Promise<AppSettings> {
    const defaults: AppSettings = {
      theme: 'dark',
      defaultDomain: 'auto',
      minMentionsForRecommendation: 3,
      confidenceThreshold: 0.45,
      fastApiUrl: process.env.FASTAPI_NLP_URL || 'http://localhost:8000',
      fastApiConnected: false,
      activeEngine: 'express_hybrid_clause_absa',
      mysqlConfigured: Boolean(process.env.MYSQL_HOST && process.env.MYSQL_USER),
    };
    const stored = await this.getSetting<Partial<AppSettings>>('app_settings', {});
    const status = await this.getStatus();
    return {
      ...defaults,
      ...stored,
      mysqlConfigured: status.mysqlConfigured,
      dbDriver: status.driver,
      dbDriverLabel: status.driverLabel,
    };
  }

  async getActiveDatasetId(): Promise<string | null> {
    const id = await this.getSetting<string | null>('active_dataset_id', null);
    if (id) {
      const exists = await this.query<{ id: string }>('SELECT id FROM datasets WHERE id = ?', [id]);
      if (exists.length > 0) return id;
    }
    const latest = await this.query<{ id: string }>(
      'SELECT id FROM datasets ORDER BY uploaded_at DESC LIMIT 1'
    );
    return latest[0]?.id ?? null;
  }

  async setActiveDatasetId(id: string | null): Promise<void> {
    await this.setSetting('active_dataset_id', id);
  }

  // -------------------------------------------------------------------------
  // Datasets
  // -------------------------------------------------------------------------
  private mapDataset(row: Record<string, unknown>): DatasetRecord {
    return {
      id: String(row.id),
      workspaceId: String(row.workspace_id || DEFAULT_WORKSPACE_ID),
      name: String(row.name),
      filename: String(row.filename),
      isDemo: Boolean(row.is_demo),
      domain: (row.domain as TaxonomyDomain) || 'auto',
      uploadedAt: toIsoString(row.uploaded_at),
      rowCount: Number(row.row_count ?? 0),
      validRowCount: Number(row.valid_row_count ?? 0),
      invalidRowCount: Number(row.invalid_row_count ?? 0),
      duplicateRowCount: Number(row.duplicate_row_count ?? 0),
      skippedUnchangedCount: Number(row.skipped_unchanged_count ?? 0),
      hasTimestamps: Boolean(row.has_timestamps),
      dateRangeStart: toDateOnly(row.date_range_start),
      dateRangeEnd: toDateOnly(row.date_range_end),
      productCount: Number(row.product_count ?? 0),
      languages: safeJsonParse<string[]>(row.languages_json, []),
      columnsDetected: safeJsonParse<string[]>(row.columns_detected_json, []),
      columnMapping: safeJsonParse<Record<string, string | null>>(row.column_mapping_json, {}),
      analysisEngine: (row.analysis_engine as AnalysisEngine) || 'express_hybrid_clause_absa',
      status: (row.status as DatasetRecord['status']) || 'ready',
      notes: String(row.notes ?? ''),
    };
  }

  async listDatasets(): Promise<DatasetRecord[]> {
    const rows = await this.query('SELECT * FROM datasets ORDER BY uploaded_at DESC');
    return rows.map((r) => this.mapDataset(r));
  }

  async getDataset(id: string): Promise<DatasetRecord | null> {
    const rows = await this.query('SELECT * FROM datasets WHERE id = ?', [id]);
    return rows.length > 0 ? this.mapDataset(rows[0]) : null;
  }

  async insertDataset(ds: DatasetRecord): Promise<void> {
    await this.execute(
      `INSERT INTO datasets (
        id, workspace_id, name, filename, is_demo, domain, row_count, valid_row_count,
        invalid_row_count, duplicate_row_count, skipped_unchanged_count, has_timestamps,
        date_range_start, date_range_end, column_mapping_json, columns_detected_json,
        languages_json, product_count, analysis_engine, status, notes, uploaded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ds.id,
        ds.workspaceId || DEFAULT_WORKSPACE_ID,
        ds.name,
        ds.filename,
        ds.isDemo ? 1 : 0,
        ds.domain,
        ds.rowCount,
        ds.validRowCount,
        ds.invalidRowCount,
        ds.duplicateRowCount,
        ds.skippedUnchangedCount ?? 0,
        ds.hasTimestamps ? 1 : 0,
        ds.dateRangeStart,
        ds.dateRangeEnd,
        JSON.stringify(ds.columnMapping),
        JSON.stringify(ds.columnsDetected),
        JSON.stringify(ds.languages),
        ds.productCount,
        ds.analysisEngine,
        ds.status,
        ds.notes,
        ds.uploadedAt,
      ]
    );
  }

  async refreshDatasetStats(datasetId: string, status?: DatasetRecord['status']): Promise<void> {
    const agg = await this.query<{
      valid_cnt: number;
      dup_cnt: number;
      prod_cnt: number;
      min_date: string | null;
      max_date: string | null;
    }>(
      `SELECT
        COUNT(*) AS valid_cnt,
        SUM(CASE WHEN is_duplicate = 1 THEN 1 ELSE 0 END) AS dup_cnt,
        COUNT(DISTINCT product_id) AS prod_cnt,
        MIN(review_date) AS min_date,
        MAX(review_date) AS max_date
       FROM reviews WHERE dataset_id = ?`,
      [datasetId]
    );
    const langs = await this.query<{ language_name: string }>(
      'SELECT DISTINCT language_name FROM reviews WHERE dataset_id = ? ORDER BY language_name',
      [datasetId]
    );
    const a = agg[0] ?? { valid_cnt: 0, dup_cnt: 0, prod_cnt: 0, min_date: null, max_date: null };
    const langList = langs.map((l) => l.language_name);

    await this.execute(
      `UPDATE datasets SET
        valid_row_count = ?,
        duplicate_row_count = ?,
        product_count = ?,
        has_timestamps = ?,
        date_range_start = ?,
        date_range_end = ?,
        languages_json = ?
        ${status ? ', status = ?' : ''}
       WHERE id = ?`,
      status
        ? [
            Number(a.valid_cnt ?? 0),
            Number(a.dup_cnt ?? 0),
            Number(a.prod_cnt ?? 0),
            a.min_date ? 1 : 0,
            toDateOnly(a.min_date),
            toDateOnly(a.max_date),
            JSON.stringify(langList),
            status,
            datasetId,
          ]
        : [
            Number(a.valid_cnt ?? 0),
            Number(a.dup_cnt ?? 0),
            Number(a.prod_cnt ?? 0),
            a.min_date ? 1 : 0,
            toDateOnly(a.min_date),
            toDateOnly(a.max_date),
            JSON.stringify(langList),
            datasetId,
          ]
    );
  }

  async deleteDataset(id: string): Promise<boolean> {
    const existing = await this.getDataset(id);
    if (!existing) return false;
    // Cascade deletes reviews, review_analysis, processing_jobs
    await this.execute('DELETE FROM review_analysis WHERE dataset_id = ?', [id]);
    await this.execute('DELETE FROM reviews WHERE dataset_id = ?', [id]);
    await this.execute('DELETE FROM processing_jobs WHERE dataset_id = ?', [id]);
    await this.execute('DELETE FROM datasets WHERE id = ?', [id]);
    const active = await this.getActiveDatasetId();
    if (active === id) {
      const remaining = await this.listDatasets();
      await this.setActiveDatasetId(remaining[0]?.id ?? null);
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Incremental Hash Lookup (only reprocess new or changed reviews)
  // -------------------------------------------------------------------------
  async findCachedAnalysisByHash(
    textHash: string,
    modelVersion: string
  ): Promise<{ review: Record<string, unknown>; analyses: Record<string, unknown>[] } | null> {
    const rows = await this.query(
      'SELECT * FROM reviews WHERE text_hash = ? AND model_version = ? LIMIT 1',
      [textHash, modelVersion]
    );
    if (rows.length === 0) return null;
    const rev = rows[0];
    const analyses = await this.query('SELECT * FROM review_analysis WHERE review_id = ?', [
      rev.id,
    ]);
    return { review: rev, analyses };
  }

  // -------------------------------------------------------------------------
  // Insert Review + Granular review_analysis rows
  // -------------------------------------------------------------------------
  async insertReviewWithAnalysis(
    review: ReviewRecord & { textHash: string; mismatchExplanation?: string | null }
  ): Promise<void> {
    if (this.driver === 'mysql') {
      await this.execute(
        `INSERT INTO reviews (
          id, workspace_id, dataset_id, external_id, product_id, product_name, category, brand, source,
          review_date, has_real_timestamp, rating, original_text, normalized_text,
          language_code, language_name, is_code_mixed, overall_sentiment, overall_score,
          overall_confidence, primary_emotion, emotion_confidence, emotion_uncertain,
          emotion_scores_json, has_rating_mismatch, mismatch_explanation, analysis_engine,
          model_version, verified_purchase, location, is_duplicate, text_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          overall_sentiment = VALUES(overall_sentiment),
          overall_score = VALUES(overall_score),
          overall_confidence = VALUES(overall_confidence),
          primary_emotion = VALUES(primary_emotion),
          model_version = VALUES(model_version),
          text_hash = VALUES(text_hash)`,
        [
          review.id,
          DEFAULT_WORKSPACE_ID,
          review.datasetId,
          review.externalId,
          review.productId,
          review.productName,
          review.category,
          review.brand,
          review.source,
          review.reviewDate,
          review.hasRealTimestamp ? 1 : 0,
          review.rating,
          review.originalText,
          review.normalizedText,
          review.languageCode,
          review.languageName,
          review.isCodeMixed ? 1 : 0,
          review.overallSentiment,
          review.overallScore,
          review.overallConfidence,
          review.primaryEmotion,
          review.emotionConfidence,
          review.emotionUncertain ? 1 : 0,
          JSON.stringify(review.emotionScores),
          review.hasRatingMismatch ? 1 : 0,
          review.mismatchExplanation ?? null,
          review.analysisEngine,
          review.modelVersion,
          review.verifiedPurchase === null ? null : review.verifiedPurchase ? 1 : 0,
          review.location,
          review.isDuplicate ? 1 : 0,
          review.textHash,
        ]
      );
    } else {
      await this.execute(
        `INSERT OR REPLACE INTO reviews (
          id, workspace_id, dataset_id, external_id, product_id, product_name, category, brand, source,
          review_date, has_real_timestamp, rating, original_text, normalized_text,
          language_code, language_name, is_code_mixed, overall_sentiment, overall_score,
          overall_confidence, primary_emotion, emotion_confidence, emotion_uncertain,
          emotion_scores_json, has_rating_mismatch, mismatch_explanation, analysis_engine,
          model_version, verified_purchase, location, is_duplicate, text_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          review.id,
          DEFAULT_WORKSPACE_ID,
          review.datasetId,
          review.externalId,
          review.productId,
          review.productName,
          review.category,
          review.brand,
          review.source,
          review.reviewDate,
          review.hasRealTimestamp ? 1 : 0,
          review.rating,
          review.originalText,
          review.normalizedText,
          review.languageCode,
          review.languageName,
          review.isCodeMixed ? 1 : 0,
          review.overallSentiment,
          review.overallScore,
          review.overallConfidence,
          review.primaryEmotion,
          review.emotionConfidence,
          review.emotionUncertain ? 1 : 0,
          JSON.stringify(review.emotionScores),
          review.hasRatingMismatch ? 1 : 0,
          review.mismatchExplanation ?? null,
          review.analysisEngine,
          review.modelVersion,
          review.verifiedPurchase === null ? null : review.verifiedPurchase ? 1 : 0,
          review.location,
          review.isDuplicate ? 1 : 0,
          review.textHash,
        ]
      );
      await this.execute('DELETE FROM review_analysis WHERE review_id = ?', [review.id]);
    }

    for (const m of review.aspects) {
      await this.execute(
        `INSERT INTO review_analysis (
          workspace_id, dataset_id, review_id, aspect, category, domain, matched_term,
          clause_text, sentiment, score, emotion, confidence, evidence_start, evidence_end,
          opinions_json, is_discovered, method, model_version, uses_star_rating
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          DEFAULT_WORKSPACE_ID,
          review.datasetId,
          review.id,
          m.aspect,
          m.category,
          m.domain,
          m.matchedTerm,
          m.clauseText,
          m.sentiment,
          m.score,
          review.primaryEmotion,
          m.confidence,
          m.evidenceStart,
          m.evidenceEnd,
          JSON.stringify(m.opinions),
          m.isDiscovered ? 1 : 0,
          m.method,
          review.modelVersion,
        ]
      );
    }
  }

  // -------------------------------------------------------------------------
  // Query Filtered Reviews (indexed SQL WHERE clauses!)
  // -------------------------------------------------------------------------
  async getFilteredReviews(filters: FilterParams): Promise<ReviewRecord[]> {
    const datasetId = filters.datasetId || (await this.getActiveDatasetId());
    if (!datasetId) return [];

    const clauses: string[] = ['r.dataset_id = ?'];
    const params: unknown[] = [datasetId];

    if (filters.productId && filters.productId !== 'all') {
      clauses.push('(r.product_id = ? OR r.product_name = ?)');
      params.push(filters.productId, filters.productId);
    }
    if (filters.category && filters.category !== 'all') {
      clauses.push('LOWER(r.category) = LOWER(?)');
      params.push(filters.category);
    }
    if (filters.language && filters.language !== 'all') {
      clauses.push('(r.language_code = ? OR LOWER(r.language_name) = LOWER(?))');
      params.push(filters.language, filters.language);
    }
    if (filters.sentiment && filters.sentiment !== 'all') {
      clauses.push('r.overall_sentiment = ?');
      params.push(filters.sentiment);
    }
    if (filters.emotion && filters.emotion !== 'all') {
      clauses.push('LOWER(r.primary_emotion) = LOWER(?)');
      params.push(filters.emotion);
    }
    if (filters.ratingMin !== undefined && !Number.isNaN(filters.ratingMin)) {
      clauses.push('r.rating >= ?');
      params.push(filters.ratingMin);
    }
    if (filters.ratingMax !== undefined && !Number.isNaN(filters.ratingMax)) {
      clauses.push('r.rating <= ?');
      params.push(filters.ratingMax);
    }
    if (filters.dateFrom) {
      clauses.push('r.review_date >= ?');
      params.push(filters.dateFrom);
    }
    if (filters.dateTo) {
      clauses.push('r.review_date <= ?');
      params.push(filters.dateTo);
    }
    if (filters.mismatchOnly) {
      clauses.push('r.has_rating_mismatch = 1');
    }
    if (filters.aspect && filters.aspect !== 'all') {
      clauses.push(
        'EXISTS (SELECT 1 FROM review_analysis ra2 WHERE ra2.review_id = r.id AND LOWER(ra2.aspect) = LOWER(?))'
      );
      params.push(filters.aspect);
    }
    if (filters.search && filters.search.trim().length > 0) {
      const like = `%${filters.search.trim().toLowerCase()}%`;
      clauses.push(
        '(LOWER(r.original_text) LIKE ? OR LOWER(r.product_name) LIKE ? OR EXISTS (SELECT 1 FROM review_analysis ra3 WHERE ra3.review_id = r.id AND (LOWER(ra3.aspect) LIKE ? OR LOWER(ra3.matched_term) LIKE ?)))'
      );
      params.push(like, like, like, like);
    }

    const reviewRows = await this.query<Record<string, unknown>>(
      `SELECT r.* FROM reviews r WHERE ${clauses.join(' AND ')}`,
      params
    );
    if (reviewRows.length === 0) return [];

    // Fetch review_analysis rows for matching dataset once and map by review_id (fast O(n) join)
    const analysisRows = await this.query<Record<string, unknown>>(
      'SELECT * FROM review_analysis WHERE dataset_id = ?',
      [datasetId]
    );
    const aspectMap = new Map<string, AspectMention[]>();
    for (const a of analysisRows) {
      const rid = String(a.review_id);
      const list = aspectMap.get(rid) ?? [];
      list.push({
        aspect: String(a.aspect),
        category: String(a.category),
        domain: String(a.domain),
        matchedTerm: String(a.matched_term),
        clauseText: String(a.clause_text),
        sentiment: a.sentiment as AspectMention['sentiment'],
        score: Number(a.score ?? 0),
        confidence: Number(a.confidence ?? 0),
        evidenceStart: Number(a.evidence_start ?? 0),
        evidenceEnd: Number(a.evidence_end ?? 0),
        opinions: safeJsonParse(a.opinions_json, []),
        isDiscovered: Boolean(a.is_discovered),
        method: String(a.method),
      });
      aspectMap.set(rid, list);
    }

    return reviewRows.map((r) => ({
      id: String(r.id),
      datasetId: String(r.dataset_id),
      externalId: r.external_id ? String(r.external_id) : null,
      productId: String(r.product_id),
      productName: String(r.product_name),
      category: String(r.category),
      brand: r.brand ? String(r.brand) : null,
      source: String(r.source),
      reviewDate: toDateOnly(r.review_date),
      hasRealTimestamp: Boolean(r.has_real_timestamp),
      rating: r.rating !== null && r.rating !== undefined ? Number(r.rating) : null,
      originalText: String(r.original_text),
      normalizedText: String(r.normalized_text),
      languageCode: String(r.language_code),
      languageName: String(r.language_name),
      isCodeMixed: Boolean(r.is_code_mixed),
      overallSentiment: r.overall_sentiment as ReviewRecord['overallSentiment'],
      overallScore: Number(r.overall_score ?? 0),
      overallConfidence: Number(r.overall_confidence ?? 0),
      primaryEmotion: (r.primary_emotion as EmotionLabel) || 'Unknown',
      emotionConfidence: Number(r.emotion_confidence ?? 0),
      emotionUncertain: Boolean(r.emotion_uncertain),
      emotionScores: safeJsonParse(r.emotion_scores_json, {
        Satisfaction: 0, Happiness: 0, Excitement: 0, Trust: 0,
        Frustration: 0, Anger: 0, Disappointment: 0, Sadness: 0,
        Confusion: 0, Fear: 0, Indifference: 0, Unknown: 1,
      }),
      aspects: aspectMap.get(String(r.id)) ?? [],
      hasRatingMismatch: Boolean(r.has_rating_mismatch),
      analysisEngine: (r.analysis_engine as AnalysisEngine) || 'express_hybrid_clause_absa',
      modelVersion: String(r.model_version || MODEL_VERSION),
      verifiedPurchase:
        r.verified_purchase === null || r.verified_purchase === undefined
          ? null
          : Boolean(r.verified_purchase),
      location: r.location ? String(r.location) : null,
      isDuplicate: Boolean(r.is_duplicate),
    }));
  }

  // -------------------------------------------------------------------------
  // Processing Jobs (pause / resume / cancel / crash recovery)
  // -------------------------------------------------------------------------
  private mapJob(row: Record<string, unknown>): ProcessingJob {
    return {
      id: String(row.id),
      workspaceId: String(row.workspace_id || DEFAULT_WORKSPACE_ID),
      datasetId: String(row.dataset_id),
      status: row.status as ProcessingJob['status'],
      totalRows: Number(row.total_rows ?? 0),
      processedRows: Number(row.processed_rows ?? 0),
      skippedUnchangedRows: Number(row.skipped_unchanged_rows ?? 0),
      errorCount: Number(row.error_count ?? 0),
      batchSize: Number(row.batch_size ?? 250),
      lastOffset: Number(row.last_offset ?? 0),
      rowsPerSec: Number(row.rows_per_sec ?? 0),
      etaSeconds:
        row.eta_seconds !== null && row.eta_seconds !== undefined ? Number(row.eta_seconds) : null,
      errorLog: safeJsonParse<string[]>(row.error_log_json, []),
      modelVersion: String(row.model_version || MODEL_VERSION),
      startedAt: toIsoString(row.started_at),
      updatedAt: toIsoString(row.updated_at),
      completedAt: row.completed_at ? toIsoString(row.completed_at) : null,
      message: String(row.message ?? ''),
    };
  }

  async createJob(job: ProcessingJob & {
    stagingFilePath: string;
    domain: TaxonomyDomain;
    columnMapping: Record<string, string | null>;
  }): Promise<void> {
    await this.execute(
      `INSERT INTO processing_jobs (
        id, workspace_id, dataset_id, status, total_rows, processed_rows, skipped_unchanged_rows,
        error_count, batch_size, last_offset, rows_per_sec, eta_seconds, error_log_json,
        staging_file_path, domain, column_mapping_json, model_version, message, started_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        job.id,
        job.workspaceId || DEFAULT_WORKSPACE_ID,
        job.datasetId,
        job.status,
        job.totalRows,
        job.processedRows,
        job.skippedUnchangedRows,
        job.errorCount,
        job.batchSize,
        job.lastOffset,
        job.rowsPerSec,
        job.etaSeconds,
        JSON.stringify(job.errorLog),
        job.stagingFilePath,
        job.domain,
        JSON.stringify(job.columnMapping),
        job.modelVersion,
        job.message,
        job.startedAt,
      ]
    );
  }

  async getJobRaw(id: string): Promise<Record<string, unknown> | null> {
    const rows = await this.query('SELECT * FROM processing_jobs WHERE id = ?', [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  async getJob(id: string): Promise<ProcessingJob | null> {
    const raw = await this.getJobRaw(id);
    return raw ? this.mapJob(raw) : null;
  }

  async listJobs(limit = 20): Promise<ProcessingJob[]> {
    const rows = await this.query(
      'SELECT * FROM processing_jobs ORDER BY started_at DESC LIMIT ?',
      [limit]
    );
    return rows.map((r) => this.mapJob(r));
  }

  async updateJobProgress(
    id: string,
    patch: {
      status?: ProcessingJob['status'];
      processedRows?: number;
      skippedUnchangedRows?: number;
      errorCount?: number;
      lastOffset?: number;
      rowsPerSec?: number;
      etaSeconds?: number | null;
      errorLog?: string[];
      message?: string;
      completedAt?: string | null;
    }
  ): Promise<void> {
    const sets: string[] = [];
    const params: unknown[] = [];
    if (patch.status !== undefined) { sets.push('status = ?'); params.push(patch.status); }
    if (patch.processedRows !== undefined) { sets.push('processed_rows = ?'); params.push(patch.processedRows); }
    if (patch.skippedUnchangedRows !== undefined) { sets.push('skipped_unchanged_rows = ?'); params.push(patch.skippedUnchangedRows); }
    if (patch.errorCount !== undefined) { sets.push('error_count = ?'); params.push(patch.errorCount); }
    if (patch.lastOffset !== undefined) { sets.push('last_offset = ?'); params.push(patch.lastOffset); }
    if (patch.rowsPerSec !== undefined) { sets.push('rows_per_sec = ?'); params.push(patch.rowsPerSec); }
    if (patch.etaSeconds !== undefined) { sets.push('eta_seconds = ?'); params.push(patch.etaSeconds); }
    if (patch.errorLog !== undefined) { sets.push('error_log_json = ?'); params.push(JSON.stringify(patch.errorLog.slice(-50))); }
    if (patch.message !== undefined) { sets.push('message = ?'); params.push(patch.message); }
    if (patch.completedAt !== undefined) { sets.push('completed_at = ?'); params.push(patch.completedAt); }
    if (sets.length === 0) return;
    sets.push(this.driver === 'mysql' ? 'updated_at = CURRENT_TIMESTAMP' : "updated_at = datetime('now')");
    params.push(id);
    await this.execute(`UPDATE processing_jobs SET ${sets.join(', ')} WHERE id = ?`, params);
  }

  // -------------------------------------------------------------------------
  // Actions (Decision Centre persistence)
  // -------------------------------------------------------------------------
  private actionColsReady = false;
  private async ensureActionColumns(): Promise<void> {
    if (this.actionColsReady) return;
    const alters = [
      'ALTER TABLE actions ADD COLUMN department TEXT',
      'ALTER TABLE actions ADD COLUMN priority_score REAL',
      'ALTER TABLE actions ADD COLUMN linked_review_ids_json TEXT',
    ];
    for (const sql of alters) {
      try {
        await this.execute(sql);
      } catch {
        // column already exists
      }
    }
    this.actionColsReady = true;
  }

  async listActions(datasetId?: string): Promise<ActionItem[]> {
    await this.ensureActionColumns();
    const rows = datasetId
      ? await this.query('SELECT * FROM actions WHERE dataset_id = ? ORDER BY created_at DESC', [datasetId])
      : await this.query('SELECT * FROM actions ORDER BY created_at DESC');
    return rows.map((r) => {
      let linkedReviewIds: string[] = [];
      if (r.linked_review_ids_json) {
        try {
          const parsed = JSON.parse(String(r.linked_review_ids_json));
          if (Array.isArray(parsed)) linkedReviewIds = parsed.map(String);
        } catch {
          linkedReviewIds = [];
        }
      }
      return {
        id: String(r.id),
        workspaceId: String(r.workspace_id || DEFAULT_WORKSPACE_ID),
        datasetId: r.dataset_id ? String(r.dataset_id) : null,
        recommendationId: r.recommendation_id ? String(r.recommendation_id) : null,
        title: String(r.title),
        aspect: r.aspect ? String(r.aspect) : null,
        productName: r.product_name ? String(r.product_name) : null,
        department: r.department ? String(r.department) : null,
        priority: r.priority as ActionItem['priority'],
        priorityScore: r.priority_score !== null && r.priority_score !== undefined ? Number(r.priority_score) : null,
        status: r.status as ActionItem['status'],
        owner: r.owner ? String(r.owner) : null,
        dueDate: toDateOnly(r.due_date),
        notes: r.notes ? String(r.notes) : null,
        linkedReviewIds,
        createdAt: toIsoString(r.created_at),
        updatedAt: toIsoString(r.updated_at),
      };
    });
  }

  async createAction(item: Omit<ActionItem, 'createdAt' | 'updatedAt'>): Promise<ActionItem> {
    await this.ensureActionColumns();
    await this.execute(
      `INSERT INTO actions (id, workspace_id, dataset_id, recommendation_id, title, aspect, product_name, department, priority, priority_score, status, owner, due_date, notes, linked_review_ids_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.workspaceId || DEFAULT_WORKSPACE_ID,
        item.datasetId,
        item.recommendationId,
        item.title,
        item.aspect,
        item.productName,
        item.department ?? null,
        item.priority,
        item.priorityScore ?? null,
        item.status,
        item.owner,
        item.dueDate,
        item.notes,
        JSON.stringify(item.linkedReviewIds ?? []),
      ]
    );
    const now = new Date().toISOString();
    return {
      ...item,
      department: item.department ?? null,
      priorityScore: item.priorityScore ?? null,
      linkedReviewIds: item.linkedReviewIds ?? [],
      createdAt: now,
      updatedAt: now,
    };
  }

  async updateAction(
    id: string,
    patch: Partial<Pick<ActionItem, 'title' | 'status' | 'priority' | 'priorityScore' | 'owner' | 'department' | 'dueDate' | 'notes' | 'aspect' | 'productName' | 'linkedReviewIds'>>
  ): Promise<ActionItem | null> {
    await this.ensureActionColumns();
    const all = await this.listActions();
    const existing = all.find((a) => a.id === id);
    if (!existing) return null;
    const next: ActionItem = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await this.execute(
      `UPDATE actions
       SET title = ?, status = ?, priority = ?, priority_score = ?, owner = ?, department = ?, due_date = ?, notes = ?, aspect = ?, product_name = ?, linked_review_ids_json = ?, updated_at = ?
       WHERE id = ?`,
      [
        next.title,
        next.status,
        next.priority,
        next.priorityScore ?? null,
        next.owner,
        next.department ?? null,
        next.dueDate,
        next.notes,
        next.aspect,
        next.productName,
        JSON.stringify(next.linkedReviewIds ?? []),
        next.updatedAt,
        id,
      ]
    );
    return next;
  }

  async deleteAction(id: string): Promise<boolean> {
    const res = await this.execute('DELETE FROM actions WHERE id = ?', [id]);
    return (res as unknown as { changes?: number; affectedRows?: number })?.changes
      ? true
      : Boolean((res as unknown as { affectedRows?: number })?.affectedRows ?? true);
  }

  // -------------------------------------------------------------------------
  // Model Evaluations
  // -------------------------------------------------------------------------
  async saveEvaluation(metrics: EvaluationMetrics): Promise<void> {
    if (!metrics.evaluated) return;
    await this.execute(
      `INSERT INTO model_evaluations (
        workspace_id, dataset_name, task, sample_count, accuracy, macro_precision,
        macro_recall, macro_f1, weighted_f1, per_class_json, confusion_matrix_json,
        misclassified_json, engine_used, model_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        DEFAULT_WORKSPACE_ID,
        metrics.datasetName || 'Uploaded Evaluation Set',
        metrics.task || 'sentiment',
        metrics.sampleCount,
        metrics.accuracy ?? 0,
        metrics.macroPrecision ?? 0,
        metrics.macroRecall ?? 0,
        metrics.macroF1 ?? 0,
        metrics.weightedF1 ?? 0,
        JSON.stringify(metrics.perClass),
        JSON.stringify(metrics.confusionMatrix),
        JSON.stringify(metrics.misclassifiedSamples),
        metrics.engineUsed,
        metrics.modelVersion,
      ]
    );
  }

  async getLatestEvaluation(): Promise<EvaluationMetrics> {
    const rows = await this.query<Record<string, unknown>>(
      'SELECT * FROM model_evaluations ORDER BY evaluated_at DESC, id DESC LIMIT 1'
    );
    if (rows.length === 0) {
      return {
        evaluated: false,
        statusMessage: 'Not evaluated: upload a ground-truth labeled CSV or JSON dataset to compute real metrics.',
        evaluatedAt: null,
        datasetName: null,
        sampleCount: 0,
        task: null,
        labels: [],
        accuracy: null,
        macroPrecision: null,
        macroRecall: null,
        macroF1: null,
        weightedF1: null,
        perClass: [],
        confusionMatrix: [],
        misclassifiedSamples: [],
        engineUsed: 'express_hybrid_clause_absa',
        modelVersion: MODEL_VERSION,
      };
    }
    const r = rows[0];
    const perClass = safeJsonParse<EvaluationMetrics['perClass']>(r.per_class_json, []);
    return {
      evaluated: true,
      statusMessage: `Loaded evaluation from database (${r.sample_count} samples).`,
      evaluatedAt: toIsoString(r.evaluated_at),
      datasetName: String(r.dataset_name),
      sampleCount: Number(r.sample_count),
      task: r.task as EvaluationMetrics['task'],
      labels: perClass.map((c) => c.label),
      accuracy: Number(r.accuracy),
      macroPrecision: Number(r.macro_precision),
      macroRecall: Number(r.macro_recall),
      macroF1: Number(r.macro_f1),
      weightedF1: Number(r.weighted_f1),
      perClass,
      confusionMatrix: safeJsonParse(r.confusion_matrix_json, []),
      misclassifiedSamples: safeJsonParse(r.misclassified_json, []),
      engineUsed: r.engine_used as AnalysisEngine,
      modelVersion: String(r.model_version),
    };
  }

  async saveAspectEvaluation(report: Record<string, unknown>): Promise<number> {
    const sent = (report.aspectSentiment as { accuracy?: number; macroPrecision?: number; macroRecall?: number; macroF1?: number; weightedF1?: number }) ?? {};
    const datasetName = String(report.datasetName || 'Aspect_Key.csv');
    const totalRows = Number(report.totalRows || 0);
    const modelVersion = String(report.modelVersion || MODEL_VERSION);
    await this.execute(
      `INSERT INTO model_evaluations (
        workspace_id, dataset_name, task, sample_count, accuracy, macro_precision,
        macro_recall, macro_f1, weighted_f1, per_class_json, confusion_matrix_json,
        misclassified_json, engine_used, model_version
      ) VALUES (?, ?, 'aspect_key_suite', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'rule_based', ?)`,
      [
        DEFAULT_WORKSPACE_ID,
        datasetName,
        totalRows,
        Number(sent.accuracy ?? 0),
        Number(sent.macroPrecision ?? 0),
        Number(sent.macroRecall ?? 0),
        Number(sent.macroF1 ?? 0),
        Number(sent.weightedF1 ?? 0),
        JSON.stringify(report),
        JSON.stringify((report.aspectSentiment as { confusionMatrix?: number[][] })?.confusionMatrix ?? []),
        JSON.stringify(report.errorAnalysis ?? []),
        modelVersion,
      ]
    );
    const latest = await this.query<{ id: number }>(
      "SELECT id FROM model_evaluations WHERE task = 'aspect_key_suite' ORDER BY id DESC LIMIT 1"
    );
    return Number(latest[0]?.id ?? 0);
  }

  async getAspectEvaluationById(id: number): Promise<Record<string, unknown> | null> {
    const rows = await this.query<Record<string, unknown>>(
      "SELECT * FROM model_evaluations WHERE id = ? AND task = 'aspect_key_suite' LIMIT 1",
      [id]
    );
    if (rows.length === 0) return null;
    const parsed = safeJsonParse<Record<string, unknown>>(rows[0].per_class_json, {});
    return { ...parsed, id: Number(rows[0].id), evaluatedAt: toIsoString(rows[0].evaluated_at) };
  }

  async getLatestAspectEvaluation(): Promise<Record<string, unknown> | null> {
    const rows = await this.query<Record<string, unknown>>(
      "SELECT * FROM model_evaluations WHERE task = 'aspect_key_suite' ORDER BY id DESC LIMIT 1"
    );
    if (rows.length === 0) return null;
    const parsed = safeJsonParse<Record<string, unknown>>(rows[0].per_class_json, {});
    return { ...parsed, id: Number(rows[0].id), evaluatedAt: toIsoString(rows[0].evaluated_at) };
  }

  async listAspectEvaluations(limit = 20): Promise<Array<{
    id: number;
    datasetName: string;
    isSynthetic: boolean;
    modelVersion: string;
    evaluatedAt: string;
    sampleCount: number;
    accuracy: number;
    macroF1: number;
  }>> {
    const rows = await this.query<Record<string, unknown>>(
      "SELECT * FROM model_evaluations WHERE task = 'aspect_key_suite' ORDER BY id DESC LIMIT ?",
      [limit]
    );
    return rows.map((r) => {
      const full = safeJsonParse<Record<string, unknown>>(r.per_class_json, {});
      return {
        id: Number(r.id),
        datasetName: String(r.dataset_name),
        isSynthetic: Boolean(full.isSynthetic),
        modelVersion: String(r.model_version),
        evaluatedAt: toIsoString(r.evaluated_at),
        sampleCount: Number(r.sample_count),
        accuracy: Number(r.accuracy),
        macroF1: Number(r.macro_f1),
      };
    });
  }

  // -------------------------------------------------------------------------
  // Full Database Backup & Restore (JSON snapshot of all tables)
  // -------------------------------------------------------------------------
  async exportBackup(): Promise<Record<string, unknown>> {
    const tables = [
      'workspaces',
      'datasets',
      'reviews',
      'review_analysis',
      'processing_jobs',
      'actions',
      'model_evaluations',
      'app_settings',
    ];
    const data: Record<string, Record<string, unknown>[]> = {};
    for (const t of tables) {
      data[t] = await this.query(`SELECT * FROM ${t}`);
    }
    return {
      format: 'insightlens_db_backup_v1',
      exportedAt: new Date().toISOString(),
      driver: this.driver,
      modelVersion: MODEL_VERSION,
      tables: data,
    };
  }

  async restoreBackup(payload: Record<string, unknown>): Promise<Record<string, number>> {
    if (payload.format !== 'insightlens_db_backup_v1' || !payload.tables || typeof payload.tables !== 'object') {
      throw new Error('Invalid backup format. Expected insightlens_db_backup_v1 JSON.');
    }
    const tablesObj = payload.tables as Record<string, Record<string, unknown>[]>;
    const allowedTables = [
      'workspaces',
      'datasets',
      'reviews',
      'review_analysis',
      'processing_jobs',
      'actions',
      'model_evaluations',
      'app_settings',
    ];
    const restoredCounts: Record<string, number> = {};

    // Clear in reverse FK order
    for (const t of [...allowedTables].reverse()) {
      await this.execute(`DELETE FROM ${t}`);
    }

    for (const t of allowedTables) {
      const rows = Array.isArray(tablesObj[t]) ? tablesObj[t] : [];
      restoredCounts[t] = 0;
      for (const row of rows) {
        const cols = Object.keys(row).filter((c) => /^[a-z0-9_]+$/i.test(c));
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((c) => {
          const v = row[c];
          if (v !== null && typeof v === 'object') return JSON.stringify(v);
          return v;
        });
        await this.execute(
          `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${placeholders})`,
          values
        );
        restoredCounts[t] += 1;
      }
    }

    // Ensure default workspace always exists
    if (this.driver === 'mysql') {
      await this.execute(
        'INSERT IGNORE INTO workspaces (id, name, description) VALUES (?, ?, ?)',
        [DEFAULT_WORKSPACE_ID, 'Default Workspace', 'Primary InsightLens workspace']
      );
    } else {
      await this.execute(
        'INSERT OR IGNORE INTO workspaces (id, name, description) VALUES (?, ?, ?)',
        [DEFAULT_WORKSPACE_ID, 'Default Workspace', 'Primary InsightLens workspace']
      );
    }

    return restoredCounts;
  }
}

export const db = new DatabaseManager();
