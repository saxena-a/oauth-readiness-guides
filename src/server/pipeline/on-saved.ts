import type { PipelineEvent } from "@/lib/pipeline-events";

// Passes events through and reports a slug once its guide was newly saved, not
// when an existing guide is returned.
export async function* onSaved(
  events: AsyncIterable<PipelineEvent>,
  saved: (slug: string) => void,
): AsyncGenerator<PipelineEvent> {
  let wroteGuide = false;
  for await (const event of events) {
    if (event.type === "stage" && event.stage === "save" && event.status === "done") {
      wroteGuide = true;
    }
    if (event.type === "done" && wroteGuide) saved(event.slug);
    yield event;
  }
}
