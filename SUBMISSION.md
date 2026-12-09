# ExitValue — Submission Pack

**Track:** Trading & Financial Markets (CoinGecko API × Superteam, Long Tail hackathon)
**Deadline:** 15 Dec 2026, 23:59:59 UTC — submit by **18:00 UTC** for buffer.
**Repo:** `https://github.com/invcadm/exitvalue` (create/publish before submitting)
**App:** `http://localhost:3000` (snapshot mode) or deploy to Railway/Fly with a volume.

---

## One-line pitch

```
ExitValue — a treasury cockpit that shows the marked value and the exit value side by side, then stress-tests the gap.
```

## Short description

```
Most treasury dashboards show quantity × price. ExitValue computes what the market can actually absorb: liquidity-adjusted realizable value at 1/3/7/30 days, a waterfall of the haircut, a per-pool liquidity map, historical VaR/CVaR, a bootstrap burn runway, a signed risk memo, and a validation panel that compares the model with Jupiter and Solana RPC.
```

## What role does CoinGecko API play?

```
CoinGecko is the data layer, not a garnish. The wallet inventory comes from /onchain/wallets/{w}/balances. Every pool the token can be sold into comes from /onchain/networks/solana/tokens/{mint}/pools. The 7-day /trades/range tape calibrates effective depth. Hourly OHLCV sets the participation cap and reconciles the tape. Top-40 holders power the concentration rule. /coins/{id}/market_chart/range supplies the 90-day closes for VaR and the runway bootstrap. /onchain/simple/networks/solana/token_price and /simple/price form the price triangle.

Every displayed number is downstream of one of these calls. The app runs on a committed CoinGecko snapshot with no key, and can ingest any wallet live with a server-side key. All calls go through one rate-limited client: 5 rps token bucket, exponential backoff on 429/5xx, single-flight, stale-while-revalidate, stale-on-error. Raw live responses are stored in SQLite for audit. CoinGecko is attributed on every screen.
```

## How does your project use Solana?

```
1. Wallet connect + signed memo: Phantom/Solflare/Backpack signs the exact risk-memo text with ed25519. The server recomputes SHA-256, verifies the detached signature, and writes a decision-log entry. A changed memo invalidates the old signature.
2. RPC reconciliation: getBalance and getParsedTokenAccountsByOwner are compared with CoinGecko wallet balances. The demo wallet reconciles 10/10 within 0.5%.
3. Jupiter validation: live executable quotes are compared with the model at policy sizes; the demo median is 26.5 bps at policy sizes across 18 recorded quotes.

Read-only: no transactions, no custody, no program, no funds moved. The signature is an audit receipt for the memo text, not a trade approval.
```

## Team X handles

```
@your_handle
```

## Feedback on building with CoinGecko API

```
Two practical notes:

1. /trades/range repeats its first 300 rows when a pagination cursor is supplied. We only noticed because 6,000 "fills" summed to 12–17× the pool's OHLCV volume. Deduping by tx_hash fixed it. A working cursor (or a clear "no more pages" signal) would save an hour.

2. The pool list endpoint exposes reserve_in_usd and volume_usd.h24 but not pool_fee_percentage on this plan. We infer the tier from the pool name (0.25%, 1%) and dex defaults, and label the 30 bps fallback. Exposing the fee tier in the list response would make fee-sensitive exits exact.

The onchain wallet balances endpoint and pool tape were the most useful surfaces. One call for all SPL holdings is a huge win over enumerating token accounts over RPC.
```

## What is different from Lifeboat?

```
Lifeboat is a public token-level media artifact + share card. ExitValue is a private treasury cockpit: wallet balances/PnL, VaR, burn runway, a signed memo, RPC reconciliation and Jupiter validation. Different repo, name, user, hero metric and README.
```

## Demo video

Record from `DEMO.md`. Upload unlisted/public; verify it plays logged out. Target ≤3:00.

```
<video link>
```

## Submission checklist

- [ ] One project, one track (Trading & Financial Markets).
- [ ] Public repo + MIT license; history inside Dec 1–15.
- [ ] README: setup, `.env.example`, "How CoinGecko API is used", "How Solana is used", screenshots, architecture, assumptions, validation, attribution.
- [ ] No keys in the repo: `git grep -iE "cg-|sk-|api[_-]?key|secret|private"` and check `.env*` is ignored.
- [ ] Demo video ≤3:00, public.
- [ ] Live URL and/or `npm run dev` + snapshot mode without a key.
- [ ] Analyst key claimed by Dec 12.
- [ ] Final clean-clone test: `npm install && npm test && npm run validate && npm run build && npm run dev`.
- [ ] Submitted before 15 Dec 18:00 UTC (deadline 23:59:59).

## Final pre-flight commands

```powershell
cd E:\hackathon2\exitvalue
npm test
npm run validate
npm run build
npm run dev

# no keys or local DB tracked
git ls-files | Select-String -Pattern '\.env|data/|\.probe'
```

## After submitting

- Keep the deployment alive.
- If CoinGecko rotates the key, update the server env var and redeploy; no code change.
- Post the demo on X tagging `@coingecko_api` and `@superteam`.
