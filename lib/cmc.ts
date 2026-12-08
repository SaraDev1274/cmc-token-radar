// NEW for Build with CMC (2026-12-08) — CoinMarketCap Pro API client.
// This file did not exist in the original token-radar project, which read a
// sealed offline snapshot and never touched the network. Every live market
// datum in CMC Token Radar enters through this module.
//
// Endpoints used (see ENDPOINTS.md):
//   GET /v1/cryptocurrency/listings/latest
//   GET /v1/global-metrics/quotes/latest
//   GET /v2/cryptocurrency/quotes/latest   (detail refresh for the top rows)

export interface CmcQuoteUSD {
  price: number;
  volume_24h: number;
  volume_change_24h: number | null;
  percent_change_1h: number | null;
  percent_change_24h: number | null;
  percent_change_7d: number | null;
  percent_change_30d: number | null;
  market_cap: number;
  market_cap_dominance: number | null;
  fully_diluted_market_cap: number | null;
  last_updated: string;
}

export interface CmcListing {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  cmc_rank: number;
  date_added: string;
  circulating_supply: number | null;
  total_supply: number | null;
  max_supply: number | null;
  num_market_pairs: number | null;
  tags: string[];
  platform: { name: string; symbol: string } | null;
  quote: { USD: CmcQuoteUSD };
}

export interface CmcGlobalMetrics {
  btc_dominance: number;
  eth_dominance: number;
  active_cryptocurrencies: number;
  total_cryptocurrencies: number;
  active_exchanges: number;
  total_exchanges: number;
  quote: { USD: { total_market_cap: number; total_volume_24h: number; last_updated: string } };
  last_updated: string;
}

export interface CmcStatus {
  timestamp: string;
  error_code: number;
  error_message: string | null;
  credit_count: number;
}

const BASE = 'https://pro-api.coinmarketcap.com';

export class CmcClient {
  private apiKey: string;
  constructor(apiKey: string) {
    this.apiKey = apiKey;
    if (!apiKey) throw new Error('CMC_API_KEY is empty: set it in the environment or in ../.cmc_api_key');
  }

  private async get<T>(path: string, params: Record<string, string>): Promise<{ data: T; status: CmcStatus }> {
    const url = `${BASE}${path}?${new URLSearchParams(params).toString()}`;
    let lastErr: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(url, {
          headers: { 'X-CMC_PRO_API_KEY': this.apiKey, Accept: 'application/json' },
        });
        const body = (await res.json()) as { data: T; status: CmcStatus };
        if (!res.ok || body.status?.error_code !== 0) {
          throw new Error(`CMC API ${path} failed: HTTP ${res.status} code=${body.status?.error_code} ${body.status?.error_message ?? ''}`);
        }
        return body;
      } catch (e) {
        lastErr = e;
        if (attempt < 3) await new Promise((r) => setTimeout(r, 1500 * attempt));
      }
    }
    throw lastErr;
  }

  async listingsLatest(limit = 200): Promise<{ data: CmcListing[]; status: CmcStatus }> {
    return this.get<CmcListing[]>('/v1/cryptocurrency/listings/latest', {
      start: '1',
      limit: String(limit),
      convert: 'USD',
      sort: 'market_cap',
      sort_dir: 'desc',
      cryptocurrency_type: 'all',
    });
  }

  async globalMetrics(): Promise<{ data: CmcGlobalMetrics; status: CmcStatus }> {
    return this.get<CmcGlobalMetrics>('/v1/global-metrics/quotes/latest', { convert: 'USD' });
  }

  async quotesLatest(ids: number[]): Promise<{ data: Record<string, CmcListing>; status: CmcStatus }> {
    return this.get<Record<string, CmcListing>>('/v2/cryptocurrency/quotes/latest', {
      id: ids.join(','),
      convert: 'USD',
    });
  }
}
