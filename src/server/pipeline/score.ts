import "server-only";
import {
  DIFFICULTY_LABELS,
  type Claim,
  type Difficulty,
  type DifficultyLabel,
  type Duration,
} from "@/lib/schema";
import type { VerifiedDuration, VerifiedExtraction } from "./verify";

type RubricKey = keyof VerifiedExtraction["rubric"];

// A gate counts only if its claim's own words (its quote when it has one) name the
// requirement, so a model linking an unrelated claim does not raise difficulty. A
// review that includes a security review is not a separate security assessment.
const NAMES_REVIEW = /\b(review|approv|certif|verif|audit)/i;
const NAMES_VERIFICATION = /\bverif/i;
const NAMES_SECURITY_ASSESSMENT = /\b(assessments?|audits?|penetration test(ing)?)\b/i;

function names(pattern: RegExp): (claim: Claim) => boolean {
  return (claim) => pattern.test(claim.quote ?? claim.text);
}

// The best-supported claim is cited when several back the same gate.
const EVIDENCE_RANK: Readonly<Record<Claim["evidence"], number>> = {
  tested: 0,
  sourced: 1,
  unverified: 2,
};

const RUBRIC_RULES: ReadonlyArray<{
  key: RubricKey;
  reason: string;
  accepts?: (claim: Claim) => boolean;
}> = [
  {
    key: "productionReview",
    reason: "Production requires provider review or approval",
    accepts: names(NAMES_REVIEW),
  },
  {
    key: "businessVerification",
    reason: "Business, publisher or domain verification is required",
    accepts: names(NAMES_VERIFICATION),
  },
  {
    key: "securityAssessment",
    reason: "A security assessment or paid audit is required",
    accepts: names(NAMES_SECURITY_ASSESSMENT),
  },
  {
    key: "noSelfServe",
    reason: "No self-serve path: a partner program or gated access is required",
  },
  {
    key: "marketplaceLimits",
    reason: "Usable production rate limits require marketplace approval",
  },
];

export const DEFAULT_PRODUCTION_TIME: Readonly<Record<Difficulty, Duration>> = {
  1: { min: 5, max: 60, unit: "minutes", basis: "estimate" },
  2: { min: 1, max: 3, unit: "days", basis: "estimate" },
  3: { min: 1, max: 2, unit: "weeks", basis: "estimate" },
  4: { min: 2, max: 6, unit: "weeks", basis: "estimate" },
  5: { min: 4, max: 12, unit: "weeks", basis: "estimate" },
};

type Score = {
  difficulty: Difficulty;
  difficultyLabel: DifficultyLabel;
  difficultyReasons: string[];
  productionTime: Duration;
  uncertainties: string[];
};

export function scoreGuide(input: {
  rubric: VerifiedExtraction["rubric"];
  claims: readonly Claim[];
  productionTime: VerifiedDuration;
}): Score {
  const reasons: string[] = [];
  const uncertainties: string[] = [];

  // One claim describes one process, so it can raise difficulty only once.
  const used = new Set<string>();
  for (const rule of RUBRIC_RULES) {
    const fact = input.rubric[rule.key];
    if (fact.value !== true) continue;
    const linked = input.claims.filter((candidate) => fact.claimIds.includes(candidate.id));
    const eligible = linked
      .filter((candidate) => rule.accepts?.(candidate) ?? true)
      .sort((a, b) => EVIDENCE_RANK[a.evidence] - EVIDENCE_RANK[b.evidence]);
    const claim = eligible.find((candidate) => !used.has(candidate.id));
    if (claim === undefined) {
      uncertainties.push(unscoredReason(rule.reason, linked.length, eligible.length));
      continue;
    }
    used.add(claim.id);
    reasons.push(`${rule.reason} (claim ${claim.id}, ${claim.evidence})`);
  }

  const difficulty = toDifficulty(1 + reasons.length);
  return {
    difficulty,
    difficultyLabel: DIFFICULTY_LABELS[difficulty],
    difficultyReasons: reasons,
    productionTime:
      input.productionTime.basis === "sourced"
        ? toDuration(input.productionTime)
        : DEFAULT_PRODUCTION_TIME[difficulty],
    uncertainties,
  };
}

function unscoredReason(reason: string, linked: number, eligible: number): string {
  if (linked === 0)
    return `"${reason}" was asserted without a supporting claim, so it was not scored.`;
  if (eligible === 0)
    return `"${reason}" was asserted, but its claim does not describe that requirement, so it was not scored.`;
  return `"${reason}" was asserted only with a claim already counted for another requirement, so it was not scored.`;
}

function toDifficulty(value: number): Difficulty {
  if (value <= 1) return 1;
  if (value === 2) return 2;
  if (value === 3) return 3;
  if (value === 4) return 4;
  return 5;
}

export function toDuration(duration: VerifiedDuration): Duration {
  return { min: duration.min, max: duration.max, unit: duration.unit, basis: duration.basis };
}
