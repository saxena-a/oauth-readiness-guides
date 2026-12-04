import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { generateStructured } from "@/server/llm/model";

type Attempt = MockLanguageModelV4["doGenerate"];

const llm = vi.hoisted(() => ({ attempts: [] as Attempt[], calls: 0 }));

vi.mock("@/server/env", () => ({
  getEnv: () => ({ GOOGLE_GENERATIVE_AI_API_KEY: "test-key", GEMINI_MODEL_ID: "gemini-test" }),
}));

vi.mock("@ai-sdk/google", () => ({
  createGoogle: () => () =>
    new MockLanguageModelV4({
      doGenerate: async (options) => {
        const attempt = llm.attempts[llm.calls];
        llm.calls += 1;
        if (attempt === undefined) throw new Error("unexpected model call");
        return attempt(options);
      },
    }),
}));

const AppSchema = z.object({ name: z.string(), website: z.url() });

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

function failWith(statusCode: number): Attempt {
  return async () => {
    throw new APICallError({
      message: `status ${statusCode}`,
      url: "https://generativelanguage.googleapis.com",
      requestBodyValues: {},
      statusCode,
      isRetryable: statusCode === 429 || statusCode >= 500,
    });
  };
}

function request() {
  return { schema: AppSchema, system: "Return the app.", prompt: "GitHub" };
}

beforeEach(() => {
  llm.attempts = [];
  llm.calls = 0;
});

describe("generateStructured", () => {
  it("returns the validated object and the model id", async () => {
    llm.attempts = [replyWith({ name: "GitHub", website: "https://github.com" })];

    expect(await generateStructured(request())).toEqual({
      ok: true,
      value: { object: { name: "GitHub", website: "https://github.com" }, modelId: "gemini-test" },
    });
  });

  it("retries once after a transient error", async () => {
    llm.attempts = [failWith(503), replyWith({ name: "GitHub", website: "https://github.com" })];

    const result = await generateStructured(request());

    expect(result.ok).toBe(true);
    expect(llm.calls).toBe(2);
  });

  it("gives up after the single retry", async () => {
    llm.attempts = [failWith(429), failWith(429), failWith(429)];

    expect(await generateStructured(request())).toEqual({ ok: false, error: "unavailable" });
    expect(llm.calls).toBe(2);
  });

  it("does not retry a non-transient API error", async () => {
    llm.attempts = [failWith(400), replyWith({ name: "GitHub", website: "https://github.com" })];

    expect(await generateStructured(request())).toEqual({ ok: false, error: "failed" });
    expect(llm.calls).toBe(1);
  });

  it("reports output that fails schema validation without retrying", async () => {
    llm.attempts = [replyWith({ name: "GitHub", website: "not a url" }), replyWith({})];

    expect(await generateStructured(request())).toEqual({ ok: false, error: "invalid_output" });
    expect(llm.calls).toBe(1);
  });

  it("times out a slow model call without retrying", async () => {
    llm.attempts = [
      ({ abortSignal }) =>
        new Promise((_, reject) => {
          abortSignal?.addEventListener("abort", () => reject(abortSignal.reason));
        }),
    ];

    expect(await generateStructured({ ...request(), timeoutMs: 20 })).toEqual({
      ok: false,
      error: "timeout",
    });
    expect(llm.calls).toBe(1);
  });
});
