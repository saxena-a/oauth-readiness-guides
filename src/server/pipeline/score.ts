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

const RUBRIC_RULES: ReadonlyArray<{ key: RubricKey; reason: string }> = [
  { key: "productionReview", reason: "Production requires provider review or approval" },
  { key: "businessVerification", reason: "Business, publisher or domain verification is required" },
  { key: "securityAssessment", reason: "A security assessment or paid audit is required" },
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

  for (const rule of RUBRIC_RULES) {
    const fact = input.rubric[rule.key];
    if (fact.value !== true) continue;
    const claim = input.claims.find((candidate) => fact.claimIds.includes(candidate.id));
    if (claim === undefined) {
      uncertainties.push(
        `"${rule.reason}" was asserted without a supporting claim, so it was not scored.`,
      );
      continue;
    }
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
