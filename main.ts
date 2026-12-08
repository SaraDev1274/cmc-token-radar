// CMC Token Radar — entry point (Node 22+, standard library + fetch only).
//
// NEW for Build with CMC: fetches LIVE market data from the CoinMarketCap Pro
// API, scores it with lib/radar-cmc.ts, and writes a static dashboard:
//   docs/data.js     window.CMC_RADAR_DATA = { ... }   (GitHub Pages root)
//   docs/board.json  ranked rows (machine-readable)
//   evidence/api-sample.json  truncated excerpt of the real API responses
//   evidence/API_CALLS.md    human-readable call log (endpoint, status, credits)
//
// Usage:
//   CMC_API_KEY=xxxx node main.ts            (or place the key in ../.cmc_api_key)
//   node main.ts --limit 200

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CmcClient } from './lib/cmc.ts';
import { buildCmcRadar } from './lib/radar-cmc.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));

function apiKey(): string {
  if (process.env.CMC_API_KEY) return process.env.CMC_API_KEY.trim();
  const keyFile = join(repoRoot, '..', '.cmc_api_key');
  if (existsSync(keyFile)) return readFileSync(keyFile, 'utf8').trim();
  throw new Error('No CMC API key: set CMC_API_KEY or create ../.cmc_api_key (never commit the key)');
}
function limitArg(): number {
  const i = process.argv.indexOf('--limit');
  return i >= 0 ? Number(process.argv[i + 1]) : 200;
}

const client = new CmcClient(apiKey());
const limit = limitArg();
const calls: Array<{ endpoint: string; credit_count: number; timestamp: string }> = [];

const listingsRes = await client.listingsLatest(limit);
calls.push({ endpoint: '/v1/cryptocurrency/listings/latest', credit_count: listingsRes.status.credit_count, timestamp: listingsRes.status.timestamp });

const globalRes = await client.globalMetrics();
calls.push({ endpoint: '/v1/global-metrics/quotes/latest', credit_count: globalRes.status.credit_count, timestamp: globalRes.status.timestamp });

// Detail refresh for the top 10 by market cap via quotes/latest (v2).
const topIds = listingsRes.data.slice(0, 10).map((d) => d.id);
const quotesRes = await client.quotesLatest(topIds);
calls.push({ endpoint: '/v2/cryptocurrency/quotes/latest', credit_count: quotesRes.status.credit_count, timestamp: quotesRes.status.timestamp });

const asOf = listingsRes.status.timestamp;
const g = globalRes.data;
const radar = buildCmcRadar(listingsRes.data, asOf, {
  total_market_cap_usd: g.quote.USD.total_market_cap,
  total_volume_24h_usd: g.quote.USD.total_volume_24h,
  btc_dominance: g.btc_dominance,
  eth_dominance: g.eth_dominance,
  active_cryptocurrencies: g.active_cryptocurrencies,
});

const docsDir = join(repoRoot, 'docs');
const evDir = join(repoRoot, 'evidence');
mkdirSync(docsDir, { recursive: true });
mkdirSync(evDir, { recursive: true });

writeFileSync(join(docsDir, 'data.js'), `window.CMC_RADAR_DATA = ${JSON.stringify(radar)};\n`);
writeFileSync(join(docsDir, 'board.json'), `${JSON.stringify({ as_of: radar.as_of, model_version: radar.model_version, rows: radar.board }, null, 2)}\n`);

// Evidence: real response excerpts (first 3 listings, top-10 quotes keys, global metrics), no key material.
const sample = {
  note: 'Truncated excerpts of real CoinMarketCap Pro API responses captured by main.ts. API key is never written here.',
  captured_at: asOf,
  calls,
  listings_latest_first_3: listingsRes.data.slice(0, 3),
  quotes_latest_ids: Object.keys(quotesRes.data),
  quotes_latest_first: quotesRes.data[String(topIds[0]!)],
  global_metrics: globalRes.data,
};
writeFileSync(join(evDir, 'api-sample.json'), `${JSON.stringify(sample, null, 2)}\n`);
writeFileSync(
  join(evDir, 'API_CALLS.md'),
  `# Real API calls made by this build\n\nCaptured: ${asOf}\n\n| Endpoint | Credits (status.credit_count) | Response timestamp |\n|---|---|---|\n` +
    calls.map((c) => `| \`${c.endpoint}\` | ${c.credit_count} | ${c.timestamp} |`).join('\n') +
    `\n\nFull truncated response excerpts: see \`api-sample.json\` in this folder.\nTop row after scoring: ${radar.board[0]?.name} (${radar.board[0]?.symbol}) — Radar rank 1 vs CMC rank ${radar.board[0]?.cmc_rank}.\n`,
);

process.stdout.write(
  `cmc-token-radar: fetched ${listingsRes.data.length} listings, ${calls.reduce((a, c) => a + c.credit_count, 0)} credits used, board=${radar.board.length} rows, top=${radar.board[0]?.name}\n`,
);
