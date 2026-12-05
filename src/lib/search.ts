import type { GuideSummaryView } from "./guide-summary";

const MAX_RESULTS = 8;

// Prefix matches on the name beat word-start matches, which beat matches anywhere.
export function rankGuides(
  guides: readonly GuideSummaryView[],
  query: string,
  limit = MAX_RESULTS,
): GuideSummaryView[] {
  const needle = normalize(query);
  if (needle === "") return guides.slice(0, limit);
  return guides
    .map((guide) => ({ guide, score: matchScore(guide, needle) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.guide.name.localeCompare(b.guide.name))
    .slice(0, limit)
    .map((entry) => entry.guide);
}

function matchScore(guide: GuideSummaryView, needle: string): number {
  const name = normalize(guide.name);
  const slug = guide.slug;
  if (name === needle || slug === needle) return 4;
  if (name.startsWith(needle) || slug.startsWith(needle)) return 3;
  if (name.split(" ").some((word) => word.startsWith(needle))) return 2;
  if (name.includes(needle) || slug.includes(needle.replace(/\s+/g, "-"))) return 1;
  return 0;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
