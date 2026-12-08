# CoinMarketCap API endpoints used

All calls are made by `lib/cmc.ts` / `main.ts` against `https://pro-api.coinmarketcap.com`
with the `X-CMC_PRO_API_KEY` header. Evidence of real calls: `evidence/API_CALLS.md`
and `evidence/api-sample.json` (regenerated on every build run).

| # | Endpoint | Parameters | Used for |
|---|---|---|---|
| 1 | `GET /v1/cryptocurrency/listings/latest` | `start=1, limit=200, convert=USD, sort=market_cap, sort_dir=desc, cryptocurrency_type=all` | The board universe: price, market cap, 24h volume, % change 1h/24h/7d/30d, `date_added`, tags, platform, market pairs per token |
| 2 | `GET /v1/global-metrics/quotes/latest` | `convert=USD` | Header context on the dashboard: total market cap, total 24h volume, BTC/ETH dominance, active cryptocurrencies |
| 3 | `GET /v2/cryptocurrency/quotes/latest` | `id=<top 10 ids>, convert=USD` | Detail refresh for the top-10 tokens; demonstrates the v2 quotes route and cross-checks listings freshness |

Credit usage observed on the 2026-12-08 build: 1 credit per call, 3 credits total
(see `evidence/API_CALLS.md`).
