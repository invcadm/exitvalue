<div align="center">
  <img src="docs/readme/hero-3d.svg" alt="3D illustration of a $12.40M treasury vault feeding a narrow liquidity funnel that can pass only $1.07M today" width="100%" />
  <br />
  <h1>ExitValue</h1>
  <p><strong>Your treasury says $12.4M. The market says $1.07M today.</strong></p>
  <p>A read-only exit-risk cockpit for Solana treasuries.<br />It prices what can actually leave the pools — not just what the balance sheet marks.</p>
  <p>
    <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-0B1220?style=flat-square&logo=nextdotjs&logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-1B4DFF?style=flat-square&logo=typescript&logoColor=white" />
    <img alt="CoinGecko Onchain" src="https://img.shields.io/badge/data-CoinGecko%20Onchain-8DC63F?style=flat-square" />
    <img alt="Solana" src="https://img.shields.io/badge/chain-Solana-0B1220?style=flat-square&logo=solana&logoColor=14F195" />
    <img alt="MIT License" src="https://img.shields.io/badge/license-MIT-FF5A1F?style=flat-square" />
    <a href="https://github.com/invcadm/exitvalue/releases/download/v1.0.0/exitvalue-demo.mp4"><img alt="Watch the 70-second demo" src="https://img.shields.io/badge/demo-70--second%20walkthrough-1B4DFF?style=flat-square" /></a>
  </p>
  <p><sub>Built for the Trading &amp; Financial Markets track of the Long Tail hackathon.</sub></p>
</div>

> [!NOTE]
> The public demo runs on a committed CoinGecko snapshot. No API key, no network, no custody, no transactions. Live wallet ingest is explicit opt-in.

---

## The problem

A treasury dashboard usually multiplies **tokens × price**. That is a mark, not a market.

A **$12.4M** position can still raise only **$1.07M today**, because most of it does not fit through the pools at a sane participation rate. The rest is exit risk: price impact, fees, queue time, and the difference between a paper value and a bid.

**ExitValue makes that gap the product.**

| Marked value | Realizable today | The gap |
| ---: | ---: | ---: |
| **$12.40M** | **$1.07M** | **91.4%** |

## What it answers

- **How much can we raise?** Realizable value at 1 / 3 / 7 / 30 days.
- **Where does the haircut come from?** Not exitable, price impact, pool fees, priority, fixed cost.
- **What breaks the runway?** SOL shock, long-tail drawdown, stable depeg, burn multiplier, participation cap.
- **Is the model honest?** Jupiter quotes, Solana RPC reconciliation, price triangles, property tests.
- **Can we sign the decision?** A canonical memo, ed25519 signature, and SQLite decision log.

Every number is recomputed from the same snapshot. No pre-baked risk results.

## See it

<div align="center">
  <a href="https://github.com/invcadm/exitvalue/releases/download/v1.0.0/exitvalue-demo.mp4"><img src="docs/video/poster.png" alt="Watch the 70-second ExitValue demo" width="86%" /></a>
  <p><sub><strong>▶ Watch the 70-second demo</strong> — captioned, 1080p, no voiceover.</sub></p>
</div>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="ExitValue dashboard" width="100%" /></td>
    <td width="50%"><img src="docs/screenshots/liquidity.png" alt="Liquidity map" width="100%" /></td>
  </tr>
  <tr>
    <td align="center"><sub><strong>Dashboard</strong> — marked vs realizable, waterfall, token table</sub></td>
    <td align="center"><sub><strong>Liquidity map</strong> — pool depth, impact curves, routed sale</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/stress.png" alt="Stress lab" width="100%" /></td>
    <td width="50%"><img src="docs/screenshots/memo.png" alt="Signed risk memo" width="100%" /></td>
  </tr>
  <tr>
    <td align="center"><sub><strong>Stress lab</strong> — explicit shocks, runway fan, VaR contribution</sub></td>
    <td align="center"><sub><strong>Risk memo</strong> — canonical text, wallet signature, audit log</sub></td>
  </tr>
</table>

**Try the narrative demo:** Atlas DAO — 62% in its own long-tail token, **$1.07M** realizable on **$12.40M** marked, verdict **RED**.

## Quickstart

```bash
git clone https://github.com/invcadm/exitvalue.git
cd exitvalue
npm install
npm run dev
```

Open **http://localhost:3000**. Snapshot mode is the default; no key or network required.

```bash
npm test          # 30 math, property and security tests
npm run validate  # regenerate validation-report.md
npm run build     # production build
```

Docker:

```bash
docker compose up --build
```

## Under the hood

<details>
<summary><strong>Architecture — 3D layer view</strong></summary>
<br />
<img src="docs/readme/architecture-3d.svg" alt="3D isometric system map: data layer, risk engine, cockpit" width="100%" />

```
CoinGecko Onchain + Solana RPC + Jupiter
                │
                ▼
        one committed snapshot
                │
                ▼
   depth · water-fill · VaR · bootstrap
                │
                ▼
 dashboard · stress lab · validation · signed memo
```

The risk engine is pure TypeScript. The UI, JSON API, memo, and validation report all call the same `computeRisk()` path.
</details>

<details>
<summary><strong>The exit model, in one screen</strong></summary>
<br />

A pool is reduced to a USD quote depth `D`. A sale with spot notional `x` receives:

```
gross out = x × D / (D + x)
impact    = x / (D + x)
net out   = gross out × (1 − fee)
haircut   = 1 − net out / x
```

Depth is calibrated from recent fills where the tape supports it; otherwise the pool reserve is used and labeled. The participation cap is a policy choice:

```
cap_j = participation × hourly_volume_j × horizon_hours
```

`hourly_volume_j` uses the top pool's median hourly OHLCV where available, with a labeled 24h-mean fallback. Pool allocations are water-filled to maximize net output without exceeding any cap.

The verdict is not a score. It is six explicit rules with visible inputs: liquidity vs one month of burn, concentration, VaR95, liquidity vs three months of burn, top-40 holders, and the Jupiter validation band. An unavailable check is **unchecked**, never a silent pass.
</details>

<details>
<summary><strong>Live mode and boundaries</strong></summary>
<br />

Live mode is off by default because it spends CoinGecko, Jupiter, and RPC quota:

```env
COINGECKO_API_KEY=...
USE_FIXTURES=0
ENABLE_LIVE_INGEST=1
HELIUS_RPC_URL=...
```

The server ingests wallet balances, top pools, a 7-day trade tape, 90-day candles, and top holders, then reconciles balances over Solana RPC. Snapshots are cached for five minutes.

Public API boundaries are hardened: JSON-only bodies with a byte ceiling, same-origin POST checks, per-client and global rate limits, a Jupiter mint allowlist, and bounded caches/tables. See [DEMO.md](DEMO.md) and [validation-report.md](validation-report.md).

No transaction is built or sent. The signature is an audit receipt for the memo text, not an approval to trade and not proof of treasury control.
</details>

## Validation

| Check | Result |
| --- | --- |
| Unit/property/security tests | **30 passing** |
| `npm audit` | **0 vulnerabilities** |
| Validation report | **0 failures**, 1 data-quality warning |
| Jupiter median error at policy sizes | **26.5 bps** |
| Balance reconciliation | **10/10** within 0.5% |
| Price triangle | **10/10** inside band |

The one warning is trade-tape coverage on TRUMP (1.49×); the range endpoint caps the tape at 300 fills, so short windows are noisy. The hard inflation ceiling passes 10/10. Full output: [validation-report.md](validation-report.md).

## Stack

Next.js 15 · React 19 · TypeScript · Tailwind CSS · Recharts · Drizzle + SQLite · Solana web3.js · Jupiter · CoinGecko Onchain.

## Docs

- [70-second demo video](docs/video/exitvalue-demo.mp4)
- [Validation report](validation-report.md)
- [Demo script and shot list](DEMO.md)
- [Submission pack](SUBMISSION.md)
- In-app methodology at `/methodology`

## License

MIT. Read-only. No custody. No transactions.
