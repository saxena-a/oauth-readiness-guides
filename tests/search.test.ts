import { describe, expect, it } from "vitest";
import type { GuideSummaryView } from "@/lib/guide-summary";
import { rankGuides } from "@/lib/search";

function summary(name: string, slug: string): GuideSummaryView {
  return {
    slug,
    name,
    verdict: "",
    difficulty: 1,
    difficultyLabel: "Instant",
    mode: "generated",
    generatedAt: "2026-12-05T00:00:00.000Z",
    humanVerified: false,
    devTime: { min: 10, max: 20, unit: "minutes", basis: "estimate" },
    productionTime: { min: 10, max: 20, unit: "minutes", basis: "estimate" },
    evidence: { tested: 0, sourced: 0, unverified: 0 },
  };
}

const GUIDES = [
  summary("Google (Gmail)", "google-gmail"),
  summary("GitHub", "github"),
  summary("Microsoft (Outlook)", "microsoft-outlook"),
  summary("Gong", "gong"),
];

describe("rankGuides", () => {
  it("puts exact and prefix matches before matches inside a word", () => {
    expect(rankGuides(GUIDES, "g").map((guide) => guide.slug)).toEqual([
      "github",
      "gong",
      "google-gmail",
    ]);
  });

  it("matches a later word in the name", () => {
    expect(rankGuides(GUIDES, "outlook").map((guide) => guide.slug)).toEqual(["microsoft-outlook"]);
  });

  it("ignores case and punctuation and returns nothing for no match", () => {
    expect(rankGuides(GUIDES, "  GMAIL)").map((guide) => guide.slug)).toEqual(["google-gmail"]);
    expect(rankGuides(GUIDES, "zoom")).toEqual([]);
  });
});
