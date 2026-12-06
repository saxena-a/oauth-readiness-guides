import "server-only";
import type {
  Claim,
  Duration,
  Gotcha,
  Guide,
  GuideImage,
  OAuthDetails,
  Probe,
  Requirement,
  RubricGate,
  Step,
  VerificationEntry,
  VerificationRecord,
} from "@/lib/schema";
import { MAX_IMAGES_PER_STEP } from "@/lib/schema";
import type { DocImage } from "./doc-images";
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
  rubric: Record<RubricGate, RubricFact>;
  oauth: OAuthDetails;
  devTrack: Step[];
  productionTrack: Step[];
  requirements: Requirement[];
  gotchas: Gotcha[];
  uncertainties: string[];
  claims: Claim[];
  images: GuideImage[];
  humanVerified: boolean;
};

export type VerifyInput = {
  slug: string;
  extraction: Extraction;
  sources: readonly ResearchSource[];
  probes: readonly Probe[];
  // Screenshots already confirmed reachable; any other image id from the model is dropped.
  images?: readonly DocImage[];
  record: VerificationRecord | null;
  // Pages fetched for the record's findings; their quotes are matched here too.
  recordPages?: readonly ResearchSource[];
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
  const sourceIds = new Set(sources.map((source) => source.id));
  const screenshots = attachImages(
    buildSteps(extraction.devTrack, "s-dev", remap, keepUrl),
    buildSteps(extraction.productionTrack, "s-prod", remap, keepUrl),
    (input.images ?? []).filter((image) => sourceIds.has(image.sourceId)),
  );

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
      // Only a verification finding can set this gate; the model is not asked.
      marketplaceLimits: { value: null, claimIds: [] },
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
    devTrack: screenshots.devTrack,
    productionTrack: screenshots.productionTrack,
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
    images: screenshots.images,
    humanVerified: false,
  };

  return input.record === null || input.record.slug !== input.slug
    ? base
    : mergeManualRecord(base, input.record, [...sources, ...(input.recordPages ?? [])]);
}

function quoteOnPage(quote: string, source: ResearchSource): boolean {
  const needle = normalizeForQuote(quote);
  return (
    needle !== "" &&
    wordCount(quote) <= MAX_QUOTE_WORDS &&
    normalizeForQuote(source.text).includes(needle)
  );
}

// Source pages arrive as Markdown, so formatting that is invisible on the page
// (emphasis markers, link syntax, curly quotes) is removed from both sides.
// Words are never changed.
function normalizeForQuote(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*+/g, "")
    .replace(/(^|[^\p{L}\p{N}])_+|_+(?=[^\p{L}\p{N}]|$)/gu, "$1")
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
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

  const imageIds = new Set(guide.images.map((image) => image.id));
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
    ...guide.images,
    ...guide.probes,
  ].map((item) => item.id);

  return [
    ...referenced.filter((id) => !claimIds.has(id)).map((id) => `unknown claim id ${id}`),
    ...[...guide.devTrack, ...guide.productionTrack]
      .flatMap((step) => step.imageIds)
      .filter((id) => !imageIds.has(id))
      .map((id) => `unknown image id ${id}`),
    ...guide.images
      .filter((image) => !sourceIds.has(image.sourceId))
      .map((image) => `image ${image.id} has unknown source ${image.sourceId}`),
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

  return quoteOnPage(claim.quote, source)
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
  const low = Math.max(0, Math.min(duration.min, duration.max));
  const high = Math.max(0, duration.min, duration.max);
  const verified = { min: low, max: high, unit: duration.unit, basis: duration.basis, claimIds };
  return { ...verified, basis: sourcedBasis(verified, claims) };
}

const NUMBER_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

// A duration is "from sources" only if a supporting quote that survived
// verification states its upper bound and unit. A claim that merely talks about
// review (or a number the model converted, such as 604800 for "1 week") is not enough.
function sourcedBasis(duration: VerifiedDuration, claims: readonly Claim[]): Duration["basis"] {
  if (duration.basis !== "sourced") return "estimate";
  const unit = duration.unit.replace(/s$/, "");
  const numbers = [String(duration.max), NUMBER_WORDS[duration.max]].filter(
    (value) => value !== undefined,
  );
  const stated = claims.some((claim) => {
    if (!duration.claimIds.includes(claim.id) || claim.evidence === "unverified") return false;
    const quote = claim.quote?.toLowerCase() ?? "";
    return (
      quote.includes(unit) && numbers.some((value) => new RegExp(`\\b${value}\\b`).test(quote))
    );
  });
  return stated ? "sourced" : "estimate";
}

function remapFact(fact: RubricFact, remap: (ids: readonly string[]) => string[]): RubricFact {
  return { value: fact.value, claimIds: remap(fact.claimIds) };
}

type BuiltStep = Omit<Step, "imageIds"> & { candidateImageIds: string[] };

// Keeps only image ids that name a confirmed screenshot, at most two per step, and
// renumbers the screenshots that are used in the order they first appear.
function attachImages(
  devTrack: readonly BuiltStep[],
  productionTrack: readonly BuiltStep[],
  candidates: readonly DocImage[],
): { devTrack: Step[]; productionTrack: Step[]; images: GuideImage[] } {
  const byId = new Map(candidates.map((image) => [image.id, image]));
  const assigned = new Map<string, GuideImage>();
  const finish = ({ candidateImageIds, ...step }: BuiltStep): Step => {
    const imageIds = unique(candidateImageIds)
      .flatMap((id) => {
        const image = byId.get(id);
        if (image === undefined) return [];
        const existing = assigned.get(id);
        if (existing !== undefined) return [existing.id];
        const next = {
          id: `img-${assigned.size + 1}`,
          url: image.url,
          alt: image.alt,
          sourceId: image.sourceId,
        };
        assigned.set(id, next);
        return [next.id];
      })
      .slice(0, MAX_IMAGES_PER_STEP);
    return { ...step, imageIds };
  };
  const steps = { devTrack: devTrack.map(finish), productionTrack: productionTrack.map(finish) };
  const used = new Set(
    [...steps.devTrack, ...steps.productionTrack].flatMap((step) => step.imageIds),
  );
  return { ...steps, images: [...assigned.values()].filter((image) => used.has(image.id)) };
}

function buildSteps(
  steps: Extraction["devTrack"],
  prefix: string,
  remap: (ids: readonly string[]) => string[],
  keepUrl: (url: string | null) => string | undefined,
): BuiltStep[] {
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
        candidateImageIds: step.imageIds,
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
  sources: readonly ResearchSource[],
): VerifiedExtraction {
  const checkedAt = toTimestamp(record.date);
  let claims = [...verified.claims];
  let devTrack = [...verified.devTrack];
  let productionTrack = [...verified.productionTrack];
  const gotchas = [...verified.gotchas];
  const rubric = { ...verified.rubric };
  const uncertainties = [...verified.uncertainties];
  const answered: string[][] = [];
  const rejected = new Set<string>();
  let applied = 0;

  record.entries.forEach((entry, index) => {
    if ("finding" in entry) {
      const claimId = `c-finding-${index + 1}`;
      const claim = findingClaim(entry, claimId, sources, checkedAt);
      claims.push(claim);
      gotchas.push({
        id: `g-finding-${index + 1}`,
        title: entry.title,
        detail: entry.finding,
        claimIds: [claimId],
      });
      if (claim.evidence === "unverified") {
        uncertainties.push(
          `A checked finding could not be matched to its source and was not scored: ${entry.title}.`,
        );
      } else {
        answered.push(...(entry.answers ?? []));
      }
      if (claim.evidence !== "unverified" && entry.gate !== undefined) {
        const current = rubric[entry.gate];
        rubric[entry.gate] = {
          value: true,
          claimIds: [...(current.value === true ? current.claimIds : []), claimId],
        };
      }
      applied += 1;
      return;
    }

    if ("rejectsQuote" in entry) {
      const needle = normalizeForQuote(entry.rejectsQuote);
      let matched = false;
      claims = claims.map((claim) => {
        // A claim without a quote is identified by its own text.
        if (!normalizeForQuote(claim.quote ?? claim.text).includes(needle)) return claim;
        matched = true;
        rejected.add(claim.id);
        return {
          id: claim.id,
          text: claim.text,
          evidence: "unverified",
          ...(claim.sourceId === undefined ? {} : { sourceId: claim.sourceId }),
          checkedAt,
        };
      });
      // A rejection that matches nothing means no claim relied on that text this run.
      if (matched) {
        uncertainties.push(`Checked by a person: ${entry.reason}`);
        applied += 1;
      }
      return;
    }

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
    // A duration stays "from sources" only while a claim behind it is still supported.
    devTime: rebase(verified.devTime, claims),
    productionTime: rebase(verified.productionTime, claims),
    rubric: withoutRejected(rubric, rejected),
    claims,
    devTrack,
    productionTrack,
    gotchas,
    uncertainties: unique(uncertainties).filter((question) => !isAnswered(question, answered)),
    humanVerified: applied > 0,
  };
}

// A rejected claim no longer supports any gate; a gate left without support is unknown.
function withoutRejected(
  rubric: VerifiedExtraction["rubric"],
  rejected: ReadonlySet<string>,
): VerifiedExtraction["rubric"] {
  if (rejected.size === 0) return rubric;
  const entries = Object.entries(rubric).map(([gate, fact]) => {
    const claimIds = fact.claimIds.filter((id) => !rejected.has(id));
    const lost = fact.value === true && claimIds.length === 0;
    return [gate, { value: lost ? null : fact.value, claimIds }] as const;
  });
  return { ...rubric, ...Object.fromEntries(entries) };
}

function isAnswered(question: string, answered: readonly string[][]): boolean {
  const text = question.toLowerCase();
  return answered.some((words) => words.every((word) => text.includes(word.toLowerCase())));
}

function findingClaim(
  entry: Extract<VerificationEntry, { finding: string }>,
  id: string,
  sources: readonly ResearchSource[],
  checkedAt: string,
): Claim {
  const key = urlKey(entry.sourceUrl);
  const pages = sources.filter((candidate) => urlKey(candidate.url) === key);
  const base = { id, text: entry.finding, checkedAt };
  const page = pages.find((candidate) => quoteOnPage(entry.quote, candidate)) ?? pages[0];
  if (page === undefined) return { ...base, evidence: "unverified" };
  return quoteOnPage(entry.quote, page)
    ? { ...base, evidence: "sourced", sourceId: page.id, quote: entry.quote.trim() }
    : { ...base, evidence: "unverified", sourceId: page.id };
}

function rebase(duration: VerifiedDuration, claims: readonly Claim[]): VerifiedDuration {
  return { ...duration, basis: sourcedBasis(duration, claims) };
}

function applyClaimEntry(
  claim: Claim,
  entry: Extract<VerificationEntry, { observed: string }>,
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
