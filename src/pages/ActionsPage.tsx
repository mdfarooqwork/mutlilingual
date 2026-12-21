import { useEffect, useState } from 'react';
import { Kanban, Plus, Table2, Trash2 } from 'lucide-react';
import { api, type ActionItem, type FilterParams } from '../api.ts';
import { CreateActionModal } from '../components/CreateActionModal.tsx';
import { EmptyState, ErrorBanner, LoadingPanel, PageHeader, PriorityText } from '../components/ui.tsx';

type ActionWithImpact = Awaited<ReturnType<typeof api.getActions>>['actions'][number];

const STATUS_COLUMNS: Array<{ id: ActionItem['status']; label: string }> = [
  { id: 'open', label: 'Open' },
  { id: 'under_review', label: 'Under review' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'resolved', label: 'Resolved' },
];

export function ActionsPage({ filters }: { filters?: FilterParams }) {
  const [actions, setActions] = useState<ActionWithImpact[]>([]);
  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .getActions(filters?.datasetId, filters?.productId)
      .then((res) => setActions(res.actions))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load actions.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [filters?.datasetId, filters?.productId]);

  const handleStatusChange = async (id: string, status: ActionItem['status']) => {
    try {
      await api.updateAction(id, { status });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteAction(id);
      setActions((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete action.');
    }
  };

  if (loading && actions.length === 0) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Action Tracker"
        subtitle="Track business actions from customer issues through resolution and measure before-vs-after sentiment impact"
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                onClick={() => setView('kanban')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs ${
                  view === 'kanban'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                Kanban
              </button>
              <button
                onClick={() => setView('table')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs ${
                  view === 'table'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Table
              </button>
            </div>
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Create action
            </button>
          </div>
        }
      />

      {actions.length === 0 ? (
        <EmptyState
          title="No actions tracked yet"
          description="Create an action directly from Recommendations, Emerging Issues, or Ask InsightLens to track ownership and measure before-vs-after sentiment."
          actionLabel="Create first action"
          onAction={() => setShowCreate(true)}
        />
      ) : view === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {STATUS_COLUMNS.map((col) => {
            const colItems = actions.filter((a) => a.status === col.id);
            return (
              <div
                key={col.id}
                className="bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-3"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {col.label}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">{colItems.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colItems.length === 0 ? (
                    <div className="text-[11px] text-slate-400 text-center py-6 border border-dashed border-slate-300 dark:border-slate-700 rounded">
                      No items
                    </div>
                  ) : (
                    colItems.map((a) => (
                      <div
                        key={a.id}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {a.title}
                          </span>
                          <button
                            onClick={() => handleDelete(a.id)}
                            className="text-slate-400 hover:text-rose-500 shrink-0"
                            aria-label="Delete action"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[10px]">
                          <PriorityText priority={a.priority} />
                          {a.priorityScore !== null && a.priorityScore !== undefined && (
                            <span className="font-mono text-slate-500">
                              score {a.priorityScore}
                            </span>
                          )}
                          {a.department && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {a.department}
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-slate-500 space-y-0.5">
                          {a.owner && <div>Owner: {a.owner}</div>}
                          {a.aspect && <div>Aspect: {a.aspect}</div>}
                          {a.dueDate && <div>Deadline: {a.dueDate}</div>}
                        </div>

                        {/* Before vs After Impact */}
                        <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-[10px] space-y-0.5">
                          <div className="font-medium text-slate-700 dark:text-slate-300">
                            Before vs After ({a.impact.actionDate})
                          </div>
                          <div className="font-mono text-slate-600 dark:text-slate-400">
                            Before: {a.impact.beforeNetScore !== null ? `${a.impact.beforeNetScore}` : '—'} (n={a.impact.beforeCount}) · After: {a.impact.afterNetScore !== null ? `${a.impact.afterNetScore}` : '—'} (n={a.impact.afterCount})
                          </div>
                          <div className="text-slate-400 leading-snug">
                            {a.impact.meaningfulness}
                          </div>
                        </div>

                        <select
                          value={a.status}
                          onChange={(e) => handleStatusChange(a.id, e.target.value as ActionItem['status'])}
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px]"
                        >
                          {STATUS_COLUMNS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Action</th>
                  <th className="px-3 py-2.5 font-medium">Department</th>
                  <th className="px-3 py-2.5 font-medium">Owner</th>
                  <th className="px-3 py-2.5 font-medium">Priority</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Before vs After</th>
                  <th className="px-3 py-2.5 font-medium">Deadline</th>
                  <th className="px-3 py-2.5 font-medium text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {actions.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{a.title}</div>
                      {a.aspect && <div className="text-[10px] text-slate-500">{a.aspect}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{a.department || '—'}</td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{a.owner || '—'}</td>
                    <td className="px-3 py-2.5">
                      <PriorityText priority={a.priority} />
                    </td>
                    <td className="px-3 py-2.5">
                      <select
                        value={a.status}
                        onChange={(e) => handleStatusChange(a.id, e.target.value as ActionItem['status'])}
                        className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px]"
                      >
                        {STATUS_COLUMNS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2.5 text-[11px]">
                      <div className="font-mono">
                        {a.impact.beforeNetScore ?? '—'} → {a.impact.afterNetScore ?? '—'}{' '}
                        <span className="text-slate-400">
                          (n={a.impact.beforeCount}/{a.impact.afterCount})
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400">{a.impact.meaningfulness}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-500">{a.dueDate || '—'}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        onClick={() => handleDelete(a.id)}
                        className="text-slate-400 hover:text-rose-500"
                        aria-label="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showCreate && (
        <CreateActionModal
          initial={{ title: '' }}
          onClose={() => setShowCreate(false)}
          onCreated={() => load()}
        />
      )}
    </div>
  );
}
