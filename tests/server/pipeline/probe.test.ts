import { describe, expect, it, vi } from "vitest";
import { ok } from "@/lib/result";
import { startProbes } from "@/server/pipeline/probe";
import { safeFetch } from "@/server/net/safe-fetch";

vi.mock("@/server/env", () => ({ getEnv: () => ({ COMPOSIO_API_KEY: "key" }) }));
vi.mock("@/server/net/safe-fetch", () => ({ safeFetch: vi.fn() }));

const NOW = () => "2026-12-05T10:00:00.000Z";

describe("Composio probe", () => {
  it.each([401, 403])("explains a key without read access (HTTP %i)", async (status) => {
    vi.mocked(safeFetch).mockResolvedValue(
      ok({
        url: "https://backend.composio.dev",
        status,
        contentType: "application/json",
        body: "{}",
      }),
    );

    const [composio] = startProbes(
      {
        docsUrls: [],
        authorizeUrl: null,
        composio: { slugs: ["linkedin"], domains: ["linkedin.com"], compactName: "linkedin" },
      },
      NOW,
    );

    expect((await composio)?.probe).toMatchObject({
      name: "composio_managed",
      ok: false,
      observation: `Composio API key cannot read toolkits (HTTP ${status}). Use a key with toolkits read access.`,
    });
    expect((await composio)?.composioManaged).toBeUndefined();
  });

  it("lists the toolkit's tools when the toolkit exists", async () => {
    const json = (body: unknown) =>
      ok({
        url: "https://backend.composio.dev",
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    vi.mocked(safeFetch)
      .mockResolvedValueOnce(
        json({
          composio_managed_auth: [{}],
          composio_managed_auth_schemes: ["OAUTH2"],
          meta: { app_url: "https://zoom.us/" },
        }),
      )
      .mockResolvedValueOnce(
        json({
          items: [{ slug: "ZOOM_LIST_MEETINGS", name: "List meetings", description: "Lists." }],
          next_cursor: null,
          total_items: 1,
        }),
      );

    const [composio] = startProbes(
      {
        docsUrls: [],
        authorizeUrl: null,
        composio: { slugs: ["zoom"], domains: ["zoom.us"], compactName: "zoom" },
      },
      NOW,
    );
    const result = await composio;

    expect(result?.probe.observation).toBe("Composio manages auth for zoom (OAUTH2), 1 tool");
    expect(result?.composio).toEqual({
      slug: "zoom",
      authSchemes: ["OAUTH2"],
      managedAuth: true,
      tools: [
        {
          slug: "ZOOM_LIST_MEETINGS",
          name: "List meetings",
          description: "Lists.",
          scopes: [],
          inputs: [],
        },
      ],
      checkedAt: "2026-12-05T10:00:00.000Z",
    });
    expect(String(vi.mocked(safeFetch).mock.calls.at(-1)?.[0])).toContain("toolkit_slug=zoom");
  });

  it("rejects a toolkit that belongs to another product (daily.dev vs daily.co)", async () => {
    const toolkit = (status: number, body: unknown) =>
      ok({
        url: "https://backend.composio.dev",
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    vi.mocked(safeFetch)
      .mockReset()
      .mockResolvedValueOnce(toolkit(404, {}))
      .mockResolvedValueOnce(
        toolkit(200, {
          composio_managed_auth: [{}],
          meta: { app_url: "https://www.daily.co/" },
        }),
      );

    const [composio] = startProbes(
      {
        docsUrls: [],
        authorizeUrl: null,
        composio: { slugs: ["dailydev", "daily"], domains: ["daily.dev"], compactName: "dailydev" },
      },
      NOW,
    );
    const result = await composio;

    expect(result?.probe).toMatchObject({
      ok: true,
      observation: 'Composio\'s "daily" toolkit is for daily.co, not this app',
    });
    expect(result?.composioManaged).toBeUndefined();
    expect(result?.composio).toBeUndefined();
    expect(vi.mocked(safeFetch)).toHaveBeenCalledTimes(2);
  });

  it("accepts a toolkit on another domain named exactly after the app (notion.so)", async () => {
    vi.mocked(safeFetch)
      .mockReset()
      .mockResolvedValueOnce(
        ok({
          url: "https://backend.composio.dev",
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            composio_managed_auth: [{}],
            meta: { app_url: "https://www.notion.so" },
          }),
        }),
      )
      .mockResolvedValueOnce(
        ok({
          url: "https://backend.composio.dev",
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ items: [], next_cursor: null }),
        }),
      );

    const [composio] = startProbes(
      {
        docsUrls: [],
        authorizeUrl: null,
        composio: { slugs: ["notion"], domains: ["notion.com"], compactName: "notion" },
      },
      NOW,
    );

    expect((await composio)?.composioManaged).toBe(true);
  });
});
