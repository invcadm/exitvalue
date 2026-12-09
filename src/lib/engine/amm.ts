/**
 * Constant-product depth model.
 *
 * A pool is reduced to a USD quote depth D. A sale whose spot notional is x
 * receives `x * D / (D + x)` before fees. This is exactly x*y=k when D is the
 * quote reserve and x is measured at the pre-trade spot price:
 *
 *   sell dB tokens: out = Q*dB/(B+dB)
 *   x = dB * Q/B  =>  out = Q*x/(Q+x)
 *
 * Fees are applied to the output. That is slightly conservative versus
 * deducting them from the input, and it keeps impact and fee separable.
 */

export type AllocationPool = {
  id: string;
  depthUsd: number;
  feeBps: number;
  capUsd: number;
};

export type PoolAllocation = {
  poolId: string;
  notionalUsd: number;
  capUsd: number;
  capped: boolean;
  impactBps: number;
  feeBps: number;
  outUsd: number;
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function feeFactor(feeBps: number): number {
  if (!Number.isFinite(feeBps)) return 0;
  return clamp(feeBps / 10_000, 0, 0.99);
}

/** USD received before fees for a spot-notional sale of x. */
export function grossOut(notionalUsd: number, depthUsd: number): number {
  if (!(notionalUsd > 0) || !(depthUsd > 0)) return 0;
  if (!Number.isFinite(notionalUsd)) return depthUsd;
  return (notionalUsd * depthUsd) / (depthUsd + notionalUsd);
}

/** Price impact before fees, as a fraction of spot. */
export function priceImpact(notionalUsd: number, depthUsd: number): number {
  if (!(notionalUsd > 0) || !(depthUsd > 0)) return 0;
  if (!Number.isFinite(notionalUsd)) return 1;
  return notionalUsd / (depthUsd + notionalUsd);
}

/** USD received after fees. */
export function netOut(notionalUsd: number, depthUsd: number, feeBps: number): number {
  return grossOut(notionalUsd, depthUsd) * (1 - feeFactor(feeBps));
}

/** Total haircut: impact plus fees, exactly 1 - netOut/notional. */
export function totalHaircut(notionalUsd: number, depthUsd: number, feeBps: number): number {
  if (!(notionalUsd > 0)) return 0;
  return 1 - netOut(notionalUsd, depthUsd, feeBps) / notionalUsd;
}

/** Notional required to receive a target net USD amount. */
export function notionalForNetOut(
  netUsd: number,
  depthUsd: number,
  feeBps: number,
): number {
  const a = 1 - feeFactor(feeBps);
  if (!(netUsd > 0)) return 0;
  if (!(depthUsd > 0) || a <= 0) return Infinity;
  const capacity = depthUsd * a;
  if (netUsd >= capacity) return Infinity;
  return (netUsd * depthUsd) / (capacity - netUsd);
}

/**
 * Largest notional whose total haircut is at most `haircut` (a fraction).
 * The fee sets a floor: a 5% haircut is impossible in a pool with a 6% fee.
 */
export function notionalAtHaircut(
  depthUsd: number,
  feeBps: number,
  haircut: number,
): number {
  const f = feeFactor(feeBps);
  if (!(depthUsd > 0) || !(haircut > 0)) return 0;
  if (haircut >= 1) return Infinity;
  if (haircut <= f) return 0;
  return depthUsd * ((1 - f) / (1 - haircut) - 1);
}

/** d(netOut)/dx, used for equal-marginal water-filling. */
export function marginalNetOut(
  notionalUsd: number,
  depthUsd: number,
  feeBps: number,
): number {
  if (!(depthUsd > 0)) return 0;
  const a = 1 - feeFactor(feeBps);
  const d = depthUsd + Math.max(0, notionalUsd);
  return (a * depthUsd * depthUsd) / (d * d);
}

function allocationAtLambda(pools: AllocationPool[], lambda: number): number[] {
  return pools.map((p) => {
    if (!(p.capUsd > 0) || !(p.depthUsd > 0)) return 0;
    const a = 1 - feeFactor(p.feeBps);
    if (a <= 0 || !(lambda > 0)) return 0;
    // a*D^2/(D+x)^2 = lambda => x = D/a * (sqrt(a/lambda) - 1)
    const x = (p.depthUsd / a) * (Math.sqrt(a / lambda) - 1);
    return clamp(Number.isFinite(x) ? x : p.capUsd, 0, p.capUsd);
  });
}

/**
 * Allocate a target notional across pools to maximise net output.
 *
 * Equal marginal net price is optimal because every pool's output is concave.
 * Caps are participation limits, not pool reserves. If the target exceeds the
 * sum of caps the allocation is capped and `fullyAllocated` is false.
 */
export function allocateAcrossPools(
  pools: AllocationPool[],
  targetUsd: number,
): { allocations: PoolAllocation[]; capacityUsd: number; fullyAllocated: boolean } {
  const requested = Number.isFinite(targetUsd) && targetUsd > 0 ? targetUsd : 0;
  const usable = pools.filter((p) => p.capUsd > 0 && p.depthUsd > 0);
  const capacityUsd = usable.reduce((s, p) => s + p.capUsd, 0);
  const target = Math.max(0, Math.min(requested, capacityUsd));

  if (target <= 0 || usable.length === 0) {
    return {
      allocations: pools.map((p) => ({
        poolId: p.id,
        notionalUsd: 0,
        capUsd: p.capUsd,
        capped: false,
        impactBps: 0,
        feeBps: p.feeBps,
        outUsd: 0,
      })),
      capacityUsd,
      fullyAllocated: requested <= capacityUsd + 1e-9,
    };
  }

  if (target >= capacityUsd - 1e-9) {
    return {
      allocations: pools.map((p) => {
        const notionalUsd = p.capUsd > 0 && p.depthUsd > 0 ? p.capUsd : 0;
        return {
          poolId: p.id,
          notionalUsd,
          capUsd: p.capUsd,
          capped: true,
          impactBps: priceImpact(notionalUsd, p.depthUsd) * 10_000,
          feeBps: p.feeBps,
          outUsd: netOut(notionalUsd, p.depthUsd, p.feeBps),
        };
      }),
      capacityUsd,
      fullyAllocated: requested <= capacityUsd + 1e-9,
    };
  }

  let lo = 1e-15;
  let hi = Math.max(...usable.map((p) => 1 - feeFactor(p.feeBps)), 1e-12);
  for (let i = 0; i < 160; i++) {
    const mid = Math.sqrt(lo * hi);
    const total = allocationAtLambda(usable, mid).reduce((s, x) => s + x, 0);
    if (total > target) lo = mid;
    else hi = mid;
  }

  const raw = allocationAtLambda(usable, Math.sqrt(lo * hi));
  let sum = raw.reduce((s, x) => s + x, 0);

  // Bisection leaves a tiny residual. Fill it into pools with headroom, never
  // above a cap. This preserves the cap contract exactly.
  if (sum < target - 1e-9) {
    let residual = target - sum;
    const headroom = usable.map((p, i) => Math.max(0, p.capUsd - raw[i]));
    const headroomSum = headroom.reduce((s, x) => s + x, 0);
    if (headroomSum > 0) {
      for (let i = 0; i < raw.length; i++) {
        const add = Math.min(headroom[i], (residual * headroom[i]) / headroomSum);
        raw[i] += add;
      }
      sum = raw.reduce((s, x) => s + x, 0);
      residual = target - sum;
      // Last few wei-scale dollars: put them wherever there is room.
      for (let i = 0; i < raw.length && residual > 1e-9; i++) {
        const add = Math.min(residual, usable[i].capUsd - raw[i]);
        if (add > 0) {
          raw[i] += add;
          residual -= add;
        }
      }
    }
  }

  const byId = new Map<string, PoolAllocation>();
  usable.forEach((p, i) => {
    const notionalUsd = raw[i];
    byId.set(p.id, {
      poolId: p.id,
      notionalUsd,
      capUsd: p.capUsd,
      capped: notionalUsd >= p.capUsd - 1e-6 && p.capUsd > 0,
      impactBps: priceImpact(notionalUsd, p.depthUsd) * 10_000,
      feeBps: p.feeBps,
      outUsd: netOut(notionalUsd, p.depthUsd, p.feeBps),
    });
  });

  return {
    allocations: pools.map(
      (p) =>
        byId.get(p.id) ?? {
          poolId: p.id,
          notionalUsd: 0,
          capUsd: p.capUsd,
          capped: false,
          impactBps: 0,
          feeBps: p.feeBps,
          outUsd: 0,
        },
    ),
    capacityUsd,
    fullyAllocated: requested <= capacityUsd + 1e-9,
  };
}

/** AMM invariant for the no-fee case, exposed for tests and the validation page. */
export function ammInvariant(input: {
  tokenReserve: number;
  quoteReserveUsd: number;
  sellTokens: number;
}): {
  usdOut: number;
  kBefore: number;
  kAfter: number;
  impact: number;
} {
  const { tokenReserve: B, quoteReserveUsd: Q, sellTokens } = input;
  if (!(B > 0) || !(Q > 0) || !(sellTokens > 0)) {
    return { usdOut: 0, kBefore: 0, kAfter: 0, impact: 0 };
  }
  const kBefore = B * Q;
  const usdOut = (Q * sellTokens) / (B + sellTokens);
  const bAfter = B + sellTokens;
  const qAfter = Q - usdOut;
  return {
    usdOut,
    kBefore,
    kAfter: bAfter * qAfter,
    impact: 1 - usdOut / (sellTokens * (Q / B)),
  };
}
