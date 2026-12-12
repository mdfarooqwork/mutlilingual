import { useEffect, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Sparkles } from 'lucide-react';
import { api, type FilterParams, type OverviewResponse } from '../api.ts';
import {
  CHART_COLORS,
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
  PriorityText,
} from '../components/ui.tsx';

type ExecutiveData = Awaited<ReturnType<typeof api.getExecutiveIntelligence>>;

function DeltaBadge({
  value,
  suffix = '',
  invert = false,
  hasPrior,
}: {
  value: number | null;
  suffix?: string;
  invert?: boolean;
  hasPrior: boolean;
}) {
  if (!hasPrior || value === null) {
    return <span className="text-[10px] text-slate-400">No prior period</span>;
  }
  const good = invert ? value <= 0 : value >= 0;
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : ArrowRight;
  const cls =
    value === 0
      ? 'text-slate-500'
      : good
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-rose-600 dark:text-rose-400';
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-medium ${cls}`}>
      <Icon className="w-3 h-3" />
      {value > 0 ? '+' : ''}
      {value}
      {suffix} vs prior
    </span>
  );
}

export function OverviewPage({
  filters,
  onNavigate,
  onOpenReviewsWithFilter,
}: {
  filters: FilterParams;
  onNavigate: (page: string) => void;
  onOpenReviewsWithFilter?: (patch: Partial<FilterParams>) => void;
}) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [exec, setExec] = useState<ExecutiveData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([api.getOverview(filters), api.getExecutiveIntelligence(filters)])
      .then(([overviewRes, execRes]) => {
        if (active) {
          setData(overviewRes);
          setExec(execRes);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load overview');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters]);

  if (loading) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;
  if (!data || !data.dataset || data.kpis.totalReviews === 0 || !exec) {
    return (
      <>
        <PageHeader
          title="Executive Overview"
          subtitle="Multilingual customer feedback intelligence summary"
        />
        <EmptyState
          title="Upload a dataset to see insights"
          description="Upload a CSV or JSON review dataset in Dataset Management, or load the bundled multilingual F55 sample dataset to explore aspect-level insights."
          actionLabel="Open Dataset Management"
          onAction={() => onNavigate('datasets')}
        />
      </>
    );
  }

  const sentimentPie = [
    { name: 'Positive', value: data.sentiment.counts.positive, color: CHART_COLORS.positive },
    { name: 'Neutral', value: data.sentiment.counts.neutral, color: CHART_COLORS.neutral },
    { name: 'Mixed', value: data.sentiment.counts.mixed, color: CHART_COLORS.mixed },
    { name: 'Negative', value: data.sentiment.counts.negative, color: CHART_COLORS.negative },
  ].filter((d) => d.value > 0);

  const mq = exec.managementQuestions;
  const k = exec.kpis;
  const openEvidence = (patch: Partial<FilterParams>) => {
    if (onOpenReviewsWithFilter) {
      onOpenReviewsWithFilter(patch);
    } else {
      onNavigate('reviews');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Overview"
        subtitle={
          data.dataset.isDemo
            ? `Demo dataset active: ${data.dataset.filename} (${data.dataset.validRowCount} valid reviews)`
            : `Active dataset: ${data.dataset.name} (${data.dataset.validRowCount} valid reviews)`
        }
        actions={
          <>
            <button
              onClick={() => onNavigate('analyzer')}
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Test Live Analyzer
            </button>
            <button
              onClick={() => onNavigate('datasets')}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 whitespace-nowrap"
            >
              Upload Dataset
            </button>
          </>
        }
      />

      {/* 8 Executive KPI Cards with Equal-Length Period Comparison */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <button
          onClick={() => openEvidence({ sentiment: 'all', aspect: 'all' })}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
        >
          <div className="text-[11px] font-medium text-slate-500">Total Reviews</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-slate-100">
            {k.totalReviews.toLocaleString()}
          </div>
          <div className="mt-1">
            <DeltaBadge value={k.deltas.totalReviewsDelta} hasPrior={k.hasPreviousPeriod} />
          </div>
        </button>

        <button
          onClick={() => openEvidence({ sentiment: 'positive' })}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 hover:border-emerald-400 transition-colors"
        >
          <div className="text-[11px] font-medium text-slate-500">Positive %</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
            {k.positivePct}%
          </div>
          <div className="mt-1">
            <DeltaBadge value={k.deltas.positivePctPp} suffix="pp" hasPrior={k.hasPreviousPeriod} />
          </div>
        </button>

        <button
          onClick={() => openEvidence({ sentiment: 'negative' })}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 hover:border-rose-400 transition-colors"
        >
          <div className="text-[11px] font-medium text-slate-500">Negative %</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1 text-rose-600 dark:text-rose-400">
            {k.negativePct}%
          </div>
          <div className="mt-1">
            <DeltaBadge value={k.deltas.negativePctPp} suffix="pp" invert hasPrior={k.hasPreviousPeriod} />
          </div>
        </button>

        <button
          onClick={() => openEvidence({ sentiment: 'neutral' })}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 hover:border-slate-400 transition-colors"
        >
          <div className="text-[11px] font-medium text-slate-500">Neutral %</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-slate-100">
            {k.neutralPct}%
          </div>
          <div className="mt-1">
            <DeltaBadge value={k.deltas.neutralPctPp} suffix="pp" hasPrior={k.hasPreviousPeriod} />
          </div>
        </button>

        <button
          onClick={() => onNavigate('recommendations')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 hover:border-rose-400 transition-colors"
        >
          <div className="text-[11px] font-medium text-slate-500">Critical Issues</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1 text-rose-600 dark:text-rose-400">
            {k.criticalIssues}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Priority recommendations</div>
        </button>

        <button
          onClick={() => onNavigate('emerging')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 hover:border-amber-400 transition-colors"
        >
          <div className="text-[11px] font-medium text-slate-500">Emerging Complaints</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1 text-amber-600 dark:text-amber-400">
            {k.emergingComplaints}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Normalized spike alerts</div>
        </button>

        <button
          onClick={() => onNavigate('trends')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 hover:border-emerald-400 transition-colors"
        >
          <div className="text-[11px] font-medium text-slate-500">Improving Aspects</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
            {k.improvingAspects}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Falling complaint share</div>
        </button>

        <button
          onClick={() => onNavigate('trends')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 hover:border-rose-400 transition-colors"
        >
          <div className="text-[11px] font-medium text-slate-500">Declining Aspects</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1 text-rose-600 dark:text-rose-400">
            {k.decliningAspects}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Rising complaint share</div>
        </button>
      </div>

      {/* Auto-generated Executive Briefing (grounded with clickable evidence) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-500" />
            Executive Briefing
          </h2>
          <span className="text-[10px] text-slate-400 font-mono">
            Engine: {exec.briefing.engine}
          </span>
        </div>
        <div className="space-y-2">
          {exec.briefing.sentences.map((s, idx) => (
            <button
              key={idx}
              onClick={() => openEvidence(s.filter)}
              className="w-full text-left text-xs leading-relaxed text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 px-3 py-2 rounded-md border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors flex items-center justify-between gap-3 group"
            >
              <span>{s.text}</span>
              <span className="text-[10px] font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap opacity-70 group-hover:opacity-100">
                {s.label} →
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 5 Management Questions + Forecast Confidence Band */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Five Management Questions
          </h2>
          <div className="space-y-3 text-xs">
            {[
              { q: '1. What happened?', a: mq.whatHappened },
              { q: '2. Why might it have happened?', a: mq.whyItHappened },
              { q: '3. What could happen next?', a: mq.whatNext },
              { q: '4. What should we do?', a: mq.whatToDo },
              { q: '5. Did our action work?', a: mq.didItWork },
            ].map((item) => (
              <div
                key={item.q}
                className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800"
              >
                <div className="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">
                  {item.q}
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Net Sentiment Forecast & Confidence Band
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Linear trend projection with ±1.96·SE confidence band (next 2 periods)
            </p>
          </div>
          {exec.forecast.length < 2 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 py-16">
              Add dated reviews across multiple periods to generate a forecast.
            </div>
          ) : (
            <div className="h-72 mt-auto">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={exec.forecast} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.35} />
                  <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="upper"
                    stroke="none"
                    fill="#3b82f6"
                    fillOpacity={0.14}
                    name="Upper 95% Band"
                  />
                  <Area
                    type="monotone"
                    dataKey="lower"
                    stroke="none"
                    fill="#ffffff"
                    fillOpacity={0.65}
                    name="Lower 95% Band"
                  />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    stroke={CHART_COLORS.positive}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    name="Actual Net Score"
                  />
                  <Line
                    type="monotone"
                    dataKey="predicted"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={{ r: 3 }}
                    name="Forecast"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Sentiment Distribution & Top Aspects */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Text Sentiment Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Derived strictly from review text (no star-rating override)
          </p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sentimentPie}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {sentimentPie.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
            {sentimentPie.map((s) => (
              <div key={s.name} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.name}
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {s.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Top Mentioned Aspects
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Positive, neutral, and negative clause-level counts
              </p>
            </div>
            <button
              onClick={() => onNavigate('aspects')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              View all aspects
            </button>
          </div>
          {data.topAspects.length === 0 ? (
            <p className="text-sm text-slate-500 py-16 text-center">No aspects detected in filtered reviews.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.topAspects.slice(0, 8)} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="aspect" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="positive" stackId="a" fill={CHART_COLORS.positive} name="Positive" />
                  <Bar dataKey="neutral" stackId="a" fill={CHART_COLORS.neutral} name="Neutral" />
                  <Bar dataKey="negative" stackId="a" fill={CHART_COLORS.negative} name="Negative" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Dominant Emotions & Top Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Dominant Emotions Detected
            </h2>
            <button
              onClick={() => onNavigate('emotions')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Emotion breakdown
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.emotions.map((e) => (
              <div key={e.emotion} className="flex items-center justify-between py-2 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">{e.emotion}</span>
                <div className="flex items-center gap-3 w-48">
                  <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden">
                    <div
                      className="h-full bg-slate-700 dark:bg-slate-300"
                      style={{ width: `${Math.min(100, e.percentage)}%` }}
                    />
                  </div>
                  <span className="w-12 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {e.percentage}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Top Evidence-Traced Recommendations
            </h2>
            <button
              onClick={() => onNavigate('recommendations')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              All recommendations
            </button>
          </div>
          {data.topRecommendations.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No actionable signals above threshold.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.topRecommendations.map((r) => (
                <div key={r.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {r.aspect}
                      </span>
                      <PriorityText priority={r.priority} />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                      {r.observation}
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                    {r.priorityScore}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
