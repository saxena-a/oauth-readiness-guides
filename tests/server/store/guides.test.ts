import { describe, expect, it } from "vitest";
import { hashEntries } from "@/server/store/guides";

describe("hashEntries", () => {
  it("reads Upstash's flat field/value array", () => {
    expect(hashEntries(["zoom", "{}", "slack", "[]"])).toEqual(
      new Map([
        ["zoom", "{}"],
        ["slack", "[]"],
      ]),
    );
  });

  it("reads an object reply and treats anything else as empty", () => {
    expect(hashEntries({ zoom: "{}" })).toEqual(new Map([["zoom", "{}"]]));
    expect(hashEntries(null)).toEqual(new Map());
    expect(hashEntries([1, 2])).toEqual(new Map());
  });
});
