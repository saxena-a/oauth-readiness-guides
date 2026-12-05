import { z } from "zod";
import { normalizeAppInput } from "@/lib/slug";
import { runPipeline } from "@/server/pipeline";
import { onSaved } from "@/server/pipeline/on-saved";
import { checkGenerateRateLimit, clientIp } from "@/server/ratelimit";
import { eventStreamResponse } from "@/server/sse";
import { guideSaved, readGuide } from "@/server/store/cached-guides";

// Runs on Node.js: cacheComponents rules out the edge runtime and the runtime export.
export const maxDuration = 300;

const GenerateRequestSchema = z.strictObject({ input: z.string() });

export async function POST(request: Request): Promise<Response> {
  const body = GenerateRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError(400, 'Send JSON like {"input": "Slack"}.');

  const input = normalizeAppInput(body.data.input);
  if (!input.ok) return eventStreamResponse(runPipeline(body.data.input));

  // Cache hits are served without spending the caller's generation budget.
  const existing = await readGuide(input.value.slug);
  if (existing.ok && existing.value !== null) {
    return eventStreamResponse(runPipeline(body.data.input));
  }

  const decision = await checkGenerateRateLimit(clientIp(request.headers));
  if (!decision.ok)
    return jsonError(503, "Generation is unavailable right now. Try again shortly.");
  if (!decision.value.allowed) {
    const minutes = Math.ceil(decision.value.retryAfterSeconds / 60);
    return jsonError(
      429,
      `You can generate ${decision.value.limit} new guides per hour. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}, or browse the existing guides.`,
      { "retry-after": String(decision.value.retryAfterSeconds) },
    );
  }

  return eventStreamResponse(onSaved(runPipeline(body.data.input), guideSaved));
}

function jsonError(
  status: number,
  message: string,
  headers: Record<string, string> = {},
): Response {
  return Response.json({ error: message }, { status, headers });
}
