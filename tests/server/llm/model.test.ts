import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Env } from "@/server/env";
import { generateStructured, type StructuredRequest } from "@/server/llm/model";

type Attempt = MockLanguageModelV4["doGenerate"];
type Provider = "gemini" | "nvidia";

const llm = vi.hoisted(() => ({
  attempts: { gemini: [], nvidia: [] } as Record<"gemini" | "nvidia", Attempt[]>,
  calls: [] as string[],
  env: {} as Partial<Env>,
}));

vi.mock("@/server/env", () => ({ getEnv: () => llm.env }));

function mockModel(provider: Provider, modelId: string) {
  return new MockLanguageModelV4({
    doGenerate: async (options) => {
      const attempt = llm.attempts[provider].shift();
      llm.calls.push(`${provider}:${modelId}`);
      if (attempt === undefined) throw new Error(`unexpected ${provider} call`);
      return attempt(options);
    },
  });
}

vi.mock("@ai-sdk/google", () => ({
  createGoogle: () => (modelId: string) => mockModel("gemini", modelId),
}));

vi.mock("@ai-sdk/openai-compatible", () => ({
  createOpenAICompatible: () => ({ chatModel: (modelId: string) => mockModel("nvidia", modelId) }),
}));

const AppSchema = z.object({ name: z.string(), website: z.url() });
const GITHUB = { name: "GitHub", website: "https://github.com" };

function replyWith(value: unknown): Attempt {
  return async () => ({
    content: [{ type: "text", text: JSON.stringify(value) }],
    finishReason: { unified: "stop", raw: undefined },
    usage: {
      inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
      outputTokens: { total: 1, text: 1, reasoning: 0 },
    },
    warnings: [],
  });
}

function failWith(
  statusCode: number,
  extra: { headers?: Record<string, string>; body?: string } = {},
): Attempt {
  return async () => {
    throw new APICallError({
      message: `status ${statusCode}`,
      url: "https://example.invalid",
      requestBodyValues: {},
      statusCode,
      responseHeaders: extra.headers,
      responseBody: extra.body,
      isRetryable: statusCode === 429 || statusCode >= 500,
    });
  };
}

const quotaBody = (delay: string) =>
  JSON.stringify({
    error: {
      code: 429,
      details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: delay }],
    },
  });

function request(overrides: Partial<StructuredRequest<z.infer<typeof AppSchema>>> = {}) {
  return { schema: AppSchema, system: "Return the app.", prompt: "GitHub", ...overrides };
}

async function run(overrides: Partial<StructuredRequest<z.infer<typeof AppSchema>>> = {}) {
  const pending = generateStructured(request(overrides));
  await vi.runAllTimersAsync();
  return pending;
}

const warnings = () => vi.mocked(console.warn).mock.calls.map(([message]) => String(message));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  llm.attempts = { gemini: [], nvidia: [] };
  llm.calls = [];
  llm.env = {
    PRIMARY_PROVIDER: "gemini",
    GOOGLE_GENERATIVE_AI_API_KEY: "google-key",
    GEMINI_MODEL_ID: "gemini-test",
    NVIDIA_API_KEY: "nvidia-key",
    NVIDIA_MODEL_ID: "nim-test",
  };
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("generateStructured", () => {
  it("returns the validated object labelled with provider and model", async () => {
    llm.attempts.gemini = [replyWith(GITHUB)];

    expect(await run()).toEqual({
      ok: true,
      value: { object: GITHUB, model: "gemini:gemini-test" },
    });
  });

  it("retries a transient server error once on the same provider", async () => {
    llm.attempts.gemini = [failWith(503), replyWith(GITHUB)];

    expect((await run()).ok).toBe(true);
    expect(llm.calls).toEqual(["gemini:gemini-test", "gemini:gemini-test"]);
  });

  it("does not retry or fall back on a non-transient API error", async () => {
    llm.attempts.gemini = [failWith(400)];

    expect(await run()).toEqual({ ok: false, error: "failed" });
    expect(llm.calls).toEqual(["gemini:gemini-test"]);
  });

  it("fails cleanly with invalid_output and never falls back on bad structured output", async () => {
    llm.attempts.gemini = [replyWith({ name: "GitHub", website: "not a url" })];

    expect(await run()).toEqual({ ok: false, error: "invalid_output" });
    expect(llm.calls).toEqual(["gemini:gemini-test"]);
  });

  it("times out a slow model call without retrying", async () => {
    vi.useRealTimers();
    llm.attempts.gemini = [
      ({ abortSignal }) =>
        new Promise((_, reject) => {
          abortSignal?.addEventListener("abort", () => reject(abortSignal.reason));
        }),
    ];

    expect(await generateStructured(request({ timeoutMs: 20 }))).toEqual({
      ok: false,
      error: "timeout",
    });
  });
});

describe("rate limits", () => {
  it("waits out a short Retry-After on the live route and retries the same provider", async () => {
    llm.attempts.gemini = [failWith(429, { headers: { "retry-after": "2" } }), replyWith(GITHUB)];

    expect(await run()).toMatchObject({ ok: true, value: { model: "gemini:gemini-test" } });
    expect(warnings()).toContain("gemini:gemini-test rate limited; retrying in 2 s");
  });

  it("does not sit through backoff on the live route and falls back to NVIDIA instead", async () => {
    llm.attempts.gemini = [failWith(429)];
    llm.attempts.nvidia = [replyWith(GITHUB)];

    expect(await run()).toMatchObject({ ok: true, value: { model: "nvidia:nim-test" } });
    expect(llm.calls).toEqual(["gemini:gemini-test", "nvidia:nim-test"]);
  });

  it("backs off 10, 20 and 40 seconds for scripts before giving up on a provider", async () => {
    llm.attempts.gemini = [failWith(429), failWith(429), failWith(429), failWith(429)];
    llm.attempts.nvidia = [replyWith(GITHUB)];

    expect(await run({ rateLimit: "patient" })).toMatchObject({
      ok: true,
      value: { model: "nvidia:nim-test" },
    });
    expect(warnings().filter((message) => message.includes("retrying in"))).toEqual([
      "gemini:gemini-test rate limited; retrying in 10 s",
      "gemini:gemini-test rate limited; retrying in 20 s",
      "gemini:gemini-test rate limited; retrying in 40 s",
    ]);
    expect(llm.calls.filter((call) => call.startsWith("gemini"))).toHaveLength(4);
  });

  it("honors the retry delay in the error body", async () => {
    llm.attempts.gemini = [failWith(429, { body: quotaBody("31.4s") }), replyWith(GITHUB)];

    expect((await run({ rateLimit: "patient" })).ok).toBe(true);
    expect(warnings()).toContain("gemini:gemini-test rate limited; retrying in 32 s");
  });

  it("moves on at once when the provider asks for a wait beyond the budget", async () => {
    llm.attempts.gemini = [failWith(429, { body: quotaBody("16517s") })];
    llm.attempts.nvidia = [replyWith(GITHUB)];

    expect(await run({ rateLimit: "patient" })).toMatchObject({
      ok: true,
      value: { model: "nvidia:nim-test" },
    });
    expect(llm.calls).toEqual(["gemini:gemini-test", "nvidia:nim-test"]);
  });

  it("reports rate_limited when no fallback provider is configured", async () => {
    llm.env = { ...llm.env, NVIDIA_API_KEY: undefined, NVIDIA_MODEL_ID: undefined };
    llm.attempts.gemini = [failWith(429)];

    expect(await run()).toEqual({ ok: false, error: "rate_limited" });
  });

  it("reports invalid_output from the fallback without trying further", async () => {
    llm.attempts.gemini = [failWith(429)];
    llm.attempts.nvidia = [replyWith({ name: 42 })];

    expect(await run()).toEqual({ ok: false, error: "invalid_output" });
  });
});

describe("provider selection", () => {
  it("uses NVIDIA first when it is the primary provider and Gemini as the fallback", async () => {
    llm.env = { ...llm.env, PRIMARY_PROVIDER: "nvidia" };
    llm.attempts.nvidia = [failWith(429)];
    llm.attempts.gemini = [replyWith(GITHUB)];

    expect(await run()).toMatchObject({ ok: true, value: { model: "gemini:gemini-test" } });
    expect(llm.calls).toEqual(["nvidia:nim-test", "gemini:gemini-test"]);
  });

  it("uses the light Gemini model for light calls", async () => {
    llm.env = { ...llm.env, GEMINI_LIGHT_MODEL_ID: "gemini-lite" };
    llm.attempts.gemini = [replyWith(GITHUB), replyWith(GITHUB)];

    expect(await run({ role: "light" })).toMatchObject({ value: { model: "gemini:gemini-lite" } });
    expect(await run()).toMatchObject({ value: { model: "gemini:gemini-test" } });
  });
});
