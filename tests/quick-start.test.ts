import { describe, expect, it } from "vitest";
import { checklistStorageKey, parseChecklist, serializeChecklist } from "@/lib/checklist";
import { countEvidence, toSummary } from "@/lib/guide-summary";
import { quickStartConfig } from "@/lib/quick-start";
import { GuideSchema } from "@/lib/schema";
import fixture from "./fixtures/guide.json";

const guide = GuideSchema.parse(fixture);

describe("quickStartConfig", () => {
  it("emits env variables named after the app with the guide's endpoints", () => {
    const config = quickStartConfig(guide);
    expect(config).toContain("GITHUB_CLIENT_ID=\n");
    expect(config).toContain("GITHUB_AUTHORIZE_URL=https://github.com/login/oauth/authorize\n");
    expect(config).toContain("GITHUB_TOKEN_URL=  # not found in the sources\n");
    expect(config).toContain("# PKCE: Yes. Refresh tokens: Unknown.");
    expect(config.endsWith("\n")).toBe(true);
  });

  it("keeps model-written text on one comment line so it cannot add variables", () => {
    const hostile = GuideSchema.parse({
      ...fixture,
      oauth: { ...fixture.oauth, redirectUriRules: "Must match.\nEVIL_VAR=injected" },
    });
    const lines = quickStartConfig(hostile).split("\n");
    expect(lines.filter((line) => line.startsWith("EVIL_VAR"))).toEqual([]);
    expect(lines).toContain("# Redirect URI rules: Must match. EVIL_VAR=injected");
  });

  it("gives slugs that start with a digit a valid variable prefix", () => {
    const numeric = GuideSchema.parse({ ...fixture, app: { ...fixture.app, slug: "1password" } });
    expect(quickStartConfig(numeric)).toContain("APP_1PASSWORD_CLIENT_ID=");
  });
});

describe("evidence counts", () => {
  it("counts claims by evidence level for the library card", () => {
    expect(countEvidence(guide.claims)).toEqual({ tested: 1, sourced: 1, unverified: 0 });
    expect(toSummary(guide).evidence).toEqual({ tested: 1, sourced: 1, unverified: 0 });
  });
});

describe("checklist storage", () => {
  it("round-trips checked ids", () => {
    const raw = serializeChecklist(new Set(["r-2", "r-1"]));
    expect(raw).toBe('["r-1","r-2"]');
    expect([...parseChecklist(raw)]).toEqual(["r-1", "r-2"]);
  });

  it("treats missing, malformed or unexpected stored values as nothing checked", () => {
    expect(parseChecklist(null).size).toBe(0);
    expect(parseChecklist("{not json").size).toBe(0);
    expect(parseChecklist('{"r-1":true}').size).toBe(0);
    expect(parseChecklist(JSON.stringify([1, 2])).size).toBe(0);
  });

  it("scopes storage per guide", () => {
    expect(checklistStorageKey("github")).toBe("oauth-guides:checklist:github");
  });
});
