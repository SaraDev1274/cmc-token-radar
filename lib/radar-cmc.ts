// NEW for Build with CMC (2026-12-08) — CMC Token Radar scoring model.
//
// Relationship to the original project: the deterministic scoring idea is
// adapted from token-radar's lib/radar.ts (MODEL_VERSION muse-radar-1), which
// scored pre-token protocols from TVL, 7-day TVL change and age. That model
// cannot run on CMC data (listed tokens have no protocol TVL snapshot), so
// this module re-expresses the same three smooth, saturating factors on live
// CoinMarketCap market data and adds a liquidity factor the original never had:
//
//   momentum  = 1 + 0.5 * tanh(percent_change_7d / 40)     (same curve as muse-radar-1 growth)
//   liquidity = volume_24h / market_cap, squashed with tanh so wash-volume spikes saturate
//   maturity  = 0.7 + 0.3 * (1 - exp(-age_days / 365))     (same curve as muse-radar-1 maturity)
//   radar_value = market_cap * momentum * (0.75 + 0.5 * liquidity_factor) * maturity
//
// Ranking by radar_value instead of raw market_cap is the point of the tool:
// a token with strong 7-day momentum and deep real liquidity rises above a
// larger but stagnant token, and the dashboard shows the CMC rank next to the
// Radar rank so the disagreement is visible, not hidden.

import type { CmcListing } from './cmc.ts';

export const CMC_MODEL_VERSION = 'cmc-radar-1';
export const CMC_MODEL = {
  growth_span: 0.5,
  growth_scale: 40,
  maturity_floor: 0.7,
  maturity_scale: 365,
  liquidity_mid: 0.75,
  liquidity_span: 0.5,
} as const;

export interface RadarBreakdown {
  momentum_factor: number;
  liquidity_ratio: number;
  liquidity_factor: number;
  maturity_factor: number;
  age_days: number;
  radar_value_usd: number;
  radar_score: number; // 0..100, log-scaled radar_value within the fetched universe
}

export function scoreListing(p: CmcListing, asOfIso: string): RadarBreakdown {
  const q = p.quote.USD;
  const momentum_factor = 1 + CMC_MODEL.growth_span * Math.tanh((q.percent_change_7d ?? 0) / CMC_MODEL.growth_scale);
  const liquidity_ratio = q.market_cap > 0 ? q.volume_24h / q.market_cap : 0;
  const liquidity_factor = Math.tanh(liquidity_ratio * 4); // ratio 0.25 -> ~0.76, 0.5+ -> ~0.96
  const age_days = Math.max(0, Math.round((Date.parse(asOfIso) - Date.parse(p.date_added)) / 86_400_000));
  const maturity_factor = CMC_MODEL.maturity_floor + (1 - CMC_MODEL.maturity_floor) * (1 - Math.exp(-age_days / CMC_MODEL.maturity_scale));
  const radar_value_usd = Math.max(1, Math.round(q.market_cap * momentum_factor * (CMC_MODEL.liquidity_mid + CMC_MODEL.liquidity_span * liquidity_factor) * maturity_factor));
  return { momentum_factor, liquidity_ratio, liquidity_factor, maturity_factor, age_days, radar_value_usd, radar_score: 0 };
}

export interface CmcBoardRow {
  rank: number;
  cmc_rank: number;
  rank_delta: number; // cmc_rank - rank: positive means Radar ranks it higher than CMC size rank
  id: number;
  slug: string;
  name: string;
  symbol: string;
  platform: string | null;
  tags: string[];
  date_added: string;
  price_usd: number;
  market_cap_usd: number;
  volume_24h_usd: number;
  percent_change_24h: number | null;
  percent_change_7d: number | null;
  percent_change_30d: number | null;
  num_market_pairs: number | null;
  breakdown: RadarBreakdown;
}

export interface CmcRadar {
  as_of: string;
  source: string;
  model_version: string;
  model: typeof CMC_MODEL;
  endpoints: string[];
  global: { total_market_cap_usd: number; total_volume_24h_usd: number; btc_dominance: number; eth_dominance: number; active_cryptocurrencies: number } | null;
  board: CmcBoardRow[];
}

export function buildCmcRadar(listings: CmcListing[], asOfIso: string, global: CmcRadar['global']): CmcRadar {
  const scored = listings.map((p) => ({ p, b: scoreListing(p, asOfIso) }));
  // log-scale radar_score 0..100 across the fetched universe
  const logs = scored.map((s) => Math.log10(s.b.radar_value_usd));
  const min = Math.min(...logs), max = Math.max(...logs);
  for (const s of scored) s.b.radar_score = max > min ? Math.round(((Math.log10(s.b.radar_value_usd) - min) / (max - min)) * 1000) / 10 : 100;

  scored.sort((a, b) => b.b.radar_value_usd - a.b.radar_value_usd || b.p.quote.USD.market_cap - a.p.quote.USD.market_cap || a.p.id - b.p.id);

  const board: CmcBoardRow[] = scored.map((s, i) => ({
    rank: i + 1,
    cmc_rank: s.p.cmc_rank,
    rank_delta: s.p.cmc_rank - (i + 1),
    id: s.p.id,
    slug: s.p.slug,
    name: s.p.name,
    symbol: s.p.symbol,
    platform: s.p.platform?.name ?? null,
    tags: (s.p.tags ?? []).slice(0, 6),
    date_added: s.p.date_added,
    price_usd: s.p.quote.USD.price,
    market_cap_usd: s.p.quote.USD.market_cap,
    volume_24h_usd: s.p.quote.USD.volume_24h,
    percent_change_24h: s.p.quote.USD.percent_change_24h,
    percent_change_7d: s.p.quote.USD.percent_change_7d,
    percent_change_30d: s.p.quote.USD.percent_change_30d,
    num_market_pairs: s.p.num_market_pairs,
    breakdown: s.b,
  }));

  return {
    as_of: asOfIso,
    source: 'CoinMarketCap Pro API (live)',
    model_version: CMC_MODEL_VERSION,
    model: CMC_MODEL,
    endpoints: ['/v1/cryptocurrency/listings/latest', '/v1/global-metrics/quotes/latest', '/v2/cryptocurrency/quotes/latest'],
    global,
    board,
  };
}
