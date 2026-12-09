type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const globalBuckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5_000;

function cookieValue(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

export function clientKey(req: Request): string {
  // A browser session cookie is a stable, non-secret bucket key. Direct API
  // clients get IP + UA; a script can vary these, so the global bucket below
  // is the hard ceiling.
  const sid = cookieValue(req, "ev_sid");
  if (sid) return `sid:${sid}`;
  const trustProxy = process.env.TRUST_PROXY === "1";
  const forwarded = trustProxy
    ? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    : null;
  const ip = forwarded || req.headers.get("x-real-ip")?.trim() || "local";
  const ua = req.headers.get("user-agent")?.slice(0, 120) || "unknown";
  return `anon:${ip}:${ua}`;
}

function take(
  bucketsMap: Map<string, Bucket>,
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfter: number; remaining: number } {
  const now = Date.now();
  let bucket = bucketsMap.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    bucketsMap.set(key, bucket);
  }
  bucket.count += 1;

  if (bucketsMap.size > MAX_BUCKETS) {
    for (const [k, v] of bucketsMap) {
      if (now >= v.resetAt) bucketsMap.delete(k);
    }
    while (bucketsMap.size > MAX_BUCKETS) {
      const oldest = bucketsMap.keys().next().value;
      if (oldest === undefined) break;
      bucketsMap.delete(oldest);
    }
  }

  const allowed = bucket.count <= limit;
  return {
    allowed,
    retryAfter: allowed ? 0 : Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    remaining: Math.max(0, limit - bucket.count),
  };
}

/**
 * Best-effort in-process limiter. It is not a replacement for an edge/WAF
 * limiter, but it prevents a single client from turning the public demo into
 * an unpaid CoinGecko/Jupiter/RPC worker.
 */
export function rateLimit(
  req: Request,
  scope: string,
  limit: number,
  windowMs = 60_000,
): { allowed: boolean; retryAfter: number; remaining: number } {
  return take(buckets, `${scope}:${clientKey(req)}`, limit, windowMs);
}

/**
 * A process-wide ceiling per scope. This survives X-Forwarded-For rotation and
 * cookie churn; it is the backstop for expensive upstream calls.
 */
export function globalRateLimit(
  scope: string,
  limit: number,
  windowMs = 60_000,
): { allowed: boolean; retryAfter: number; remaining: number } {
  return take(globalBuckets, `global:${scope}`, limit, windowMs);
}

export function tooManyRequests(retryAfter: number): Response {
  return new Response(JSON.stringify({ error: "Too many requests. Retry shortly." }), {
    status: 429,
    headers: {
      "content-type": "application/json",
      "retry-after": String(retryAfter),
    },
  });
}
