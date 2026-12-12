import { useEffect, useState } from 'react';
import { api, type FilterParams, type ProductRecord } from '../api.ts';
import {
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
  SentimentLabelText,
} from '../components/ui.tsx';

export function ProductsPage({
  filters,
  onSelectProduct,
}: {
  filters: FilterParams;
  onSelectProduct: (productId: string) => void;
}) {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getProducts(filters)
      .then((res) => {
        if (!active) return;
        setProducts(res.products);
        if (res.products.length > 0 && !selectedId) setSelectedId(res.products[0].id);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load products');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters]);

  if (loading) return <LoadingPanel />;
  if (error) return <ErrorBanner message={error} />;
  if (products.length === 0) {
    return (
      <>
        <PageHeader title="Product Intelligence" subtitle="Product-level sentiment, ratings, and aspect profiles" />
        <EmptyState title="No products found" description="Load or upload a review dataset to analyze products." />
      </>
    );
  }

  const active = products.find((p) => p.id === selectedId) || products[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Intelligence"
        subtitle={`${products.length} products identified in the active dataset`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Product</th>
                  <th className="px-4 py-2.5 font-medium text-right">Reviews</th>
                  <th className="px-4 py-2.5 font-medium text-right">Avg Rating</th>
                  <th className="px-4 py-2.5 font-medium text-right">Net Sentiment</th>
                  <th className="px-4 py-2.5 font-medium">Dominant Emotion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {products.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      active.id === p.id ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">{p.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{p.reviewCount}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {p.avgRating !== null ? `${p.avgRating}★` : '—'}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                        p.netSentimentScore >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {p.netSentimentScore > 0 ? `+${p.netSentimentScore}` : p.netSentimentScore}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{p.dominantEmotion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{active.name}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {active.reviewCount} reviews · Avg {active.avgRating !== null ? `${active.avgRating}★` : 'N/A'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex justify-between">
              <SentimentLabelText sentiment="positive" />
              <span className="font-mono tabular-nums">{active.positiveCount}</span>
            </div>
            <div className="flex justify-between">
              <SentimentLabelText sentiment="mixed" />
              <span className="font-mono tabular-nums">{active.mixedCount}</span>
            </div>
            <div className="flex justify-between">
              <SentimentLabelText sentiment="neutral" />
              <span className="font-mono tabular-nums">{active.neutralCount}</span>
            </div>
            <div className="flex justify-between">
              <SentimentLabelText sentiment="negative" />
              <span className="font-mono tabular-nums">{active.negativeCount}</span>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">Top Aspects</div>
            {active.topAspects.map((a) => (
              <div key={a.aspect} className="flex items-center justify-between text-xs">
                <span className="text-slate-700 dark:text-slate-200">{a.aspect}</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {a.mentions} mentions · net {a.netScore > 0 ? `+${a.netScore}` : a.netScore}
                </span>
              </div>
            ))}
          </div>
          <button
            onClick={() => onSelectProduct(active.id)}
            className="w-full mt-2 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Filter dashboard to this product
          </button>
        </div>
      </div>
    </div>
  );
}
