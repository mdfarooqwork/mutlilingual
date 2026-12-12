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
import { api } from '../api.ts';
import { ErrorBanner, LoadingPanel, MetricTile, PageHeader } from '../components/ui.tsx';
import type {
  ClassificationSummary,
  FullAspectEvaluationReport,
} from '../../server/evaluationEngine.ts';

type EvalTab =
  | 'sentiment'
  | 'language'
  | 'extraction'
  | 'emotion'
  | 'per_language'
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

export function EvaluationPage() {
  const [report, setReport] = useState<FullAspectEvaluationReport | null>(null);
  const [history, setHistory] = useState<RunHistoryItem[]>([]);
  const [activeTab, setActiveTab] = useState<EvalTab>('sentiment');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ablation toggles
  const [ablation, setAblation] = useState({
    disableLanguageId: false,
    disableFallback: false,
    disableSarcasm: false,
  });

  // Aspect_Key.csv upload & column mapping state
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
        setReport(latest as unknown as FullAspectEvaluationReport);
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
        mapping: prev.suggestedMapping,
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
      const res = await api.runAspectEval({
        content: pendingCsv.content,
        datasetName: pendingCsv.name,
        mapping: pendingCsv.mapping,
        ablation,
        isSynthetic: false,
      });
      setReport(res as unknown as FullAspectEvaluationReport);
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

  const handleRunSynthetic = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runSyntheticEval(ablation);
      setReport(res as unknown as FullAspectEvaluationReport);
      const hist = await api.getAspectEvalHistory();
      setHistory(hist.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Synthetic benchmark failed');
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
        const res = await api.runAspectEval({
          content: lastUploadedContent.content,
          datasetName: lastUploadedContent.name,
          mapping: lastUploadedContent.mapping,
          ablation,
          isSynthetic: false,
        });
        setReport(res as unknown as FullAspectEvaluationReport);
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
      const res = await api.getAspectEvalById(id);
      setReport(res as unknown as FullAspectEvaluationReport);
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
    { id: 'calibration', label: 'Calibration (ECE)' },
    { id: 'performance', label: 'Performance' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model Evaluation"
        subtitle="Aspect-level benchmark comparing Lexicon, TF-IDF + Linear SVM, and Proposed Hybrid Pipeline on Aspect_Key.csv"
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
              onClick={handleRunSynthetic}
              disabled={running}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              Run Synthetic Benchmark
            </button>
            {report && (
              <>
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

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            {(
              [
                ['reviewId', 'Review ID (optional)'],
                ['reviewText', 'Review Text *'],
                ['aspect', 'Aspect *'],
                ['sentiment', 'Sentiment *'],
                ['language', 'Language (optional)'],
                ['emotion', 'Emotion (optional)'],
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

      {/* Ablation Study Controls + Saved Run History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs print:hidden">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Ablation Study:</span>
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

      {!report ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No evaluation run saved yet
          </div>
          <p className="text-xs text-slate-500 max-w-xl mx-auto">
            Upload your ground-truth <code className="font-mono">Aspect_Key.csv</code> (columns:{' '}
            <code className="font-mono">review_id, review_text, aspect, sentiment, language</code>) or click{' '}
            <strong>Run Synthetic Benchmark</strong> to evaluate Baseline 1 (Lexicon), Baseline 2 (TF-IDF + SVM), and the Proposed Hybrid Pipeline.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Dataset Metadata & Synthetic Benchmark Label */}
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
              <span className="font-mono">
                Split: {report.trainRows} train / {report.testRows} test ({report.testReviewCount} unique reviews)
              </span>
            </div>
            <span className="font-mono">
              {report.modelVersion} · {new Date(report.evaluatedAt).toLocaleString()}
            </span>
          </div>

          {/* 3-Model Side-by-Side Comparison Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Side-by-Side Model Comparison (Same Test Split)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Approach</th>
                    <th className="px-4 py-2.5 font-medium text-right">Sentiment Acc</th>
                    <th className="px-4 py-2.5 font-medium text-right">Macro F1</th>
                    <th className="px-4 py-2.5 font-medium text-right">Weighted F1</th>
                    <th className="px-4 py-2.5 font-medium text-right">Aspect Ext F1</th>
                    <th className="px-4 py-2.5 font-medium text-right">Lang Acc</th>
                    <th className="px-4 py-2.5 font-medium text-right">ECE</th>
                    <th className="px-4 py-2.5 font-medium text-right">Rev/s</th>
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
                      </td>
                      <td className="px-4 py-2.5 text-right">{pct(row.aspectSentimentAccuracy)}</td>
                      <td className="px-4 py-2.5 text-right">{row.aspectSentimentMacroF1.toFixed(3)}</td>
                      <td className="px-4 py-2.5 text-right">{row.aspectSentimentWeightedF1.toFixed(3)}</td>
                      <td className="px-4 py-2.5 text-right">
                        {row.modelKey === 'baseline_tfidf_svm' ? '—' : row.aspectExtractionF1.toFixed(3)}
                      </td>
                      <td className="px-4 py-2.5 text-right">{pct(row.languageAccuracy)}</td>
                      <td className="px-4 py-2.5 text-right">{row.ece.toFixed(3)}</td>
                      <td className="px-4 py-2.5 text-right">{row.reviewsPerSec.toFixed(0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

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

          {/* Tab 1: Aspect Sentiment */}
          {activeTab === 'sentiment' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricTile label="Accuracy" value={pct(report.aspectSentiment.accuracy)} subtext={`n=${report.aspectSentiment.sampleCount}`} />
                <MetricTile label="Macro F1" value={report.aspectSentiment.macroF1.toFixed(3)} subtext={`Weighted F1 ${report.aspectSentiment.weightedF1.toFixed(3)}`} />
                <MetricTile label="Mixed-Sentiment Subset Acc" value={report.mixedSentiment.sampleCount > 0 ? pct(report.mixedSentiment.accuracy) : '—'} subtext={`${report.mixedSentiment.reviewCount} mixed reviews`} />
                <MetricTile label="Mixed-Sentiment Macro F1" value={report.mixedSentiment.sampleCount > 0 ? report.mixedSentiment.macroF1.toFixed(3) : '—'} subtext={`${report.mixedSentiment.sampleCount} aspect pairs`} />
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

          {/* Tab 2: Language Detection */}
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

          {/* Tab 3: Aspect Extraction */}
          {activeTab === 'extraction' && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricTile label="Precision" value={report.aspectExtraction.precision.toFixed(3)} subtext={`TP=${report.aspectExtraction.truePositives} / FP=${report.aspectExtraction.falsePositives}`} />
              <MetricTile label="Recall" value={report.aspectExtraction.recall.toFixed(3)} subtext={`TP=${report.aspectExtraction.truePositives} / FN=${report.aspectExtraction.falseNegatives}`} />
              <MetricTile label="F1 Score" value={report.aspectExtraction.f1.toFixed(3)} subtext={`${report.aspectExtraction.sampleReviews} test reviews`} />
              <MetricTile label="Baseline 1 F1" value={report.comparison[0]?.aspectExtractionF1.toFixed(3) ?? '—'} subtext="Lexicon engine" />
            </div>
          )}

          {/* Tab 4: Emotion */}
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

          {/* Tab 5: Per-Language */}
          {activeTab === 'per_language' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
                Per-Language Aspect Performance
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">Language</th>
                    <th className="px-4 py-2 font-medium text-right">Samples</th>
                    <th className="px-4 py-2 font-medium text-right">Sentiment Acc</th>
                    <th className="px-4 py-2 font-medium text-right">Sentiment Macro F1</th>
                    <th className="px-4 py-2 font-medium text-right">Aspect Hit Rate / F1</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {report.perLanguage.map((l) => (
                    <tr key={l.language}>
                      <td className="px-4 py-2 font-semibold uppercase">{l.language}</td>
                      <td className="px-4 py-2 text-right">{l.sampleCount}</td>
                      <td className="px-4 py-2 text-right">{pct(l.aspectSentimentAccuracy)}</td>
                      <td className="px-4 py-2 text-right">{l.aspectSentimentMacroF1.toFixed(3)}</td>
                      <td className="px-4 py-2 text-right">{l.aspectExtractionF1.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Tab 6: Calibration (ECE + Reliability Diagram) */}
          {activeTab === 'calibration' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <MetricTile label="Expected Calibration Error (ECE)" value={report.calibration.ece.toFixed(4)} subtext="Lower is better calibrated" />
                <MetricTile label="Lexicon ECE" value={report.comparison[0]?.ece.toFixed(4) ?? '—'} subtext="Baseline 1" />
                <MetricTile label="TF-IDF + SVM ECE" value={report.comparison[1]?.ece.toFixed(4) ?? '—'} subtext="Baseline 2" />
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

          {/* Tab 7: Performance */}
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
                        <td className="px-4 py-2 max-w-[260px] truncate text-slate-700 dark:text-slate-300" title={e.reviewText}>
                          {e.reviewText}
                        </td>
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
