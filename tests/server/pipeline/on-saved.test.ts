import { describe, expect, it, vi } from "vitest";
import type { PipelineEvent } from "@/lib/pipeline-events";
import { onSaved } from "@/server/pipeline/on-saved";

async function* events(...list: PipelineEvent[]): AsyncGenerator<PipelineEvent> {
  yield* list;
}

async function drain(stream: AsyncIterable<PipelineEvent>): Promise<PipelineEvent[]> {
  const seen: PipelineEvent[] = [];
  for await (const event of stream) seen.push(event);
  return seen;
}

describe("onSaved", () => {
  it("reports the slug after a new guide is saved and passes every event through", async () => {
    const saved = vi.fn();
    const input: PipelineEvent[] = [
      { type: "stage", stage: "save", status: "done", detail: "Saved zoom" },
      { type: "done", slug: "zoom" },
    ];

    expect(await drain(onSaved(events(...input), saved))).toEqual(input);
    expect(saved).toHaveBeenCalledExactlyOnceWith("zoom");
  });

  it("stays quiet when an existing guide is returned", async () => {
    const saved = vi.fn();
    await drain(
      onSaved(
        events(
          { type: "stage", stage: "resolve", status: "done", detail: "Guide already exists" },
          { type: "done", slug: "zoom" },
        ),
        saved,
      ),
    );

    expect(saved).not.toHaveBeenCalled();
  });
});
