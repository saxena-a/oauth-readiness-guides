import { describe, expect, it } from "vitest";
import type { Claim } from "@/lib/schema";
import { DEFAULT_PRODUCTION_TIME, scoreGuide } from "@/server/pipeline/score";
import type { VerifiedExtraction } from "@/server/pipeline/verify";

const CLAIMS: Claim[] = ["c-1", "c-2", "c-3", "c-4"].map((id) => ({
  id,
  text: `Claim ${id}`,
  evidence: "sourced",
  sourceId: "src-1",
  quote: "quote",
  checkedAt: "2026-12-05T10:00:00.000Z",
}));

const ESTIMATE = { min: 1, max: 2, unit: "days", basis: "estimate", claimIds: [] } as const;

type Rubric = VerifiedExtraction["rubric"];

function rubric(overrides: Partial<Rubric> = {}): Rubric {
  const no = { value: false, claimIds: [] };
  return {
    productionReview: no,
    businessVerification: no,
    securityAssessment: no,
    noSelfServe: no,
    marketplaceLimits: no,
    ...overrides,
  };
}

function score(overrides: Partial<Rubric> = {}, claims: Claim[] = CLAIMS) {
  return scoreGuide({
    rubric: rubric(overrides),
    claims,
    productionTime: { ...ESTIMATE, claimIds: [] },
  });
}

describe("scoreGuide rubric", () => {
  it("starts at 1 Instant with no reasons", () => {
    expect(score()).toMatchObject({
      difficulty: 1,
      difficultyLabel: "Instant",
      difficultyReasons: [],
    });
  });

  it.each([
    ["productionReview", "Production requires provider review or approval (claim c-1, sourced)"],
    [
      "businessVerification",
      "Business, publisher or domain verification is required (claim c-1, sourced)",
    ],
    ["securityAssessment", "A security assessment or paid audit is required (claim c-1, sourced)"],
    [
      "noSelfServe",
      "No self-serve path: a partner program or gated access is required (claim c-1, sourced)",
    ],
  ] as const)("adds one level and a linked reason for %s", (key, reason) => {
    const result = score({ [key]: { value: true, claimIds: ["c-1"] } });
    expect(result).toMatchObject({
      difficulty: 2,
      difficultyLabel: "Easy",
      difficultyReasons: [reason],
    });
  });

  it("reaches 5 Gated when every rule applies and never exceeds it", () => {
    const result = score({
      productionReview: { value: true, claimIds: ["c-1"] },
      businessVerification: { value: true, claimIds: ["c-2"] },
      securityAssessment: { value: true, claimIds: ["c-3"] },
      noSelfServe: { value: true, claimIds: ["c-4"] },
    });
    expect(result.difficulty).toBe(5);
    expect(result.difficultyLabel).toBe("Gated");
    expect(result.difficultyReasons).toHaveLength(4);
  });

  it("does not score a fact that no claim supports and records why", () => {
    const result = score({ productionReview: { value: true, claimIds: ["c-missing"] } });
    expect(result.difficulty).toBe(1);
    expect(result.uncertainties).toEqual([
      '"Production requires provider review or approval" was asserted without a supporting claim, so it was not scored.',
    ]);
  });

  it("ignores false and unknown facts", () => {
    const result = score({
      productionReview: { value: null, claimIds: ["c-1"] },
      securityAssessment: { value: false, claimIds: ["c-2"] },
    });
    expect(result.difficulty).toBe(1);
    expect(result.uncertainties).toEqual([]);
  });

  it("links the reason to the claim's evidence level", () => {
    const unverified: Claim = {
      id: "c-9",
      text: "x",
      evidence: "unverified",
      checkedAt: "2026-12-05T10:00:00.000Z",
    };
    const result = score({ productionReview: { value: true, claimIds: ["c-9"] } }, [unverified]);
    expect(result.difficultyReasons).toEqual([
      "Production requires provider review or approval (claim c-9, unverified)",
    ]);
  });
});

describe("scoreGuide production time", () => {
  it("fills an unsourced production time from the tier default", () => {
    const result = score({ productionReview: { value: true, claimIds: ["c-1"] } });
    expect(result.productionTime).toEqual(DEFAULT_PRODUCTION_TIME[2]);
    expect(result.productionTime.basis).toBe("estimate");
  });

  it("keeps a sourced production time", () => {
    const result = scoreGuide({
      rubric: rubric(),
      claims: CLAIMS,
      productionTime: { min: 3, max: 5, unit: "days", basis: "sourced", claimIds: ["c-1"] },
    });
    expect(result.productionTime).toEqual({ min: 3, max: 5, unit: "days", basis: "sourced" });
  });
  it("scores the marketplace rate limit gate set by a verification finding", () => {
    const result = score({ marketplaceLimits: { value: true, claimIds: ["c-1"] } });
    expect(result.difficulty).toBe(2);
    expect(result.difficultyReasons[0]).toContain(
      "Usable production rate limits require marketplace approval",
    );
  });
});
