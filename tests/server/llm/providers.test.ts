import { describe, expect, it } from "vitest";
import { selectModels } from "@/server/llm/providers";

const BOTH = {
  PRIMARY_PROVIDER: "gemini",
  GOOGLE_GENERATIVE_AI_API_KEY: "g",
  GEMINI_MODEL_ID: "gemini-flash",
  NVIDIA_API_KEY: "n",
  NVIDIA_MODEL_ID: "nvidia/nemotron",
} as const;

describe("selectModels", () => {
  it("orders Gemini first by default with NVIDIA as the fallback", () => {
    expect(selectModels(BOTH, "standard")).toEqual([
      { provider: "gemini", modelId: "gemini-flash" },
      { provider: "nvidia", modelId: "nvidia/nemotron" },
    ]);
  });

  it("orders NVIDIA first when it is the primary provider", () => {
    expect(selectModels({ ...BOTH, PRIMARY_PROVIDER: "nvidia" }, "standard")).toEqual([
      { provider: "nvidia", modelId: "nvidia/nemotron" },
      { provider: "gemini", modelId: "gemini-flash" },
    ]);
  });

  it("uses the light Gemini model for light calls and falls back to the main model", () => {
    expect(selectModels({ ...BOTH, GEMINI_LIGHT_MODEL_ID: "gemini-lite" }, "light")[0]).toEqual({
      provider: "gemini",
      modelId: "gemini-lite",
    });
    expect(selectModels(BOTH, "light")[0]).toEqual({ provider: "gemini", modelId: "gemini-flash" });
  });

  it("leaves NVIDIA out unless its key is set", () => {
    expect(selectModels({ ...BOTH, NVIDIA_API_KEY: undefined }, "standard")).toEqual([
      { provider: "gemini", modelId: "gemini-flash" },
    ]);
  });
});
