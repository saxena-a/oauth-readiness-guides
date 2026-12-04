import "server-only";
import { createGoogle } from "@ai-sdk/google";
import {
  APICallError,
  generateText,
  JSONParseError,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  TypeValidationError,
  type LanguageModel,
} from "ai";
import type { z } from "zod";
import { err, ok, type Result } from "@/lib/result";
import { getEnv } from "@/server/env";

const DEFAULT_TIMEOUT_MS = 45_000;
const RETRY_DELAY_MS = 500;
const MAX_ATTEMPTS = 2;

export type StructuredRequest<T> = {
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
  timeoutMs?: number;
};

export type StructuredResult<T> = {
  object: T;
  modelId: string;
};

export type LlmError = "timeout" | "unavailable" | "invalid_output" | "failed";

type AttemptError = { kind: LlmError; transient: boolean };

export async function generateStructured<T>(
  request: StructuredRequest<T>,
): Promise<Result<StructuredResult<T>, LlmError>> {
  const modelId = getEnv().GEMINI_MODEL_ID;
  const model = geminiModel(modelId);

  let lastError: LlmError = "failed";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const result = await attemptGeneration(model, request);
    if (result.ok) return ok({ object: result.value, modelId });

    lastError = result.error.kind;
    if (!result.error.transient || attempt === MAX_ATTEMPTS) break;
    await delay(RETRY_DELAY_MS);
  }
  return err(lastError);
}

function geminiModel(modelId: string): LanguageModel {
  const google = createGoogle({ apiKey: getEnv().GOOGLE_GENERATIVE_AI_API_KEY });
  return google(modelId);
}

async function attemptGeneration<T>(
  model: LanguageModel,
  request: StructuredRequest<T>,
): Promise<Result<T, AttemptError>> {
  const signal = AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const { output } = await generateText({
      model,
      system: request.system,
      prompt: request.prompt,
      output: Output.object({ schema: request.schema }),
      // Retries are owned here so the total time budget stays predictable.
      maxRetries: 0,
      abortSignal: signal,
    });
    return ok(output);
  } catch (error) {
    if (signal.aborted) return err({ kind: "timeout", transient: false });
    return err(classifyError(error));
  }
}

function classifyError(error: unknown): AttemptError {
  if (APICallError.isInstance(error)) {
    return error.isRetryable
      ? { kind: "unavailable", transient: true }
      : { kind: "failed", transient: false };
  }
  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error) ||
    TypeValidationError.isInstance(error) ||
    JSONParseError.isInstance(error)
  ) {
    return { kind: "invalid_output", transient: false };
  }
  // Unknown errors are programmer errors or SDK defects: surface them, never mask them.
  throw error;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
