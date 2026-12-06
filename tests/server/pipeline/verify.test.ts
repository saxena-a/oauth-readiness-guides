import { describe, expect, it } from "vitest";
import { GuideSchema, type VerificationRecord } from "@/lib/schema";
import {
  findInvariantViolations,
  verifyExtraction,
  type VerifyInput,
} from "@/server/pipeline/verify";
import fixture from "../../fixtures/guide.json";
import { authorizeProbe, extraction, NOW, SOURCES } from "./fixtures";

function verify(overrides: Partial<VerifyInput> = {}) {
  return verifyExtraction({
    slug: "linear",
    extraction: extraction(),
    sources: SOURCES,
    probes: [],
    record: null,
    now: NOW,
    ...overrides,
  });
}

function claim(text: string, sourceId: string, quote: string, id = "x") {
  return { id, text, sourceId, quote };
}

describe("quote matching", () => {
  it("marks a claim sourced when its quote appears after whitespace and case normalization", () => {
    const result = verify();
    expect(result.claims[0]).toEqual({
      id: "c-1",
      text: "OAuth apps are created in Linear settings.",
      evidence: "sourced",
      sourceId: "src-1",
      quote: "Create an OAuth2 application in Linear settings.",
      checkedAt: NOW,
    });
    expect(result.claims[2]?.evidence).toBe("sourced");
  });

  it("downgrades a paraphrased quote to unverified and drops the quote", () => {
    const result = verify({
      extraction: extraction({
        claims: [
          claim("Apps are made in settings.", "src-1", "Make an app in the Linear settings page."),
        ],
      }),
    });
    expect(result.claims).toEqual([
      {
        id: "c-1",
        text: "Apps are made in settings.",
        evidence: "unverified",
        sourceId: "src-1",
        checkedAt: NOW,
      },
    ]);
  });

  it("downgrades a quote found in a different source than the one cited", () => {
    const result = verify({
      extraction: extraction({
        claims: [claim("Setup takes ten minutes.", "src-1", "took me about ten minutes")],
      }),
    });
    expect(result.claims[0]?.evidence).toBe("unverified");
  });

  it("downgrades a claim citing an unknown source and removes the reference", () => {
    const result = verify({
      extraction: extraction({
        claims: [claim("Made up.", "src-99", "Create an OAuth2 application")],
      }),
    });
    expect(result.claims).toEqual([
      { id: "c-1", text: "Made up.", evidence: "unverified", checkedAt: NOW },
    ]);
  });

  it("downgrades a quote of 30 words or more even when it matches", () => {
    const long = Array.from({ length: 30 }, (_, index) => `word${index}`).join(" ");
    const source = {
      ...SOURCES[0],
      id: "src-long",
      text: long,
      url: "https://developers.linear.app/long",
    };
    const result = verify({
      sources: [...SOURCES, { ...source, kind: "official", title: "Long" }],
      extraction: extraction({ claims: [claim("Long quote.", "src-long", long)] }),
    });
    expect(result.claims[0]?.evidence).toBe("unverified");
  });

  it("does not match an empty quote", () => {
    const result = verify({ extraction: extraction({ claims: [claim("Empty.", "src-1", "  ")] }) });
    expect(result.claims[0]?.evidence).toBe("unverified");
  });
});

describe("probe evidence", () => {
  it("marks claims that mention a confirmed endpoint as tested by probe", () => {
    const result = verify({ probes: [authorizeProbe(true)] });
    expect(result.claims[1]).toMatchObject({ id: "c-2", evidence: "tested", testedBy: "probe" });
    expect(result.claims[0]?.evidence).toBe("sourced");
  });

  it("leaves claims alone when the endpoint probe failed", () => {
    const result = verify({ probes: [authorizeProbe(false)] });
    expect(result.claims[1]?.evidence).toBe("sourced");
  });
});

describe("reference integrity", () => {
  it("renumbers claims and remaps every reference to the new ids", () => {
    const result = verify();
    expect(result.claims.map((item) => item.id)).toEqual(["c-1", "c-2", "c-3"]);
    expect(result.devTrack[0]?.claimIds).toEqual(["c-1"]);
    expect(result.oauth.claimIds).toEqual(["c-2"]);
    expect(result.gotchas[0]?.claimIds).toEqual(["c-3"]);
  });

  it("drops references to claims that do not exist", () => {
    const base = extraction();
    const result = verify({
      extraction: {
        ...base,
        requirements: [{ item: "Workspace", requiredFor: "dev", claimIds: ["m-create", "ghost"] }],
      },
    });
    expect(result.requirements[0]?.claimIds).toEqual(["c-1"]);
  });

  it("keeps the first of duplicate model claim ids", () => {
    const result = verify({
      extraction: extraction({
        claims: [
          claim("First.", "src-1", "Create an OAuth2 application", "dup"),
          claim("Second.", "src-1", "Access tokens are valid", "dup"),
        ],
      }),
    });
    expect(result.claims.map((item) => item.text)).toEqual(["First."]);
  });

  it("assigns unique server ids to steps, requirements and gotchas and drops empty items", () => {
    const base = extraction();
    const step = base.devTrack[0];
    if (step === undefined) throw new Error("fixture needs a step");
    const result = verify({
      extraction: {
        ...base,
        devTrack: [step, { ...step, title: " " }, step],
        productionTrack: [step],
      },
    });
    expect(result.devTrack.map((item) => item.id)).toEqual(["s-dev-1", "s-dev-3"]);
    expect(result.productionTrack.map((item) => item.id)).toEqual(["s-prod-1"]);
  });
});

describe("URL whitelist", () => {
  it("keeps URLs that are sources and drops invented ones", () => {
    const base = extraction();
    const result = verify({
      extraction: {
        ...base,
        developerDocsUrl: "https://developers.linear.app/docs/oauth/authentication/",
        oauth: {
          ...base.oauth,
          tokenUrl: "https://api.linear.app/oauth/token",
          scopesDocUrl: "https://developers.linear.app/invented-scopes",
        },
      },
    });
    expect(result.developerDocsUrl).toBe("https://developers.linear.app/docs/oauth/authentication");
    expect(result.oauth.scopesDocUrl).toBeUndefined();
    expect(result.oauth.tokenUrl).toBeUndefined();
  });

  it("keeps an endpoint URL once it is a probe target", () => {
    expect(verify().oauth.authorizeUrl).toBeUndefined();
    expect(verify({ probes: [authorizeProbe(true)] }).oauth.authorizeUrl).toBe(
      "https://linear.app/oauth/authorize",
    );
  });

  it("drops non-https and unparseable URLs", () => {
    const base = extraction();
    const step = base.devTrack[0];
    if (step === undefined) throw new Error("fixture needs a step");
    const result = verify({
      extraction: {
        ...base,
        developerDocsUrl: "http://developers.linear.app/docs/oauth/authentication",
        devTrack: [{ ...step, url: "javascript:alert(1)" }],
      },
    });
    expect(result.developerDocsUrl).toBeUndefined();
    expect(result.devTrack[0]?.url).toBeUndefined();
  });
});

describe("durations", () => {
  it("keeps a sourced basis only when a supporting claim survives verification", () => {
    const base = extraction();
    const sourced = verify({
      extraction: {
        ...base,
        devTime: { min: 1, max: 24, unit: "hours", basis: "sourced", claimIds: ["m-ttl"] },
      },
    });
    expect(sourced.devTime.basis).toBe("sourced");

    const unsupported = verify({
      extraction: { ...base, devTime: { ...base.devTime, basis: "sourced", claimIds: [] } },
    });
    expect(unsupported.devTime.basis).toBe("estimate");
  });

  it("treats a duration as an estimate when no supporting quote states it", () => {
    const base = extraction();
    const converted = verify({
      extraction: {
        ...base,
        // "24 hours" in the quote does not support a figure the model converted to minutes.
        productionTime: {
          min: 1440,
          max: 1440,
          unit: "minutes",
          basis: "sourced",
          claimIds: ["m-ttl"],
        },
      },
    });
    expect(converted.productionTime.basis).toBe("estimate");

    const unrelated = verify({
      extraction: {
        ...base,
        productionTime: { min: 1, max: 2, unit: "days", basis: "sourced", claimIds: ["m-create"] },
      },
    });
    expect(unrelated.productionTime.basis).toBe("estimate");
  });

  it("orders min and max and clamps negatives", () => {
    const base = extraction();
    const result = verify({
      extraction: { ...base, devTime: { ...base.devTime, min: 30, max: -5 } },
    });
    expect(result.devTime).toMatchObject({ min: 0, max: 30 });
  });
});

describe("manual record merge", () => {
  function record(entries: VerificationRecord["entries"]): VerificationRecord {
    return { slug: "linear", verifiedBy: "tester", date: "2026-12-06", entries };
  }

  it("marks a confirmed claim as tested manually", () => {
    const result = verify({
      record: record([{ claimId: "c-1", observed: "Created an app in settings.", matches: true }]),
    });
    expect(result.claims[0]).toMatchObject({
      evidence: "tested",
      testedBy: "manual",
      checkedAt: "2026-12-06T00:00:00.000Z",
    });
    expect(result.humanVerified).toBe(true);
  });

  it("replaces a contradicted claim with the correction", () => {
    const result = verify({
      record: record([
        {
          claimId: "c-3",
          observed: "Token lasted 10 hours.",
          matches: false,
          correction: "Tokens last 10 hours.",
        },
      ]),
    });
    expect(result.claims[2]).toEqual({
      id: "c-3",
      text: "Tokens last 10 hours.",
      evidence: "tested",
      testedBy: "manual",
      checkedAt: "2026-12-06T00:00:00.000Z",
    });
  });

  it("downgrades a contradicted claim without a correction and records the uncertainty", () => {
    const result = verify({
      record: record([{ claimId: "c-3", observed: "Could not confirm.", matches: false }]),
    });
    expect(result.claims[2]?.evidence).toBe("unverified");
    expect(result.uncertainties).toContain(
      "Manual check of claim c-3 did not match: Could not confirm.",
    );
  });

  it("attaches a manual claim to a verified step", () => {
    const result = verify({
      record: record([{ stepId: "s-dev-1", observed: "Took 3 minutes.", matches: true }]),
    });
    expect(result.devTrack[0]?.claimIds).toEqual(["c-1", "c-manual-1"]);
    expect(result.claims.at(-1)).toMatchObject({ id: "c-manual-1", testedBy: "manual" });
  });

  it("reports entries for unknown ids instead of applying them", () => {
    const result = verify({
      record: record([{ claimId: "c-404", observed: "n/a", matches: true }]),
    });
    expect(result.humanVerified).toBe(false);
    expect(result.uncertainties).toContain(
      "A manual check for claim c-404 did not match any claim.",
    );
  });

  it("ignores a record for a different slug", () => {
    const result = verify({
      record: { ...record([{ claimId: "c-1", observed: "x", matches: true }]), slug: "slack" },
    });
    expect(result.humanVerified).toBe(false);
    expect(result.claims[0]?.evidence).toBe("sourced");
  });
});

describe("quote normalization", () => {
  const page = (text: string) => [{ ...SOURCES[0], text }] as typeof SOURCES;
  const quoted = (quote: string) =>
    extraction({ claims: [{ id: "m-1", text: "x", sourceId: "src-1", quote }] });

  it.each([
    [
      "emphasis",
      "Use a **development workspace** to _test_ the app.",
      "Use a development workspace to test the app.",
    ],
    ["links", "Read the [OAuth guide](https://x.dev/oauth) first.", "Read the OAuth guide first."],
    [
      "curly quotes",
      "Click \u201cCreate app\u201d and it\u2019s done.",
      'Click "Create app" and it\'s done.',
    ],
  ])("matches across %s", (_name, source, quote) => {
    const result = verify({ sources: page(source), extraction: quoted(quote) });
    expect(result.claims[0]?.evidence).toBe("sourced");
  });

  it("keeps snake_case identifiers intact", () => {
    const result = verify({
      sources: page("Pass the client_id parameter."),
      extraction: quoted("Pass the client_id parameter."),
    });
    expect(result.claims[0]?.evidence).toBe("sourced");
  });

  it("still fails when a word differs", () => {
    const result = verify({
      sources: page("Use a **development workspace** to test the app."),
      extraction: quoted("Use a production workspace to test the app."),
    });
    expect(result.claims[0]?.evidence).toBe("unverified");
  });
});

describe("verification findings and rejections", () => {
  const record = (entries: VerificationRecord["entries"]): VerificationRecord => ({
    slug: "linear",
    verifiedBy: "tester",
    date: "2026-12-06",
    entries,
  });
  const finding = {
    title: "Admin scope is reviewed",
    finding: "Apps that request the admin scope must be reviewed by Linear.",
    sourceUrl: "https://developers.linear.app/docs/oauth/authentication",
    quote: "Apps that request admin scope must be reviewed.",
    gate: "productionReview",
  } as const;

  it("adds a sourced claim, a gotcha and the gate when the quote is on the cited page", () => {
    const result = verify({ record: record([finding]) });
    expect(result.claims.at(-1)).toEqual({
      id: "c-finding-1",
      text: finding.finding,
      evidence: "sourced",
      sourceId: "src-1",
      quote: finding.quote,
      checkedAt: "2026-12-06T00:00:00.000Z",
    });
    expect(result.gotchas.at(-1)).toMatchObject({
      title: finding.title,
      claimIds: ["c-finding-1"],
    });
    expect(result.rubric.productionReview).toEqual({ value: true, claimIds: ["c-finding-1"] });
    expect(result.humanVerified).toBe(true);
  });

  it("removes an open question that a sourced finding answers", () => {
    const result = verify({
      extraction: extraction({
        uncertainties: [
          "Whether refresh tokens are issued.",
          "Whether Admin scope needs a REVIEW.",
        ],
      }),
      record: record([{ ...finding, answers: [["admin scope", "review"]] }]),
    });
    expect(result.uncertainties).toEqual(["Whether refresh tokens are issued."]);
  });

  it("keeps the question when the finding's quote does not match", () => {
    const result = verify({
      extraction: extraction({ uncertainties: ["Whether admin scope needs review."] }),
      record: record([
        { ...finding, quote: "Admin scope is never reviewed.", answers: [["admin scope"]] },
      ]),
    });
    expect(result.uncertainties).toContain("Whether admin scope needs review.");
  });

  it("keeps a finding unverified and unscored when its quote is not on the page", () => {
    const result = verify({
      record: record([{ ...finding, quote: "Every app is reviewed within two days." }]),
    });
    expect(result.claims.at(-1)?.evidence).toBe("unverified");
    expect(result.rubric.productionReview.value).not.toBe(true);
    expect(result.uncertainties.at(-1)).toContain("could not be matched to its source");
  });

  it("keeps a finding unverified when its page was never fetched", () => {
    const result = verify({
      record: record([{ ...finding, sourceUrl: "https://linear.app/elsewhere" }]),
    });
    expect(result.claims.at(-1)).toMatchObject({ evidence: "unverified" });
    expect(result.claims.at(-1)).not.toHaveProperty("sourceId");
  });

  it("downgrades a rejected quote and the sourced duration that rested on it", () => {
    const base = extraction();
    const result = verify({
      extraction: {
        ...base,
        productionTime: { ...base.productionTime, basis: "sourced", claimIds: ["m-create"] },
      },
      record: record([
        {
          rejectsQuote: "create an oauth2 application",
          reason: "This sentence is about creating the app, not about review time.",
        },
      ]),
    });
    expect(result.claims[0]).toMatchObject({ id: "c-1", evidence: "unverified" });
    expect(result.claims[0]).not.toHaveProperty("quote");
    expect(result.productionTime.basis).toBe("estimate");
    expect(result.uncertainties).toContain(
      "Checked by a person: This sentence is about creating the app, not about review time.",
    );
  });

  it("rejects a claim without a quote by its text", () => {
    const result = verify({
      extraction: extraction({
        // The quote is not on the page, so verify drops it and only the text remains.
        claims: [
          {
            id: "m-1",
            text: "A paid plan needs a verified publisher.",
            sourceId: "src-1",
            quote: "Words that are not on the page.",
          },
        ],
      }),
      record: record([{ rejectsQuote: "needs a verified publisher", reason: "Optional path." }]),
    });
    expect(result.uncertainties).toContain("Checked by a person: Optional path.");
  });

  it("changes nothing when a rejection matches no claim", () => {
    const result = verify({ record: record([{ rejectsQuote: "no such words", reason: "x" }]) });
    expect(result).toEqual(verify());
  });

  it("stops a rejected claim from supporting a gate", () => {
    const result = verify({
      extraction: extraction({
        rubric: {
          productionReview: { value: true, claimIds: ["m-ttl"] },
          businessVerification: { value: false, claimIds: [] },
          securityAssessment: { value: false, claimIds: [] },
          noSelfServe: { value: false, claimIds: [] },
        },
      }),
      record: record([{ rejectsQuote: "valid for 24 hours", reason: "Not about review." }]),
    });
    expect(result.rubric.productionReview).toEqual({ value: null, claimIds: [] });
  });

  it("matches a finding against the page fetched for the record when research text differs", () => {
    const withText = (text: string) => SOURCES.slice(0, 1).map((source) => ({ ...source, text }));
    const result = verify({
      sources: [
        ...withText("Apps that request **admin** scope (see table) must be reviewed."),
        ...SOURCES.slice(1),
      ],
      recordPages: withText("Apps that request admin scope must be reviewed."),
      record: record([finding]),
    });
    expect(result.claims.at(-1)).toMatchObject({ evidence: "sourced", sourceId: "src-1" });
  });
});

describe("findInvariantViolations", () => {
  const guide = GuideSchema.parse(fixture);

  it("accepts a guide that meets every invariant", () => {
    expect(findInvariantViolations(guide)).toEqual([]);
  });

  it("reports unknown references, unknown URLs and duplicate ids", () => {
    const broken = {
      ...guide,
      oauth: {
        ...guide.oauth,
        claimIds: ["ghost"],
        tokenUrl: "https://invented.example.com/token",
      },
      claims: [...guide.claims, { ...guide.claims[0], id: "c-register", sourceId: "src-ghost" }],
    };
    expect(findInvariantViolations(GuideSchema.parse(broken))).toEqual([
      "unknown claim id ghost",
      "unknown source id src-ghost",
      "url not in sources or probes https://invented.example.com/token",
      "duplicate id c-register",
    ]);
  });
});
