import { describe, expect, it } from "vitest";
import { parseEnv } from "@/server/env";

const BASE = {
  TAVILY_API_KEY: "t",
  UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "r",
};
const GEMINI = { GOOGLE_GENERATIVE_AI_API_KEY: "g", GEMINI_MODEL_ID: "gemini-flash" };
const NVIDIA = { NVIDIA_API_KEY: "n", NVIDIA_MODEL_ID: "nvidia/nemotron" };

describe("parseEnv providers", () => {
  it("defaults to Gemini as the primary provider", () => {
    expect(parseEnv({ ...BASE, ...GEMINI }).PRIMARY_PROVIDER).toBe("gemini");
  });

  it("requires Gemini settings when Gemini is primary", () => {
    expect(() => parseEnv({ ...BASE, ...NVIDIA })).toThrow(
      "Invalid or missing environment variables: GOOGLE_GENERATIVE_AI_API_KEY, GEMINI_MODEL_ID",
    );
  });

  it("runs on NVIDIA alone when it is primary", () => {
    expect(parseEnv({ ...BASE, ...NVIDIA, PRIMARY_PROVIDER: "nvidia" }).NVIDIA_MODEL_ID).toBe(
      "nvidia/nemotron",
    );
  });

  it("requires a model id once an NVIDIA key is set", () => {
    expect(() => parseEnv({ ...BASE, ...GEMINI, NVIDIA_API_KEY: "n" })).toThrow("NVIDIA_MODEL_ID");
  });

  it("rejects an unknown primary provider and never echoes values", () => {
    expect(() => parseEnv({ ...BASE, ...GEMINI, PRIMARY_PROVIDER: "openai" })).toThrow(
      "Invalid or missing environment variables: PRIMARY_PROVIDER",
    );
  });

  it("treats empty values as unset", () => {
    expect(parseEnv({ ...BASE, ...GEMINI, NVIDIA_API_KEY: "" }).NVIDIA_API_KEY).toBeUndefined();
  });
});
