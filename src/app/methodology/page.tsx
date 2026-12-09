import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, FlaskConical, Github, LockKeyhole, ShieldCheck, Wallet } from "lucide-react";
import { DataRow, Flag, Panel, SectionTitle } from "@/components/ui";
import { buildValidationSummary } from "@/lib/fixtures";

export const metadata: Metadata = {
  title: "Methodology",
  description:
    "How ExitValue computes liquidity-adjusted realizable value, effective depth, VaR, runway, and the signed risk memo.",
};

const ENDPOINTS = [
  ["/onchain/wallets/{w}/balances", "Inventory", "What the treasury holds, marked at CoinGecko prices."],
  ["/onchain/wallets/{w}/pnl", "Cost basis", "Optional context; not used in the exit math."],
  ["/onchain/networks/solana/tokens/{mint}/pools", "Pool discovery", "Which pools a token can actually be sold into, and their reserves, fees and 24h volume."],
  ["/onchain/networks/solana/pools/{pool}/ohlcv/hour", "Volume window", "Median hourly volume for the participation cap; same-window tape reconciliation."],
  ["/onchain/networks/solana/pools/{pool}/trades/range", "Depth calibration", "Effective constant-product depth from observed fills, with IQR."],
  ["/onchain/networks/solana/tokens/{mint}/top_holders", "Concentration", "Top-10/top-40 holder share; the queue behind your exit."],
  ["/onchain/simple/networks/solana/token_price/{mints}", "Price triangle", "Onchain token price cross-check."],
  ["/simple/price", "Reference price", "CoinGecko reference price and 24h change."],
  ["/coins/{id}/market_chart/range", "VaR history", "90-day daily closes used for historical VaR and the bootstrap."],
  ["/rwas/markets (stretch)", "Not shipped", "Kept out of the core; no circular reference."],
];

export default function MethodologyPage() {
  const v = buildValidationSummary();
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-12 sm:px-6">
      <p className="eyebrow">Methodology</p>
      <h1 className="mt-3 max-w-[800px] font-display text-[42px] leading-[0.98] tracking-[-0.055em] sm:text-[58px]">
        The model, in full.
      </h1>
      <p className="mt-5 max-w-[700px] text-[14px] leading-relaxed text-muted">
        ExitValue is a read-only treasury risk tool. It does not predict prices, custody funds, or
        execute trades. It asks a narrower question: if this treasury had to raise cash, what would
        the market actually pay, and how long would it take? Every number below is computed from
        the recorded CoinGecko snapshot or a live ingest.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        <Flag tone="green">CoinGecko Onchain API</Flag>
        <Flag tone="green">Solana RPC</Flag>
        <Flag tone="green">Jupiter validation</Flag>
        <Flag tone="neutral">Read + sign only</Flag>
        <Link href="/t/atlas-dao/validation" className="flex items-center gap-1 font-mono text-[9px] text-orange hover:underline">
          see the live checks <ArrowUpRight className="size-3" />
        </Link>
      </div>

      <div className="mt-12 space-y-12">
        <section>
          <SectionTitle
            eyebrow="01 / The question"
            title="Marked value is not exit value"
            sub="A balance sheet marks a position at the last price. A market pays for size. The difference is capacity."
          />
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {[
              { label: "Marked", value: "What the wallet screen says", body: "Quantity × CoinGecko price. Useful for accounting, not for a liquidity decision." },
              { label: "Exit capacity", value: "What fits through the pools", body: "The notional that can be sold in a horizon at a participation cap, across every recorded pool." },
              { label: "Realizable", value: "What the market pays", body: "Capacity minus price impact, pool fees, priority, and fixed transaction cost." },
            ].map((c) => (
              <Panel key={c.label} className="p-4">
                <p className="label">{c.label}</p>
                <p className="mt-2 font-display text-lg leading-tight tracking-[-0.03em]">{c.value}</p>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">{c.body}</p>
              </Panel>
            ))}
          </div>
        </section>

        <section id="model">
          <SectionTitle
            eyebrow="02 / The math"
            title="Every formula on the page"
            sub="No hidden model. The same functions run in the app, the tests, and the validation script."
          />

          <div className="mt-5 space-y-4">
            <Panel className="p-4 sm:p-5">
              <p className="label">Constant product</p>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-muted">
{`Pool depth D (USD quote reserve), sale notional x:
  gross out = x · D / (D + x)
  impact    = x / (D + x)
  net out   = gross out · (1 − fee)
  haircut   = 1 − net out / x

Exact x·y=k when D is the quote reserve and x is measured at spot.
Fees are applied to output, which is slightly conservative.`}
              </pre>
            </Panel>

            <Panel className="p-4 sm:p-5">
              <p className="label">Effective depth from the tape</p>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-muted">
{`For each usable fill:
  reference = midpoint of the last 50 buy and sell prices
  impact    = direction-adjusted price move − pool fee
  D_t       = x_t · (1 − impact) / impact

Keep fills x_t > $500, winsorise D at 5–95%, report median + IQR.
If fewer than 50 fills, or the median is outside 0.2×–20× reserve,
fall back to D = pool reserve and label it.`}
              </pre>
              <p className="mt-2 text-[11px] leading-relaxed text-faint">
                The midpoint reference is important: using the previous fill directly is biased by
                runs of buys or sells, which makes the next sell look like a larger impact.
              </p>
            </Panel>

            <Panel className="p-4 sm:p-5">
              <p className="label">Water-filling allocation</p>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-muted">
{`minimise  Σ (impact_j(x_j) + fee_j + priority_bps) · x_j
subject to Σ x_j = S,  0 ≤ x_j ≤ cap_j

cap_j = participation · hourly_volume_j · horizon_hours

Each pool's net output is concave, so equal marginal net price is
optimal. Solve a·D²/(D+x)² = λ by bisection, clamp at caps.`}
              </pre>
              <p className="mt-2 text-[11px] leading-relaxed text-faint">
                The allocation is a policy, not a quote. The cap is the share of hourly volume
                you are willing to be; it is not the pool reserve. The top pool uses the median
                hourly OHLCV, secondary pools use a labeled 24h-mean fallback.
              </p>
            </Panel>

            <Panel className="p-4 sm:p-5">
              <p className="label">Realizable value, VaR, runway</p>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-muted">
{`V_real(h) = Σ x_j · (1 − impact_j − fee_j − priority) − fixed
            for h = 1 / 3 / 7 / 30 days

VaR95      = −5th percentile of 90 daily portfolio returns
CVaR95     = −mean of the tail at or below VaR95
worst 7d   = minimum rolling 7-day compounded return

Runway     = monthly loop: burn b, stable bucket S, then sell
             non-stables subject to the exit model and the 30d cap.
             p10/p50/p90 from 5-day block bootstrap, default 36-month cap.`}
              </pre>
            </Panel>
          </div>
        </section>

        <section>
          <SectionTitle
            eyebrow="03 / The data"
            title="Which CoinGecko endpoint decides what"
            sub="Every displayed number is downstream of one of these calls. Raw responses are stored for audit in live mode."
          />
          <Panel className="mt-5 overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Endpoint</th>
                  <th>Role</th>
                  <th>Decision it changes</th>
                </tr>
              </thead>
              <tbody>
                {ENDPOINTS.map(([endpoint, role, decision]) => (
                  <tr key={endpoint}>
                    <td className="whitespace-nowrap font-mono text-[10px] text-muted">{endpoint}</td>
                    <td className="whitespace-nowrap"><Flag>{role}</Flag></td>
                    <td className="text-[11px] leading-relaxed text-muted">{decision}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </section>

        <section>
          <SectionTitle
            eyebrow="04 / The checks"
            title="What would turn the claim off"
            sub="The validation panel is the product. A model that cannot fail is not a model."
          />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {v.checks.map((c) => (
              <div key={c.id} className="rounded-lg border border-line bg-panel p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] text-ink">{c.title}</p>
                  <Flag tone={c.status === "pass" ? "green" : c.status === "warn" ? "amber" : "neutral"}>{c.status}</Flag>
                </div>
                <p className="mt-2 font-display text-lg leading-tight tracking-[-0.03em]">{c.headline}</p>
                <p className="mt-1.5 text-[10px] leading-relaxed text-faint">{c.detail}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="pill pill-green"><CheckCircle2 className="size-3" /> {v.quotes.length} Jupiter quotes</span>
            <span className="pill pill-green"><FlaskConical className="size-3" /> 10 AMM tests</span>
            <span className="pill pill-green"><LockKeyhole className="size-3" /> 8 property tests</span>
            <span className="pill pill-green"><ShieldCheck className="size-3" /> 5 security guards</span>
          </div>
        </section>

        <section id="solana">
          <SectionTitle
            eyebrow="05 / Solana"
            title="Read, reconcile, sign"
            sub="No transactions, no custody, no program. Solana is used to make the numbers verifiable and the decision attributable."
          />
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              { icon: Wallet, title: "Wallet connect", body: "Phantom, Solflare or Backpack. The exact memo text is signed with ed25519." },
              { icon: CheckCircle2, title: "RPC reconciliation", body: "getBalance and getTokenAccountsByOwner vs CoinGecko balances; unresolved tokens stay visible." },
              { icon: FlaskConical, title: "Jupiter check", body: "A live executable quote is compared with the model at policy sizes. The panel says “live” only when it succeeds." },
            ].map(({ icon: Icon, title, body }) => (
              <Panel key={title} className="p-4">
                <Icon className="size-4 text-orange" />
                <p className="mt-4 font-display text-lg tracking-[-0.03em]">{title}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{body}</p>
              </Panel>
            ))}
          </div>
          <Panel className="mt-3 p-4">
            <p className="label">Signature contract</p>
            <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-muted">
{`server: hash = SHA-256(memo_text)
wallet: signature = ed25519.sign(memo_text_bytes, private_key)
server: verify(memo_text_bytes, signature, signer_public_key)
store: { memo_text, hash, signature, signer, created_at, verified }

If the memo changes, the hash changes and the old signature no longer verifies.`}
            </pre>
          </Panel>
        </section>

        <section>
          <SectionTitle
            eyebrow="06 / Assumptions"
            title="The things that could make this wrong"
            sub="Shown in the app, not buried in a footnote. Change the participation cap in the assumptions drawer and the exit recomputes."
          />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Panel className="p-4">
              <DataRow label="Depth source" value="Tape median or reserve" hint="IQR shown; fallback labeled" />
              <DataRow label="Participation" value="5% of hourly volume" hint="top-pool median where available; scales with horizon" />
              <DataRow label="Fees" value="Pool tier or 30 bps fallback" />
              <DataRow label="Priority / fixed" value="5 bps / $0.05" />
              <DataRow label="Stablecoins" value="Par minus 2 bps" hint="depeg is a scenario" />
              <DataRow label="Holder cap" value="Top-40, CoinGecko" />
            </Panel>
            <Panel className="p-4">
              <DataRow label="VaR window" value="90 daily closes" hint="historical, not a forecast" />
              <DataRow label="Bootstrap" value="5-day blocks, 3,000 paths" hint="default 36-month cap" />
              <DataRow label="CLMM" value="Effective constant product" hint="IQR + Jupiter check" />
              <DataRow label="Funding APR" value="8h interval when used" hint="stretch only; not in core" />
              <DataRow label="RWA" value="Not shipped" hint="no non-circular reference in time" />
              <DataRow label="Profits" value="None claimed" hint="risk tool, paper decisions" />
            </Panel>
          </div>
        </section>

        <section>
          <SectionTitle
            eyebrow="07 / Limits"
            title="What this does not do"
            sub="The non-goals are part of the design."
          />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              ["Not an executable quote", "Jupiter is a cross-check. The exit model is a policy estimate, not a route you can sign."],
              ["Not tick-level CLMM", "Concentrated liquidity is approximated as effective depth. The IQR and the Jupiter comparison show the uncertainty."],
              ["Not a forecast", "Historical VaR and explicit shocks are not probabilities. A −40% SOL path is a question, not a prediction."],
              ["Not custody", "No transactions, no program, no private keys. The wallet signature is an audit receipt for the memo text."],
              ["Not a full wallet indexer", "Live ingest models the largest holdings above the dust threshold. The remainder is excluded and labeled."],
              ["Not investment advice", "Read-only risk analytics. Paper decisions only."],
            ].map(([title, body]) => (
              <div key={title} className="rounded-lg border border-line bg-panel p-4">
                <p className="font-mono text-[10px] text-ink">{title}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="live">
          <SectionTitle
            eyebrow="08 / Run it"
            title="Snapshot by default, live if you have a key"
            sub="The demo is fully offline. Live mode is a server-side CoinGecko key plus an RPC endpoint."
          />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Panel className="p-4">
              <p className="label">Snapshot mode</p>
              <pre className="mt-2 overflow-x-auto font-mono text-[10px] leading-relaxed text-muted">
{`npm install
npm run dev
# open http://localhost:3000
# no key, no network needed`}
              </pre>
              <p className="mt-2 text-[11px] leading-relaxed text-faint">
                The committed snapshot contains real CoinGecko token books, pools, holder data,
                Jupiter quotes and RPC reconciliation for a public wallet.
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="label">Live mode</p>
              <pre className="mt-2 overflow-x-auto font-mono text-[10px] leading-relaxed text-muted">
{`.env
COINGECKO_API_KEY=...
USE_FIXTURES=0
HELIUS_RPC_URL=https://...

# then paste a wallet on the landing page`}
              </pre>
              <p className="mt-2 text-[11px] leading-relaxed text-faint">
                The key stays server-side. Every call goes through one rate-limited client with
                retries and stale-on-error. No key is exposed to the browser.
              </p>
            </Panel>
          </div>
        </section>

        <section>
          <SectionTitle eyebrow="09 / Attribution" title="Data and code" />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer" className="btn">
              Data by CoinGecko <ArrowUpRight className="size-3" />
            </a>
            <a href="https://solana.com" target="_blank" rel="noreferrer" className="btn">
              Built on Solana <ArrowUpRight className="size-3" />
            </a>
            <a href="https://github.com/invcadm/exitvalue" target="_blank" rel="noreferrer" className="btn">
              <Github className="size-3.5" /> Source
            </a>
            <span className="font-mono text-[9px] text-faint">MIT · read-only · no keys committed</span>
          </div>
        </section>
      </div>
    </div>
  );
}
