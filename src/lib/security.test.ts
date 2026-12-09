import { describe, expect, it, vi } from "vitest";
import { rateLimit } from "./rate-limit";
import { bodyTooLarge, isSameOrigin, readJsonLimited } from "./request-guard";

function request(headers: Record<string, string> = {}): Request {
  return new Request("http://localhost:3000/api/test", { headers });
}

describe("request guards", () => {
  it("accepts same-origin browser requests and rejects cross-origin ones", () => {
    expect(isSameOrigin(request({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
    expect(isSameOrigin(request({ origin: "https://evil.example", host: "localhost:3000" }))).toBe(false);
    expect(isSameOrigin(request({ origin: "null", host: "localhost:3000" }))).toBe(false);
    expect(isSameOrigin(request({ host: "localhost:3000" }))).toBe(true);
  });

  it("uses the configured public origin ahead of proxy headers", () => {
    const previous = process.env.APP_ORIGIN;
    process.env.APP_ORIGIN = "https://exitvalue.example";
    try {
      expect(
        isSameOrigin(
          request({
            origin: "https://exitvalue.example",
            host: "internal:3000",
            "x-forwarded-host": "evil.example",
          }),
        ),
      ).toBe(true);
      expect(
        isSameOrigin(
          request({
            origin: "https://evil.example",
            host: "internal:3000",
            "x-forwarded-host": "exitvalue.example",
          }),
        ),
      ).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.APP_ORIGIN;
      else process.env.APP_ORIGIN = previous;
    }
  });

  it("rejects oversized bodies before parsing", () => {
    expect(bodyTooLarge(request({ "content-length": "101" }), 100)).toBe(true);
    expect(bodyTooLarge(request({ "content-length": "99" }), 100)).toBe(false);
    expect(bodyTooLarge(request({}), 100)).toBe(false);
  });

  it("streams JSON with a hard byte ceiling and a content-type check", async () => {
    const good = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true }),
    });
    await expect(readJsonLimited(good, 1000)).resolves.toMatchObject({ ok: true });

    const wrongType = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "{}",
    });
    await expect(readJsonLimited(wrongType, 1000)).resolves.toEqual({ ok: false, status: 415 });

    const tooBig = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ x: "x".repeat(500) }),
    });
    await expect(readJsonLimited(tooBig, 100)).resolves.toEqual({ ok: false, status: 413 });
  });
});

describe("rate limiter", () => {
  it("blocks after the window limit and recovers after the window", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const req = request({ "x-forwarded-for": "203.0.113.42" });
    for (let i = 0; i < 3; i++) {
      expect(rateLimit(req, "test-scope", 3, 60_000).allowed).toBe(true);
    }
    const blocked = rateLimit(req, "test-scope", 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);

    vi.setSystemTime(1_061_001);
    expect(rateLimit(req, "test-scope", 3, 60_000).allowed).toBe(true);
    vi.useRealTimers();
  });
});
