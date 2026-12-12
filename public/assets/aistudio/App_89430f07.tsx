import React, { useState, useEffect } from "react";
import { Product, DatasetInfo } from "./types";
import { 
  productService,
  getProducts, 
  getDatasetInfo, 
  getAvailableDatasets, 
  setActiveDataset 
} from "./services/productService";
import { Header } from "./components/layout/Header";
import { Sidebar } from "./components/layout/Sidebar";
import { KaggleHubModal } from "./components/modals/KaggleHubModal";
import { Overview } from "./pages/Overview";
import { Products } from "./pages/Products";
import { ProductDashboard } from "./pages/ProductDashboard";
import { AspectsPage } from "./pages/Aspects";
import { Reviews } from "./pages/Reviews";
import { Trends } from "./pages/Trends";
import { InsightsPage } from "./pages/Insights";
import { Comparison } from "./pages/Comparison";
import { NlpAnalysis } from "./pages/NlpAnalysis";
import { Sparkles } from "lucide-react";

export default function App() {
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [datasetInfo, setDatasetInfo] = useState<DatasetInfo | null>(null);
  const [availableDatasets, setAvailableDatasets] = useState<DatasetInfo[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [currentRoute, setCurrentRoute] = useState<string>("overview");
  const [isKaggleHubOpen, setIsKaggleHubOpen] = useState(false);
  
  // Secondary comparison state
  const [comparedProductIds, setComparedProductIds] = useState<string[]>([]);
  
  // Deep-linking prefilters for Review Explorer
  const [prefilteredRegion, setPrefilteredRegion] = useState<string | undefined>(undefined);
  const [prefilteredCountry, setPrefilteredCountry] = useState<string | undefined>(undefined);
  const [prefilteredLanguage, setPrefilteredLanguage] = useState<string | undefined>(undefined);
  const [prefilteredAspect, setPrefilteredAspect] = useState<string | undefined>(undefined);
  const [prefilteredSentiment, setPrefilteredSentiment] = useState<string | undefined>(undefined);
  const [prefilteredEmotion, setPrefilteredEmotion] = useState<string | undefined>(undefined);
  
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");

  // Initial Data Fetch via Service Layer
  useEffect(() => {
    async function initData() {
      try {
        setLoading(true);
        const [prods, dsInfo] = await Promise.all([
          getProducts(),
          getDatasetInfo(),
        ]);
        setProducts(prods);
        setDatasetInfo(dsInfo);
        setAvailableDatasets(getAvailableDatasets());
        if (prods.length > 0) {
          // Default active product for single-product review analysis
          setSelectedProduct(prods[0]);
        }
      } catch (err) {
        console.error("Failed to load demo dataset", err);
      } finally {
        setLoading(false);
      }
    }

    initData();
  }, []);

  // Switch Dataset (Kaggle Amazon US vs Samsung Demo)
  const handleSelectDataset = (datasetId: string) => {
    const { datasetInfo: newDs, products: newProds } = setActiveDataset(datasetId);
    setDatasetInfo(newDs);
    setProducts(newProds);
    if (newProds.length > 0) {
      setSelectedProduct(newProds[0]);
    }
  };

  // Ingest custom parsed Amazon TSV Product
  const handleIngestProduct = (newProduct: Product) => {
    setProducts((prev) => [newProduct, ...prev]);
    setSelectedProduct(newProduct);
    setCurrentRoute("dashboard");
    setIsKaggleHubOpen(false);
  };

  // Handle Navigation
  const handleNavigate = async (route: string, productId?: string) => {
    if (productId) {
      const found = products.find((p) => p.id === productId);
      if (found) {
        setSelectedProduct(found);
      } else {
        try {
          const apiProduct = await productService.getProductById(productId);
          if (apiProduct) {
            setSelectedProduct(apiProduct);
            setProducts((prev) => [apiProduct, ...prev.filter((p) => p.id !== apiProduct.id)]);
          }
        } catch (e) {
          console.warn("Could not fetch product on navigate:", e);
        }
      }
    }
    setCurrentRoute(route);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Toggle product comparison (secondary tool)
  const handleToggleCompare = (productId: string) => {
    setComparedProductIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), productId];
      }
      return [...prev, productId];
    });
  };

  // Clear comparisons
  const handleClearComparison = () => {
    setComparedProductIds([]);
  };

  // Select aspect for Review Explorer
  const handleSelectAspectForReview = (aspectName: string) => {
    setPrefilteredAspect(aspectName);
    setPrefilteredSentiment(undefined);
    setPrefilteredEmotion(undefined);
    setCurrentRoute("reviews");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Filter reviews by sentiment (from KPI strip / gauge)
  const handleFilterSentimentInReviews = (sentiment: string) => {
    setPrefilteredSentiment(sentiment);
    setPrefilteredAspect(undefined);
    setPrefilteredEmotion(undefined);
    setCurrentRoute("reviews");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Filter reviews by emotion (from Emotion spectrum)
  const handleFilterEmotionInReviews = (emotion: string) => {
    setPrefilteredEmotion(emotion);
    setPrefilteredAspect(undefined);
    setPrefilteredSentiment(undefined);
    setCurrentRoute("reviews");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Rich multi-dimensional navigation into Review Explorer
  const handleNavigateToReviewsWithFilters = (filters?: {
    region?: string;
    country?: string;
    language?: string;
    aspect?: string;
    sentiment?: string;
    emotion?: string;
  }) => {
    if (filters?.region) setPrefilteredRegion(filters.region);
    if (filters?.country) setPrefilteredCountry(filters.country);
    if (filters?.language) setPrefilteredLanguage(filters.language);
    if (filters?.aspect) setPrefilteredAspect(filters.aspect);
    if (filters?.sentiment) setPrefilteredSentiment(filters.sentiment);
    if (filters?.emotion) setPrefilteredEmotion(filters.emotion);
    setCurrentRoute("reviews");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (loading || !datasetInfo || !selectedProduct) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F8FA] p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 animate-pulse">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-black tracking-tight text-slate-900">
          INSIGHTLENS
        </h2>
        <p className="mt-1 text-xs font-semibold text-slate-500">
          Loading AI Customer Feedback Intelligence platform...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex flex-col antialiased">
      <div className="flex flex-1">
        {/* Persistent Refined Sidebar */}
        <Sidebar
          currentRoute={currentRoute}
          onNavigate={handleNavigate}
          datasetInfo={datasetInfo}
          isOpen={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          selectedProductName={selectedProduct?.name}
          onOpenKaggleHub={() => setIsKaggleHubOpen(true)}
        />

        {/* Main Content Area */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Minimal Top Bar with Breadcrumbs */}
          <Header
            products={products}
            selectedProduct={selectedProduct}
            onSelectProduct={setSelectedProduct}
            datasetInfo={datasetInfo}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            globalSearchQuery={globalSearchQuery}
            setGlobalSearchQuery={setGlobalSearchQuery}
            onNavigate={handleNavigate}
            currentRoute={currentRoute}
            onOpenKaggleHub={() => setIsKaggleHubOpen(true)}
          />

          {/* Main Route Content */}
          <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
            {currentRoute === "overview" && (
              <Overview
                products={products}
                datasetInfo={datasetInfo}
                onSelectProduct={setSelectedProduct}
                onNavigate={handleNavigate}
                onToggleCompare={handleToggleCompare}
                comparedProductIds={comparedProductIds}
              />
            )}

            {currentRoute === "products" && (
              <Products
                products={products}
                onSelectProduct={setSelectedProduct}
                onNavigate={handleNavigate}
                onToggleCompare={handleToggleCompare}
                comparedProductIds={comparedProductIds}
              />
            )}

            {currentRoute === "dashboard" && (
              <ProductDashboard
                product={selectedProduct}
                datasetInfo={datasetInfo}
                onNavigate={handleNavigate}
                onSelectAspectForReview={handleSelectAspectForReview}
                onFilterSentimentInReviews={handleFilterSentimentInReviews}
                onFilterEmotionInReviews={handleFilterEmotionInReviews}
                onNavigateToReviewsWithFilters={handleNavigateToReviewsWithFilters}
              />
            )}

            {currentRoute === "aspects" && (
              <AspectsPage
                products={products}
                selectedProduct={selectedProduct}
                onSelectProduct={setSelectedProduct}
                onNavigate={handleNavigate}
                onSelectAspectForReview={handleSelectAspectForReview}
              />
            )}

            {currentRoute === "reviews" && (
              <Reviews
                products={products}
                selectedProductId={selectedProduct.id}
                onSelectProduct={setSelectedProduct}
                prefilteredRegion={prefilteredRegion}
                prefilteredCountry={prefilteredCountry}
                prefilteredLanguage={prefilteredLanguage}
                prefilteredAspect={prefilteredAspect}
                prefilteredSentiment={prefilteredSentiment}
                prefilteredEmotion={prefilteredEmotion}
                onClearPrefilteredRegion={() => setPrefilteredRegion(undefined)}
                onClearPrefilteredCountry={() => setPrefilteredCountry(undefined)}
                onClearPrefilteredLanguage={() => setPrefilteredLanguage(undefined)}
                onClearPrefilteredAspect={() => setPrefilteredAspect(undefined)}
                onClearPrefilteredSentiment={() => setPrefilteredSentiment(undefined)}
                onClearPrefilteredEmotion={() => setPrefilteredEmotion(undefined)}
                onNavigate={handleNavigate}
              />
            )}

            {currentRoute === "trends" && (
              <Trends
                products={products}
                selectedProduct={selectedProduct}
                onSelectProduct={setSelectedProduct}
              />
            )}

            {currentRoute === "insights" && (
              <InsightsPage
                products={products}
                selectedProduct={selectedProduct}
                onSelectProduct={setSelectedProduct}
                onNavigate={handleNavigate}
              />
            )}

            {currentRoute === "nlp" && (
              <NlpAnalysis
                products={products}
                selectedProduct={selectedProduct}
                onSelectProduct={setSelectedProduct}
                datasetInfo={datasetInfo}
                onNavigate={handleNavigate}
                onSelectWordForReview={(word) => {
                  setGlobalSearchQuery(word);
                  setCurrentRoute("reviews");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}

            {currentRoute === "compare" && (
              <Comparison
                products={products}
                comparedProductIds={comparedProductIds}
                onToggleCompare={handleToggleCompare}
                onClearComparison={handleClearComparison}
                onSelectProduct={setSelectedProduct}
                onNavigate={handleNavigate}
              />
            )}
          </main>
        </div>
      </div>

      {/* Kaggle Hub & Ingestion Modal */}
      <KaggleHubModal
        isOpen={isKaggleHubOpen}
        onClose={() => setIsKaggleHubOpen(false)}
        datasetInfo={datasetInfo}
        availableDatasets={availableDatasets}
        onSelectDataset={handleSelectDataset}
        onIngestProduct={handleIngestProduct}
      />
    </div>
  );
}
