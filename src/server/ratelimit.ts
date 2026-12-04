import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { err, ok, type Result } from "@/lib/result";
import { getEnv } from "./env";
import { getRedis } from "./store/redis";

export type RateLimitDecision =
  { allowed: true } | { allowed: false; limit: number; retryAfterSeconds: number };

let limiter: Ratelimit | undefined;

export async function checkGenerateRateLimit(
  ip: string,
): Promise<Result<RateLimitDecision, "unavailable">> {
  const rateLimiter = getLimiter();
  try {
    const result = await rateLimiter.limit(ip);
    if (result.success) return ok({ allowed: true });
    const retryAfterSeconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
    return ok({ allowed: false, limit: result.limit, retryAfterSeconds });
  } catch (error) {
    console.error("rate limit check failed", error);
    return err("unavailable");
  }
}

// Vercel sets x-real-ip and the first x-forwarded-for entry from the connecting client.
export function clientIp(headers: Headers): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

function getLimiter(): Ratelimit {
  limiter ??= new Ratelimit({
    redis: getRedis(),
    limiter: Ratelimit.slidingWindow(getEnv().RATE_LIMIT_PER_HOUR, "1 h"),
    prefix: "ratelimit:generate",
  });
  return limiter;
}
