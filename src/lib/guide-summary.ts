import type { Claim, Duration, Evidence, Guide } from "./schema";

export type EvidenceCounts = Record<Evidence, number>;

export type GuideSummaryView = Pick<
  Guide["summary"],
  "verdict" | "difficulty" | "difficultyLabel"
> & {
  slug: string;
  name: string;
  mode: Guide["meta"]["mode"];
  generatedAt: string;
  humanVerified: boolean;
  devTime: Duration;
  productionTime: Duration;
  evidence: EvidenceCounts;
};

export function toSummary(guide: Guide): GuideSummaryView {
  return {
    slug: guide.app.slug,
    name: guide.app.name,
    verdict: guide.summary.verdict,
    difficulty: guide.summary.difficulty,
    difficultyLabel: guide.summary.difficultyLabel,
    mode: guide.meta.mode,
    generatedAt: guide.meta.generatedAt,
    humanVerified: guide.meta.humanVerified,
    devTime: guide.summary.devTime,
    productionTime: guide.summary.productionTime,
    evidence: countEvidence(guide.claims),
  };
}

export function countEvidence(claims: readonly Claim[]): EvidenceCounts {
  const counts: EvidenceCounts = { tested: 0, sourced: 0, unverified: 0 };
  for (const claim of claims) counts[claim.evidence] += 1;
  return counts;
}
