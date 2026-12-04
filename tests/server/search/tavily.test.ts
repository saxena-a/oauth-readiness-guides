import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchWeb } from "@/server/search/tavily";

vi.mock("@/server/env", () => ({ getEnv: () => ({ TAVILY_API_KEY: "tvly-test" }) }));

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const validResult = {
  title: "Creating an OAuth app",
  url: "https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app",
  content: "In the left sidebar, click Developer settings.",
  score: 0.91,
  raw_content: "# Creating an OAuth app",
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("searchWeb", () => {
  it("posts the query with raw content and bearer auth", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ results: [] }));

    await searchWeb({ query: "github oauth app", maxResults: 3 });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://api.tavily.com/search");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tvly-test");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      query: "github oauth app",
      max_results: 3,
      include_raw_content: "markdown",
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("maps valid results and drops malformed ones", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        query: "q",
        results: [
          validResult,
          { ...validResult, url: "javascript:alert(1)" },
          { title: "missing fields" },
          { ...validResult, url: "https://example.com/no-raw", raw_content: null },
        ],
      }),
    );

    expect(await searchWeb({ query: "q" })).toEqual({
      ok: true,
      value: [
        {
          title: validResult.title,
          url: validResult.url,
          snippet: validResult.content,
          score: validResult.score,
          rawContent: validResult.raw_content,
        },
        {
          title: validResult.title,
          url: "https://example.com/no-raw",
          snippet: validResult.content,
          score: validResult.score,
          rawContent: null,
        },
      ],
    });
  });

  it("rejects a response without a results array", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: "unexpected" }));

    expect(await searchWeb({ query: "q" })).toEqual({ ok: false, error: "invalid_response" });
  });

  it("rejects a body that is not JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<html>gateway</html>", { status: 200 }));

    expect(await searchWeb({ query: "q" })).toEqual({ ok: false, error: "invalid_response" });
  });

  it.each([
    [401, "auth_failed"],
    [429, "rate_limited"],
    [432, "quota_exceeded"],
    [433, "quota_exceeded"],
    [500, "http_error"],
  ])("maps status %i to %s", async (status, error) => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: { error: "x" } }, status));

    expect(await searchWeb({ query: "q" })).toEqual({ ok: false, error });
  });

  it("reports a timeout", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));

    expect(await searchWeb({ query: "q" })).toEqual({ ok: false, error: "timeout" });
  });

  it("reports a network failure", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    expect(await searchWeb({ query: "q" })).toEqual({ ok: false, error: "network_error" });
  });
});
