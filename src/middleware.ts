import { NextResponse, type NextRequest } from "next/server";
import { globalRateLimit, rateLimit, tooManyRequests } from "@/lib/rate-limit";

/**
 * Public treasury pages are dynamic and can run the 3,000-path risk model.
 * Give each browser a stable bucket cookie and put a process-wide ceiling on
 * page renders so a URL farm cannot pin the Node process.
 */
export function middleware(req: NextRequest) {
  const existing = req.cookies.get("ev_sid")?.value;
  const sid = existing ?? crypto.randomUUID();
  const response = NextResponse.next();

  if (!existing) {
    response.cookies.set("ev_sid", sid, {
      httpOnly: true,
      sameSite: "lax",
      secure: (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://"),
      path: "/",
      maxAge: 86_400,
    });
  }

  const perClient = rateLimit(req, "page", 60);
  if (!perClient.allowed) return tooManyRequests(perClient.retryAfter);
  const global = globalRateLimit("page", 120);
  if (!global.allowed) return tooManyRequests(global.retryAfter);
  return response;
}

export const config = {
  matcher: ["/", "/t/:path*"],
};
