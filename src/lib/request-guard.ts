/**
 * Browser POSTs from another origin can still reach a JSON endpoint with a
 * simple content type even when CORS prevents the response from being read.
 * Reject any request whose Origin does not match the public host.
 */
export function bodyTooLarge(req: Request, maxBytes: number): boolean {
  const raw = req.headers.get("content-length");
  if (!raw) return false;
  const length = Number(raw);
  return Number.isFinite(length) && length > maxBytes;
}

export function isJsonRequest(req: Request): boolean {
  return (
    req.headers
      .get("content-type")
      ?.split(";")[0]
      ?.trim()
      .toLowerCase() === "application/json"
  );
}

export type ReadJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413 | 415 };

/**
 * Stream the request body with a hard byte ceiling. `Content-Length` is only a
 * hint: chunked requests omit it, so this is the real guard.
 */
export async function readJsonLimited(
  req: Request,
  maxBytes: number,
): Promise<ReadJsonResult> {
  if (!isJsonRequest(req)) return { ok: false, status: 415 };
  if (bodyTooLarge(req, maxBytes)) return { ok: false, status: 413 };
  const reader = req.body?.getReader();
  if (!reader) return { ok: false, status: 400 };

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400 };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, status: 400 };
  }
}

export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // curl / server-to-server / older same-origin form posts
  if (origin === "null") return false;
  try {
    const parsed = new URL(origin);
    const configured = process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_URL;
    if (configured) {
      return parsed.origin === new URL(configured).origin;
    }
    // Local/dev fallback only. Production should set APP_ORIGIN (or
    // NEXT_PUBLIC_APP_URL) so X-Forwarded-Host cannot influence the check.
    const trustProxy = process.env.TRUST_PROXY === "1";
    const host = trustProxy
      ? req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
        req.headers.get("host") ||
        ""
      : req.headers.get("host") || "";
    return Boolean(host) && parsed.host === host;
  } catch {
    return false;
  }
}
