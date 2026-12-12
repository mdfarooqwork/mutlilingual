import React from "react";
import {
  LayoutDashboard,
  Package,
  FileText,
  Layers,
  TrendingUp,
  Sparkles,
  PieChart,
  Database,
  Cloud,
  Brain,
  X,
  ChevronRight
} from "lucide-react";
import { DatasetInfo } from "../../types";

interface SidebarProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  datasetInfo: DatasetInfo;
  isOpen: boolean;
  onClose: () => void;
  selectedProductName?: string;
  onOpenKaggleHub?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onNavigate,
  datasetInfo,
  isOpen,
  onClose,
  selectedProductName,
  onOpenKaggleHub,
}) => {
  const mainNavItems = [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      description: "Search & discover products",
    },
    {
      id: "dashboard",
      label: "Product Intelligence",
      icon: PieChart,
      description: selectedProductName ? selectedProductName : "Single product report",
    },
    {
      id: "aspects",
      label: "Aspects",
      icon: Layers,
      description: "Aspect-based sentiment",
    },
    {
      id: "reviews",
      label: "Reviews",
      icon: FileText,
      description: "Customer feedback voices",
    },
    {
      id: "trends",
      label: "Trends",
      icon: TrendingUp,
      description: "Sentiment trajectory",
    },
    {
      id: "insights",
      label: "AI Insights",
      icon: Sparkles,
      description: "Decision recommendations",
    },
    {
      id: "nlp",
      label: "NLP & Word Cloud",
      icon: Cloud,
      description: "TF-IDF, WordCloud & Models",
    },
    {
      id: "products",
      label: "Products",
      icon: Package,
      description: "All products catalog",
    },
  ];

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs transition-opacity lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200/80 bg-white transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isOpen ? "translate-x-0 shadow-xl" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-slate-100 px-5">
          <button
            type="button"
            onClick={() => onNavigate("overview")}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1">
                <span className="text-sm font-extrabold tracking-tight text-slate-900">
                  InsightLens
                </span>
                <span className="text-[10px] font-bold text-indigo-600">AI</span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Selected Product Context Indicator */}
        {selectedProductName && (
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Active Focus
            </div>
            <div className="text-xs font-bold text-slate-800 truncate">
              {selectedProductName}
            </div>
          </div>
        )}

        {/* Main Navigation */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Intelligence
          </div>
          {mainNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentRoute === item.id;

            return (
              <button
                key={item.id}
                id={`sidebar-nav-${item.id}`}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onClose();
                }}
                className={`group relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 transition ${
                      isActive
                        ? "text-white"
                        : "text-slate-400 group-hover:text-slate-700"
                    }`}
                  />
                  <span>{item.label}</span>
                </div>

                {isActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                )}
              </button>
            );
          })}

          {/* Secondary Utilities Section: Comparison placed secondary as requested */}
          <div className="pt-4 mt-4 border-t border-slate-100">
            <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Secondary Tools
            </div>
            <button
              id="sidebar-nav-compare"
              type="button"
              onClick={() => {
                onNavigate("compare");
                onClose();
              }}
              className={`group flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                currentRoute === "compare"
                  ? "bg-slate-900 text-white"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              }`}
            >
              <div className="flex items-center gap-2">
                <Database className="h-3.5 w-3.5 text-slate-400" />
                <span>Side-by-Side Matrix</span>
              </div>
              <span className="text-[10px] text-slate-400">Tool</span>
            </button>

            {onOpenKaggleHub && (
              <button
                id="sidebar-nav-kaggle-hub"
                type="button"
                onClick={() => {
                  onOpenKaggleHub();
                  onClose();
                }}
                className="group flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-sky-700 hover:bg-sky-50 transition"
              >
                <div className="flex items-center gap-2">
                  <Database className="h-3.5 w-3.5 text-sky-500" />
                  <span className="font-semibold">Kaggle Dataset Hub</span>
                </div>
                <span className="rounded bg-sky-100 px-1 py-0.5 text-[9px] font-bold text-sky-700">
                  Data
                </span>
              </button>
            )}
          </div>
        </nav>

        {/* Minimal Footer */}
        <div className="border-t border-slate-100 p-3 bg-slate-50/40">
          <button
            type="button"
            onClick={onOpenKaggleHub}
            className="w-full text-left rounded-xl border border-slate-200/70 bg-white p-2.5 text-xs text-slate-600 hover:border-sky-300 hover:shadow-2xs transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Source Dataset
              </span>
              <span className="flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </div>
            <div className="mt-1 text-[11px] font-bold text-slate-800 truncate">
              {datasetInfo.name}
            </div>
            <div className="text-[10px] text-sky-600 font-medium mt-0.5 flex items-center justify-between">
              <span>{datasetInfo.totalReviews.toLocaleString()} reviews</span>
              <span className="text-slate-400 hover:text-sky-600">Switch source →</span>
            </div>
          </button>
        </div>
      </aside>
    </>
  );
};
