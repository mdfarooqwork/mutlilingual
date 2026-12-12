import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { api, type ActionItem } from '../api.ts';

export interface ActionDraft {
  title: string;
  aspect?: string | null;
  productName?: string | null;
  department?: string | null;
  priority?: ActionItem['priority'];
  priorityScore?: number | null;
  owner?: string | null;
  dueDate?: string | null;
  notes?: string | null;
  linkedReviewIds?: string[];
  recommendationId?: string | null;
}

export function CreateActionModal({
  initial,
  onClose,
  onCreated,
}: {
  initial: ActionDraft;
  onClose: () => void;
  onCreated?: (created: ActionItem) => void;
}) {
  const [title, setTitle] = useState(initial.title || '');
  const [department, setDepartment] = useState(initial.department || 'Product');
  const [owner, setOwner] = useState(initial.owner || '');
  const [priority, setPriority] = useState<ActionItem['priority']>(initial.priority || 'High');
  const [priorityScore, setPriorityScore] = useState<string>(
    initial.priorityScore !== undefined && initial.priorityScore !== null
      ? String(initial.priorityScore)
      : ''
  );
  const [status, setStatus] = useState<ActionItem['status']>('open');
  const [dueDate, setDueDate] = useState(initial.dueDate || '');
  const [notes, setNotes] = useState(initial.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Action title is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api.createAction({
        title: title.trim(),
        aspect: initial.aspect ?? null,
        productName: initial.productName ?? null,
        department: department.trim() || null,
        owner: owner.trim() || null,
        priority,
        priorityScore: priorityScore.trim() ? Number(priorityScore) : null,
        status,
        dueDate: dueDate || null,
        notes: notes.trim() || null,
        linkedReviewIds: initial.linkedReviewIds ?? [],
        recommendationId: initial.recommendationId ?? null,
      });
      onCreated?.(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create action.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-lg shadow-xl">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Create Action
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          {error && (
            <div className="p-2.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
              {error}
            </div>
          )}

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Title *
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              placeholder="e.g. Resolve standby battery drain"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Department
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="Product">Product</option>
                <option value="Engineering">Engineering</option>
                <option value="Support">Support</option>
                <option value="Operations">Operations</option>
                <option value="Supply Chain">Supply Chain</option>
                <option value="Marketing">Marketing</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Owner
              </label>
              <input
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                placeholder="Name or team"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ActionItem['priority'])}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Priority Score
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={priorityScore}
                onChange={(e) => setPriorityScore(e.target.value)}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                placeholder="0–100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Deadline
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Initial Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ActionItem['status'])}
              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
            >
              <option value="open">Open</option>
              <option value="under_review">Under review</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              placeholder="Hypothesis, next steps, or context..."
            />
          </div>

          {(initial.linkedReviewIds?.length ?? 0) > 0 && (
            <div className="text-[11px] text-slate-500">
              Linked source reviews: <span className="font-mono">{initial.linkedReviewIds!.length}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-3.5 py-1.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Create Action'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
