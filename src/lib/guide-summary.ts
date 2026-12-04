import type { Guide } from "./schema";

export type GuideSummaryView = Pick<
  Guide["summary"],
  "verdict" | "difficulty" | "difficultyLabel"
> & {
  slug: string;
  name: string;
  mode: Guide["meta"]["mode"];
  generatedAt: string;
  humanVerified: boolean;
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
  };
}
