import "server-only";
import type { PipelineEvent } from "@/lib/pipeline-events";

// Pulls one event per read, so a disconnected client stops the pipeline: cancel()
// returns the generator, which runs its finally block and releases the lock.
export function eventStreamResponse(events: AsyncGenerator<PipelineEvent>): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await events.next();
      if (next.done === true) {
        controller.close();
        return;
      }
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(next.value)}\n\n`));
    },
    async cancel() {
      await events.return(undefined);
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
