import fs from 'node:fs';
import path from 'node:path';
import { buildSeedFromCsv } from '../server/seedBuilder.ts';

const outDir = path.resolve(process.cwd(), 'seed');
const outPath = path.join(outDir, 'demo_seed.json');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const { dataset, reviews } = buildSeedFromCsv();
fs.writeFileSync(outPath, JSON.stringify({ dataset, reviews }, null, 2), 'utf-8');
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`Generated ${outPath}: ${reviews.length} pre-analyzed reviews (${kb} KB)`);
