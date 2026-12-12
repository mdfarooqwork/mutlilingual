import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Pause,
  Play,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  api,
  type DatasetRecord,
  type FilterParams,
  type ProcessingJob,
  type TaxonomyDomain,
} from '../api.ts';
import { ErrorBanner, LoadingPanel, PageHeader } from '../components/ui.tsx';

function formatEta(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0) return '—';
  if (seconds === 0) return 'Done';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

function statusBadgeClass(status: ProcessingJob['status']): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
    case 'running':
      return 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20';
    case 'queued':
      return 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20';
    case 'paused':
      return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
    case 'cancelled':
    case 'failed':
      return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
    default:
      return 'bg-slate-500/10 text-slate-500 border-slate-500/20';
  }
}

export function DatasetsPage({
  filters,
  onDatasetChanged,
}: {
  filters: FilterParams;
  onDatasetChanged: () => void;
}) {
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [jobs, setJobs] = useState<ProcessingJob[]>([]);
  const [expandedErrorJobId, setExpandedErrorJobId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const prevActiveJobIdsRef = useRef<Set<string>>(new Set());

  // Upload workflow state
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<{
    filename: string;
    content: string;
    format: 'csv' | 'json';
  } | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [domain, setDomain] = useState<TaxonomyDomain>('auto');
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [previewRows, setPreviewRows] = useState<Record<string, string>[]>([]);
  const [estimatedRows, setEstimatedRows] = useState(0);
  const [uploading, setUploading] = useState(false);

  const loadDatasets = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await api.getDatasets();
      setDatasets(res.datasets);
      setActiveId(res.activeDatasetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load datasets');
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  const loadJobs = useCallback(async () => {
    try {
      const res = await api.getJobs();
      const fetched = res.jobs;
      setJobs(fetched);

      // Detect newly completed jobs to refresh datasets & global filters
      const currentlyActive = new Set(
        fetched.filter((j) => j.status === 'queued' || j.status === 'running').map((j) => j.id)
      );
      let anyJustFinished = false;
      for (const prevId of prevActiveJobIdsRef.current) {
        if (!currentlyActive.has(prevId)) anyJustFinished = true;
      }
      prevActiveJobIdsRef.current = currentlyActive;

      if (anyJustFinished) {
        await loadDatasets(false);
        onDatasetChanged();
      }
    } catch {
      // silent poll error
    }
  }, [loadDatasets, onDatasetChanged]);

  useEffect(() => {
    loadDatasets(true);
    loadJobs();
  }, [loadDatasets, loadJobs]);

  // Poll every 1000ms while any background job is queued or running
  useEffect(() => {
    const hasActive = jobs.some((j) => j.status === 'queued' || j.status === 'running');
    if (!hasActive) return;
    const timer = setInterval(() => {
      loadJobs();
    }, 1000);
    return () => clearInterval(timer);
  }, [jobs, loadJobs]);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setStatusMsg(null);
    const format: 'csv' | 'json' = file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv';
    const content = await file.text();
    try {
      const prev = await api.previewDataset(content, format);
      setPendingFile({ filename: file.name, content, format });
      setDatasetName(file.name.replace(/\.(csv|json)$/i, ''));
      setHeaders(prev.headers);
      setMapping(prev.suggestedMapping);
      setPreviewRows(prev.previewRows);
      setEstimatedRows(prev.estimatedTotalRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not preview file');
    }
  };

  const handleConfirmUpload = async () => {
    if (!pendingFile) return;
    setUploading(true);
    setError(null);
    try {
      const res = await api.uploadDataset({
        name: datasetName || pendingFile.filename,
        filename: pendingFile.filename,
        content: pendingFile.content,
        format: pendingFile.format,
        columnMapping: mapping,
        domain,
      });
      setStatusMsg(`Queued background job ${res.job.id}: ${res.job.message}`);
      setPendingFile(null);
      setHeaders([]);
      setPreviewRows([]);
      prevActiveJobIdsRef.current.add(res.job.id);
      await Promise.all([loadDatasets(false), loadJobs()]);
      onDatasetChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleLoadDemo = async () => {
    setError(null);
    try {
      const res = await api.loadDemoDataset();
      if (res.job) {
        prevActiveJobIdsRef.current.add(res.job.id);
        setStatusMsg(`Queued demo dataset job (${res.job.id}). Processing in background...`);
      } else {
        setStatusMsg('Demo dataset is already loaded and selected.');
      }
      await Promise.all([loadDatasets(false), loadJobs()]);
      onDatasetChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load demo dataset');
    }
  };

  const handleJobAction = async (id: string, action: 'pause' | 'resume' | 'cancel') => {
    setError(null);
    try {
      if (action === 'pause') await api.pauseJob(id);
      else if (action === 'resume') {
        prevActiveJobIdsRef.current.add(id);
        await api.resumeJob(id);
      } else {
        await api.cancelJob(id);
      }
      await Promise.all([loadJobs(), loadDatasets(false)]);
      onDatasetChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} job`);
    }
  };

  const handleSelect = async (id: string) => {
    await api.selectDataset(id);
    await loadDatasets(false);
    onDatasetChanged();
  };

  const handleDelete = async (ds: DatasetRecord) => {
    await api.deleteDataset(ds.id);
    setStatusMsg(`Deleted dataset "${ds.name}".`);
    await Promise.all([loadDatasets(false), loadJobs()]);
    onDatasetChanged();
  };

  const recentJobs = jobs.slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dataset Management"
        subtitle="Upload CSV or JSON customer reviews, map semantic columns, monitor batched background jobs, and export results"
        actions={
          <button
            onClick={handleLoadDemo}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Load Demo Dataset
          </button>
        }
      />

      {error && <ErrorBanner message={error} />}
      {statusMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Upload Dropzone */}
      <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center">
        <Upload className="w-6 h-6 mx-auto text-slate-400 mb-2" />
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          Upload CSV or JSON Review Dataset
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Processed in background batches with incremental SHA-256 deduplication so unchanged reviews are skipped.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="hidden"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
        />
        <button
          onClick={() => fileRef.current?.click()}
          className="mt-4 px-4 py-2 text-xs font-medium rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 whitespace-nowrap"
        >
          Choose File
        </button>
      </div>

      {/* Column Mapping Preview */}
      {pendingFile && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Map Columns & Confirm Import ({estimatedRows.toLocaleString()} rows detected)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{pendingFile.filename}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPendingFile(null)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmUpload}
                disabled={uploading || !mapping.reviewText}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 disabled:opacity-50"
              >
                {uploading ? 'Queueing...' : 'Queue Background Import'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-400">Dataset Name</span>
              <input
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-400">Aspect Domain</span>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value as TaxonomyDomain)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              >
                <option value="auto">Auto-detect (all domains)</option>
                <option value="electronics">Electronics</option>
                <option value="ecommerce">E-commerce</option>
                <option value="restaurants">Restaurants</option>
                <option value="hotels">Hotels</option>
                <option value="healthcare">Healthcare</option>
                <option value="automotive">Automotive</option>
                <option value="banking">Banking</option>
                <option value="education">Education</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-400">Review Text Column *</span>
              <select
                value={mapping.reviewText || ''}
                onChange={(e) => setMapping({ ...mapping, reviewText: e.target.value || null })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              >
                <option value="">-- Select --</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
            {(['productName', 'rating', 'reviewDate', 'category', 'brand'] as const).map((field) => (
              <label key={field} className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400 capitalize">
                  {field.replace(/([A-Z])/g, ' $1')} (optional)
                </span>
                <select
                  value={mapping[field] || ''}
                  onChange={(e) => setMapping({ ...mapping, [field]: e.target.value || null })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="">-- None --</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          {previewRows.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    {headers.slice(0, 6).map((h) => (
                      <th key={h} className="px-3 py-2 font-medium text-slate-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {previewRows.slice(0, 4).map((row, idx) => (
                    <tr key={idx}>
                      {headers.slice(0, 6).map((h) => (
                        <td key={h} className="px-3 py-1.5 max-w-[200px] truncate text-slate-700 dark:text-slate-300">
                          {row[h]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Background Processing Jobs Progress Panel */}
      {recentJobs.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Background Processing Jobs
            </h2>
            <span className="text-xs text-slate-500">
              Resumable batch worker · auto-refreshes while active
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentJobs.map((job) => {
              const pct =
                job.totalRows > 0
                  ? Math.min(100, Math.round((job.lastOffset / job.totalRows) * 100))
                  : 0;
              const isRunning = job.status === 'running' || job.status === 'queued';
              const isPaused = job.status === 'paused' || job.status === 'failed';
              return (
                <div key={job.id} className="px-5 py-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {job.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : job.status === 'failed' || job.status === 'cancelled' ? (
                        <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      ) : null}
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {job.id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border capitalize font-medium ${statusBadgeClass(
                          job.status
                        )}`}
                      >
                        {job.status}
                      </span>
                      <span className="text-slate-500 truncate">{job.message}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isRunning && (
                        <button
                          onClick={() => handleJobAction(job.id, 'pause')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                        >
                          <Pause className="w-3 h-3" /> Pause
                        </button>
                      )}
                      {isPaused && (
                        <button
                          onClick={() => handleJobAction(job.id, 'resume')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-500 text-white hover:bg-indigo-600 font-medium"
                        >
                          <Play className="w-3 h-3" /> Resume
                        </button>
                      )}
                      {(isRunning || job.status === 'paused') && (
                        <button
                          onClick={() => handleJobAction(job.id, 'cancel')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-medium"
                        >
                          <XCircle className="w-3 h-3" /> Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        job.status === 'completed'
                          ? 'bg-emerald-500'
                          : job.status === 'paused'
                          ? 'bg-amber-500'
                          : job.status === 'failed' || job.status === 'cancelled'
                          ? 'bg-rose-500'
                          : 'bg-indigo-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-600 dark:text-slate-400 tabular-nums font-mono text-[11px]">
                    <span>Progress: {pct}% ({job.processedRows.toLocaleString()} / {job.totalRows.toLocaleString()})</span>
                    <span>Speed: {job.rowsPerSec.toFixed(1)} rev/s</span>
                    <span>ETA: {formatEta(job.etaSeconds)}</span>
                    <span>Unchanged Reused: {job.skippedUnchangedRows.toLocaleString()}</span>
                    <button
                      onClick={() =>
                        setExpandedErrorJobId(expandedErrorJobId === job.id ? null : job.id)
                      }
                      className={`${
                        job.errorCount > 0 ? 'text-rose-500 hover:underline font-medium' : ''
                      }`}
                      disabled={job.errorCount === 0}
                    >
                      Errors: {job.errorCount}
                    </button>
                    <span className="text-slate-400">Model: {job.modelVersion}</span>
                  </div>

                  {expandedErrorJobId === job.id && job.errorLog.length > 0 && (
                    <div className="bg-rose-500/5 border border-rose-500/20 rounded-lg p-3 max-h-36 overflow-y-auto font-mono text-[11px] text-rose-600 dark:text-rose-300 space-y-1">
                      {job.errorLog.map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dataset List */}
      {loading ? (
        <LoadingPanel />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Stored Datasets ({datasets.length})
            </h2>
            {activeId && (
              <div className="flex items-center gap-3 text-xs">
                <a
                  href={api.exportUrl('reviews', filters)}
                  className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Reviews CSV
                </a>
                <a
                  href={api.exportUrl('aspects', filters)}
                  className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Aspects CSV
                </a>
                <a
                  href={api.exportUrl('report', filters)}
                  className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Report JSON
                </a>
              </div>
            )}
          </div>
          {datasets.length === 0 ? (
            <p className="px-5 py-8 text-xs text-slate-500 text-center">
              Upload a dataset to see insights. Use the uploader above or click “Load Demo Dataset”.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Dataset</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Valid</th>
                    <th className="px-4 py-2.5 font-medium text-right">Reused</th>
                    <th className="px-4 py-2.5 font-medium text-right">Duplicates</th>
                    <th className="px-4 py-2.5 font-medium text-right">Invalid</th>
                    <th className="px-4 py-2.5 font-medium">Date Range</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {datasets.map((ds) => (
                    <tr key={ds.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {ds.name}
                          {ds.isDemo && (
                            <span className="ml-2 text-[10px] font-normal text-slate-400">
                              (Demo)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {ds.filename}
                          {ds.languages.length > 0 ? ` · ${ds.languages.slice(0, 4).join(', ')}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600 dark:text-slate-300">
                        {ds.status}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {ds.validRowCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {(ds.skippedUnchangedCount ?? 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {ds.duplicateRowCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {ds.invalidRowCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        {ds.hasTimestamps ? `${ds.dateRangeStart} → ${ds.dateRangeEnd}` : 'No timestamps'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {activeId === ds.id ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Active
                            </span>
                          ) : (
                            <button
                              onClick={() => handleSelect(ds.id)}
                              className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                            >
                              Select
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(ds)}
                            className="text-slate-400 hover:text-rose-600 p-1"
                            title="Delete dataset"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
