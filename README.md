# ExitValue

**Your treasury screen says $12.4M. The market says you can exit $1.05M today.**

ExitValue is a read-only treasury risk cockpit for Solana. It values a treasury at **exit capacity**, not notional: how much cash can actually leave the pools in 1 / 3 / 7 / 30 days, what the haircut is, how the portfolio survives a drawdown, and whether the model agrees with a live Jupiter quote.

Built for the **Trading & Financial Markets** track of the Long Tail hackathon (CoinGecko API × Superteam).

![Landing](docs/screenshots/landing.png)

---

## The pitch

Most treasury dashboards show quantity × price. That is a mark, not a market. A position can be worth $12.4M on the balance sheet and still only raise $1.05M in a day, because the rest of the position does not fit through the pools at a sane participation rate.

ExitValue makes that gap the product:

- **Marked value** vs **realizable value** at 1, 3, 7 and 30 days.
- **Waterfall of haircuts**: not exitable, price impact, pool fees, priority, fixed cost.
- **Liquidity map** per token and pool, with impact curves and a water-filled route for a chosen size.
- **Stress lab** with SOL shock, long-tail drawdown, stable depeg, burn multiplier and participation cap.
- **VaR95 / CVaR95** from 90 daily closes, concentration (HHI, top-40), and a bootstrap runway p10/p50/p90.
- **Validation panel** with Jupiter quotes, Solana RPC balance reconciliation, price triangles and property tests.
- **Signed risk memo**: the exact memo text is signed with the wallet (ed25519), verified server-side, and stored in a SQLite decision log.

No transactions. No custody. No program. Read + sign only.

---

## Demo treasuries

| Preset | Story | 1-day realizable | Verdict |
|---|---|---:|---|
| **Atlas DAO** | 62% in its own long-tail token; 38% of that token's main pool | **$1.05M** on **$12.40M** marked | RED |
| **Top BONK holder** | Public exchange-style whale wallet, 8 modeled holdings | **$0.96M** on **$393M** marked | RED |
| **Liquid foundation** | 60% USDC / 40% SOL control case | **$8.24M** on **$12.40M** marked | GREEN |

Atlas DAO is the narrative demo. AUR is a **synthetic demo token** with parameters calibrated to Solana long-tail market structure; every other token, pool, balance, holder count, quote and RPC row is recorded from CoinGecko or Solana RPC. The Top BONK holder is a real public wallet (`51yZy…QU5j`), read-only.

You can also paste any Solana address on the landing page in live mode.

---

## Screens

### Dashboard
![Dashboard](docs/screenshots/dashboard.png)

### Liquidity map
![Liquidity map](docs/screenshots/liquidity.png)

### Stress lab
![Stress lab](docs/screenshots/stress.png)

### Validation
![Validation](docs/screenshots/validation-scatter.png)

### Risk memo
![Risk memo](docs/screenshots/memo.png)

### Mobile
![Mobile landing](docs/screenshots/mobile-landing.png)

---

## Quickstart

```bash
git clone https://github.com/invcadm/exitvalue
cd exitvalue
npm install
cp .env.example .env
npm run dev
# http://localhost:3000
```

The app runs on the committed CoinGecko snapshot with **no key and no network**. That is the default. The picture above is the actual snapshot.

```bash
npm test          # 30 math, property and security tests
npm run validate  # recompute the correctness report -> validation-report.md
npm run build     # production build
npm start
```

Node 20+ is recommended (developed on Node 24). SQLite is bundled through `better-sqlite3`; no external database is needed.

### Docker

```bash
docker compose up --build
# http://localhost:3000
```

The compose file runs the snapshot demo as a non-root user and persists SQLite in the named `exitvalue_data` volume. The runtime image keeps production dependencies only (`npm prune --omit=dev`) and builds `better-sqlite3` on Debian bookworm. For live mode, uncomment `COINGECKO_API_KEY` and `HELIUS_RPC_URL` in `docker-compose.yml` or pass them as environment variables.

If you replace the named volume with a bind mount for inspection, make it writable by uid `1001` first:

```bash
mkdir -p data && sudo chown -R 1001:1001 data
```

### Live mode

```env
COINGECKO_API_KEY=...        # server-side only
COINGECKO_API_BASE=https://pro-api.coingecko.com/api/v3
USE_FIXTURES=0
ENABLE_LIVE_INGEST=1         # explicit opt-in for paid upstream calls
HELIUS_RPC_URL=https://...   # or SOLANA_RPC_URL
```

Then paste a Solana wallet address on the landing page. Live ingest is disabled by default because it spends CoinGecko/Jupiter/RPC quota; keep it off for a public demo unless you put an edge limiter in front of the app. The server ingests balances, top pools, 7-day tape, 90-day candles, top holders, and reconciles the result over RPC. Live snapshots are cached in SQLite for five minutes.

![Live wallet](docs/screenshots/live-wallet.png)

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `COINGECKO_API_KEY` | No (snapshot) / Yes (live) | Server-side CoinGecko Pro/Analyst key. Never exposed to the browser. |
| `COINGECKO_API_BASE` | No | Defaults to `https://pro-api.coingecko.com/api/v3`. |
| `USE_FIXTURES` | No | `1` forces the committed snapshot; no key also forces it. |
| `ENABLE_LIVE_INGEST` | No | Explicit opt-in for paid live ingest. Defaults to off. |
| `APP_ORIGIN` | No | Canonical origin for same-origin POST checks. Falls back to `NEXT_PUBLIC_APP_URL`. |
| `TRUST_PROXY` | No | Set `1` only behind a proxy that sanitizes `X-Forwarded-*`. |
| `JUPITER_ALLOWED_MINTS` | No | Comma-separated quote allowlist; defaults to SOL/WIF/TRUMP. |
| `HELIUS_RPC_URL` / `SOLANA_RPC_URL` | Live reconciliation only | Read-only Solana JSON-RPC. |
| `JUPITER_API_URL` | No | Defaults to the keyless `lite-api` quote endpoint. |
| `JUPITER_API_KEY` | No | Optional for higher quote limits. |
| `DATABASE_URL` | No | Defaults to `data/exitvalue.db`; use a volume on Railway/Fly. |
| `NEXT_PUBLIC_APP_URL` | No | Metadata and memo links. |
| `DEFAULT_BURN_USD` | No | Default monthly burn for a live wallet (default $250k). |

No key is ever prefixed with `NEXT_PUBLIC_`. `.env*` is ignored; `.env.example` is committed.

---

## Architecture

```
Next.js 15 App Router / React 19 / TypeScript
  ├─ /                         landing, presets, live wallet input
  ├─ /t/[id]                   dashboard: marked vs realizable, waterfall, token table
  ├─ /t/[id]/liquidity         pool depth, impact curve, route allocation
  ├─ /t/[id]/stress            explicit shocks, runway fan, VaR contribution
  ├─ /t/[id]/validation        Jupiter scatter, RPC reconciliation, price triangle
  ├─ /t/[id]/memo              canonical memo, wallet signature, decision log
  └─ /api/*                    treasury JSON, Jupiter quote, reconcile, memo, decision

Risk engine (pure TypeScript, testable, client-safe)
  amm.ts          constant-product output, inverse, haircut capacity, water-filling
  calibrate.ts    effective depth from trade tape + winsorised median/IQR
  portfolio.ts    exits, VaR/CVaR, bootstrap runway, verdict rules, stress
  memo.ts         canonical memo, SHA-256, ed25519 verify

Data layer
  fixtures.ts     committed CoinGecko snapshot
  coingecko.ts    server-only rate-limited client (5 rps, retries, stale-on-error)
  live/ingest.ts  wallet -> pools -> tape -> candles -> holders -> RPC
  db/             SQLite + Drizzle: raw responses, live snapshots, decisions
```

![Dashboard waterfall](docs/screenshots/waterfall-horizontal.png)

---

## How the math works

### 1. Constant product, in USD depth

A pool is reduced to a USD quote depth `D`. A sale with spot notional `x` receives:

```
gross out = x · D / (D + x)
impact    = x / (D + x)
net out   = gross out · (1 − fee)
haircut   = 1 − net out / x
```

This is exactly `x·y=k` when `D` is the quote reserve and `x` is measured at spot. Fees are applied to output, which is slightly conservative versus deducting them from input.

### 2. Effective depth from the trade tape

For each usable fill:

```
reference = midpoint of the last 50 buy prices and last 50 sell prices
impact    = direction-adjusted price move − pool fee
D_t       = x_t · (1 − impact) / impact
```

The midpoint reference is important: using the previous fill directly is biased by runs of buys or sells. Keep fills above $500, winsorise `D` at 5–95%, report median + IQR. If fewer than 50 fills are usable, or the median is outside 0.2×–20× the reserve, fall back to `D = reserve` and label it.

### 3. Water-filled allocation

```
minimise  Σ (impact_j(x_j) + fee_j + priority_bps) · x_j
subject to Σ x_j = S,  0 ≤ x_j ≤ cap_j
cap_j = participation · hourly_volume_j · horizon_hours
        (top-pool median where available; labeled 24h-mean fallback)
```

Every pool's net output is concave, so equal marginal net price is optimal. Solve `a·D²/(D+x)² = λ` by bisection and clamp at the caps. The allocation is a policy, not a quote.

### 4. Realizable value, VaR, runway

```
V_real(h) = Σ x_j · (1 − impact_j − fee_j − priority) − fixed
VaR95     = −5th percentile of 90 daily portfolio returns
CVaR95    = −mean of the tail at or below VaR95
Runway    = monthly burn loop; stable first, then non-stables at the 30d cap
            p10/p50/p90 from a 5-day block bootstrap, default 36-month cap
```

### 5. Verdict rules (shown with inputs)

- **RED** if 7-day realizable < 1 month of burn, or the largest long-tail token is >50% of the treasury and the position is >25% of its main pool, or 1-day VaR95 > 5% of the treasury.
- **AMBER** if 7-day realizable < 3 months of burn, top-40 holders > 60%, or the Jupiter policy-size median error > 100 bps. A rule that cannot be evaluated (short VaR history, missing holder data, no Jupiter cross-check) is shown as unchecked and keeps the verdict amber; it is never counted as a pass.
- **GREEN** otherwise.

The rules are not a score. They are explicit and testable, and every input is visible in the app.

![Methodology](docs/screenshots/methodology.png)

---

## How CoinGecko API is used

| Endpoint | User-facing decision it changes |
|---|---|
| `/onchain/wallets/{w}/balances?networks=solana` | Inventory and marked value. |
| `/onchain/wallets/{w}/pnl?networks=solana` | Cost-basis context; not used in the exit math. |
| `/onchain/networks/solana/tokens/{mint}/pools` | Which pools exist; reserve, fee tier, 24h volume. This is the depth universe. |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | Median hourly volume for the participation cap; same-window volume reconciliation. |
| `/onchain/networks/solana/pools/{pool}/trades/range` | Effective depth calibration from observed fills. |
| `/onchain/networks/solana/tokens/{mint}/top_holders?holders=40` | Top-10/top-40 concentration and the amber holder rule. |
| `/onchain/simple/networks/solana/token_price/{mints}` | Onchain token price for the price triangle. |
| `/simple/price?ids=...` | Reference price and 24h change. |
| `/coins/{id}/market_chart/range` | 90-day daily closes for historical VaR and the bootstrap. |

Every call is server-side and goes through one rate-limited client: a 5 rps token bucket, exponential backoff on 429/5xx, single-flight per key, stale-while-revalidate, and a stale-on-error fallback. Raw live responses are stored in SQLite for audit. The UI attributes CoinGecko on every page.

**Known data quirk:** `/trades/range` repeats its first 300 rows when a cursor is supplied. The ingest dedupes by transaction identity (hash, timestamp, side, volume and price) before computing volume or calibration. Without that, the tape looked 12–17× larger than OHLCV.

**Known limitation:** for some long-tail pools the 300-fill window has fewer than 50 fills above $500, so depth falls back to the pool reserve. The UI labels every fallback. This is deliberately conservative.

---

## How Solana is used

1. **Wallet connect + signed memo.** Phantom, Solflare or Backpack. The exact memo text is signed with ed25519. The server recomputes the SHA-256 hash, verifies the detached signature against the signer's public key, and only then writes the decision log. If the memo text changes, the old signature no longer verifies. No wallet extension? `npx tsx scripts/demo-sign.ts atlas-dao` generates an ephemeral keypair, signs, verifies, and shows the tamper rejection.
2. **RPC reconciliation.** `getBalance` and `getParsedTokenAccountsByOwner` are compared with CoinGecko wallet balances. The validation panel shows every row; unresolved tokens stay visible. The demo wallet reconciles **10/10 within 0.5%**.
3. **Jupiter quote validation.** A live executable quote is compared with the model at policy sizes. Jupiter's `priceImpactPct` excludes LP fees, so the comparison uses gross model output; the exit model still charges fees separately. The panel says “live” only when the quote succeeds. The demo has **18 recorded quotes** across SOL, WIF and TRUMP; the median absolute error is regenerated in `validation-report.md` after each fixture build.

![Live Jupiter check](docs/screenshots/validation-live.png)

No transaction is built or sent. The signature is an audit receipt for the memo text, not an approval to trade.

---

## Validation results

Generated by `npm run validate`; full report in [`validation-report.md`](validation-report.md).

| Check | Result |
|---|---|
| Constant-product unit tests | 10/10 hand-computed assertions |
| Depth calibration tests | 4/4 (known depth recovered, thin-tape fallback, sanity band) |
| Portfolio/property tests | 8/8 (monotone horizons, caps, CVaR ≥ VaR, stable par, input clamping) |
| Security guards | 5/5 (same-origin, body cap, rate limit window) |
| Jupiter impact vs model | **26.5 bps** median at policy sizes; 27.8 bps across all 18 quotes |
| Balance reconciliation | **10/10** within 0.5% (CoinGecko vs Solana RPC) |
| Price triangle | **10/10** inside 2% / 5% band |
| Tape coverage vs OHLCV | **10/10** inside 0.25×–1.15× (sub-$100 fills excluded) |
| Golden snapshot | 11 token books, 18 quotes; every risk number recomputed at runtime |

The model is not used as an executable quote. At large sizes, routing and concentrated liquidity make any constant-product approximation diverge; the panel shows the divergence and the verdict turns amber if the policy-size median leaves the 100 bps band.

### What would turn the claim off

- If the Jupiter policy-size median exceeds 100 bps, the Jupiter rule fails and the verdict cannot be green.
- If a token is missing pool data, it is marked but excluded from the exit simulation, and flagged.
- If the tape is too thin, the depth falls back to the pool reserve and is labeled.
- If the price triangle diverges, the validation panel flags it.

---

## Assumptions (also in the app's assumptions drawer)

1. Depth is calibrated from recent fills where the tape supports it; otherwise the pool reserve is used. IQR is shown. Concentrated liquidity is approximated as effective constant-product depth.
2. The exit participation cap defaults to 5% of **hourly volume**, using the median of the top pool's hourly OHLCV where available and the 24h mean as a labeled fallback for secondary pools. It is not trailing 24h volume. Capacity scales linearly with the horizon.
3. Fees use the pool's stated tier where available, 30 bps fallback. Priority defaults to 5 bps; fixed cost is $0.05 per token.
4. Stablecoins are treated at par minus 2 bps and are not volume-capped. A depeg is an explicit stress scenario, not a base case.
5. Historical depth is inferred from current reserves plus candle volume; liquidity events are not generally available on Solana.
6. Top-holder concentration uses the top 40 holders (CoinGecko cap).
7. VaR is historical, not a forecast. Scenarios are explicit shocks, not probabilities.
8. Funding intervals and RWA references are stretch ideas, not shipped. No profits are claimed.

---

## Non-goals

- Not a trading terminal, not a router, not a custody product.
- Not tick-level CLMM math. The effective-depth approximation and the Jupiter check are the honesty mechanism.
- Not a full wallet indexer. Live ingest models the largest holdings above the dust threshold; the rest is excluded and labeled.
- Not investment advice. Paper decisions only.

---

## Project layout

```
exitvalue/
  src/app/                 pages, API routes, layout
  src/components/          design system, charts, wallet, treasury views
  src/lib/engine/          pure math + tests
  src/lib/                 fixtures, Coingecko client, DB, memo, Solana
  src/fixtures/demo.json   committed CoinGecko snapshot (0.43 MB)
  scripts/build-fixtures.ts  rebuild the snapshot
  scripts/validate.ts      correctness report
  docs/screenshots/        README screenshots
  data/                    SQLite (gitignored)
```

### Rebuild the snapshot

```bash
# needs COINGECKO_API_KEY and optionally HELIUS_RPC_URL in .env
npm run fixtures
```

This fetches wallet balances, pools, 7-day tape, 90-day candles, holders and live Jupiter quotes, calibrates depth, reconciles RPC balances, and writes `src/fixtures/demo.json`. It is a build-time tool; the app never calls it.

---

## Security posture

- **Server-only secrets.** `COINGECKO_API_KEY`, `HELIUS_RPC_URL` and `JUPITER_API_KEY` are read only on the server. No key is `NEXT_PUBLIC_`, logged, returned by `/api/health`, or stored in SQLite. `npm audit` reports **0 vulnerabilities**.
- **API boundaries.** Zod validates every JSON body. POST endpoints reject cross-origin browser requests, require `application/json`, stream bodies through a hard byte ceiling, and apply both per-client and process-wide rate limits (3–20 requests/minute depending on cost). Public page renders are middleware-limited, the risk report is cached, and bootstrap paths are capped at 3,000.
- **Live ingest is opt-in.** `ENABLE_LIVE_INGEST` defaults to off. When off, arbitrary page URLs cannot spend CoinGecko/Jupiter/RPC quota. When on, a global 30-per-10-minute ingest budget remains as a backstop.
- **No custody.** The app never builds or sends a transaction. The only wallet action is `signMessage`; the server verifies the detached ed25519 signature, requires the memo's `Treasury id` line to match the submitted treasury, and stores the decision. A changed memo invalidates the signature.
- **Storage.** SQLite runs in WAL mode, uses parameterized Drizzle queries, retains at most 200 live snapshots, 2,000 raw responses, 100 signed memos per treasury and 1,000 quotes, and ignores the database in git. Signatures are unique per treasury.
- **Transport/browser headers.** `X-Content-Type-Options`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `base-uri 'self'`, `object-src 'none'`, HSTS, a strict referrer policy and a restrictive permissions policy are set in `next.config.mjs`. `X-Powered-By` is disabled.
- **Container.** The Docker image runs as a non-root uid `1001` user, stores SQLite in a named volume and has a healthcheck. For a bind mount, `chown` the directory to uid `1001`.

The in-process limiter is best-effort; a public deployment should place a real edge/WAF limiter in front of it. The app is a read-only analytics demo, not a trading system.

## Attribution

- **Data by [CoinGecko](https://www.coingecko.com/en/api)** — Onchain API and market chart data.
- **Built on [Solana](https://solana.com)** — wallet signing, RPC reconciliation, Jupiter validation.
- Charts by [Recharts](https://recharts.org); icons by [Lucide](https://lucide.dev).
- Visual direction: light editorial finance interface with floating asset cards, inspired by [Draw](https://draw-fin.vercel.app/). No code or data from Draw is used.
- The Atlas DAO/AUR token is synthetic demo data. Every other token, pool, balance and quote is a recorded CoinGecko/RPC snapshot.

## License

MIT. See [LICENSE](LICENSE).
