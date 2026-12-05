import "server-only";
import { z } from "zod";

export type RateLimitPolicy = "interactive" | "patient";

type PolicyLimits = { retries: number; maxWaitMs: number };

// The live API route only waits out short pauses so a request stays inside its
// time budget; scripts such as the seed can sit through full backoff.
export const RATE_LIMIT_POLICIES: Record<RateLimitPolicy, PolicyLimits> = {
  interactive: { retries: 1, maxWaitMs: 5_000 },
  patient: { retries: 3, maxWaitMs: 120_000 },
};

const BACKOFF_BASE_MS = 10_000;

export type RateLimitDecision = { retry: true; waitMs: number } | { retry: false };

export function planRateLimitRetry(input: {
  retry: number;
  hintMs: number | null;
  policy: RateLimitPolicy;
}): RateLimitDecision {
  const limits = RATE_LIMIT_POLICIES[input.policy];
  if (input.retry > limits.retries) return { retry: false };
  const waitMs = input.hintMs ?? BACKOFF_BASE_MS * 2 ** (input.retry - 1);
  // A wait beyond the budget (a daily quota reset, say) means this provider is done for now.
  return waitMs <= limits.maxWaitMs ? { retry: true, waitMs } : { retry: false };
}

const RetryInfoBodySchema = z.object({
  error: z.object({
    details: z.array(z.object({ retryDelay: z.string().optional() })),
  }),
});

const SECONDS = /^(\d+(?:\.\d+)?)s?$/;

export function retryHintMs(
  headers: Readonly<Record<string, string>> | undefined,
  body: string | undefined,
  now: number,
): number | null {
  return fromRetryAfterHeader(headers, now) ?? fromRetryInfoBody(body);
}

function fromRetryAfterHeader(
  headers: Readonly<Record<string, string>> | undefined,
  now: number,
): number | null {
  const value = Object.entries(headers ?? {})
    .find(([name]) => name.toLowerCase() === "retry-after")?.[1]
    ?.trim();
  if (value === undefined || value === "") return null;
  const seconds = SECONDS.exec(value);
  if (seconds?.[1] !== undefined) return Math.ceil(Number(seconds[1]) * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

function fromRetryInfoBody(body: string | undefined): number | null {
  if (body === undefined) return null;
  const parsed = RetryInfoBodySchema.safeParse(parseJson(body));
  if (!parsed.success) return null;
  for (const detail of parsed.data.error.details) {
    const seconds = SECONDS.exec(detail.retryDelay ?? "");
    if (seconds?.[1] !== undefined) return Math.ceil(Number(seconds[1]) * 1000);
  }
  return null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // A non-JSON error body simply carries no retry hint.
    return null;
  }
}
