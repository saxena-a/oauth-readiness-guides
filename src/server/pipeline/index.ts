import "server-only";
import type { PipelineEvent, PipelineStage } from "@/lib/pipeline-events";
import type { Result } from "@/lib/result";
import { GuideSchema, type Guide } from "@/lib/schema";
import type { RateLimitPolicy } from "@/server/llm/retry";
import { normalizeAppInput, type AppInput, type AppInputError } from "@/lib/slug";
import { getGuide, saveGeneratedGuide } from "@/server/store/guides";
import { acquireLock, releaseLock } from "@/server/store/lock";
import { loadVerificationRecord } from "@/server/store/verification";
import { fetchFindingSources } from "./finding-sources";
import { confirmImages, findDocImages } from "./doc-images";
import { extractGuide } from "./extract";
import { planProbes, startProbes, type ProbeOutcome } from "./probe";
import { researchApp } from "./research";
import { resolveApp } from "./resolve";
import { scoreGuide, toDuration } from "./score";
import type { ResearchSource } from "./types";
import { findInvariantViolations, verifyExtraction } from "./verify";

const INPUT_MESSAGES: Record<AppInputError, string> = {
  empty: "Enter an app name or website.",
  too_long: "Keep the app name or website under 200 characters.",
  invalid_url: "That website address is not a public https URL.",
  no_slug: "That name has no letters or digits to work with.",
};

const MESSAGES = {
  storage: "Guide storage is unavailable. Try again shortly.",
  busy: "This guide is already being generated. Try again in a minute.",
  resolve: "Could not identify that app. Try its official name or website.",
  research: "Could not find official documentation for that app.",
  extract: "Could not write a guide from the documentation found.",
  save: "Could not save the guide.",
  modelBusy: "The AI providers are at capacity right now. Try again in a few minutes.",
  unexpected: "Generation failed unexpectedly.",
} as const;

export type PipelineOptions = {
  mode: Guide["meta"]["mode"];
  save: (guide: Guide) => Promise<Result<void, string>>;
  // Seeding regenerates guides that already exist; the web flow returns them.
  reuseExisting: boolean;
  rateLimit: RateLimitPolicy;
};

const WEB_OPTIONS: PipelineOptions = {
  mode: "generated",
  save: saveGeneratedGuide,
  reuseExisting: true,
  rateLimit: "interactive",
};

export async function* runPipeline(
  rawInput: string,
  options: PipelineOptions = WEB_OPTIONS,
): AsyncGenerator<PipelineEvent> {
  yield stage("resolve", "start", "Reading input");
  const input = normalizeAppInput(rawInput);
  if (!input.ok) return yield* fail("resolve", INPUT_MESSAGES[input.error]);

  const slug = input.value.slug;
  if (options.reuseExisting) {
    const existing = await getGuide(slug);
    if (!existing.ok) return yield* fail("resolve", MESSAGES.storage);
    if (existing.value !== null) return yield* alreadyExists(slug);
  }

  const lock = await acquireLock(slug);
  if (!lock.ok) return yield* fail("resolve", MESSAGES.storage);
  if (lock.value === null) return yield* fail("resolve", MESSAGES.busy);

  try {
    if (options.reuseExisting) {
      // Another run may have saved this guide between the first check and the lock.
      const saved = await getGuide(slug);
      if (!saved.ok) return yield* fail("resolve", MESSAGES.storage);
      if (saved.value !== null) return yield* alreadyExists(slug);
    }

    yield* generate(input.value, options);
  } catch (error) {
    console.error("pipeline failed", error);
    yield { type: "error", message: MESSAGES.unexpected };
  } finally {
    await releaseLock(lock.value);
  }
}

async function* generate(input: AppInput, options: PipelineOptions): AsyncGenerator<PipelineEvent> {
  const now = () => new Date().toISOString();

  const app = await resolveApp(input, options.rateLimit);
  if (!app.ok) {
    const message = app.error === "model_busy" ? MESSAGES.modelBusy : MESSAGES.resolve;
    return yield* fail("resolve", message, app.error);
  }
  yield stage("resolve", "done", `${app.value.name} (${app.value.website})`);

  yield stage("research", "start", "Searching documentation");
  const sources = await researchApp(app.value);
  if (!sources.ok) return yield* fail("research", MESSAGES.research, sources.error);
  for (const source of sources.value)
    yield { type: "source", url: source.url, title: source.title };
  const imageCandidates = await findDocImages(sources.value);
  yield stage(
    "research",
    "done",
    `${sources.value.length} official pages, ${imageCandidates.length} screenshots`,
  );

  yield stage("extract", "start", "Reading sources");
  const extracted = await extractGuide(
    app.value,
    sources.value,
    imageCandidates,
    options.rateLimit,
  );
  if (!extracted.ok) {
    const message = extracted.error === "model_busy" ? MESSAGES.modelBusy : MESSAGES.extract;
    return yield* fail("extract", message, extracted.error);
  }
  const { extraction, model } = extracted.value;
  yield stage("extract", "done", `${extraction.claims.length} claims extracted`);

  yield stage("probe", "start", "Checking endpoints");
  const chosenImageIds = new Set(
    [...extraction.devTrack, ...extraction.productionTrack].flatMap((step) => step.imageIds),
  );
  const confirming = confirmImages(imageCandidates.filter((image) => chosenImageIds.has(image.id)));
  const outcomes: ProbeOutcome[] = [];
  const plan = planProbes(app.value, extraction, sources.value);
  for await (const outcome of inCompletionOrder(startProbes(plan, now))) {
    outcomes.push(outcome);
    const { name, ok, observation } = outcome.probe;
    yield { type: "probe", name, ok, observation };
  }
  const passed = outcomes.filter((outcome) => outcome.probe.ok).length;
  yield stage("probe", "done", `${passed} of ${outcomes.length} probes succeeded`);

  yield stage("verify", "start", "Matching quotes to sources");
  const probes = outcomes.map((outcome) => outcome.probe);
  const record = await loadVerificationRecord(app.value.slug);
  const recordPages = await fetchFindingSources(record, sources.value);
  const knownIds = new Set(sources.value.map((source) => source.id));
  const allSources = [...sources.value, ...recordPages.filter((page) => !knownIds.has(page.id))];
  const verified = verifyExtraction({
    slug: app.value.slug,
    extraction,
    sources: allSources,
    recordPages,
    probes,
    images: await confirming,
    record,
    now: now(),
  });
  yield stage("verify", "done", evidenceSummary(verified.claims));

  yield stage("score", "start", "Scoring difficulty");
  const score = scoreGuide({
    rubric: verified.rubric,
    claims: verified.claims,
    productionTime: verified.productionTime,
  });
  yield stage("score", "done", `${score.difficulty} ${score.difficultyLabel}`);

  yield stage("save", "start", "Saving guide");
  const guide = GuideSchema.safeParse({
    version: 1,
    app: {
      name: app.value.name,
      slug: app.value.slug,
      website: app.value.website,
      developerDocsUrl: verified.developerDocsUrl,
    },
    summary: {
      verdict: verified.verdict || "No verdict could be written from the sources found.",
      difficulty: score.difficulty,
      difficultyLabel: score.difficultyLabel,
      difficultyReasons: score.difficultyReasons,
      devTime: toDuration(verified.devTime),
      productionTime: score.productionTime,
      reviewRequired: verified.rubric.productionReview.value,
      composioManaged: composioFinding(outcomes),
    },
    oauth: verified.oauth,
    devTrack: verified.devTrack,
    productionTrack: verified.productionTrack,
    requirements: verified.requirements,
    gotchas: verified.gotchas,
    uncertainties: [...new Set([...verified.uncertainties, ...score.uncertainties])],
    claims: verified.claims,
    sources: publicSources(allSources),
    images: verified.images,
    composio: outcomes.find((outcome) => outcome.composio !== undefined)?.composio ?? null,
    probes,
    meta: {
      mode: options.mode,
      generatedAt: now(),
      model,
      humanVerified: verified.humanVerified,
    },
  } satisfies Guide);
  if (!guide.success) {
    console.error("assembled guide is invalid", guide.error.issues);
    return yield* fail("save", MESSAGES.save);
  }
  const violations = findInvariantViolations(guide.data);
  if (violations.length > 0) {
    console.error("assembled guide breaks invariants", violations);
    return yield* fail("save", MESSAGES.save);
  }

  const save = await options.save(guide.data);
  if (!save.ok) return yield* fail("save", MESSAGES.save, save.error);
  yield stage("save", "done", `Saved ${app.value.slug}`);
  yield { type: "done", slug: app.value.slug };
}

function stage(
  name: PipelineStage,
  status: "start" | "done" | "error",
  detail: string,
): PipelineEvent {
  return { type: "stage", stage: name, status, detail };
}

// Users get a short message; the internal cause is logged for operators only.
function* fail(name: PipelineStage, message: string, cause?: string): Generator<PipelineEvent> {
  if (cause !== undefined) console.error(`pipeline stage ${name} failed: ${cause}`);
  yield stage(name, "error", message);
  yield { type: "error", message };
}

function* alreadyExists(slug: string): Generator<PipelineEvent> {
  yield stage("resolve", "done", "Guide already exists");
  yield { type: "done", slug };
}

async function* inCompletionOrder<T>(promises: readonly Promise<T>[]): AsyncGenerator<T> {
  const pending = new Map(
    promises.map((promise, index) => [index, promise.then((value) => ({ index, value }))]),
  );
  while (pending.size > 0) {
    const settled = await Promise.race(pending.values());
    pending.delete(settled.index);
    yield settled.value;
  }
}

function evidenceSummary(claims: Guide["claims"]): string {
  const count = (evidence: Guide["claims"][number]["evidence"]) =>
    claims.filter((claim) => claim.evidence === evidence).length;
  return `${count("tested")} tested, ${count("sourced")} sourced, ${count("unverified")} unverified`;
}

function composioFinding(outcomes: readonly ProbeOutcome[]): boolean | null {
  return outcomes.find((outcome) => outcome.composioManaged !== undefined)?.composioManaged ?? null;
}

function publicSources(sources: readonly ResearchSource[]): Guide["sources"] {
  return sources.map(({ id, url, title, kind }) => ({ id, url, title, kind }));
}
