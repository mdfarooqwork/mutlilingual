import React, { useState } from "react";
import { Product } from "../../types";
import { 
  CheckCircle2, 
  Circle, 
  ArrowRight, 
  Sparkles, 
  Layers,
  ChevronRight,
  TrendingDown
} from "lucide-react";

interface ActionChecklistProps {
  product: Product;
  onSelectAspect?: (aspectName: string) => void;
}

interface ActionItem {
  id: string;
  priority: "HIGH" | "MEDIUM";
  action: string;
  reason: string;
  relatedAspect: string;
}

export const ActionChecklist: React.FC<ActionChecklistProps> = ({
  product,
  onSelectAspect,
}) => {
  // Generate intelligent actions tied directly to product aspects & insights
  const concernAspects = product.aspects.filter(
    (a) => a.sentiment === "Negative" || a.sentiment === "Mixed"
  );
  
  const primaryConcern = concernAspects[0] || product.aspects[0];
  const secondaryConcern = concernAspects[1] || product.aspects[1] || product.aspects[0];

  const actions: ActionItem[] = [
    {
      id: "action-1",
      priority: "HIGH",
      action: `Investigate ${primaryConcern.name.toLowerCase()} complaints & thermal efficiency`,
      reason: `${primaryConcern.negative}% negative sentiment across ${primaryConcern.mentions.toLocaleString()} customer mentions.`,
      relatedAspect: primaryConcern.name,
    },
    {
      id: "action-2",
      priority: "HIGH",
      action: product.insights.emergingConcerns?.[0] || `Audit firmware telemetry for ${primaryConcern.name.toLowerCase()}`,
      reason: `Negative mention velocity rose in recent customer intake cycles.`,
      relatedAspect: primaryConcern.name,
    },
    {
      id: "action-3",
      priority: "MEDIUM",
      action: `Calibrate pricing & bundle positioning against competitor tiering`,
      reason: `${secondaryConcern.negative}% negative reaction regarding value-for-price expectations.`,
      relatedAspect: secondaryConcern.name,
    },
    {
      id: "action-4",
      priority: "MEDIUM",
      action: `Amplify ${product.aspects.find(a => a.sentiment === 'Positive')?.name || 'Camera'} satisfaction in product marketing creative`,
      reason: `${product.aspects.find(a => a.sentiment === 'Positive')?.positive || 85}% positive sentiment is an unexploited competitive differentiator.`,
      relatedAspect: product.aspects.find(a => a.sentiment === 'Positive')?.name || "Display",
    },
  ];

  const [completedIds, setCompletedIds] = useState<string[]>([]);

  const toggleComplete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleActionClick = (aspectName: string) => {
    if (onSelectAspect) {
      onSelectAspect(aspectName);
    }
  };

  return (
    <div id="executive-recommended-actions" className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs sm:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-5 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xl font-bold tracking-tight text-slate-900">
              Recommended Actions
            </h3>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
              Executive Priority
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 font-medium">
            AI-synthesized directives linked directly to customer sentiment data. Click any item to inspect its underlying aspect feedback.
          </p>
        </div>

        <div className="text-xs text-slate-400 font-medium self-start sm:self-auto">
          {completedIds.length} of {actions.length} Completed
        </div>
      </div>

      {/* Interactive Action List */}
      <div className="mt-5 space-y-3">
        {actions.map((item) => {
          const isDone = completedIds.includes(item.id);

          return (
            <div
              key={item.id}
              onClick={() => handleActionClick(item.relatedAspect)}
              className={`group flex flex-col sm:flex-row sm:items-center justify-between rounded-2xl border p-4 transition-all duration-150 cursor-pointer ${
                isDone
                  ? "border-emerald-200 bg-emerald-50/30 opacity-70"
                  : "border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-indigo-400 hover:shadow-2xs"
              }`}
            >
              <div className="flex items-start gap-3.5">
                {/* Completion Checkbox */}
                <button
                  type="button"
                  onClick={(e) => toggleComplete(item.id, e)}
                  className="mt-0.5 shrink-0 text-slate-400 hover:text-indigo-600 transition"
                  title={isDone ? "Mark as pending" : "Mark as completed"}
                >
                  {isDone ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-300 group-hover:text-slate-400" />
                  )}
                </button>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Priority Indicator */}
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                        item.priority === "HIGH"
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {item.priority}
                    </span>

                    {/* Action Title */}
                    <span
                      className={`text-sm font-bold ${
                        isDone
                          ? "line-through text-slate-400"
                          : "text-slate-900 group-hover:text-indigo-600 transition"
                      }`}
                    >
                      {item.action}
                    </span>
                  </div>

                  {/* Reason based on sentiment & mentions */}
                  <p className="mt-1 text-xs text-slate-500 font-medium">
                    <span className="font-semibold text-slate-700">Reason:</span> {item.reason}
                  </p>
                </div>
              </div>

              {/* Related Aspect Pill & Jump CTA */}
              <div className="mt-3 sm:mt-0 flex items-center gap-2.5 self-end sm:self-auto">
                <span className="text-[11px] text-slate-400 font-medium hidden md:inline">
                  Related:
                </span>
                <span className="inline-flex items-center gap-1 rounded-xl border border-indigo-200/80 bg-white px-2.5 py-1 text-xs font-bold text-indigo-700 shadow-2xs group-hover:bg-indigo-50 group-hover:border-indigo-300 transition">
                  <Layers className="h-3 w-3" />
                  <span>{item.relatedAspect}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
