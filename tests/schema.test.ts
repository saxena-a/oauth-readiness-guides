import { describe, expect, it } from "vitest";
import { GuideSchema, type Claim, type Guide } from "@/lib/schema";
import fixture from "./fixtures/guide.json";

function loadFixture(): Guide {
  return GuideSchema.parse(fixture);
}

function withClaim(patch: Partial<Claim>): Guide {
  const guide = loadFixture();
  const [first, ...rest] = guide.claims;
  if (first === undefined) throw new Error("fixture needs at least one claim");
  return { ...guide, claims: [{ ...first, ...patch }, ...rest] };
}

function issuePaths(input: unknown): string[] {
  const result = GuideSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
}

function referencedClaimIds(guide: Guide): string[] {
  return [
    guide.oauth,
    ...guide.devTrack,
    ...guide.productionTrack,
    ...guide.requirements,
    ...guide.gotchas,
  ].flatMap((item) => item.claimIds);
}

function referencedUrls(guide: Guide): string[] {
  return [
    guide.app.developerDocsUrl,
    guide.oauth.authorizeUrl,
    guide.oauth.tokenUrl,
    guide.oauth.scopesDocUrl,
    ...guide.devTrack.map((step) => step.url),
    ...guide.productionTrack.map((step) => step.url),
  ].filter((url) => url !== undefined);
}

function allIds(guide: Guide): string[] {
  return [
    ...guide.devTrack,
    ...guide.productionTrack,
    ...guide.requirements,
    ...guide.gotchas,
    ...guide.claims,
    ...guide.sources,
    ...guide.probes,
  ].map((item) => item.id);
}

describe("fixture guide", () => {
  it("parses against GuideSchema", () => {
    expect(GuideSchema.safeParse(fixture).success).toBe(true);
  });

  it("references only existing claims", () => {
    const guide = loadFixture();
    const claimIds = new Set(guide.claims.map((claim) => claim.id));
    expect(referencedClaimIds(guide).filter((id) => !claimIds.has(id))).toEqual([]);
  });

  it("cites only existing sources", () => {
    const guide = loadFixture();
    const sourceIds = new Set(guide.sources.map((source) => source.id));
    const cited = guide.claims.flatMap((claim) => (claim.sourceId ? [claim.sourceId] : []));
    expect(cited.filter((id) => !sourceIds.has(id))).toEqual([]);
  });

  it("uses only URLs that appear in sources or probes", () => {
    const guide = loadFixture();
    const known = new Set([
      ...guide.sources.map((source) => source.url),
      ...guide.probes.map((probe) => probe.target),
    ]);
    expect(referencedUrls(guide).filter((url) => !known.has(url))).toEqual([]);
  });

  it("has unique ids", () => {
    const ids = allIds(loadFixture());
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("GuideSchema invariants", () => {
  it("rejects a difficulty label that does not match the difficulty", () => {
    const guide = loadFixture();
    const input = { ...guide, summary: { ...guide.summary, difficultyLabel: "Gated" } };
    expect(issuePaths(input)).toEqual(["summary.difficultyLabel"]);
  });

  it("rejects a difficulty outside 1 to 5", () => {
    const guide = loadFixture();
    const input = { ...guide, summary: { ...guide.summary, difficulty: 6 } };
    expect(issuePaths(input)).toContain("summary.difficulty");
  });

  it("rejects a duration whose min exceeds max", () => {
    const guide = loadFixture();
    const devTime = { ...guide.summary.devTime, min: 20, max: 10 };
    const input = { ...guide, summary: { ...guide.summary, devTime } };
    expect(issuePaths(input)).toEqual(["summary.devTime.max"]);
  });

  it("rejects a sourced claim without a quote", () => {
    expect(issuePaths(withClaim({ evidence: "sourced", quote: undefined }))).toEqual([
      "claims.0.evidence",
    ]);
  });

  it("rejects a sourced claim without a sourceId", () => {
    expect(issuePaths(withClaim({ evidence: "sourced", sourceId: undefined }))).toEqual([
      "claims.0.evidence",
    ]);
  });

  it("rejects a tested claim without testedBy", () => {
    expect(issuePaths(withClaim({ evidence: "tested", testedBy: undefined }))).toEqual([
      "claims.0.testedBy",
    ]);
  });

  it("rejects testedBy on a claim that is not tested", () => {
    expect(issuePaths(withClaim({ evidence: "unverified", testedBy: "probe" }))).toEqual([
      "claims.0.testedBy",
    ]);
  });

  it("accepts an unverified claim without source or quote", () => {
    expect(
      issuePaths(withClaim({ evidence: "unverified", sourceId: undefined, quote: undefined })),
    ).toEqual([]);
  });

  it("rejects unknown keys", () => {
    expect(issuePaths({ ...loadFixture(), extra: true })).toEqual([""]);
  });

  it("rejects other schema versions", () => {
    expect(issuePaths({ ...loadFixture(), version: 2 })).toEqual(["version"]);
  });

  it("rejects non-http URLs", () => {
    const guide = loadFixture();
    const input = { ...guide, app: { ...guide.app, website: "javascript:alert(1)" } };
    expect(issuePaths(input)).toEqual(["app.website"]);
  });

  it("rejects an invalid slug", () => {
    const guide = loadFixture();
    const input = { ...guide, app: { ...guide.app, slug: "Not A Slug" } };
    expect(issuePaths(input)).toEqual(["app.slug"]);
  });

  it("rejects a timestamp that is not ISO 8601", () => {
    const guide = loadFixture();
    const input = { ...guide, meta: { ...guide.meta, generatedAt: "yesterday" } };
    expect(issuePaths(input)).toEqual(["meta.generatedAt"]);
  });
});
