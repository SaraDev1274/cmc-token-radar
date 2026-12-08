# API feedback — Build with CMC

Short notes from building CMC Token Radar against the CoinMarketCap Pro API
(Basic plan during the hackathon window), 2026-12-08.

## What the API enabled

- **One call is a whole screener.** `/v1/cryptocurrency/listings/latest`
  returns price, market cap, volume, four percent-change windows,
  `date_added`, tags, platform and pair counts for 200 tokens in a single
  1-credit call. The entire ranking model runs off that one response shape.
- **`date_added` makes maturity modelling possible.** Having a trustworthy
  listing date per token let us reuse an age/maturity curve instead of
  inventing a proxy.
- **Consistent quote nesting** (`quote.USD.*`) across listings and quotes
  endpoints meant the v2 quotes refresh needed no reshaping code.
- **`status.credit_count` in every response** made cost accounting trivial —
  our build writes it straight into the evidence log.

## What got in the way

- **Large responses are fragile over proxied connections.** A 200-row
  listings response (~several hundred KB with full tag arrays) dropped
  mid-stream on our first attempts (`UND_ERR_SOCKET`); we had to add retry
  logic in the client. A `aux` / field-selection parameter to trim `tags`
  would cut response size a lot for screener use cases.
- **No category field on listings.** Tokens carry free-form `tags`, but there
  is no stable category (e.g. "DeFi", "L1") on the listings payload, so
  category filtering has to be approximated from tags. The separate category
  endpoints exist, but joining them costs extra calls.
- **Plan limits are invisible in-band.** The response reports credits used,
  but not the plan's remaining quota, so a builder cannot self-throttle from
  the API alone.
- **Percent-change windows are fixed.** 7d/30d are provided, but a 14d window
  (a common screener default) is not, and cannot be derived from the
  listings payload.

## Wish list

1. Field selection (`aux=` already exists for some fields — extend it to `tags`).
2. A stable `category` on listings rows.
3. `status` extended with remaining monthly credits.
