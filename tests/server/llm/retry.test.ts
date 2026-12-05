import { describe, expect, it } from "vitest";
import { planRateLimitRetry, retryHintMs } from "@/server/llm/retry";

const NOW = Date.parse("2026-12-05T10:00:00.000Z");

describe("retryHintMs", () => {
  it("reads Retry-After in seconds, case-insensitively", () => {
    expect(retryHintMs({ "Retry-After": "7" }, undefined, NOW)).toBe(7_000);
  });

  it("reads Retry-After as an HTTP date", () => {
    expect(retryHintMs({ "retry-after": "Sat, 05 Dec 2026 10:00:30 GMT" }, undefined, NOW)).toBe(
      30_000,
    );
  });

  it("never returns a negative wait for a date in the past", () => {
    expect(retryHintMs({ "retry-after": "Sat, 05 Dec 2026 09:00:00 GMT" }, undefined, NOW)).toBe(0);
  });

  it("reads the Google RetryInfo delay from the error body", () => {
    const body = JSON.stringify({
      error: { details: [{ "@type": "QuotaFailure" }, { retryDelay: "12.5s" }] },
    });
    expect(retryHintMs(undefined, body, NOW)).toBe(12_500);
  });

  it("prefers the header over the body", () => {
    const body = JSON.stringify({ error: { details: [{ retryDelay: "60s" }] } });
    expect(retryHintMs({ "retry-after": "3" }, body, NOW)).toBe(3_000);
  });

  it("returns null when there is no usable hint", () => {
    expect(retryHintMs({ "retry-after": "soon" }, "not json", NOW)).toBeNull();
    expect(retryHintMs({}, JSON.stringify({ error: { message: "quota" } }), NOW)).toBeNull();
    expect(retryHintMs(undefined, undefined, NOW)).toBeNull();
  });
});

describe("planRateLimitRetry", () => {
  it("backs off 10, 20 and 40 seconds for patient callers, then stops", () => {
    const plan = (retry: number) => planRateLimitRetry({ retry, hintMs: null, policy: "patient" });
    expect([1, 2, 3, 4].map(plan)).toEqual([
      { retry: true, waitMs: 10_000 },
      { retry: true, waitMs: 20_000 },
      { retry: true, waitMs: 40_000 },
      { retry: false },
    ]);
  });

  it("honors a provider hint within budget", () => {
    expect(planRateLimitRetry({ retry: 1, hintMs: 45_000, policy: "patient" })).toEqual({
      retry: true,
      waitMs: 45_000,
    });
  });

  it("gives up when the hint exceeds the budget, such as a daily quota reset", () => {
    expect(planRateLimitRetry({ retry: 1, hintMs: 16_517_000, policy: "patient" })).toEqual({
      retry: false,
    });
  });

  it("keeps the live route to one short wait", () => {
    expect(planRateLimitRetry({ retry: 1, hintMs: 2_000, policy: "interactive" })).toEqual({
      retry: true,
      waitMs: 2_000,
    });
    expect(planRateLimitRetry({ retry: 1, hintMs: null, policy: "interactive" })).toEqual({
      retry: false,
    });
    expect(planRateLimitRetry({ retry: 2, hintMs: 1_000, policy: "interactive" })).toEqual({
      retry: false,
    });
  });
});
