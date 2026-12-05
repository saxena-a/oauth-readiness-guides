import { describe, expect, it } from "vitest";
import { parseToolsPage } from "@/server/pipeline/composio-tools";

const item = (overrides: Record<string, unknown> = {}) => ({
  slug: "APALEO_GET_A_PROPERTY",
  name: "Get a property",
  description: "Get a **property** by id.\n\nYou must have `setup.read`.",
  scopes: ["setup.read"],
  is_deprecated: false,
  input_parameters: {
    properties: { expand: { type: "array" }, id: { type: "string" }, mode: {} },
    required: ["id"],
  },
  ...overrides,
});

describe("parseToolsPage", () => {
  it("maps tools to plain text, scopes and typed inputs", () => {
    const page = parseToolsPage(
      JSON.stringify({ items: [item()], next_cursor: "abc", total_items: 29 }),
    );
    expect(page).toEqual({
      nextCursor: "abc",
      tools: [
        {
          slug: "APALEO_GET_A_PROPERTY",
          name: "Get a property",
          description: "Get a property by id. You must have setup.read.",
          scopes: ["setup.read"],
          inputs: [
            { name: "id", type: "string", required: true },
            { name: "expand", type: "array", required: false },
            { name: "mode", type: "any", required: false },
          ],
        },
      ],
    });
  });

  it("skips deprecated and malformed tools without dropping the rest", () => {
    const page = parseToolsPage(
      JSON.stringify({
        items: [item({ is_deprecated: true }), { slug: 42 }, item({ slug: "APALEO_GET_A_UNIT" })],
        next_cursor: null,
        total_items: 3,
      }),
    );
    expect(page?.tools.map((tool) => tool.slug)).toEqual(["APALEO_GET_A_UNIT"]);
    expect(page?.nextCursor).toBeNull();
  });

  it("caps long descriptions", () => {
    const page = parseToolsPage(
      JSON.stringify({ items: [item({ description: "word ".repeat(200) })], total_items: 1 }),
    );
    expect(page?.tools[0]?.description.length).toBeLessThanOrEqual(400);
    expect(page?.tools[0]?.description.endsWith("…")).toBe(true);
  });

  it("rejects a body that is not a tools page", () => {
    expect(parseToolsPage("<html>")).toBeNull();
    expect(parseToolsPage(JSON.stringify({ error: { message: "nope" } }))).toBeNull();
  });
});
