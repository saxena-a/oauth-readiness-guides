import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ok } from "@/lib/result";
import { GuideSchema } from "@/lib/schema";
import { createMcpServer } from "@/server/mcp/server";
import { runPipeline } from "@/server/pipeline";
import { checkGenerateRateLimit } from "@/server/ratelimit";
import { readGuide, readGuideList } from "@/server/store/cached-guides";
import { toSummary } from "@/lib/guide-summary";
import fixture from "../fixtures/guide.json";

vi.mock("@/server/store/cached-guides", () => ({ readGuide: vi.fn(), readGuideList: vi.fn() }));
vi.mock("@/server/ratelimit", () => ({ checkGenerateRateLimit: vi.fn() }));
vi.mock("@/server/pipeline", () => ({ runPipeline: vi.fn() }));

const guide = GuideSchema.parse(fixture);
const ORIGIN = "https://oauth.example.com";

async function connect() {
  const server = createMcpServer({ origin: ORIGIN, ip: "203.0.113.7", guideSaved: vi.fn() });
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

function textOf(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const [first] = Array.isArray(result.content) ? result.content : [];
  return typeof first === "object" && first !== null && "text" in first ? String(first.text) : "";
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("MCP server", () => {
  it("offers the three tools with read-only hints on the lookups", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => [tool.name, tool.annotations?.readOnlyHint])).toEqual([
      ["list_guides", true],
      ["get_guide", true],
      ["generate_guide", false],
    ]);
  });

  it("lists guides with difficulty, times and a shareable link", async () => {
    vi.mocked(readGuideList).mockResolvedValue(ok([toSummary(guide)]));
    const client = await connect();
    const text = textOf(await client.callTool({ name: "list_guides", arguments: {} }));
    expect(text).toContain(`${guide.app.name} (${guide.app.slug})`);
    expect(text).toContain(`${ORIGIN}/apps/${guide.app.slug}`);
    // An estimate must never reach an agent looking like a sourced fact.
    expect(text).toMatch(
      /dev .+ \((estimate|from sources)\), production .+ \((estimate|from sources)\)/,
    );
  });

  it("returns a guide as Markdown with its link", async () => {
    vi.mocked(readGuide).mockResolvedValue(ok(guide));
    const client = await connect();
    const text = textOf(await client.callTool({ name: "get_guide", arguments: { app: "Linear" } }));
    expect(text).toContain(`# ${guide.app.name} OAuth readiness guide`);
    expect(text).toContain(`Shareable link: ${ORIGIN}/apps/${guide.app.slug}`);
  });

  it("points to generate_guide when no guide exists", async () => {
    vi.mocked(readGuide).mockResolvedValue(ok(null));
    const client = await connect();
    const text = textOf(await client.callTool({ name: "get_guide", arguments: { app: "Zed" } }));
    expect(text).toContain("Call generate_guide");
  });

  it("serves an existing guide from generate_guide without spending the rate limit", async () => {
    vi.mocked(readGuide).mockResolvedValue(ok(guide));
    const client = await connect();
    await client.callTool({ name: "generate_guide", arguments: { app: "Linear" } });
    expect(checkGenerateRateLimit).not.toHaveBeenCalled();
    expect(runPipeline).not.toHaveBeenCalled();
  });

  it("applies the per-IP rate limit before generating", async () => {
    vi.mocked(readGuide).mockResolvedValue(ok(null));
    vi.mocked(checkGenerateRateLimit).mockResolvedValue(
      ok({ allowed: false, limit: 5, retryAfterSeconds: 600 }),
    );
    const client = await connect();
    const result = await client.callTool({ name: "generate_guide", arguments: { app: "Zed" } });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("5 new guides per hour");
    expect(checkGenerateRateLimit).toHaveBeenCalledWith("203.0.113.7");
    expect(runPipeline).not.toHaveBeenCalled();
  });

  it("returns the pipeline's error message when generation fails", async () => {
    vi.mocked(readGuide).mockResolvedValue(ok(null));
    vi.mocked(checkGenerateRateLimit).mockResolvedValue(ok({ allowed: true }));
    vi.mocked(runPipeline).mockImplementation(async function* () {
      yield { type: "error", message: "Could not identify that app." };
    });
    const client = await connect();
    const result = await client.callTool({ name: "generate_guide", arguments: { app: "Zed" } });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe("Could not identify that app.");
  });
});
