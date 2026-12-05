import "server-only";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import type { Env } from "@/server/env";

export type Provider = "gemini" | "nvidia";

// "light" is for small calls such as resolving an app's identity.
export type ModelRole = "light" | "standard";

export type ModelChoice = { provider: Provider; modelId: string };

type ProviderEnv = Pick<
  Env,
  | "PRIMARY_PROVIDER"
  | "GOOGLE_GENERATIVE_AI_API_KEY"
  | "GEMINI_MODEL_ID"
  | "GEMINI_LIGHT_MODEL_ID"
  | "NVIDIA_API_KEY"
  | "NVIDIA_MODEL_ID"
>;

const NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";

export function selectModels(env: ProviderEnv, role: ModelRole): ModelChoice[] {
  const gemini = geminiChoice(env, role);
  const nvidia = nvidiaChoice(env);
  const ordered = env.PRIMARY_PROVIDER === "nvidia" ? [nvidia, gemini] : [gemini, nvidia];
  return ordered.filter((choice): choice is ModelChoice => choice !== null);
}

export function modelLabel(choice: ModelChoice): string {
  return `${choice.provider}:${choice.modelId}`;
}

export function languageModel(env: ProviderEnv, choice: ModelChoice): LanguageModel {
  if (choice.provider === "gemini") {
    return createGoogle({ apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY })(choice.modelId);
  }
  const nim = createOpenAICompatible({
    name: "nvidia",
    baseURL: NVIDIA_BASE_URL,
    apiKey: env.NVIDIA_API_KEY,
    // NIM accepts response_format json_schema; output is still validated against the Zod schema.
    supportsStructuredOutputs: true,
  });
  return nim.chatModel(choice.modelId);
}

function geminiChoice(env: ProviderEnv, role: ModelRole): ModelChoice | null {
  if (env.GOOGLE_GENERATIVE_AI_API_KEY === undefined || env.GEMINI_MODEL_ID === undefined) {
    return null;
  }
  const modelId =
    role === "light" ? (env.GEMINI_LIGHT_MODEL_ID ?? env.GEMINI_MODEL_ID) : env.GEMINI_MODEL_ID;
  return { provider: "gemini", modelId };
}

function nvidiaChoice(env: ProviderEnv): ModelChoice | null {
  if (env.NVIDIA_API_KEY === undefined || env.NVIDIA_MODEL_ID === undefined) return null;
  return { provider: "nvidia", modelId: env.NVIDIA_MODEL_ID };
}
