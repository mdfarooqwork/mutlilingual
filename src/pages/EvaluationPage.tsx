import { useEffect, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer, RefreshCw, Upload } from 'lucide-react';
import { api, type FilterParams } from '../api.ts';
import { ErrorBanner, LoadingPanel, MetricTile, PageHeader } from '../components/ui.tsx';
import type {
  AblationMatrixRow,
  ClassificationSummary,
  FullAspectEvaluationReport,
} from '../../server/evaluationEngine.ts';

type EvalTab =
  | 'sentiment'
  | 'language'
  | 'extraction'
  | 'emotion'
  | 'per_language'
  | 'per_product'
  | 'ablation'
  | 'calibration'
  | 'performance';

interface RunHistoryItem {
  id: number;
  datasetName: string;
  isSynthetic: boolean;
  modelVersion: string;
  evaluatedAt: string;
  sampleCount: number;
  accuracy: number;
  macroF1: number;
}

function pct(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return `${(n * 100).toFixed(1)}%`;
}

function ciText(ci?: { low: number; high: number } | null, asPct = false): string {
  if (!ci) return '—';
  return asPct
    ? `[${(ci.low * 100).toFixed(1)}%, ${(ci.high * 100).toFixed(1)}%]`
    : `[${ci.low.toFixed(3)}, ${ci.high.toFixed(3)}]`;
}

function ConfusionMatrix({ summary, title }: { summary: ClassificationSummary; title: string }) {
  if (!summary.available || summary.labels.length === 0) return null;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
        {title} (Rows = True, Cols = Predicted)
      </div>
      <div className="overflow-x-auto p-3">
        <table className="w-full text-xs font-mono tabular-nums">
          <thead>
            <tr>
              <th className="px-2 py-1 text-left text-slate-400">T \ P</th>
              {summary.labels.map((l) => (
                <th key={l} className="px-2 py-1 text-right capitalize text-slate-500">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {summary.confusionMatrix.map((row, ri) => (
              <tr key={ri}>
                <td className="px-2 py-1 capitalize text-slate-700 dark:text-slate-300 font-semibold">
                  {summary.labels[ri]}
                </td>
                {row.map((val, ci) => (
                  <td
                    key={ci}
                    className={`px-2 py-1 text-right ${
                      ri === ci && val > 0
                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-500/5 rounded'
                        : val > 0
                        ? 'text-rose-500 bg-rose-500/5 rounded'
                        : 'text-slate-400'
                    }`}
                  >
                    {val}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PerClassTable({ summary, title }: { summary: ClassificationSummary; title: string }) {
  if (!summary.available) return null;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
        {title}
      </div>
      <table className="w-full text-xs text-left">
        <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
          <tr>
            <th className="px-4 py-2 font-medium">Class</th>
            <th className="px-4 py-2 font-medium text-right">Support</th>
            <th className="px-4 py-2 font-medium text-right">Precision</th>
            <th className="px-4 py-2 font-medium text-right">Recall</th>
            <th className="px-4 py-2 font-medium text-right">F1</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {summary.perClass.map((c) => (
            <tr key={c.label}>
              <td className="px-4 py-2 font-medium capitalize">{c.label}</td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">{c.support}</td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">{c.precision.toFixed(3)}</td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">{c.recall.toFixed(3)}</td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">{c.f1.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EvaluationPage({ filters: _filters }: { filters?: FilterParams }) {
  const [report, setReport] = useState<FullAspectEvaluationReport | null>(null);
  const [history, setHistory] = useState<RunHistoryItem[]>([]);
  const [activeTab, setActiveTab] = useState<EvalTab>('sentiment');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [seed, setSeed] = useState<number>(42);
  const [useCv5, setUseCv5] = useState<boolean>(false);
  const [productFilter, setProductFilter] = useState<string>('all');
  const [ablationMatrix, setAblationMatrix] = useState<AblationMatrixRow[] | null>(null);

  const [ablation, setAblation] = useState({
    disableLanguageId: false,
    disableFallback: false,
    disableSarcasm: false,
  });

  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingCsv, setPendingCsv] = useState<{
    name: string;
    content: string;
    headers: string[];
    totalRows: number;
    previewRows: Record<string, string>[];
    mapping: Record<string, string>;
  } | null>(null);
  const [lastUploadedContent, setLastUploadedContent] = useState<{
    name: string;
    content: string;
    mapping: Record<string, string>;
  } | null>(null);

  const loadInitial = async () => {
    setLoading(true);
    try {
      const [latest, hist] = await Promise.all([
        api.getLatestAspectEval(),
        api.getAspectEvalHistory(),
      ]);
      if (latest && (latest as { evaluated?: boolean }).evaluated) {
        const rep = latest as unknown as FullAspectEvaluationReport;
        setReport(rep);
        if (rep.ablationMatrix) setAblationMatrix(rep.ablationMatrix);
      }
      setHistory(hist.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load evaluation runs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  const handleFileSelect = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const content = await file.text();
      const prev = await api.previewAspectEval(content);
      setPendingCsv({
        name: file.name,
        content,
        headers: prev.headers,
        totalRows: prev.totalRows,
        previewRows: prev.previewRows,
        mapping: { ...prev.suggestedMapping, product: prev.suggestedMapping.product || '' },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not preview Aspect_Key.csv');
    }
  };

  const handleRunMapped = async () => {
    if (!pendingCsv) return;
    setRunning(true);
    setError(null);
    try {
      const res = (await api.runAspectEval({
        content: pendingCsv.content,
        datasetName: pendingCsv.name,
        mapping: pendingCsv.mapping,
        ablation,
        isSynthetic: false,
        productFilter: productFilter !== 'all' ? productFilter : null,
        seed,
        cvFolds: useCv5 ? 5 : null,
        runAllAblations: true,
      })) as unknown as FullAspectEvaluationReport;
      setReport(res);
      setAblationMatrix(res.ablationMatrix ?? null);
      setLastUploadedContent({
        name: pendingCsv.name,
        content: pendingCsv.content,
        mapping: pendingCsv.mapping,
      });
      setPendingCsv(null);
      const hist = await api.getAspectEvalHistory();
      setHistory(hist.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation run failed');
    } finally {
      setRunning(false);
    }
  };

  const handleRunSynthetic = async (overrideProduct?: string) => {
    setRunning(true);
    setError(null);
    const activeProd = overrideProduct !== undefined ? overrideProduct : productFilter;
    try {
      const res = (await api.runSyntheticEval(ablation, {
        productFilter: activeProd !== 'all' ? activeProd : null,
        seed,
        cvFolds: useCv5 ? 5 : null,
        runAllAblations: true,
      })) as unknown as FullAspectEvaluationReport;
      setReport(res);
      setAblationMatrix(res.ablationMatrix ?? null);
      const hist = await api.getAspectEvalHistory();
      setHistory(hist.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Synthetic benchmark failed');
    } finally {
      setRunning(false);
    }
  };

  const handleRunAllAblations = async () => {
    if (!report) return;
    setRunning(true);
    setError(null);
    try {
      const res = await api.runAblationMatrix({
        content: report.isSynthetic ? undefined : lastUploadedContent?.content,
        mapping: report.isSynthetic ? undefined : lastUploadedContent?.mapping,
        isSynthetic: report.isSynthetic,
        productFilter: productFilter !== 'all' ? productFilter : null,
        seed,
      });
      setAblationMatrix(res.ablationMatrix as AblationMatrixRow[]);
      setActiveTab('ablation');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ablation matrix failed');
    } finally {
      setRunning(false);
    }
  };

  const handleRerunWithAblation = async () => {
    if (!report) return;
    if (report.isSynthetic) {
      await handleRunSynthetic();
    } else if (lastUploadedContent) {
      setRunning(true);
      setError(null);
      try {
        const res = (await api.runAspectEval({
          content: lastUploadedContent.content,
          datasetName: lastUploadedContent.name,
          mapping: lastUploadedContent.mapping,
          ablation,
          isSynthetic: false,
          productFilter: productFilter !== 'all' ? productFilter : null,
          seed,
          cvFolds: useCv5 ? 5 : null,
          runAllAblations: true,
        })) as unknown as FullAspectEvaluationReport;
        setReport(res);
        setAblationMatrix(res.ablationMatrix ?? null);
        const hist = await api.getAspectEvalHistory();
        setHistory(hist.runs);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Re-run failed');
      } finally {
        setRunning(false);
      }
    }
  };

  const handleSelectHistory = async (id: number) => {
    setError(null);
    try {
      const res = (await api.getAspectEvalById(id)) as unknown as FullAspectEvaluationReport;
      setReport(res);
      setAblationMatrix(res.ablationMatrix ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load saved run');
    }
  };

  if (loading) return <LoadingPanel />;

  const tabs: Array<{ id: EvalTab; label: string }> = [
    { id: 'sentiment', label: 'Aspect Sentiment' },
    { id: 'language', label: 'Language Detection' },
    { id: 'extraction', label: 'Aspect Extraction' },
    { id: 'emotion', label: 'Emotion' },
    { id: 'per_language', label: 'Per-Language' },
    { id: 'per_product', label: 'Per-Product' },
    { id: 'ablation', label: 'All Ablations' },
    { id: 'calibration', label: 'Calibration (ECE)' },
    { id: 'performance', label: 'Performance' },
  ];

  const availableProducts = report?.availableProducts ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model Evaluation"
        subtitle="Aspect-level benchmark with stratified splits, 95% bootstrap CIs, McNemar tests, and per-product/language metrics"
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
            />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={running}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 disabled:opacity-50 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Aspect_Key.csv
            </button>
            <button
              onClick={() => handleRunSynthetic()}
              disabled={running}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              Run Synthetic Benchmark
            </button>
            {report && (
              <>
                <button
                  onClick={handleRunAllAblations}
                  disabled={running}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 disabled:opacity-50 whitespace-nowrap"
                >
                  Run All Ablations
                </button>
                <a
                  href={api.exportEvalXlsxUrl(report.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
                </a>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" /> PDF Report
                </button>
              </>
            )}
          </div>
        }
      />

      {error && <ErrorBanner message={error} />}

      {/* Column Mapping Panel */}
      {pendingCsv && (
        <div className="bg-white dark:bg-slate-900 border border-indigo-500/30 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Map Aspect_Key.csv Columns ({pendingCsv.totalRows.toLocaleString()} rows)
              </h2>
              <p className="text-xs text-slate-500">{pendingCsv.name}</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPendingCsv(null)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleRunMapped}
                disabled={running || !pendingCsv.mapping.reviewText || !pendingCsv.mapping.aspect || !pendingCsv.mapping.sentiment}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 disabled:opacity-50"
              >
                {running ? 'Running Evaluation...' : 'Run Benchmark'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {(
              [
                ['reviewId', 'Review ID (optional)'],
                ['reviewText', 'Review Text *'],
                ['aspect', 'Aspect *'],
                ['sentiment', 'Sentiment *'],
                ['language', 'Language (optional)'],
                ['emotion', 'Emotion (optional)'],
                ['product', 'Product (optional)'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400">{label}</span>
                <select
                  value={pendingCsv.mapping[key] || ''}
                  onChange={(e) =>
                    setPendingCsv({
                      ...pendingCsv,
                      mapping: { ...pendingCsv.mapping, [key]: e.target.value },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="">-- Select --</option>
                  {pendingCsv.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Split, Product Scope, Ablation Controls + Saved Run History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 space-y-3 text-xs print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Split Seed:</span>
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 42)}
                className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={useCv5}
                onChange={(e) => setUseCv5(e.target.checked)}
                className="rounded border-slate-400"
              />
              <span>5-Fold Stratified CV</span>
            </label>
            {availableProducts.length > 0 && (
              <label className="inline-flex items-center gap-1.5">
                <span className="text-slate-500">Product Slice:</span>
                <select
                  value={productFilter}
                  onChange={(e) => setProductFilter(e.target.value)}
                  className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                >
                  <option value="all">All Products ({availableProducts.length})</option>
                  {availableProducts.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {history.length > 0 && (
            <label className="inline-flex items-center gap-2">
              <span className="text-slate-500">Saved Runs:</span>
              <select
                value={report?.id ?? ''}
                onChange={(e) => handleSelectHistory(Number(e.target.value))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
              >
                {history.map((h) => (
                  <option key={h.id} value={h.id}>
                    #{h.id} · {h.isSynthetic ? '[Synthetic] ' : ''}{h.datasetName} (F1 {h.macroF1.toFixed(2)})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Single Ablation:</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={ablation.disableLanguageId}
              onChange={(e) => setAblation({ ...ablation, disableLanguageId: e.target.checked })}
              className="rounded border-slate-400"
            />
            <span>Disable Language ID</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={ablation.disableFallback}
              onChange={(e) => setAblation({ ...ablation, disableFallback: e.target.checked })}
              className="rounded border-slate-400"
            />
            <span>Disable Fallback</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={ablation.disableSarcasm}
              onChange={(e) => setAblation({ ...ablation, disableSarcasm: e.target.checked })}
              className="rounded border-slate-400"
            />
            <span>Disable Sarcasm Handling</span>
          </label>
          {report && (report.isSynthetic || lastUploadedContent) && (
            <button
              onClick={handleRerunWithAblation}
              disabled={running}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 font-medium"
            >
              <RefreshCw className="w-3 h-3" /> Re-run
            </button>
          )}
        </div>
      </div>

      {!report ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No evaluation run saved yet
          </div>
          <p className="text-xs text-slate-500 max-w-xl mx-auto">
            Upload your ground-truth <code className="font-mono">Aspect_Key.csv</code> (columns:{' '}
            <code className="font-mono">review_id, review_text, aspect, sentiment, language, product</code>) or click{' '}
            <strong>Run Synthetic Benchmark</strong>.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Metadata Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {report.datasetName}
              </span>
              {report.isSynthetic && (
                <span className="px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold">
                  Synthetic benchmark
                </span>
              )}
              {report.insufficientSampleOverall && (
                <span className="px-2 py-0.5 rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold">
                  {report.sampleNote || `insufficient sample (n=${report.testRows})`}
                </span>
              )}
              <span className="font-mono">
                Split: {report.trainRows} train / {report.testRows} test · Seed {report.config?.splitSeed ?? 42}
                {report.config?.datasetHash ? ` · Hash ${report.config.datasetHash}` : ''}
              </span>
            </div>
            <span className="font-mono">
              {report.modelVersion} · {new Date(report.evaluatedAt).toLocaleString()}
            </span>
          </div>

          {/* Model Comparison Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Side-by-Side Model Comparison (Same Stratified Test Split)
              </span>
              {report.statisticalTests && (
                <span className="text-[11px] font-mono text-slate-500">
                  McNemar vs Lexicon: p={report.statisticalTests.mcnemarVsLexicon?.pValue ?? '—'} · vs SVM: p={report.statisticalTests.mcnemarVsSvm?.pValue ?? '—'}
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Approach</th>
                    <th className="px-4 py-2.5 font-medium text-right">Sentiment Acc (95% CI)</th>
                    <th className="px-4 py-2.5 font-medium text-right">Macro F1 (95% CI)</th>
                    <th className="px-4 py-2.5 font-medium text-right">Weighted F1</th>
                    <th className="px-4 py-2.5 font-medium text-right">Ext F1</th>
                    <th className="px-4 py-2.5 font-medium text-right">ECE</th>
                    <th className="px-4 py-2.5 font-medium text-right">Latency (avg/p95 ms)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {report.comparison.map((row) => (
                    <tr
                      key={row.modelKey}
                      className={row.modelKey === 'proposed_hybrid' ? 'bg-indigo-500/5 font-semibold' : ''}
                    >
                      <td className="px-4 py-2.5 font-sans text-slate-900 dark:text-slate-100">
                        {row.modelName}
                        {row.available === false && row.statusMessage && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 font-normal">
                            {row.statusMessage}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.available === false ? 'not evaluated' : (
                          <>
                            {pct(row.aspectSentimentAccuracy)}
                            <div className="text-[10px] text-slate-400 font-normal">{ciText(row.accuracyCI95, true)}</div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.available === false ? 'not evaluated' : (
                          <>
                            {row.aspectSentimentMacroF1 !== null ? row.aspectSentimentMacroF1.toFixed(3) : '—'}
                            <div className="text-[10px] text-slate-400 font-normal">{ciText(row.macroF1CI95)}</div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.available === false || row.aspectSentimentWeightedF1 === null ? '—' : row.aspectSentimentWeightedF1.toFixed(3)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.available === false || row.modelKey === 'baseline_tfidf_svm' || row.aspectExtractionF1 === null
                          ? '—'
                          : row.aspectExtractionF1.toFixed(3)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.available === false || row.ece === null ? '—' : row.ece.toFixed(3)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.available === false || row.avgLatencyMs === null
                          ? '—'
                          : `${row.avgLatencyMs.toFixed(2)} / ${(row.p95LatencyMs ?? row.avgLatencyMs).toFixed(2)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {report.crossValidation && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{report.crossValidation.folds}-Fold Stratified Cross-Validation (Seed {report.crossValidation.seed})</span>
              <span className="font-mono tabular-nums">
                Accuracy: {(report.crossValidation.accuracyMean * 100).toFixed(1)}% ± {(report.crossValidation.accuracyStd * 100).toFixed(1)}% ·
                Macro F1: {report.crossValidation.macroF1Mean.toFixed(3)} ± {report.crossValidation.macroF1Std.toFixed(3)}
              </span>
            </div>
          )}

          {/* Evaluation Tabs */}
          <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 print:hidden">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === t.id
                    ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab: Aspect Sentiment */}
          {activeTab === 'sentiment' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricTile label="Accuracy" value={pct(report.aspectSentiment.accuracy)} subtext={`95% CI ${ciText(report.statisticalTests?.proposedAccuracyCI95, true)} · n=${report.aspectSentiment.sampleCount}`} />
                <MetricTile label="Macro F1" value={report.aspectSentiment.macroF1.toFixed(3)} subtext={`Weighted F1 ${report.aspectSentiment.weightedF1.toFixed(3)}`} />
                <MetricTile label="Mixed-Sentiment Acc" value={report.mixedSentiment.sampleCount > 0 ? pct(report.mixedSentiment.accuracy) : '—'} subtext={`${report.mixedSentiment.reviewCount} mixed reviews`} />
                <MetricTile label="Mixed-Sentiment F1" value={report.mixedSentiment.sampleCount > 0 ? report.mixedSentiment.macroF1.toFixed(3) : '—'} subtext={`${report.mixedSentiment.sampleCount} aspect pairs`} />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <PerClassTable summary={report.aspectSentiment} title="Proposed Hybrid — Per-Class Aspect Sentiment" />
                <ConfusionMatrix summary={report.aspectSentiment} title="Proposed Hybrid — Aspect Sentiment Confusion Matrix" />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <ConfusionMatrix summary={report.baselineLexiconSentiment} title="Baseline 1 (Lexicon) Confusion Matrix" />
                <ConfusionMatrix summary={report.baselineSvmSentiment} title="Baseline 2 (TF-IDF + SVM) Confusion Matrix" />
              </div>
            </div>
          )}

          {/* Tab: Language Detection */}
          {activeTab === 'language' && (
            <div className="space-y-5">
              {!report.languageDetection.available ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-xs text-slate-500">
                  {report.languageDetection.note}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                    <MetricTile label="Accuracy" value={pct(report.languageDetection.accuracy)} subtext={`n=${report.languageDetection.sampleCount}`} />
                    <MetricTile label="Macro F1" value={report.languageDetection.macroF1.toFixed(3)} subtext="Across detected languages" />
                    <MetricTile label="Weighted F1" value={report.languageDetection.weightedF1.toFixed(3)} subtext="Support-weighted" />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <PerClassTable summary={report.languageDetection} title="Per-Language Detection Metrics" />
                    <ConfusionMatrix summary={report.languageDetection} title="Language Detection Confusion Matrix" />
                  </div>
                </>
              )}
            </div>
          )}

          {/* Tab: Aspect Extraction */}
          {activeTab === 'extraction' && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricTile label="Precision" value={report.aspectExtraction.precision.toFixed(3)} subtext={`TP=${report.aspectExtraction.truePositives} / FP=${report.aspectExtraction.falsePositives}`} />
              <MetricTile label="Recall" value={report.aspectExtraction.recall.toFixed(3)} subtext={`TP=${report.aspectExtraction.truePositives} / FN=${report.aspectExtraction.falseNegatives}`} />
              <MetricTile label="F1 Score" value={report.aspectExtraction.f1.toFixed(3)} subtext={`${report.aspectExtraction.sampleReviews} test reviews`} />
              <MetricTile label="Baseline 1 F1" value={report.comparison[0]?.aspectExtractionF1?.toFixed(3) ?? '—'} subtext="Lexicon engine" />
            </div>
          )}

          {/* Tab: Emotion */}
          {activeTab === 'emotion' && (
            <div className="space-y-5">
              {!report.emotion.available ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-xs text-slate-500">
                  {report.emotion.note}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <PerClassTable summary={report.emotion} title="Emotion Classification Metrics" />
                  <ConfusionMatrix summary={report.emotion} title="Emotion Confusion Matrix" />
                </div>
              )}
            </div>
          )}

          {/* Tab: Per-Language */}
          {activeTab === 'per_language' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
                Per-Language Aspect Performance (slices with n &lt; 30 flagged)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Language</th>
                      <th className="px-4 py-2 font-medium text-right">Samples</th>
                      <th className="px-4 py-2 font-medium text-right">Acc (95% CI)</th>
                      <th className="px-4 py-2 font-medium text-right">Macro F1</th>
                      <th className="px-4 py-2 font-medium text-right">Weighted F1</th>
                      <th className="px-4 py-2 font-medium text-right">Ext F1</th>
                      <th className="px-4 py-2 font-medium text-right">ECE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {report.perLanguage.map((l) => (
                      <tr key={l.language}>
                        <td className="px-4 py-2 font-semibold uppercase font-sans">
                          {l.language}
                          {l.insufficientSample && (
                            <span className="ml-2 text-[10px] font-normal text-amber-600 dark:text-amber-400">
                              {l.note || `insufficient sample (n=${l.sampleCount})`}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right">{l.sampleCount}</td>
                        <td className="px-4 py-2 text-right">
                          {pct(l.aspectSentimentAccuracy)}
                          <div className="text-[10px] text-slate-400 font-normal">{ciText(l.accuracyCI95, true)}</div>
                        </td>
                        <td className="px-4 py-2 text-right">{l.aspectSentimentMacroF1.toFixed(3)}</td>
                        <td className="px-4 py-2 text-right">{(l.aspectSentimentWeightedF1 ?? l.aspectSentimentMacroF1).toFixed(3)}</td>
                        <td className="px-4 py-2 text-right">{l.aspectExtractionF1.toFixed(3)}</td>
                        <td className="px-4 py-2 text-right">{(l.ece ?? 0).toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab: Per-Product */}
          {activeTab === 'per_product' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
                Per-Product Aspect Performance (slices with n &lt; 30 flagged)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Product</th>
                      <th className="px-4 py-2 font-medium text-right">Samples</th>
                      <th className="px-4 py-2 font-medium text-right">Acc (95% CI)</th>
                      <th className="px-4 py-2 font-medium text-right">Macro F1</th>
                      <th className="px-4 py-2 font-medium text-right">Weighted F1</th>
                      <th className="px-4 py-2 font-medium text-right">Ext F1</th>
                      <th className="px-4 py-2 font-medium text-right">ECE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {(report.perProduct || []).length === 0 ? (
                      <tr><td colSpan={7} className="px-4 py-6 text-center font-sans text-slate-500">Map a product column in Aspect_Key.csv to view per-product metrics.</td></tr>
                    ) : (
                      (report.perProduct || []).map((p) => (
                        <tr key={p.product}>
                          <td className="px-4 py-2 font-semibold font-sans">
                            {p.product}
                            {p.insufficientSample && (
                              <span className="ml-2 text-[10px] font-normal text-amber-600 dark:text-amber-400">
                                {p.note || `insufficient sample (n=${p.sampleCount})`}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-right">{p.sampleCount}</td>
                          <td className="px-4 py-2 text-right">
                            {pct(p.aspectSentimentAccuracy)}
                            <div className="text-[10px] text-slate-400 font-normal">{ciText(p.accuracyCI95, true)}</div>
                          </td>
                          <td className="px-4 py-2 text-right">{p.aspectSentimentMacroF1.toFixed(3)}</td>
                          <td className="px-4 py-2 text-right">{p.aspectSentimentWeightedF1.toFixed(3)}</td>
                          <td className="px-4 py-2 text-right">{p.aspectExtractionF1.toFixed(3)}</td>
                          <td className="px-4 py-2 text-right">{p.ece.toFixed(3)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab: All Ablations Matrix */}
          {activeTab === 'ablation' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-semibold">One-Click Ablation Matrix (Same Test Split)</span>
                <button
                  onClick={handleRunAllAblations}
                  disabled={running}
                  className="text-xs px-2.5 py-1 rounded border border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400"
                >
                  Re-run matrix
                </button>
              </div>
              {!ablationMatrix || ablationMatrix.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 text-center">
                  Click <strong>Run All Ablations</strong> to compare Full, Without Language ID, Without Fallback, and Without Sarcasm side-by-side.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                      <tr>
                        <th className="px-4 py-2 font-medium">Variant</th>
                        <th className="px-4 py-2 font-medium text-right">Accuracy</th>
                        <th className="px-4 py-2 font-medium text-right">Δ Acc</th>
                        <th className="px-4 py-2 font-medium text-right">Macro F1</th>
                        <th className="px-4 py-2 font-medium text-right">Δ F1</th>
                        <th className="px-4 py-2 font-medium text-right">Ext F1</th>
                        <th className="px-4 py-2 font-medium text-right">Lang Acc</th>
                        <th className="px-4 py-2 font-medium text-right">ECE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                      {ablationMatrix.map((a) => (
                        <tr key={a.variantKey} className={a.variantKey === 'full' ? 'bg-indigo-500/5 font-semibold' : ''}>
                          <td className="px-4 py-2 font-sans text-slate-900 dark:text-slate-100">{a.variantLabel}</td>
                          <td className="px-4 py-2 text-right">{pct(a.accuracy)}</td>
                          <td className={`px-4 py-2 text-right ${a.deltaAccuracyVsFull < 0 ? 'text-rose-500' : 'text-slate-500'}`}>
                            {a.deltaAccuracyVsFull > 0 ? '+' : ''}{(a.deltaAccuracyVsFull * 100).toFixed(1)} pp
                          </td>
                          <td className="px-4 py-2 text-right">{a.macroF1.toFixed(3)}</td>
                          <td className={`px-4 py-2 text-right ${a.deltaMacroF1VsFull < 0 ? 'text-rose-500' : 'text-slate-500'}`}>
                            {a.deltaMacroF1VsFull > 0 ? '+' : ''}{a.deltaMacroF1VsFull.toFixed(3)}
                          </td>
                          <td className="px-4 py-2 text-right">{a.aspectExtractionF1.toFixed(3)}</td>
                          <td className="px-4 py-2 text-right">{pct(a.languageAccuracy)}</td>
                          <td className="px-4 py-2 text-right">{a.ece.toFixed(3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Tab: Calibration (ECE) */}
          {activeTab === 'calibration' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <MetricTile label="Expected Calibration Error (ECE)" value={report.calibration.ece.toFixed(4)} subtext="Lower is better calibrated" />
                <MetricTile label="Lexicon ECE" value={report.comparison[0]?.ece?.toFixed(4) ?? '—'} subtext="Baseline 1" />
                <MetricTile label="TF-IDF + SVM ECE" value={report.comparison[1]?.ece?.toFixed(4) ?? '—'} subtext="Baseline 2" />
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h3 className="text-xs font-semibold mb-4">Reliability Diagram (Avg Confidence vs Observed Accuracy)</h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.calibration.bins.filter((b) => b.count > 0)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                      <XAxis dataKey="binLabel" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="avgConfidence" name="Avg Confidence" fill="#6366f1" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="accuracy" name="Observed Accuracy" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* Tab: Performance */}
          {activeTab === 'performance' && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricTile label="Throughput" value={`${report.performance.reviewsPerSec} rev/s`} subtext={`${report.performance.reviewsEvaluated} reviews evaluated`} />
              <MetricTile label="Avg / P95 Latency" value={`${report.performance.avgLatencyMs} / ${report.performance.p95LatencyMs} ms`} subtext={`Total ${report.performance.totalMs} ms`} />
              <MetricTile label="Memory (Heap / RSS)" value={`${report.performance.heapUsedMb} / ${report.performance.rssMb} MB`} subtext="Node.js process memory" />
              <MetricTile label="CPU (User / System)" value={`${report.performance.cpuUserMs} / ${report.performance.cpuSystemMs} ms`} subtext="Measured during test run" />
            </div>
          )}

          {/* Error Analysis Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Error Analysis — Misclassified Examples ({report.errorAnalysis.length})
              </h2>
            </div>
            {report.errorAnalysis.length === 0 ? (
              <p className="px-5 py-6 text-xs text-emerald-600 dark:text-emerald-400 text-center">
                No misclassifications on this test split.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Review</th>
                      <th className="px-4 py-2 font-medium">Product</th>
                      <th className="px-4 py-2 font-medium">Aspect</th>
                      <th className="px-4 py-2 font-medium">Lang</th>
                      <th className="px-4 py-2 font-medium">True</th>
                      <th className="px-4 py-2 font-medium">Pred</th>
                      <th className="px-4 py-2 font-medium text-right">Conf</th>
                      <th className="px-4 py-2 font-medium">Diagnosed Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.errorAnalysis.map((e, i) => (
                      <tr key={`${e.reviewId}-${i}`}>
                        <td className="px-4 py-2 max-w-[240px] truncate text-slate-700 dark:text-slate-300" title={e.reviewText}>
                          {e.reviewText}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-slate-500">{e.product || '—'}</td>
                        <td className="px-4 py-2 font-medium whitespace-nowrap">{e.aspect}</td>
                        <td className="px-4 py-2 font-mono uppercase">{e.language}</td>
                        <td className="px-4 py-2 text-emerald-600 dark:text-emerald-400 capitalize">{e.trueLabel}</td>
                        <td className="px-4 py-2 text-rose-500 capitalize">{e.predictedLabel}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{e.confidence.toFixed(2)}</td>
                        <td className="px-4 py-2 text-slate-500">{e.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
