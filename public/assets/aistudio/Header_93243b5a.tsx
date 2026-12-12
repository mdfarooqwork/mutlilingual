import React from "react";
import { 
  Search, 
  Menu, 
  Sparkles,
  ChevronRight,
  Command,
  Database
} from "lucide-react";
import { Product, DatasetInfo } from "../../types";

interface HeaderProps {
  products: Product[];
  selectedProduct: Product | null;
  onSelectProduct: (product: Product) => void;
  datasetInfo: DatasetInfo;
  onOpenMobileMenu: () => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (query: string) => void;
  onNavigate: (route: string, productId?: string) => void;
  currentRoute: string;
  onOpenKaggleHub?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  products,
  selectedProduct,
  onSelectProduct,
  datasetInfo,
  onOpenMobileMenu,
  globalSearchQuery,
  setGlobalSearchQuery,
  onNavigate,
  currentRoute,
  onOpenKaggleHub,
}) => {
  const getBreadcrumb = () => {
    switch (currentRoute) {
      case "overview":
        return { section: "Overview", sub: "Product Search & Discovery" };
      case "products":
        return { section: "Products", sub: "Catalog" };
      case "dashboard":
        return {
          section: selectedProduct ? selectedProduct.name : "Product",
          sub: "Customer Intelligence Report",
        };
      case "aspects":
        return {
          section: selectedProduct ? selectedProduct.name : "Aspects",
          sub: "Aspect Analysis",
        };
      case "reviews":
        return {
          section: selectedProduct ? selectedProduct.name : "Reviews",
          sub: "Customer Feedback Voices",
        };
      case "trends":
        return {
          section: selectedProduct ? selectedProduct.name : "Trends",
          sub: "Sentiment Evolution",
        };
      case "insights":
        return {
          section: selectedProduct ? selectedProduct.name : "AI Insights",
          sub: "Decision Intelligence",
        };
      case "compare":
        return { section: "Comparison", sub: "Side-by-Side Matrix" };
      default:
        return { section: "InsightLens", sub: "Analytics" };
    }
  };

  const breadcrumb = getBreadcrumb();

  return (
    <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between border-b border-slate-200/80 bg-[#F7F8FA]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      {/* Left: Mobile Drawer Button & Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          id="mobile-menu-toggle-btn"
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition lg:hidden"
          aria-label="Open sidebar"
        >
          <Menu className="h-4 w-4" />
        </button>

        {/* Minimal Breadcrumb */}
        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-semibold text-slate-400">InsightLens</span>
          <ChevronRight className="h-3 w-3 text-slate-300" />
          <span className="font-bold text-slate-800">{breadcrumb.section}</span>
          <span className="hidden md:inline text-slate-400">•</span>
          <span className="hidden md:inline text-[11px] text-slate-500 font-medium">
            {breadcrumb.sub}
          </span>
        </div>
      </div>

      {/* Right: Minimal Badges & Product Quick Switcher */}
      <div className="flex items-center gap-3">
        {/* Active Product Switcher (Only in product views) */}
        {selectedProduct && currentRoute !== "overview" && (
          <div className="hidden sm:flex items-center gap-1.5">
            <select
              id="active-product-header-select"
              value={selectedProduct.id}
              onChange={(e) => {
                const found = products.find((p) => p.id === e.target.value);
                if (found) {
                  onSelectProduct(found);
                }
              }}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-800 transition hover:border-slate-300 focus:border-indigo-600 focus:outline-none shadow-2xs"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Kaggle Dataset Hub Button & Indicator */}
        {onOpenKaggleHub && (
          <button
            id="open-kaggle-hub-btn"
            type="button"
            onClick={onOpenKaggleHub}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/80 px-2.5 py-1 text-xs font-bold text-sky-800 hover:bg-sky-100 hover:border-sky-300 transition shadow-2xs"
            title="Kaggle Dataset: cynthiarempel/amazon-us-customer-reviews-dataset"
          >
            <Database className="h-3.5 w-3.5 text-sky-600" />
            <span className="hidden md:inline">Kaggle Hub</span>
            <span className="rounded bg-sky-200/80 px-1 py-0.2 text-[9px] font-black uppercase text-sky-900">
              {datasetInfo.sourceType === "kaggle" ? "Amazon US" : "Demo"}
            </span>
          </button>
        )}

        {/* Minimal dataset & phase tags (unobtrusive, as requested in Section 16) */}
        <div className="hidden sm:flex items-center gap-1.5">
          <span className="rounded-md border border-slate-200/90 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 shadow-2xs">
            {datasetInfo.sourceType === "kaggle" ? "Amazon US Reviews" : `${datasetInfo.brand} Demo`}
          </span>
          <span className="rounded-md border border-slate-200/90 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
            {datasetInfo.sourceType === "kaggle" ? "Kagglehub" : "Phase 1"}
          </span>
        </div>
      </div>
    </header>
  );
};
