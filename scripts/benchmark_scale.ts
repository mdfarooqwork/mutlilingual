import { performance } from 'node:perf_hooks';
import { analyzeReviewText } from '../server/nlpEngine.ts';
import { parseCsv, InsightLensStore } from '../server/store.ts';

const SIZES = [1000, 10000, 50000, 100000];

const SAMPLE_TEMPLATES = [
  { p: 'AeroPhone X1', r: 4, t: 'The display is amazing, but the battery is horrible and the camera is average.' },
  { p: 'AeroPhone X1', r: 5, t: 'Super fast performance and smooth 120hz screen. Worth every penny!' },
  { p: 'NovaBuds Pro', r: 2, t: 'Sound quality is good but charging case drains fast and keeps disconnecting.' },
  { p: 'ZenTab Ultra', r: 3, t: 'Build quality is sturdy, however the software UI is confusing and slow.' },
  { p: 'AeroPhone X1', r: 4, t: 'Phone display chala bagundi kaani battery backup baledu.' },
  { p: 'NovaBuds Pro', r: 3, t: 'कैमरा बहुत शानदार है लेकिन बैटरी बहुत खराब है।' },
  { p: 'KitchenPro Blender', r: 5, t: 'Delivery was on time and packaging was neat. Easy to use.' },
  { p: 'ZenTab Ultra', r: 1, t: 'Battery is not good and it gets very hot during gaming. Very disappointing.' },
  { p: 'AeroPhone X1', r: 4, t: 'Product quality bahut accha hai par delivery bahut late thi.' },
  { p: 'KitchenPro Blender', r: 3, t: 'Honestly the noise is bad but it is not bad at all for the price.' },
];

function generateCsv(count: number): string {
  const lines: string[] = ['review_id,product,category,rating,date,review'];
  for (let i = 0; i < count; i++) {
    const tpl = SAMPLE_TEMPLATES[i % SAMPLE_TEMPLATES.length];
    const day = String((i % 28) + 1).padStart(2, '0');
    const month = String(((i >> 5) % 12) + 1).padStart(2, '0');
    const year = 2025 + ((i >> 9) % 2);
    lines.push(
      `rev_${i + 1},"${tpl.p}","Electronics",${tpl.r},${year}-${month}-${day},"${tpl.t} #${i}"`
    );
  }
  return lines.join('\n');
}

function mb(bytes: number): number {
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

async function measureEventLoopResponsiveness(workFn: () => void): Promise<{ durationMs: number; maxTickLagMs: number }> {
  let maxLag = 0;
  let last = performance.now();
  let stopped = false;

  const ticker = setInterval(() => {
    const now = performance.now();
    const lag = now - last - 10;
    if (lag > maxLag) maxLag = lag;
    last = now;
    if (stopped) clearInterval(ticker);
  }, 10);

  const start = performance.now();
  workFn();
  const durationMs = Number((performance.now() - start).toFixed(1));
  stopped = true;
  await new Promise((r) => setTimeout(r, 25));
  clearInterval(ticker);

  return { durationMs, maxTickLagMs: Number(Math.max(0, maxLag).toFixed(1)) };
}

async function runBenchmark() {
  console.log('InsightLens Scale Benchmark');
  console.log('===========================');
  const results = [];

  for (const size of SIZES) {
    const memBefore = process.memoryUsage();
    const tGen0 = performance.now();
    const csv = generateCsv(size);
    const genMs = Number((performance.now() - tGen0).toFixed(1));
    const payloadMb = mb(Buffer.byteLength(csv, 'utf8'));

    const tParse0 = performance.now();
    const { headers, rows } = parseCsv(csv);
    const parseMs = Number((performance.now() - tParse0).toFixed(1));

    // Measure store.ingestRows (uses DATASET_MAX_ROWS cap, default 50,000)
    const store = new InsightLensStore();
    const ingestMeas = await measureEventLoopResponsiveness(() => {
      store.ingestRows({
        name: `Bench ${size}`,
        filename: `bench_${size}.csv`,
        isDemo: false,
        domain: 'auto',
        headers,
        rows,
      });
    });

    const ds = store.getActiveDataset()!;
    const memAfter = process.memoryUsage();

    // If capped at 50k, also measure raw NLP throughput for full 100k
    let raw100kMs: number | null = null;
    if (size === 100000 && ds.validRowCount < size) {
      const tRaw0 = performance.now();
      for (let i = 0; i < size; i++) {
        analyzeReviewText(rows[i].review, { rating: Number(rows[i].rating), domain: 'auto' });
      }
      raw100kMs = Number((performance.now() - tRaw0).toFixed(1));
    }

    const row = {
      targetRows: size,
      payloadMb,
      exceeds25MbJsonLimit: payloadMb > 25,
      genMs,
      parseMs,
      processedRows: ds.validRowCount,
      cappedByEnv: ds.validRowCount < size,
      ingestMs: ingestMeas.durationMs,
      maxEventLoopBlockMs: ingestMeas.durationMs, // ingestRows is 100% synchronous
      rawFullNlpMs: raw100kMs,
      heapUsedMb: mb(memAfter.heapUsed),
      heapDeltaMb: mb(memAfter.heapUsed - memBefore.heapUsed),
      rssMb: mb(memAfter.rss),
      throughputRowsPerSec: Math.round((ds.validRowCount / Math.max(1, ingestMeas.durationMs)) * 1000),
      uiResponsiveDuringIngest: ingestMeas.durationMs < 200 ? 'Yes' : 'NO (blocks Node event loop)',
    };
    results.push(row);
    console.log(JSON.stringify(row));
  }

  console.log('\nNOTE: Because POST /api/datasets/upload and store.ingestRows run synchronously inside the Node.js event loop,');
  console.log('any request taking >200ms blocks ALL concurrent API requests (including /api/health and UI polling) until complete.');
}

runBenchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
