import "server-only";
import path from "node:path";
import { z } from "zod";
import { err, ok, type Result } from "@/lib/result";
import { GuideSummaryViewSchema, toSummary, type GuideSummaryView } from "@/lib/guide-summary";
import { GuideSchema, type Guide } from "@/lib/schema";
import { dataPath, listJsonFiles, readJsonFile } from "./json-files";
import type { Redis } from "@upstash/redis";
import { getRedis } from "./redis";

export type StoreError = "unavailable" | "invalid_stored_guide";

const GENERATED_INDEX_KEY = "guides:index";
const SUMMARIES_KEY = "guides:summaries";

let curatedGuides: Promise<ReadonlyMap<string, Guide>> | undefined;

export async function getGuide(slug: string): Promise<Result<Guide | null, StoreError>> {
  const curated = (await loadCuratedGuides()).get(slug);
  if (curated !== undefined) return ok(curated);
  return getGeneratedGuide(slug);
}

export async function curatedSlugs(): Promise<string[]> {
  return [...(await loadCuratedGuides()).keys()];
}

export async function listGuides(): Promise<Result<GuideSummaryView[], StoreError>> {
  const curated = await loadCuratedGuides();
  const generated = await listGeneratedSummaries();
  if (!generated.ok) return generated;

  const summaries = [
    ...[...curated.values()].map(toSummary),
    ...generated.value.filter((summary) => !curated.has(summary.slug)),
  ];
  return ok(summaries.sort((a, b) => a.name.localeCompare(b.name)));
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
      .hset(SUMMARIES_KEY, { [guide.app.slug]: JSON.stringify(toSummary(parsed.data)) })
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
  const guide = parseStored(stored.value, GuideSchema);
  return guide === null ? err("invalid_stored_guide") : ok(guide);
}

async function listGeneratedSummaries(): Promise<Result<GuideSummaryView[], StoreError>> {
  const index = await redisCall((redis) =>
    Promise.all([redis.smembers(GENERATED_INDEX_KEY), redis.hgetall(SUMMARIES_KEY)]),
  );
  if (!index.ok) return index;
  const [slugs, rawHash] = index.value;
  const stored = hashEntries(rawHash);

  const summaries: GuideSummaryView[] = [];
  const missing: string[] = [];
  for (const slug of slugs) {
    const summary = parseStored(stored.get(slug), GuideSummaryViewSchema);
    if (summary === null) missing.push(slug);
    else summaries.push(summary);
  }
  if (missing.length === 0) return ok(summaries);

  const backfilled = await backfillSummaries(missing);
  return backfilled.ok ? ok([...summaries, ...backfilled.value]) : backfilled;
}

// Guides saved before summaries were indexed get their summary written on first listing.
async function backfillSummaries(slugs: string[]): Promise<Result<GuideSummaryView[], StoreError>> {
  const stored = await redisCall((redis) => redis.mget<(string | null)[]>(...slugs.map(guideKey)));
  if (!stored.ok) return stored;

  const summaries = stored.value.flatMap((value, index) => {
    const guide = parseStored(value, GuideSchema);
    if (guide === null) {
      if (value !== null) console.error(`stored guide ${slugs[index] ?? "?"} is invalid`);
      return [];
    }
    return [toSummary(guide)];
  });
  if (summaries.length === 0) return ok([]);

  const written = await redisCall((redis) =>
    redis.hset(
      SUMMARIES_KEY,
      Object.fromEntries(summaries.map((summary) => [summary.slug, JSON.stringify(summary)])),
    ),
  );
  return written.ok ? ok(summaries) : written;
}

const FlatHashSchema = z.array(z.string());
const ObjectHashSchema = z.record(z.string(), z.string());

// Without automatic deserialization Upstash returns HGETALL as a flat
// [field, value, field, value] array; other clients return an object.
export function hashEntries(raw: unknown): ReadonlyMap<string, string> {
  const flat = FlatHashSchema.safeParse(raw);
  if (flat.success) {
    const entries = new Map<string, string>();
    for (let index = 0; index + 1 < flat.data.length; index += 2) {
      const field = flat.data[index];
      const value = flat.data[index + 1];
      if (field !== undefined && value !== undefined) entries.set(field, value);
    }
    return entries;
  }
  const object = ObjectHashSchema.safeParse(raw);
  return new Map(object.success ? Object.entries(object.data) : []);
}

function parseStored<T>(value: string | null | undefined, schema: z.ZodType<T>): T | null {
  if (value === null || value === undefined) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(value));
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
