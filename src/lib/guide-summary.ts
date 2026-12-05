import { z } from "zod";
import {
  DifficultyLabelSchema,
  DifficultySchema,
  DurationSchema,
  GuideMetaSchema,
  type Claim,
  type Evidence,
  type Guide,
} from "./schema";

export type EvidenceCounts = Record<Evidence, number>;

const count = z.number().int().nonnegative();

// Stored next to each generated guide so listing never loads whole guides.
export const GuideSummaryViewSchema = z.strictObject({
  slug: z.string(),
  name: z.string(),
  verdict: z.string(),
  difficulty: DifficultySchema,
  difficultyLabel: DifficultyLabelSchema,
  mode: GuideMetaSchema.shape.mode,
  generatedAt: z.string(),
  humanVerified: z.boolean(),
  devTime: DurationSchema,
  productionTime: DurationSchema,
  evidence: z.strictObject({ tested: count, sourced: count, unverified: count }),
});

export type GuideSummaryView = z.infer<typeof GuideSummaryViewSchema>;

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
