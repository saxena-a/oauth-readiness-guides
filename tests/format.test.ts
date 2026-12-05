import { describe, expect, it } from "vitest";
import { formatDuration } from "@/lib/format";
import type { Duration } from "@/lib/schema";

const d = (min: number, max: number, unit: Duration["unit"]): Duration => ({
  min,
  max,
  unit,
  basis: "estimate",
});

describe("formatDuration", () => {
  it("keeps ordinary ranges as written", () => {
    expect(formatDuration(d(15, 60, "minutes"))).toBe("15–60 minutes");
    expect(formatDuration(d(1, 5, "days"))).toBe("1–5 days");
    expect(formatDuration(d(1, 1, "hours"))).toBe("1 hour");
  });

  it("moves large values to a readable unit without changing them", () => {
    expect(formatDuration(d(10080, 10080, "minutes"))).toBe("7 days");
    expect(formatDuration(d(60, 240, "minutes"))).toBe("1–4 hours");
    expect(formatDuration(d(604800, 604800, "minutes"))).toBe("60 weeks");
  });

  it("never shows a zero duration as a time", () => {
    expect(formatDuration(d(0, 0, "minutes"))).toBe("Not estimated");
    expect(formatDuration(d(0, 1, "minutes"))).toBe("Up to 1 minute");
  });
});
