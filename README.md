# CMC Token Radar

**Live CoinMarketCap data, re-ranked by momentum, liquidity and maturity — not just size.**

Built for **Build with CMC** (DoraHacks × CoinMarketCap, API Hackathon Round 2).
Track: **Markets and Trading Tools**.

- **Live demo (GitHub Pages):** https://saradev1274.github.io/cmc-token-radar/
- **Board data (JSON):** `docs/board.json` in this repository

## What is new for Build with CMC (originality note)

This project reuses the *scoring idea* of an earlier project, token-radar
(deterministic, saturating-curve ranking, model `muse-radar-1`), which read a
sealed offline snapshot and **never used CoinMarketCap data or any network
call**. Everything CoinMarketCap-related here is **new code, written for this
hackathon**:

| New for CMC | File |
|---|---|
| CoinMarketCap Pro API client (listings / global-metrics / quotes, retry, credit tracking) | `lib/cmc.ts` |
| CMC scoring model `cmc-radar-1`: market-cap base × 7-day momentum × volume/market-cap liquidity × listing-age maturity, all from live CMC fields | `lib/radar-cmc.ts` |
| Live fetch → static dashboard build pipeline, with real API-call evidence written on every run | `main.ts`, `evidence/` |
| CMC dashboard (Radar rank vs CMC rank + delta, score breakdown per token) | `docs/` |

## How it works

1. `main.ts` calls the CoinMarketCap Pro API (endpoints in `ENDPOINTS.md`).
2. `lib/radar-cmc.ts` computes, per token:
   `radar_value = market_cap × momentum × (0.75 + 0.5 × liquidity) × maturity`
   - momentum = `1 + 0.5 · tanh(% change 7d / 40)`
   - liquidity = `tanh((volume_24h / market_cap) × 4)`
   - maturity = `0.7 + 0.3 · (1 − exp(−age_days / 365))`, age from CMC `date_added`
3. Ranking by radar value produces the board in `docs/` (GitHub Pages).
   The dashboard shows Radar rank next to the official CMC rank, with the
   delta, and a per-token breakdown of *why* it ranks there.

## Run it

```bash
# Node 22+ (uses native fetch and type-stripping; no dependencies, no build step)
CMC_API_KEY=your_key node main.ts --limit 200
# or put the key in ../.cmc_api_key (git-ignored, never commit a key)
open docs/index.html   # or serve docs/ statically
```

## Repository layout

- `lib/cmc.ts` — CoinMarketCap Pro API client (NEW)
- `lib/radar-cmc.ts` — CMC scoring model (NEW)
- `main.ts` — fetch + build entry point (NEW)
- `docs/` — static dashboard (GitHub Pages root) + generated `data.js` / `board.json`
- `evidence/` — real API call log and truncated real response excerpts
- `ENDPOINTS.md` — every CMC endpoint used and why
- `API_FEEDBACK.md` — what the API enabled / what got in the way

## License

MIT (see `LICENSE`).
