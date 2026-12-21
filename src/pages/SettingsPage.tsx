import { useEffect, useRef, useState } from 'react';
import { Database, Download, Upload } from 'lucide-react';
import { api, type AppSettings, type DbStatus, type TaxonomyDomain } from '../api.ts';
import { ErrorBanner, LoadingPanel, PageHeader } from '../components/ui.tsx';

export function SettingsPage({
  theme,
  onToggleTheme,
}: {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [dbStatus, setDbStatus] = useState<DbStatus | null>(null);
  const [activeEngineLabel, setActiveEngineLabel] = useState<string>('');
  const [domains, setDomains] = useState<Array<{ domain: TaxonomyDomain; label: string; aspectCount: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const restoreRef = useRef<HTMLInputElement>(null);

  const load = () => {
    setLoading(true);
    api
      .getSettings()
      .then((res) => {
        setSettings(res.settings);
        setDbStatus(res.dbStatus);
        setActiveEngineLabel(res.activeEngineLabel || res.settings.activeEngine);
        setDomains(res.domains);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load settings'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    setMsg(null);
    setError(null);
    try {
      const res = await api.saveSettings(settings);
      setSettings(res.settings);
      setMsg('Settings saved to database.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    setRestoring(true);
    setMsg(null);
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const res = await api.restoreDb(parsed);
      setDbStatus(res.status);
      const totalRestored = Object.values(res.restoredCounts).reduce((a, b) => a + b, 0);
      setMsg(`Database restored successfully (${totalRestored.toLocaleString()} total rows imported).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore database backup');
    } finally {
      setRestoring(false);
      if (restoreRef.current) restoreRef.current.value = '';
    }
  };

  if (loading) return <LoadingPanel />;
  if (error && !settings) return <ErrorBanner message={error} />;

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Settings"
        subtitle="Configure default domain taxonomy, recommendation thresholds, database persistence, backup & restore, and service endpoints"
      />

      {error && <ErrorBanner message={error} />}
      {msg && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          {msg}
        </div>
      )}

      {settings && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 text-xs">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">Appearance</div>
              <div className="text-slate-500 mt-0.5">Switch between light and dark workspace themes</div>
            </div>
            <button
              onClick={onToggleTheme}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium capitalize"
            >
              {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Default Aspect Taxonomy Domain</span>
              <select
                value={settings.defaultDomain}
                onChange={(e) => setSettings({ ...settings, defaultDomain: e.target.value as TaxonomyDomain })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
              >
                {domains.map((d) => (
                  <option key={d.domain} value={d.domain}>
                    {d.label} ({d.aspectCount} aspects)
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Min Mentions for Recommendations</span>
              <input
                type="number"
                min={1}
                max={100}
                value={settings.minMentionsForRecommendation}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    minMentionsForRecommendation: Math.max(1, Number(e.target.value)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Transformer NLP Service URL (FastAPI or Hugging Face Space)
              </span>
              <input
                value={settings.fastApiUrl}
                onChange={(e) => setSettings({ ...settings, fastApiUrl: e.target.value })}
                placeholder="http://localhost:8000"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono"
              />
            </label>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono">
            <div>
              <div className="text-slate-500">Active Engine</div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                {settings.activeEngine}
              </div>
            </div>
            <div>
              <div className="text-slate-500">FastAPI Service</div>
              <div className={`font-semibold mt-0.5 ${settings.fastApiConnected ? 'text-emerald-500' : 'text-slate-500'}`}>
                {settings.fastApiConnected ? 'Connected' : 'Not connected (rule engine only)'}
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={save}
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 font-medium disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      )}

      {/* Database Persistence, Table Counts & Backup / Restore */}
      {dbStatus && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Database className="w-4 h-4 text-indigo-500 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  System & Database Status
                </h2>
                <p className="text-slate-500 mt-0.5 font-mono">{dbStatus.driverLabel}</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-md border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium whitespace-nowrap">
              {dbStatus.driver === 'mysql' ? 'MySQL 8 Active' : 'SQLite Active (Fallback)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            <div>
              <div className="text-slate-500">Active Driver</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {dbStatus.driver === 'mysql' ? 'mysql' : 'sqlite'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">DB_CLIENT Setting</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {dbStatus.requestedClient || 'auto'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Database Target</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                {dbStatus.database}
              </div>
            </div>
            <div className="sm:col-span-3 pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500">Active NLP Engine</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {activeEngineLabel || 'Rule-based ABSA + Gemini fallback'}
              </span>
            </div>
            {dbStatus.fallbackReason && (
              <div className="sm:col-span-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-amber-700 dark:text-amber-300">
                <span className="font-semibold">Why MySQL was not used:</span> {dbStatus.fallbackReason}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {Object.entries(dbStatus.tableCounts).map(([table, count]) => (
              <div
                key={table}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2"
              >
                <div className="text-[11px] font-mono text-slate-500 truncate">{table}</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {count.toLocaleString()}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
            <a
              href={api.backupDbUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Export Database Backup (JSON)
            </a>
            <input
              ref={restoreRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => handleRestoreFile(e.target.files?.[0])}
            />
            <button
              onClick={() => restoreRef.current?.click()}
              disabled={restoring}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 font-medium disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" /> {restoring ? 'Restoring...' : 'Restore from Backup'}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Configure <code className="font-mono">MYSQL_HOST</code>, <code className="font-mono">MYSQL_PORT</code>,{' '}
            <code className="font-mono">MYSQL_USER</code>, <code className="font-mono">MYSQL_PASSWORD</code>, and{' '}
            <code className="font-mono">MYSQL_DATABASE</code> in <code className="font-mono">.env</code> to connect to MySQL 8 using{' '}
            <code className="font-mono">database/schema.sql</code>. When no MySQL server is reachable, InsightLens persists all tables to{' '}
            <code className="font-mono">data/insightlens.db</code> automatically.
          </p>
        </div>
      )}
    </div>
  );
}
