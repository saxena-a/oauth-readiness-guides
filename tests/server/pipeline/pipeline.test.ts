import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PipelineEvent } from "@/lib/pipeline-events";
import { ok, err } from "@/lib/result";
import { GuideSchema, type Guide } from "@/lib/schema";
import { generateStructured } from "@/server/llm/model";
import { safeFetch } from "@/server/net/safe-fetch";
import { runPipeline } from "@/server/pipeline";
import { EXTRACT_SYSTEM_PROMPT } from "@/server/pipeline/extract";
import { findInvariantViolations } from "@/server/pipeline/verify";
import { searchWeb } from "@/server/search/tavily";
import { getGuide, saveGeneratedGuide } from "@/server/store/guides";
import { acquireLock, releaseLock } from "@/server/store/lock";
import fixture from "../../fixtures/guide.json";
import { extraction, SOURCES } from "./fixtures";

vi.mock("@/server/env", () => ({ getEnv: () => ({ COMPOSIO_API_KEY: undefined }) }));
vi.mock("@/server/search/tavily", () => ({ searchWeb: vi.fn() }));
vi.mock("@/server/llm/model", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/llm/model")>()),
  generateStructured: vi.fn(),
}));
vi.mock("@/server/net/safe-fetch", () => ({ safeFetch: vi.fn() }));
vi.mock("@/server/store/guides", () => ({ getGuide: vi.fn(), saveGeneratedGuide: vi.fn() }));
vi.mock("@/server/store/lock", () => ({ acquireLock: vi.fn(), releaseLock: vi.fn() }));
vi.mock("@/server/store/verification", () => ({ loadVerificationRecord: vi.fn(async () => null) }));

const LOCK = { key: "lock:linear", token: "token" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getGuide).mockResolvedValue(ok(null));
  vi.mocked(acquireLock).mockResolvedValue(ok(LOCK));
  vi.mocked(releaseLock).mockResolvedValue(ok(undefined));
  vi.mocked(saveGeneratedGuide).mockResolvedValue(ok(undefined));
  vi.mocked(searchWeb).mockResolvedValue(
    ok(
      SOURCES.map((source, index) => ({
        title: source.title,
        url: source.url,
        snippet: source.text.slice(0, 50),
        score: 1 - index / 10,
        rawContent: source.text,
      })),
    ),
  );
  vi.mocked(generateStructured).mockImplementation(async (request) => {
    const output =
      request.system === EXTRACT_SYSTEM_PROMPT
        ? extraction()
        : {
            name: "Linear",
            website: "https://linear.app",
            developerDomain: "developers.linear.app",
          };
    return ok({ object: request.schema.parse(output), model: "gemini:gemini-test" });
  });
  vi.mocked(safeFetch).mockImplementation(async (url) => {
    const status = url.includes("/oauth/authorize?") ? 400 : url.includes("openid") ? 404 : 200;
    return ok({ url, status, contentType: "text/html", body: "<p>Invalid client_id</p>" });
  });
});

async function collect(input: string): Promise<PipelineEvent[]> {
  const events: PipelineEvent[] = [];
  for await (const event of runPipeline(input)) events.push(event);
  return events;
}

function stages(events: PipelineEvent[]): string[] {
  return events.flatMap((event) =>
    event.type === "stage" ? [`${event.stage}:${event.status}`] : [],
  );
}

function savedGuide(): Guide {
  const guide = vi.mocked(saveGeneratedGuide).mock.calls[0]?.[0];
  if (guide === undefined) throw new Error("no guide was saved");
  return guide;
}

describe("runPipeline", () => {
  it("emits every stage in order, streams sources and probes, saves and finishes", async () => {
    const events = await collect("Linear");

    expect(stages(events)).toEqual([
      "resolve:start",
      "resolve:done",
      "research:start",
      "research:done",
      "extract:start",
      "extract:done",
      "probe:start",
      "probe:done",
      "verify:start",
      "verify:done",
      "score:start",
      "score:done",
      "save:start",
      "save:done",
    ]);
    // Only official documentation is used; the third-party result is dropped.
    expect(events.filter((event) => event.type === "source")).toEqual([
      { type: "source", url: SOURCES[0]?.url, title: SOURCES[0]?.title },
    ]);
    expect(vi.mocked(searchWeb).mock.calls.at(-1)?.[0].includeDomains).toEqual([
      "linear.app",
      "developers.linear.app",
    ]);
    expect(
      events.filter((event) => event.type === "probe").map((event) => event.type),
    ).toHaveLength(3);
    expect(events.at(-1)).toEqual({ type: "done", slug: "linear" });

    const researchDone = events.findIndex(
      (event) => event.type === "stage" && event.stage === "research" && event.status === "done",
    );
    const firstSource = events.findIndex((event) => event.type === "source");
    expect(firstSource).toBeLessThan(researchDone);

    expect(releaseLock).toHaveBeenCalledExactlyOnceWith(LOCK);
  });

  it("saves a schema-valid guide that meets every invariant", async () => {
    await collect("Linear");
    const guide = savedGuide();

    expect(GuideSchema.safeParse(guide).success).toBe(true);
    expect(findInvariantViolations(guide)).toEqual([]);
    expect(guide.meta).toMatchObject({
      mode: "generated",
      model: "gemini:gemini-test",
      humanVerified: false,
    });
    expect(guide.oauth.authorizeUrl).toBe("https://linear.app/oauth/authorize");
    expect(guide.claims.find((claim) => claim.id === "c-2")).toMatchObject({
      evidence: "tested",
      testedBy: "probe",
    });
  });

  it("returns an existing guide immediately without locking or generating", async () => {
    vi.mocked(getGuide).mockResolvedValue(ok(GuideSchema.parse(fixture)));

    const events = await collect("GitHub");

    expect(stages(events)).toEqual(["resolve:start", "resolve:done"]);
    expect(events.at(-1)).toEqual({ type: "done", slug: "github" });
    expect(acquireLock).not.toHaveBeenCalled();
    expect(searchWeb).not.toHaveBeenCalled();
  });

  it("rechecks storage after taking the lock so a finished concurrent run is reused", async () => {
    vi.mocked(getGuide)
      .mockResolvedValueOnce(ok(null))
      .mockResolvedValueOnce(ok(GuideSchema.parse(fixture)));

    const events = await collect("Linear");

    expect(events.at(-1)).toEqual({ type: "done", slug: "linear" });
    expect(searchWeb).not.toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalledOnce();
  });

  it("refuses to run while another generation holds the lock", async () => {
    vi.mocked(acquireLock).mockResolvedValue(ok(null));

    const events = await collect("Linear");

    expect(events.at(-1)).toEqual({
      type: "error",
      message: "This guide is already being generated. Try again in a minute.",
    });
    expect(searchWeb).not.toHaveBeenCalled();
    expect(releaseLock).not.toHaveBeenCalled();
  });

  it("rejects invalid input before touching storage", async () => {
    const events = await collect("   ");

    expect(events).toEqual([
      { type: "stage", stage: "resolve", status: "start", detail: "Reading input" },
      { type: "stage", stage: "resolve", status: "error", detail: "Enter an app name or website." },
      { type: "error", message: "Enter an app name or website." },
    ]);
    expect(getGuide).not.toHaveBeenCalled();
  });
});

describe("runPipeline options", () => {
  it("regenerates an existing guide in curated mode through a custom save", async () => {
    vi.mocked(getGuide).mockResolvedValue(ok(GuideSchema.parse(fixture)));
    const saved: Guide[] = [];

    const events: PipelineEvent[] = [];
    for await (const event of runPipeline("Linear", {
      mode: "curated",
      reuseExisting: false,
      rateLimit: "patient",
      save: async (guide) => {
        saved.push(guide);
        return ok(undefined);
      },
    })) {
      events.push(event);
    }

    expect(events.at(-1)).toEqual({ type: "done", slug: "linear" });
    expect(getGuide).not.toHaveBeenCalled();
    expect(saveGeneratedGuide).not.toHaveBeenCalled();
    expect(saved).toHaveLength(1);
    expect(saved[0]?.meta.mode).toBe("curated");
    expect(vi.mocked(generateStructured).mock.calls.map(([request]) => request.rateLimit)).toEqual([
      "patient",
      "patient",
    ]);
    expect(vi.mocked(generateStructured).mock.calls[0]?.[0].role).toBe("light");
    expect(vi.mocked(generateStructured).mock.calls[1]?.[0].timeoutMs).toBe(240_000);
    expect(releaseLock).toHaveBeenCalledExactlyOnceWith(LOCK);
  });
});

describe("runPipeline failures", () => {
  it("releases the lock and saves nothing when the model fails", async () => {
    vi.mocked(generateStructured).mockImplementation(async (request) =>
      request.system === EXTRACT_SYSTEM_PROMPT
        ? err("unavailable")
        : ok({
            object: request.schema.parse({
              name: "Linear",
              website: "https://linear.app",
              developerDomain: null,
            }),
            model: "gemini:gemini-test",
          }),
    );

    const events = await collect("Linear");

    expect(stages(events).at(-1)).toBe("extract:error");
    expect(events.at(-1)).toEqual({
      type: "error",
      message: "The AI providers are at capacity right now. Try again in a few minutes.",
    });
    expect(saveGeneratedGuide).not.toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalledExactlyOnceWith(LOCK);
  });

  it("says the guide could not be written when the model output is invalid", async () => {
    vi.mocked(generateStructured).mockImplementation(async (request) =>
      request.system === EXTRACT_SYSTEM_PROMPT
        ? err("invalid_output")
        : ok({
            object: request.schema.parse({
              name: "Linear",
              website: "https://linear.app",
              developerDomain: null,
            }),
            model: "gemini:gemini-test",
          }),
    );

    const events = await collect("Linear");

    expect(events.at(-1)).toEqual({
      type: "error",
      message: "Could not write a guide from the documentation found.",
    });
  });

  it("releases the lock and saves nothing when a stage throws", async () => {
    vi.mocked(searchWeb).mockRejectedValue(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const events = await collect("Linear");

    expect(events.at(-1)).toEqual({ type: "error", message: "Generation failed unexpectedly." });
    expect(saveGeneratedGuide).not.toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalledExactlyOnceWith(LOCK);
  });

  it("releases the lock and saves nothing when the client stops reading", async () => {
    const run = runPipeline("Linear");
    for await (const event of run) {
      if (event.type === "source") break;
    }

    expect(saveGeneratedGuide).not.toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalledExactlyOnceWith(LOCK);
  });

  it("releases the lock and reports an error when saving fails", async () => {
    vi.mocked(saveGeneratedGuide).mockResolvedValue(err("unavailable"));

    const events = await collect("Linear");

    expect(stages(events).at(-1)).toBe("save:error");
    expect(events.some((event) => event.type === "done")).toBe(false);
    expect(releaseLock).toHaveBeenCalledExactlyOnceWith(LOCK);
  });

  it("stops at resolve when search is down", async () => {
    vi.mocked(searchWeb).mockResolvedValue(err("timeout"));

    const events = await collect("Linear");

    expect(stages(events).at(-1)).toBe("resolve:error");
    expect(saveGeneratedGuide).not.toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalledOnce();
  });

  it("stops at research when every research query fails", async () => {
    const resolveResults = await searchWeb({ query: "seed" });
    vi.mocked(searchWeb)
      .mockReset()
      .mockResolvedValueOnce(resolveResults)
      .mockResolvedValue(err("timeout"));

    const events = await collect("Linear");

    expect(stages(events).slice(-2)).toEqual(["research:start", "research:error"]);
    expect(saveGeneratedGuide).not.toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalledOnce();
  });
});
