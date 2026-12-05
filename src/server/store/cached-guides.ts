import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import type { GuideSummaryView } from "@/lib/guide-summary";
import type { Result } from "@/lib/result";
import type { Guide } from "@/lib/schema";
import { getGuide, listGuides, type StoreError } from "./guides";

const LIST_TAG = "guides";
const guideTag = (slug: string) => `guide:${slug}`;

// A saved guide never changes, so it is kept until a new guide replaces it. A miss
// or a storage error lasts one second: a guide that was just generated is never
// hidden behind a cached "not found", and an outage is not pinned.
const SHORT_LIVED = { stale: 0, revalidate: 1, expire: 1 };

export async function readGuide(slug: string): Promise<Result<Guide | null, StoreError>> {
  "use cache";
  cacheTag(guideTag(slug));
  const guide = await getGuide(slug);
  if (guide.ok && guide.value !== null) cacheLife("max");
  else cacheLife(SHORT_LIVED);
  return guide;
}

export async function readGuideList(): Promise<Result<GuideSummaryView[], StoreError>> {
  "use cache";
  cacheTag(LIST_TAG);
  const guides = await listGuides();
  if (guides.ok) cacheLife("minutes");
  else cacheLife(SHORT_LIVED);
  return guides;
}

// Called by route handlers once a new guide is saved.
export function guideSaved(slug: string): void {
  revalidateTag(LIST_TAG, { expire: 0 });
  revalidateTag(guideTag(slug), { expire: 0 });
}
