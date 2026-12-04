import { PipelineEventSchema, type PipelineEvent } from "./pipeline-events";

// Splits buffered text/event-stream data into complete frames, keeping any partial
// frame as the remainder. Frames that are not valid pipeline events are reported.
export function parseEventFrames(buffer: string): {
  events: PipelineEvent[];
  invalid: number;
  rest: string;
} {
  const frames = buffer.replace(/\r\n/g, "\n").split("\n\n");
  const rest = frames.pop() ?? "";
  const events: PipelineEvent[] = [];
  let invalid = 0;
  for (const frame of frames) {
    const data = frame
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (data === "") continue;
    const parsed = PipelineEventSchema.safeParse(safeJson(data));
    if (parsed.success) events.push(parsed.data);
    else invalid += 1;
  }
  return { events, invalid, rest };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
