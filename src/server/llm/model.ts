import "server-only";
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
import { languageModel, modelLabel, selectModels, type ModelRole } from "./providers";
import { planRateLimitRetry, retryHintMs, type RateLimitPolicy } from "./retry";

const DEFAULT_TIMEOUT_MS = 45_000;
const TRANSIENT_RETRY_DELAY_MS = 500;

export type StructuredRequest<T> = {
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
  timeoutMs?: number;
  role?: ModelRole;
  rateLimit?: RateLimitPolicy;
};

export type StructuredResult<T> = {
  object: T;
  // "provider:model", recorded in guide metadata.
  model: string;
};

export type LlmError = "timeout" | "unavailable" | "rate_limited" | "invalid_output" | "failed";

// Capacity problems on the providers' side: worth retrying later, and not a fact about the app.
export function isCapacityError(error: LlmError): boolean {
  return error === "timeout" || error === "unavailable" || error === "rate_limited";
}

type AttemptError = { kind: LlmError; retryAfterMs: number | null };

export async function generateStructured<T>(
  request: StructuredRequest<T>,
): Promise<Result<StructuredResult<T>, LlmError>> {
  const env = getEnv();
  const choices = selectModels(env, request.role ?? "standard");

  let lastError: LlmError = "failed";
  for (const [index, choice] of choices.entries()) {
    const label = modelLabel(choice);
    const result = await generateWith(languageModel(env, choice), label, request);
    if (result.ok) return ok({ object: result.value, model: label });

    lastError = result.error;
    // Only rate limiting moves on to the next provider: any other failure is
    // about this request, and a second provider would not change it.
    if (result.error !== "rate_limited") break;
    const next = choices[index + 1];
    if (next !== undefined)
      console.warn(`${label} is rate limited; falling back to ${modelLabel(next)}`);
  }
  return err(lastError);
}

async function generateWith<T>(
  model: LanguageModel,
  label: string,
  request: StructuredRequest<T>,
): Promise<Result<T, LlmError>> {
  let rateLimitRetries = 0;
  let retriedTransient = false;

  for (;;) {
    const attempt = await attemptGeneration(model, label, request);
    if (attempt.ok) return attempt;
    const failure = attempt.error;

    if (failure.kind === "rate_limited") {
      rateLimitRetries += 1;
      const decision = planRateLimitRetry({
        retry: rateLimitRetries,
        hintMs: failure.retryAfterMs,
        policy: request.rateLimit ?? "interactive",
      });
      if (!decision.retry) return err("rate_limited");
      console.warn(`${label} rate limited; retrying in ${Math.ceil(decision.waitMs / 1000)} s`);
      await delay(decision.waitMs);
      continue;
    }
    if (failure.kind === "unavailable" && !retriedTransient) {
      retriedTransient = true;
      await delay(TRANSIENT_RETRY_DELAY_MS);
      continue;
    }
    return err(failure.kind);
  }
}

async function attemptGeneration<T>(
  model: LanguageModel,
  label: string,
  request: StructuredRequest<T>,
): Promise<Result<T, AttemptError>> {
  const signal = AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const { output } = await generateText({
      model,
      system: request.system,
      prompt: request.prompt,
      output: Output.object({ schema: request.schema }),
      // Retries are owned here so the time budget and provider fallback stay predictable.
      maxRetries: 0,
      abortSignal: signal,
    });
    return ok(output);
  } catch (error) {
    const failure: AttemptError = signal.aborted
      ? { kind: "timeout", retryAfterMs: null }
      : classifyError(error);
    console.warn(`${label} call failed: ${failure.kind}${describeCause(error)}`);
    return err(failure);
  }
}

export function classifyError(error: unknown): AttemptError {
  if (APICallError.isInstance(error)) {
    if (error.statusCode === 429) {
      return {
        kind: "rate_limited",
        retryAfterMs: retryHintMs(error.responseHeaders, error.responseBody, Date.now()),
      };
    }
    return { kind: error.isRetryable ? "unavailable" : "failed", retryAfterMs: null };
  }
  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error) ||
    TypeValidationError.isInstance(error) ||
    JSONParseError.isInstance(error)
  ) {
    return { kind: "invalid_output", retryAfterMs: null };
  }
  // Unknown errors are programmer errors or SDK defects: surface them, never mask them.
  throw error;
}

// Operator detail only: status and message, never request bodies or credentials.
function describeCause(error: unknown): string {
  if (APICallError.isInstance(error)) {
    return ` (HTTP ${error.statusCode ?? "?"}: ${error.message.slice(0, 160)})`;
  }
  return error instanceof Error ? ` (${error.name}: ${error.message.slice(0, 160)})` : "";
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
