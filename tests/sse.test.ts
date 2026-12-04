import { describe, expect, it } from "vitest";
import { parseEventFrames } from "@/lib/sse";

describe("parseEventFrames", () => {
  it("returns complete events and keeps a partial frame as the remainder", () => {
    const buffer =
      'data: {"type":"source","url":"https://a.example","title":"A"}\n\n' +
      'data: {"type":"done","slug":"linear"}\n\n' +
      'data: {"type":"err';
    expect(parseEventFrames(buffer)).toEqual({
      events: [
        { type: "source", url: "https://a.example", title: "A" },
        { type: "done", slug: "linear" },
      ],
      invalid: 0,
      rest: 'data: {"type":"err',
    });
  });

  it("reassembles a frame split across chunks", () => {
    const first = parseEventFrames('data: {"type":"done",');
    const second = parseEventFrames(`${first.rest}"slug":"linear"}\n\n`);
    expect(first.events).toEqual([]);
    expect(second.events).toEqual([{ type: "done", slug: "linear" }]);
  });

  it("counts frames that are not valid pipeline events instead of trusting them", () => {
    const result = parseEventFrames(
      'data: not json\n\ndata: {"type":"done"}\n\ndata: {"type":"done","slug":"x","extra":1}\n\n',
    );
    expect(result).toEqual({ events: [], invalid: 3, rest: "" });
  });

  it("handles CRLF line endings and ignores comment lines", () => {
    const result = parseEventFrames(
      ': keep-alive\r\n\r\ndata: {"type":"error","message":"Nope"}\r\n\r\n',
    );
    expect(result.events).toEqual([{ type: "error", message: "Nope" }]);
  });
});
