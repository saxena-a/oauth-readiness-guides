import "server-only";
import path from "node:path";
import { err, ok, type Result } from "@/lib/result";
import { GuideSchema, type Guide } from "@/lib/schema";
import { dataPath, listJsonFiles, readJsonFile } from "./json-files";
import type { Redis } from "@upstash/redis";
import { getRedis } from "./redis";

export type StoreError = "unavailable" | "invalid_stored_guide";

export type GuideSummary = Pick<Guide["summary"], "verdict" | "difficulty" | "difficultyLabel"> & {
  slug: string;
  name: string;
  mode: Guide["meta"]["mode"];
  generatedAt: string;
  humanVerified: boolean;
};

const GENERATED_INDEX_KEY = "guides:index";

let curatedGuides: Promise<ReadonlyMap<string, Guide>> | undefined;

export async function getGuide(slug: string): Promise<Result<Guide | null, StoreError>> {
  const curated = (await loadCuratedGuides()).get(slug);
  if (curated !== undefined) return ok(curated);
  return getGeneratedGuide(slug);
}

export async function listGuides(): Promise<Result<GuideSummary[], StoreError>> {
  const curated = await loadCuratedGuides();
  const generated = await listGeneratedGuides();
  if (!generated.ok) return generated;

  const guides = [
    ...curated.values(),
    ...generated.value.filter((guide) => !curated.has(guide.app.slug)),
  ];
  return ok(guides.map(toSummary).sort((a, b) => a.name.localeCompare(b.name)));
}

export async function saveGeneratedGuide(guide: Guide): Promise<Result<void, StoreError>> {
  const parsed = GuideSchema.safeParse(guide);
  if (!parsed.success) return err("invalid_stored_guide");
  const redis = getRedis();
  try {
    await redis
      .multi()
      .set(guideKey(guide.app.slug), JSON.stringify(parsed.data))
      .sadd(GENERATED_INDEX_KEY, guide.app.slug)
      .exec();
    return ok(undefined);
  } catch (error) {
    console.error("guide save failed", error);
    return err("unavailable");
  }
}

function loadCuratedGuides(): Promise<ReadonlyMap<string, Guide>> {
  curatedGuides ??= readCuratedGuides();
  return curatedGuides;
}

async function readCuratedGuides(): Promise<ReadonlyMap<string, Guide>> {
  const files = await listJsonFiles(dataPath("guides"));
  const guides = new Map<string, Guide>();
  for (const file of files) {
    const guide = await readJsonFile(file, GuideSchema);
    if (guide === null) continue;
    if (path.basename(file, ".json") !== guide.app.slug) {
      throw new Error(`Curated guide ${file} declares slug ${guide.app.slug}`);
    }
    guides.set(guide.app.slug, guide);
  }
  return guides;
}

async function getGeneratedGuide(slug: string): Promise<Result<Guide | null, StoreError>> {
  const stored = await redisCall((redis) => redis.get<string>(guideKey(slug)));
  if (!stored.ok) return stored;
  if (stored.value === null) return ok(null);
  const guide = parseStoredGuide(stored.value);
  return guide === null ? err("invalid_stored_guide") : ok(guide);
}

async function listGeneratedGuides(): Promise<Result<Guide[], StoreError>> {
  const slugs = await redisCall((redis) => redis.smembers(GENERATED_INDEX_KEY));
  if (!slugs.ok) return slugs;
  if (slugs.value.length === 0) return ok([]);

  const stored = await redisCall((redis) =>
    redis.mget<(string | null)[]>(...slugs.value.map(guideKey)),
  );
  if (!stored.ok) return stored;
  return ok(
    stored.value.flatMap((value, index) => {
      if (value === null) return [];
      const guide = parseStoredGuide(value);
      if (guide === null) console.error(`stored guide ${slugs.value[index] ?? "?"} is invalid`);
      return guide === null ? [] : [guide];
    }),
  );
}

function parseStoredGuide(value: string): Guide | null {
  try {
    const parsed = GuideSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// Building the client stays outside the try: a misconfigured environment is a
// programmer error and must surface, not be reported as an outage.
async function redisCall<T>(call: (redis: Redis) => Promise<T>): Promise<Result<T, StoreError>> {
  const redis = getRedis();
  try {
    return ok(await call(redis));
  } catch (error) {
    console.error("redis call failed", error);
    return err("unavailable");
  }
}

function guideKey(slug: string): string {
  return `guide:${slug}`;
}

function toSummary(guide: Guide): GuideSummary {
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
