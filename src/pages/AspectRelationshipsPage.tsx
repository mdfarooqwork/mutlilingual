import { useEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { api, type FilterParams } from '../api.ts';
import {
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
} from '../components/ui.tsx';

type RelationshipData = Awaited<ReturnType<typeof api.getAspectRelationships>>;

export function AspectRelationshipsPage({ filters }: { filters: FilterParams }) {
  const [data, setData] = useState<RelationshipData | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getAspectRelationships(filters)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load aspect relationships.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters]);

  const maxMatrixValue = useMemo(() => {
    if (!data) return 1;
    let m = 1;
    for (const row of data.matrix) {
      for (const v of row.values) {
        if (v > m) m = v;
      }
    }
    return m;
  }, [data]);

  const nodePositions = useMemo(() => {
    if (!data || data.nodes.length === 0) return new Map<string, { x: number; y: number }>();
    const cx = 260;
    const cy = 190;
    const r = Math.min(145, 95 + data.nodes.length * 4);
    const map = new Map<string, { x: number; y: number }>();
    data.nodes.forEach((n, idx) => {
      const angle = (2 * Math.PI * idx) / data.nodes.length - Math.PI / 2;
      map.set(n.id, {
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
      });
    });
    return map;
  }, [data]);

  if (loading) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;
  if (!data || data.aspects.length === 0) {
    return (
      <>
        <PageHeader
          title="Aspect Relationships"
          subtitle="Co-occurrence matrix, association rules, and interactive network graph"
        />
        <EmptyState
          title="No aspect co-occurrences yet"
          description="Upload a review dataset containing multi-aspect feedback to analyze aspect co-occurrence and association rules."
        />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Aspect Relationships"
        subtitle="Which product aspects are mentioned together across customer reviews"
      />

      <div className="flex items-start gap-2.5 text-xs bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900 rounded-lg px-4 py-3 text-blue-900 dark:text-blue-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          <strong>Note:</strong> {data.disclaimer}
        </span>
      </div>

      {/* Interactive Network Graph + Heatmap */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Co-Occurrence Network Graph
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click a node to highlight its connected aspects
              </p>
            </div>
            {selectedNode && (
              <button
                onClick={() => setSelectedNode(null)}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
              >
                Clear selection
              </button>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 520 380" className="w-full h-[360px]">
              {data.edges.map((edge, idx) => {
                const src = nodePositions.get(edge.source);
                const tgt = nodePositions.get(edge.target);
                if (!src || !tgt) return null;
                const active =
                  !selectedNode || edge.source === selectedNode || edge.target === selectedNode;
                return (
                  <line
                    key={idx}
                    x1={src.x}
                    y1={src.y}
                    x2={tgt.x}
                    y2={tgt.y}
                    stroke={active ? '#64748b' : '#cbd5e1'}
                    strokeOpacity={active ? Math.min(0.85, 0.25 + edge.weight * 0.08) : 0.15}
                    strokeWidth={Math.min(5, 1 + edge.weight * 0.4)}
                  />
                );
              })}

              {data.nodes.map((node) => {
                const pos = nodePositions.get(node.id);
                if (!pos) return null;
                const isSelected = selectedNode === node.id;
                const fill =
                  node.netScore > 10
                    ? '#10b981'
                    : node.netScore < -10
                    ? '#f43f5e'
                    : '#64748b';
                const radius = Math.min(24, Math.max(10, 8 + Math.sqrt(node.mentions) * 2.2));
                const dimmed =
                  selectedNode &&
                  !isSelected &&
                  !data.edges.some(
                    (e) =>
                      (e.source === selectedNode && e.target === node.id) ||
                      (e.target === selectedNode && e.source === node.id)
                  );
                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => setSelectedNode(isSelected ? null : node.id)}
                    className="cursor-pointer"
                    opacity={dimmed ? 0.25 : 1}
                  >
                    <circle
                      r={radius}
                      fill={fill}
                      stroke={isSelected ? '#0f172a' : '#ffffff'}
                      strokeWidth={isSelected ? 3 : 1.5}
                    />
                    <text
                      y={radius + 13}
                      textAnchor="middle"
                      className="text-[10px] font-medium fill-slate-700 dark:fill-slate-200 select-none"
                    >
                      {node.id}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-500 mt-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Positive net score
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-500" /> Neutral
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Negative net score
            </span>
          </div>
        </div>

        {/* Co-occurrence Heatmap */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Co-Occurrence Matrix Heatmap
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Counts of reviews mentioning both aspects together
          </p>
          <div className="overflow-x-auto">
            <table className="text-[11px] border-collapse">
              <thead>
                <tr>
                  <th className="p-1.5 text-left text-slate-400 font-medium">Aspect</th>
                  {data.aspects.map((a) => (
                    <th
                      key={a}
                      className="p-1.5 text-center font-medium text-slate-500 dark:text-slate-400 max-w-[68px] truncate"
                      title={a}
                    >
                      {a.length > 7 ? `${a.slice(0, 6)}…` : a}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.matrix.map((row) => (
                  <tr key={row.aspect}>
                    <td className="p-1.5 pr-3 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {row.aspect}
                    </td>
                    {row.values.map((val, colIdx) => {
                      const intensity = val === 0 ? 0 : Math.min(1, val / maxMatrixValue);
                      return (
                        <td
                          key={colIdx}
                          className="p-1.5 text-center font-mono border border-slate-100 dark:border-slate-800 min-w-[38px]"
                          style={{
                            backgroundColor:
                              val === 0
                                ? 'transparent'
                                : `rgba(59, 130, 246, ${(0.12 + intensity * 0.68).toFixed(2)})`,
                            color: intensity > 0.55 ? '#ffffff' : undefined,
                          }}
                          title={`${row.aspect} + ${data.aspects[colIdx]}: ${val}`}
                        >
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Association Rules */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Association Rules (Top {data.rules.length})
        </h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-3">
          Ranked by lift. Support = joint review share; Confidence = P(To | From); Lift &gt; 1 indicates positive association.
        </p>
        {data.rules.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">
            No association rules met the minimum support threshold.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                  <th className="py-2 pr-4 font-medium">From Aspect</th>
                  <th className="py-2 pr-4 font-medium">To Aspect</th>
                  <th className="py-2 pr-4 font-medium text-right">Co-Count</th>
                  <th className="py-2 pr-4 font-medium text-right">Support</th>
                  <th className="py-2 pr-4 font-medium text-right">Confidence</th>
                  <th className="py-2 font-medium text-right">Lift</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.rules.map((r, i) => (
                  <tr key={`${r.from}-${r.to}-${i}`}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                      {r.from}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">{r.to}</td>
                    <td className="py-2.5 pr-4 text-right font-mono">{r.coCount}</td>
                    <td className="py-2.5 pr-4 text-right font-mono">{r.support}</td>
                    <td className="py-2.5 pr-4 text-right font-mono">{r.confidence}</td>
                    <td className="py-2.5 text-right font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {r.lift}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
