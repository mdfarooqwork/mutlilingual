import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckSquare,
  Database,
  FileSearch,
  FlaskConical,
  GitCompare,
  Globe,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Menu,
  MessageSquare,
  Moon,
  Network,
  Package,
  Search,
  Settings,
  ShieldAlert,
  Smile,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { api, type DatasetRecord, type FilterParams } from './api.ts';
import { ActionsPage } from './pages/ActionsPage.tsx';
import { AskPage } from './pages/AskPage.tsx';
import { AspectRelationshipsPage } from './pages/AspectRelationshipsPage.tsx';
import { AspectsPage } from './pages/AspectsPage.tsx';
import { ComparisonPage } from './pages/ComparisonPage.tsx';
import { DatasetsPage } from './pages/DatasetsPage.tsx';
import { EmergingIssuesPage } from './pages/EmergingIssuesPage.tsx';
import { EmotionsPage } from './pages/EmotionsPage.tsx';
import { EvaluationPage } from './pages/EvaluationPage.tsx';
import { IntegrityPage } from './pages/IntegrityPage.tsx';
import { LiveAnalyzerPage } from './pages/LiveAnalyzerPage.tsx';
import { MultilingualPage } from './pages/MultilingualPage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { ProductsPage } from './pages/ProductsPage.tsx';
import { RecommendationsPage } from './pages/RecommendationsPage.tsx';
import { ReviewsPage } from './pages/ReviewsPage.tsx';
import { RootCausePage } from './pages/RootCausePage.tsx';
import { SentimentPage } from './pages/SentimentPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { TrendsPage } from './pages/TrendsPage.tsx';

type NavItem = {
  id: string;
  label: string;
  group: 'Workspace' | 'Analytics' | 'Decisions & Lab';
  icon: typeof LayoutDashboard;
};

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Executive Overview', group: 'Workspace', icon: LayoutDashboard },
  { id: 'products', label: 'Product Intelligence', group: 'Workspace', icon: Package },
  { id: 'datasets', label: 'Dataset Management', group: 'Workspace', icon: Database },
  { id: 'reviews', label: 'Review Explorer', group: 'Workspace', icon: FileSearch },
  { id: 'aspects', label: 'Aspect Intelligence', group: 'Analytics', icon: Layers },
  { id: 'sentiment', label: 'Sentiment Analysis', group: 'Analytics', icon: BarChart3 },
  { id: 'emotions', label: 'Emotion Analysis', group: 'Analytics', icon: Smile },
  { id: 'trends', label: 'Trend Analysis', group: 'Analytics', icon: TrendingUp },
  { id: 'emerging', label: 'Emerging Issues', group: 'Analytics', icon: AlertTriangle },
  { id: 'relationships', label: 'Aspect Relationships', group: 'Analytics', icon: Network },
  { id: 'root_causes', label: 'Root Causes', group: 'Analytics', icon: Search },
  { id: 'comparison', label: 'Product Comparison', group: 'Analytics', icon: GitCompare },
  { id: 'multilingual', label: 'Multilingual Centre', group: 'Analytics', icon: Globe },
  { id: 'integrity', label: 'Review Integrity', group: 'Analytics', icon: ShieldAlert },
  { id: 'recommendations', label: 'Recommendations', group: 'Decisions & Lab', icon: Lightbulb },
  { id: 'actions', label: 'Action Tracker', group: 'Decisions & Lab', icon: CheckSquare },
  { id: 'ask', label: 'Ask InsightLens', group: 'Decisions & Lab', icon: MessageSquare },
  { id: 'analyzer', label: 'Live Review Analyzer', group: 'Decisions & Lab', icon: FlaskConical },
  { id: 'evaluation', label: 'Model Evaluation', group: 'Decisions & Lab', icon: Activity },
  { id: 'settings', label: 'Settings', group: 'Decisions & Lab', icon: Settings },
];

export default function App() {
  const [page, setPage] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('insightlens-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [filters, setFilters] = useState<FilterParams>({});
  const [serverWaking, setServerWaking] = useState(false);
  useEffect(() => {
    const onWaking = (e: Event) => setServerWaking(Boolean((e as CustomEvent<{ waking: boolean }>).detail?.waking));
    window.addEventListener('insightlens:server-waking', onWaking);
    return () => window.removeEventListener('insightlens:server-waking', onWaking);
  }, []);
  const [refreshTick, setRefreshTick] = useState(0);
  const [demoMode, setDemoMode] = useState(false);
  const [activeDataset, setActiveDataset] = useState<DatasetRecord | null>(null);
  const [filterOptions, setFilterOptions] = useState<{
    products: Array<{ id: string; name: string }>;
    languages: Array<{ code: string; name: string }>;
  }>({ products: [], languages: [] });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('insightlens-theme', theme);
  }, [theme]);

  useEffect(() => {
    api
      .health()
      .then((h) => setDemoMode(Boolean(h.demoMode)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api
      .getOverview({})
      .then((res) => {
        setActiveDataset(res.dataset);
        setFilterOptions({
          products: res.filterOptions.products,
          languages: res.filterOptions.languages,
        });
      })
      .catch(() => {
        // leave empty on error
      });
  }, [refreshTick]);

  const currentNav = NAV_ITEMS.find((n) => n.id === page) || NAV_ITEMS[0];
  const groups: Array<NavItem['group']> = ['Workspace', 'Analytics', 'Decisions & Lab'];

  const handleFilterChange = (patch: Partial<FilterParams>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const renderPage = () => {
    const effectiveFilters = { ...filters, _r: refreshTick } as FilterParams;
    const openReviewsWithFilter = (patch: Partial<FilterParams>) => {
      setFilters((prev) => ({ ...prev, ...patch }));
      setPage('reviews');
    };
    switch (page) {
      case 'overview':
        return (
          <OverviewPage
            filters={effectiveFilters}
            onNavigate={setPage}
            onOpenReviewsWithFilter={openReviewsWithFilter}
          />
        );
      case 'products':
        return (
          <ProductsPage
            filters={effectiveFilters}
            onSelectProduct={(productId) => {
              handleFilterChange({ productId });
              setPage('overview');
            }}
          />
        );
      case 'datasets':
        return (
          <DatasetsPage
            filters={effectiveFilters}
            onDatasetChanged={() => {
              setFilters({});
              setRefreshTick((t) => t + 1);
            }}
          />
        );
      case 'reviews':
        return <ReviewsPage filters={effectiveFilters} onFilterChange={handleFilterChange} />;
      case 'aspects':
        return <AspectsPage filters={effectiveFilters} />;
      case 'sentiment':
        return <SentimentPage filters={effectiveFilters} />;
      case 'emotions':
        return <EmotionsPage filters={effectiveFilters} />;
      case 'trends':
        return <TrendsPage filters={effectiveFilters} />;
      case 'emerging':
        return (
          <EmergingIssuesPage
            filters={effectiveFilters}
            onOpenReviews={openReviewsWithFilter}
          />
        );
      case 'relationships':
        return <AspectRelationshipsPage filters={effectiveFilters} />;
      case 'root_causes':
        return <RootCausePage filters={effectiveFilters} />;
      case 'comparison':
        return <ComparisonPage />;
      case 'multilingual':
        return (
          <MultilingualPage
            filters={effectiveFilters}
            onOpenReviews={openReviewsWithFilter}
          />
        );
      case 'integrity':
        return <IntegrityPage filters={effectiveFilters} />;
      case 'recommendations':
        return <RecommendationsPage filters={effectiveFilters} />;
      case 'actions':
        return <ActionsPage filters={effectiveFilters} />;
      case 'ask':
        return <AskPage filters={effectiveFilters} onOpenReviews={openReviewsWithFilter} />;
      case 'analyzer':
        return <LiveAnalyzerPage />;
      case 'evaluation':
        return <EvaluationPage filters={effectiveFilters} />;
      case 'settings':
        return (
          <SettingsPage
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          />
        );
      default:
        return <OverviewPage filters={effectiveFilters} onNavigate={setPage} />;
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center text-xs font-bold">
            IL
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              InsightLens
            </div>
            <div className="text-[10px] text-slate-500">Feedback Intelligence</div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-slate-500"
          aria-label="Close menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => (
          <div key={group}>
            <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {group}
            </div>
            <div className="space-y-0.5">
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setPage(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 shrink-0">
        {activeDataset ? (
          <div className="truncate">
            <span className={activeDataset.isDemo ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-emerald-600 font-medium'}>
              {activeDataset.isDemo ? 'Demo' : 'Uploaded'}
            </span>
            {' · '}
            {activeDataset.filename}
          </div>
        ) : (
          <span>No dataset selected</span>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full">
            {sidebarContent}
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-200 dark:border-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              InsightLens <span className="mx-1">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {filterOptions.products.length > 0 && page !== 'analyzer' && page !== 'settings' && page !== 'datasets' && (
              <select
                value={filters.productId || 'all'}
                onChange={(e) => handleFilterChange({ productId: e.target.value })}
                className="hidden sm:block rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs max-w-[180px]"
              >
                <option value="all">All Products</option>
                {filterOptions.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            {filterOptions.languages.length > 1 && page !== 'analyzer' && page !== 'settings' && page !== 'datasets' && (
              <select
                value={filters.language || 'all'}
                onChange={(e) => handleFilterChange({ language: e.target.value })}
                className="hidden md:block rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <option value="all">All Languages</option>
                {filterOptions.languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {serverWaking && (
          <div role="status" className="bg-sky-50 dark:bg-sky-950/40 border-b border-sky-200 dark:border-sky-900 px-4 lg:px-6 py-1.5 text-[11px] text-sky-800 dark:text-sky-200 text-center">
            The server is waking up (free hosting sleeps when idle). Retrying automatically, usually under a minute.
          </div>
        )}

        {demoMode && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 px-4 lg:px-6 py-1.5 text-[11px] text-amber-800 dark:text-amber-200 text-center">
            Demo mode: data resets when the server restarts
          </div>
        )}

        {filters.productId && filters.productId !== 'all' && page !== 'analyzer' && page !== 'settings' && page !== 'datasets' && (
          <div className="bg-indigo-50 dark:bg-indigo-950/40 border-b border-indigo-200 dark:border-indigo-900 px-4 lg:px-6 py-1.5 flex items-center justify-between gap-3 text-xs text-indigo-800 dark:text-indigo-200">
            <div className="truncate">
              <span className="font-semibold">Single-Product Focus Mode:</span>{' '}
              All charts, actions, Q&amp;A, and exports are scoped to{' '}
              <span className="font-semibold">
                {filterOptions.products.find((p) => p.id === filters.productId)?.name || filters.productId}
              </span>
            </div>
            <button
              onClick={() => handleFilterChange({ productId: 'all' })}
              className="shrink-0 px-2 py-0.5 rounded border border-indigo-300 dark:border-indigo-700 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-[11px] font-medium"
            >
              Clear focus
            </button>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>

      {/* Floating Ask InsightLens Button */}
      {page !== 'ask' && (
        <button
          onClick={() => setPage('ask')}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-semibold shadow-lg hover:scale-[1.02] transition-transform"
          aria-label="Ask InsightLens"
        >
          <MessageSquare className="w-4 h-4" />
          Ask InsightLens
        </button>
      )}
    </div>
  );
}
