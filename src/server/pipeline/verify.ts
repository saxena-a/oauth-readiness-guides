import "server-only";
import type {
  Claim,
  Gotcha,
  Guide,
  OAuthDetails,
  Probe,
  Requirement,
  Step,
  VerificationRecord,
} from "@/lib/schema";
import type { Extraction } from "./extract";
import type { ResearchSource } from "./types";
import { keySet, urlKey, withoutQuery } from "./urls";

const MAX_QUOTE_WORDS = 29;

type RubricFact = { value: boolean | null; claimIds: string[] };

export type VerifiedDuration = Extraction["devTime"];

export type VerifiedExtraction = {
  verdict: string;
  developerDocsUrl?: string;
  devTime: VerifiedDuration;
  productionTime: VerifiedDuration;
  rubric: Record<keyof Extraction["rubric"], RubricFact>;
  oauth: OAuthDetails;
  devTrack: Step[];
  productionTrack: Step[];
  requirements: Requirement[];
  gotchas: Gotcha[];
  uncertainties: string[];
  claims: Claim[];
  humanVerified: boolean;
};

export type VerifyInput = {
  slug: string;
  extraction: Extraction;
  sources: readonly ResearchSource[];
  probes: readonly Probe[];
  record: VerificationRecord | null;
  now: string;
};

export function verifyExtraction(input: VerifyInput): VerifiedExtraction {
  const { extraction, sources, probes, now } = input;
  const { claims: rawClaims, idMap } = renumberClaims(extraction.claims);
  const remap = (ids: readonly string[]) => remapIds(ids, idMap);

  const sourced = rawClaims.map((claim) => assessQuote(claim, sources, now));
  const tested = applyProbeEvidence(sourced, probes);

  const knownUrls = keySet([
    ...sources.map((source) => source.url),
    ...probes.map((p) => p.target),
  ]);
  const keepUrl = (url: string | null) => allowedUrl(url, knownUrls);

  const base: VerifiedExtraction = {
    verdict: extraction.verdict.trim(),
    developerDocsUrl: keepUrl(extraction.developerDocsUrl),
    devTime: verifyDuration(extraction.devTime, remap, tested),
    productionTime: verifyDuration(extraction.productionTime, remap, tested),
    rubric: {
      productionReview: remapFact(extraction.rubric.productionReview, remap),
      businessVerification: remapFact(extraction.rubric.businessVerification, remap),
      securityAssessment: remapFact(extraction.rubric.securityAssessment, remap),
      noSelfServe: remapFact(extraction.rubric.noSelfServe, remap),
    },
    oauth: {
      authorizeUrl: keepUrl(extraction.oauth.authorizeUrl),
      tokenUrl: keepUrl(extraction.oauth.tokenUrl),
      pkce: extraction.oauth.pkce,
      refreshTokens: extraction.oauth.refreshTokens,
      tokenLifetime: nonEmpty(extraction.oauth.tokenLifetime),
      scopesDocUrl: keepUrl(extraction.oauth.scopesDocUrl),
      redirectUriRules: nonEmpty(extraction.oauth.redirectUriRules),
      claimIds: remap(extraction.oauth.claimIds),
    },
    devTrack: buildSteps(extraction.devTrack, "s-dev", remap, keepUrl),
    productionTrack: buildSteps(extraction.productionTrack, "s-prod", remap, keepUrl),
    requirements: extraction.requirements.flatMap((requirement, index) => {
      const item = requirement.item.trim();
      if (item === "") return [];
      return [
        {
          id: `r-${index + 1}`,
          item,
          requiredFor: requirement.requiredFor,
          claimIds: remap(requirement.claimIds),
        },
      ];
    }),
    gotchas: extraction.gotchas.flatMap((gotcha, index) => {
      const title = gotcha.title.trim();
      const detail = gotcha.detail.trim();
      if (title === "" || detail === "") return [];
      return [{ id: `g-${index + 1}`, title, detail, claimIds: remap(gotcha.claimIds) }];
    }),
    uncertainties: unique(extraction.uncertainties.map((text) => text.trim())),
    claims: tested,
    humanVerified: false,
  };

  return input.record === null || input.record.slug !== input.slug
    ? base
    : mergeManualRecord(base, input.record);
}

function normalizeForQuote(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed === "" ? 0 : trimmed.split(/\s+/).length;
}

export function findInvariantViolations(guide: Guide): string[] {
  const claimIds = new Set(guide.claims.map((claim) => claim.id));
  const sourceIds = new Set(guide.sources.map((source) => source.id));
  const knownUrls = keySet([
    ...guide.sources.map((source) => source.url),
    ...guide.probes.map((probe) => probe.target),
  ]);

  const referenced = [
    guide.oauth,
    ...guide.devTrack,
    ...guide.productionTrack,
    ...guide.requirements,
    ...guide.gotchas,
  ].flatMap((item) => item.claimIds);
  const urls = [
    guide.app.developerDocsUrl,
    guide.oauth.authorizeUrl,
    guide.oauth.tokenUrl,
    guide.oauth.scopesDocUrl,
    ...guide.devTrack.map((step) => step.url),
    ...guide.productionTrack.map((step) => step.url),
  ].filter((url) => url !== undefined);
  const ids = [
    ...guide.devTrack,
    ...guide.productionTrack,
    ...guide.requirements,
    ...guide.gotchas,
    ...guide.claims,
    ...guide.sources,
    ...guide.probes,
  ].map((item) => item.id);

  return [
    ...referenced.filter((id) => !claimIds.has(id)).map((id) => `unknown claim id ${id}`),
    ...guide.claims
      .flatMap((claim) => (claim.sourceId === undefined ? [] : [claim.sourceId]))
      .filter((id) => !sourceIds.has(id))
      .map((id) => `unknown source id ${id}`),
    ...urls
      .filter((url) => !knownUrls.has(urlKey(url) ?? ""))
      .map((url) => `url not in sources or probes ${url}`),
    ...ids.filter((id, index) => ids.indexOf(id) !== index).map((id) => `duplicate id ${id}`),
  ];
}

type RawClaim = { id: string; text: string; sourceId: string; quote: string };

// Model ids are not trusted to be unique or well-formed, so claims get server ids.
function renumberClaims(claims: readonly RawClaim[]): {
  claims: RawClaim[];
  idMap: Map<string, string>;
} {
  const idMap = new Map<string, string>();
  const kept: RawClaim[] = [];
  for (const claim of claims) {
    if (idMap.has(claim.id) || claim.text.trim() === "") continue;
    const id = `c-${kept.length + 1}`;
    idMap.set(claim.id, id);
    kept.push({ ...claim, id, text: claim.text.trim() });
  }
  return { claims: kept, idMap };
}

function remapIds(ids: readonly string[], idMap: ReadonlyMap<string, string>): string[] {
  return unique(ids.flatMap((id) => idMap.get(id) ?? []));
}

function assessQuote(claim: RawClaim, sources: readonly ResearchSource[], now: string): Claim {
  const source = sources.find((candidate) => candidate.id === claim.sourceId);
  const base = { id: claim.id, text: claim.text, checkedAt: now };
  if (source === undefined) return { ...base, evidence: "unverified" };

  const quote = normalizeForQuote(claim.quote);
  const matches =
    quote !== "" &&
    wordCount(claim.quote) <= MAX_QUOTE_WORDS &&
    normalizeForQuote(source.text).includes(quote);
  return matches
    ? { ...base, evidence: "sourced", sourceId: source.id, quote: claim.quote.trim() }
    : { ...base, evidence: "unverified", sourceId: source.id };
}

const ENDPOINT_PROBES = new Set<Probe["name"]>(["authorize_endpoint", "oidc_discovery"]);

function applyProbeEvidence(claims: readonly Claim[], probes: readonly Probe[]): Claim[] {
  const confirmed = probes
    .filter((probe) => probe.ok && ENDPOINT_PROBES.has(probe.name))
    .flatMap((probe) => withoutQuery(probe.target) ?? []);
  if (confirmed.length === 0) return [...claims];

  return claims.map((claim) => {
    const haystack = `${claim.text} ${claim.quote ?? ""}`.toLowerCase();
    const aboutEndpoint = confirmed.some((endpoint) => haystack.includes(endpoint.toLowerCase()));
    return aboutEndpoint ? { ...claim, evidence: "tested", testedBy: "probe" } : claim;
  });
}

function verifyDuration(
  duration: VerifiedDuration,
  remap: (ids: readonly string[]) => string[],
  claims: readonly Claim[],
): VerifiedDuration {
  const claimIds = remap(duration.claimIds);
  const supported = claims.some(
    (claim) => claimIds.includes(claim.id) && claim.evidence !== "unverified",
  );
  const low = Math.max(0, Math.min(duration.min, duration.max));
  const high = Math.max(0, duration.min, duration.max);
  return {
    min: low,
    max: high,
    unit: duration.unit,
    basis: duration.basis === "sourced" && supported ? "sourced" : "estimate",
    claimIds,
  };
}

function remapFact(fact: RubricFact, remap: (ids: readonly string[]) => string[]): RubricFact {
  return { value: fact.value, claimIds: remap(fact.claimIds) };
}

function buildSteps(
  steps: Extraction["devTrack"],
  prefix: string,
  remap: (ids: readonly string[]) => string[],
  keepUrl: (url: string | null) => string | undefined,
): Step[] {
  return steps.flatMap((step, index) => {
    const title = step.title.trim();
    const detail = step.detail.trim();
    if (title === "" || detail === "") return [];
    const effort = step.effortMinutes;
    return [
      {
        id: `${prefix}-${index + 1}`,
        title,
        detail,
        actor: step.actor,
        effortMinutes: effort !== null && effort >= 0 ? effort : undefined,
        url: keepUrl(step.url),
        claimIds: remap(step.claimIds),
      },
    ];
  });
}

function allowedUrl(url: string | null, knownUrls: ReadonlySet<string>): string | undefined {
  if (url === null) return undefined;
  const key = urlKey(url.trim());
  return key !== null && knownUrls.has(key) ? key : undefined;
}

function mergeManualRecord(
  verified: VerifiedExtraction,
  record: VerificationRecord,
): VerifiedExtraction {
  const checkedAt = toTimestamp(record.date);
  let claims = [...verified.claims];
  let devTrack = [...verified.devTrack];
  let productionTrack = [...verified.productionTrack];
  const uncertainties = [...verified.uncertainties];
  let applied = 0;

  record.entries.forEach((entry, index) => {
    if (entry.claimId !== undefined) {
      const target = claims.find((claim) => claim.id === entry.claimId);
      if (target === undefined) {
        uncertainties.push(`A manual check for claim ${entry.claimId} did not match any claim.`);
        return;
      }
      claims = claims.map((claim) =>
        claim.id === entry.claimId
          ? applyClaimEntry(claim, entry, checkedAt, uncertainties)
          : claim,
      );
      applied += 1;
      return;
    }

    const stepId = entry.stepId ?? "";
    const inDev = devTrack.some((step) => step.id === stepId);
    const inProd = productionTrack.some((step) => step.id === stepId);
    if (!inDev && !inProd) {
      uncertainties.push(`A manual check for step ${stepId} did not match any step.`);
      return;
    }
    const claimId = `c-manual-${index + 1}`;
    claims.push({
      id: claimId,
      text: entry.matches ? entry.observed : (entry.correction ?? entry.observed),
      evidence: "tested",
      testedBy: "manual",
      checkedAt,
    });
    const attach = (step: Step): Step =>
      step.id !== stepId
        ? step
        : {
            ...step,
            detail:
              !entry.matches && entry.correction !== undefined ? entry.correction : step.detail,
            claimIds: [...step.claimIds, claimId],
          };
    devTrack = devTrack.map(attach);
    productionTrack = productionTrack.map(attach);
    if (!entry.matches && entry.correction === undefined) {
      uncertainties.push(`Manual check of step ${stepId} did not match: ${entry.observed}`);
    }
    applied += 1;
  });

  return {
    ...verified,
    claims,
    devTrack,
    productionTrack,
    uncertainties: unique(uncertainties),
    humanVerified: applied > 0,
  };
}

function applyClaimEntry(
  claim: Claim,
  entry: VerificationRecord["entries"][number],
  checkedAt: string,
  uncertainties: string[],
): Claim {
  if (entry.matches) return { ...claim, evidence: "tested", testedBy: "manual", checkedAt };
  if (entry.correction !== undefined) {
    return {
      id: claim.id,
      text: entry.correction,
      evidence: "tested",
      testedBy: "manual",
      checkedAt,
    };
  }
  uncertainties.push(`Manual check of claim ${claim.id} did not match: ${entry.observed}`);
  return {
    id: claim.id,
    text: claim.text,
    evidence: "unverified",
    sourceId: claim.sourceId,
    checkedAt,
  };
}

function toTimestamp(date: string): string {
  return date.includes("T") ? date : `${date}T00:00:00.000Z`;
}

function nonEmpty(text: string | null): string | undefined {
  const trimmed = text?.trim() ?? "";
  return trimmed === "" ? undefined : trimmed;
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)].filter((item) => item !== "");
}
