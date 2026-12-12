import type { ReactNode } from 'react';
import { Database, AlertCircle } from 'lucide-react';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function MetricTile({
  label,
  value,
  subtext,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'default' | 'positive' | 'negative' | 'warning';
}) {
  const toneClass =
    tone === 'positive'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'negative'
      ? 'text-rose-600 dark:text-rose-400'
      : tone === 'warning'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-slate-900 dark:text-slate-100';

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3.5">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`text-2xl font-semibold tabular-nums tracking-tight mt-1 ${toneClass}`}>
        {value}
      </div>
      {subtext && (
        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">{subtext}</div>
      )}
    </div>
  );
}

export function SentimentLabelText({ sentiment }: { sentiment: string }) {
  const s = sentiment.toLowerCase();
  const color =
    s === 'positive'
      ? 'text-emerald-700 dark:text-emerald-400'
      : s === 'negative'
      ? 'text-rose-700 dark:text-rose-400'
      : s === 'mixed'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-slate-600 dark:text-slate-300';

  const dot =
    s === 'positive'
      ? 'bg-emerald-500'
      : s === 'negative'
      ? 'bg-rose-500'
      : s === 'mixed'
      ? 'bg-amber-500'
      : 'bg-slate-400';

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium capitalize whitespace-nowrap ${color}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
      {s}
    </span>
  );
}

export function PriorityText({ priority }: { priority: string }) {
  const color =
    priority === 'Critical'
      ? 'text-rose-700 dark:text-rose-400'
      : priority === 'High'
      ? 'text-amber-700 dark:text-amber-400'
      : priority === 'Medium'
      ? 'text-blue-700 dark:text-blue-400'
      : priority === 'Insufficient evidence'
      ? 'text-slate-500 dark:text-slate-400'
      : 'text-emerald-700 dark:text-emerald-400';
  return <span className={`text-xs font-semibold whitespace-nowrap ${color}`}>{priority}</span>;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon = 'database',
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: 'database' | 'alert';
}) {
  const Icon = icon === 'alert' ? AlertCircle : Database;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-6 py-12 text-center">
      <Icon className="w-8 h-8 mx-auto text-slate-400 mb-3" />
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-4 inline-flex items-center px-3.5 py-2 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function LoadingPanel() {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3 animate-pulse">
      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/4" />
      <div className="h-8 bg-slate-100 dark:bg-slate-800/70 rounded w-full" />
      <div className="h-8 bg-slate-100 dark:bg-slate-800/70 rounded w-5/6" />
      <div className="h-8 bg-slate-100 dark:bg-slate-800/70 rounded w-2/3" />
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300 rounded-lg px-4 py-3 text-sm">
      {message}
    </div>
  );
}

export const CHART_COLORS = {
  positive: '#16a34a',
  neutral: '#64748b',
  negative: '#dc2626',
  mixed: '#d97706',
  primary: '#2563eb',
};
