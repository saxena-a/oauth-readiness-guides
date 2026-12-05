import type { LookupAddress } from "node:dns";
import { ReadableStream } from "node:stream/web";
import { Agent, Headers, Response, type RequestInit } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAFE_FETCH_LIMITS, safeFetch, safeFetchImage } from "@/server/net/safe-fetch";

type Route = (init: RequestInit) => Response | Promise<Response>;

const network = vi.hoisted(() => ({
  dns: new Map<string, LookupAddress[]>(),
  routes: new Map<string, Route>(),
  lookups: [] as string[],
  requests: [] as { url: string; init: RequestInit }[],
}));

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async (hostname: string) => {
    network.lookups.push(hostname);
    const records = network.dns.get(hostname);
    if (records === undefined) {
      throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: "ENOTFOUND" });
    }
    return records;
  }),
}));

vi.mock("undici", async (importOriginal) => {
  const actual = await importOriginal<typeof import("undici")>();
  return {
    ...actual,
    fetch: vi.fn(async (input: URL, init: RequestInit) => {
      network.requests.push({ url: input.href, init });
      const route = network.routes.get(input.href);
      if (route === undefined) throw new TypeError("fetch failed");
      return route(init);
    }),
  };
});

function dnsRecord(hostname: string, ...addresses: string[]): void {
  network.dns.set(
    hostname,
    addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })),
  );
}

function route(url: string, respond: Route): void {
  network.routes.set(url, respond);
}

function html(body: string, status = 200): Route {
  return () => new Response(body, { status, headers: { "content-type": "text/html" } });
}

function redirect(location: string, status = 302): Route {
  return () => new Response(null, { status, headers: { location } });
}

function hangUntilAborted(init: RequestInit): Promise<Response> {
  return new Promise((_, reject) => {
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });
}

function streamOf(totalBytes: number, chunkBytes = 64 * 1024): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (sent >= totalBytes) {
        controller.close();
        return;
      }
      const size = Math.min(chunkBytes, totalBytes - sent);
      sent += size;
      controller.enqueue(new Uint8Array(size).fill(97));
    },
  });
}

beforeEach(() => {
  network.dns.clear();
  network.routes.clear();
  network.lookups.length = 0;
  network.requests.length = 0;
  dnsRecord("docs.example.com", "93.184.215.14");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("safeFetch success path", () => {
  it("returns status, final URL, content type and body for a public https page", async () => {
    route("https://docs.example.com/oauth", html("<h1>OAuth</h1>"));

    const result = await safeFetch("https://docs.example.com/oauth");

    expect(result).toEqual({
      ok: true,
      value: {
        url: "https://docs.example.com/oauth",
        status: 200,
        contentType: "text/html",
        body: "<h1>OAuth</h1>",
      },
    });
  });

  it("follows redirects manually through a pinned dispatcher", async () => {
    route("https://docs.example.com/oauth", html("ok"));

    await safeFetch("https://docs.example.com/oauth");

    const [request] = network.requests;
    expect(request?.init.redirect).toBe("manual");
    expect(request?.init.dispatcher).toBeInstanceOf(Agent);
  });

  it("returns non-2xx responses so probes can record how a provider rejects a request", async () => {
    route("https://docs.example.com/authorize", html("invalid client_id", 400));

    const result = await safeFetch("https://docs.example.com/authorize");

    expect(result.ok && result.value.status).toBe(400);
    expect(result.ok && result.value.body).toBe("invalid client_id");
  });

  it.each(["application/json", "application/problem+json", "text/plain; charset=utf-8"])(
    "accepts the text content type %s",
    async (contentType) => {
      route(
        "https://docs.example.com/data",
        () => new Response("{}", { headers: { "content-type": contentType } }),
      );

      expect((await safeFetch("https://docs.example.com/data")).ok).toBe(true);
    },
  );
});

describe("safeFetch caller headers", () => {
  it("sends caller headers to the original origin only, never across a redirect", async () => {
    dnsRecord("other.example.com", "93.184.215.15");
    route("https://docs.example.com/a", redirect("/b"));
    route("https://docs.example.com/b", redirect("https://other.example.com/c"));
    route("https://other.example.com/c", html("done"));

    await safeFetch("https://docs.example.com/a", { headers: { "x-api-key": "secret" } });

    expect(
      network.requests.map((request) => [
        request.url,
        new Headers(request.init.headers).get("x-api-key"),
      ]),
    ).toEqual([
      ["https://docs.example.com/a", "secret"],
      ["https://docs.example.com/b", "secret"],
      ["https://other.example.com/c", null],
    ]);
  });
});

describe("safeFetch blocks non-https URLs", () => {
  it.each([
    ["http://docs.example.com/oauth", "not_https"],
    ["ftp://docs.example.com/file", "not_https"],
    ["file:///etc/passwd", "not_https"],
    ["javascript:alert(1)", "not_https"],
    ["not a url", "invalid_url"],
    ["https://user:secret@docs.example.com/", "invalid_url"],
  ])("rejects %s as %s without touching the network", async (url, error) => {
    expect(await safeFetch(url)).toEqual({ ok: false, error });
    expect(network.lookups).toEqual([]);
    expect(network.requests).toEqual([]);
  });
});

describe("safeFetch blocks private and reserved addresses", () => {
  it.each([
    ["10.0.0.8", "private 10/8"],
    ["172.16.4.2", "private 172.16/12"],
    ["172.31.255.255", "private 172.16/12 upper bound"],
    ["192.168.1.1", "private 192.168/16"],
    ["127.0.0.1", "loopback"],
    ["0.0.0.0", "unspecified"],
    ["100.64.0.1", "CGNAT"],
    ["169.254.10.10", "link-local"],
    ["224.0.0.1", "multicast"],
    ["255.255.255.255", "broadcast"],
    ["::1", "IPv6 loopback"],
    ["::", "IPv6 unspecified"],
    ["fc00::1", "IPv6 unique local"],
    ["fd12:3456::1", "IPv6 unique local"],
    ["fe80::1", "IPv6 link-local"],
    ["ff02::1", "IPv6 multicast"],
    ["::ffff:10.0.0.1", "IPv4-mapped private"],
    ["::ffff:127.0.0.1", "IPv4-mapped loopback"],
    ["64:ff9b::a00:1", "NAT64 of a private address"],
    ["2002:a00:1::1", "6to4 of a private address"],
    ["2001:db8::1", "IPv6 documentation"],
  ])("blocks a hostname resolving to %s (%s)", async (address) => {
    dnsRecord("internal.example.com", address);

    expect(await safeFetch("https://internal.example.com/")).toEqual({
      ok: false,
      error: "blocked_address",
    });
    expect(network.requests).toEqual([]);
  });

  it("blocks a hostname when any one of its records is private", async () => {
    dnsRecord("mixed.example.com", "93.184.215.14", "10.0.0.8");

    expect(await safeFetch("https://mixed.example.com/")).toEqual({
      ok: false,
      error: "blocked_address",
    });
    expect(network.requests).toEqual([]);
  });

  it.each([
    "https://127.0.0.1/",
    "https://10.1.2.3/",
    "https://[::1]/",
    "https://[fd00::1]/",
    "https://0x7f000001/",
    "https://2130706433/",
    "https://127.1/",
  ])("blocks the IP literal %s without a DNS lookup", async (url) => {
    expect(await safeFetch(url)).toEqual({ ok: false, error: "blocked_address" });
    expect(network.lookups).toEqual([]);
    expect(network.requests).toEqual([]);
  });

  it("allows public IPv4 and IPv6 addresses", async () => {
    dnsRecord("dual.example.com", "140.82.112.3", "2606:4700::6810:84e5");
    route("https://dual.example.com/", html("ok"));

    expect((await safeFetch("https://dual.example.com/")).ok).toBe(true);
  });
});

describe("safeFetch blocks cloud metadata endpoints", () => {
  it.each([
    "https://169.254.169.254/latest/meta-data/",
    "https://[fd00:ec2::254]/latest/meta-data/",
    "https://100.100.100.200/latest/meta-data/",
    "https://[::ffff:169.254.169.254]/latest/meta-data/",
  ])("blocks the metadata address %s", async (url) => {
    expect(await safeFetch(url)).toEqual({ ok: false, error: "blocked_address" });
    expect(network.requests).toEqual([]);
  });

  it("blocks a hostname that resolves to the metadata address", async () => {
    dnsRecord("metadata.google.internal", "169.254.169.254");

    expect(await safeFetch("https://metadata.google.internal/computeMetadata/v1/")).toEqual({
      ok: false,
      error: "blocked_address",
    });
    expect(network.requests).toEqual([]);
  });
});

describe("safeFetch re-checks every redirect", () => {
  it("blocks a redirect to a hostname resolving to a private address", async () => {
    dnsRecord("rebind.example.com", "192.168.0.10");
    route("https://docs.example.com/start", redirect("https://rebind.example.com/admin"));

    expect(await safeFetch("https://docs.example.com/start")).toEqual({
      ok: false,
      error: "blocked_address",
    });
    expect(network.requests.map((request) => request.url)).toEqual([
      "https://docs.example.com/start",
    ]);
    expect(network.lookups).toEqual(["docs.example.com", "rebind.example.com"]);
  });

  it("blocks a redirect to the metadata IP literal", async () => {
    route("https://docs.example.com/start", redirect("https://169.254.169.254/latest/", 301));

    expect(await safeFetch("https://docs.example.com/start")).toEqual({
      ok: false,
      error: "blocked_address",
    });
    expect(network.requests).toHaveLength(1);
  });

  it("blocks a redirect that downgrades to http", async () => {
    route("https://docs.example.com/start", redirect("http://docs.example.com/plain", 307));

    expect(await safeFetch("https://docs.example.com/start")).toEqual({
      ok: false,
      error: "not_https",
    });
    expect(network.requests).toHaveLength(1);
  });

  it("resolves relative redirects against the current URL", async () => {
    route("https://docs.example.com/a/start", redirect("../final", 308));
    route("https://docs.example.com/final", html("done"));

    const result = await safeFetch("https://docs.example.com/a/start");

    expect(result.ok && result.value.url).toBe("https://docs.example.com/final");
  });

  it("follows up to the redirect limit", async () => {
    route("https://docs.example.com/0", redirect("/1"));
    route("https://docs.example.com/1", redirect("/2"));
    route("https://docs.example.com/2", redirect("/3"));
    route("https://docs.example.com/3", html("arrived"));

    const result = await safeFetch("https://docs.example.com/0");

    expect(SAFE_FETCH_LIMITS.maxRedirects).toBe(3);
    expect(result.ok && result.value.body).toBe("arrived");
  });

  it("fails after more redirects than the limit", async () => {
    for (let hop = 0; hop <= 4; hop += 1) {
      route(`https://docs.example.com/${hop}`, redirect(`/${hop + 1}`));
    }

    expect(await safeFetch("https://docs.example.com/0")).toEqual({
      ok: false,
      error: "too_many_redirects",
    });
    expect(network.requests).toHaveLength(4);
  });
});

describe("safeFetch caps body size", () => {
  const limit = SAFE_FETCH_LIMITS.maxBytes;

  it("rejects a declared Content-Length over the limit", async () => {
    route(
      "https://docs.example.com/big",
      () =>
        new Response(streamOf(16), {
          headers: { "content-type": "text/html", "content-length": String(limit + 1) },
        }),
    );

    expect(await safeFetch("https://docs.example.com/big")).toEqual({
      ok: false,
      error: "too_large",
    });
  });

  it("rejects a streamed body over the limit when Content-Length is absent", async () => {
    route(
      "https://docs.example.com/big",
      () => new Response(streamOf(limit + 1), { headers: { "content-type": "text/plain" } }),
    );

    expect(await safeFetch("https://docs.example.com/big")).toEqual({
      ok: false,
      error: "too_large",
    });
  });

  it("rejects a streamed body that exceeds an understated Content-Length", async () => {
    route(
      "https://docs.example.com/big",
      () =>
        new Response(streamOf(limit + 1), {
          headers: { "content-type": "text/plain", "content-length": "10" },
        }),
    );

    expect(await safeFetch("https://docs.example.com/big")).toEqual({
      ok: false,
      error: "too_large",
    });
  });

  it("accepts a body exactly at the limit", async () => {
    route(
      "https://docs.example.com/edge",
      () => new Response(streamOf(limit), { headers: { "content-type": "text/plain" } }),
    );

    const result = await safeFetch("https://docs.example.com/edge");

    expect(result.ok && result.value.body.length).toBe(limit);
  });
});

describe("safeFetch accepts only text content types", () => {
  it.each(["application/octet-stream", "image/png", "application/pdf", "video/mp4"])(
    "rejects %s",
    async (contentType) => {
      route(
        "https://docs.example.com/file",
        () => new Response("binary", { headers: { "content-type": contentType } }),
      );

      expect(await safeFetch("https://docs.example.com/file")).toEqual({
        ok: false,
        error: "unsupported_content_type",
      });
    },
  );

  it("rejects a response without a content type", async () => {
    route("https://docs.example.com/file", () => new Response(null, { status: 204 }));

    expect(await safeFetch("https://docs.example.com/file")).toEqual({
      ok: false,
      error: "unsupported_content_type",
    });
  });
});

describe("safeFetch failures", () => {
  it("times out a request that does not answer within the limit", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    route("https://docs.example.com/slow", hangUntilAborted);

    const pending = safeFetch("https://docs.example.com/slow");
    await vi.advanceTimersByTimeAsync(SAFE_FETCH_LIMITS.timeoutMs);

    expect(await pending).toEqual({ ok: false, error: "timeout" });
  });

  it("reports an unresolvable hostname", async () => {
    expect(await safeFetch("https://nowhere.example.com/")).toEqual({
      ok: false,
      error: "dns_failed",
    });
  });

  it("reports a connection failure", async () => {
    expect(await safeFetch("https://docs.example.com/unrouted")).toEqual({
      ok: false,
      error: "network_error",
    });
  });
});

describe("safeFetchImage", () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

  function image(contentType: string, body: Uint8Array | string = PNG): Route {
    return () => new Response(body, { headers: { "content-type": contentType } });
  }

  it("returns the bytes of a raster image", async () => {
    route("https://docs.example.com/shot.png", image("image/png"));

    const result = await safeFetchImage("https://docs.example.com/shot.png");

    expect(result).toEqual({
      ok: true,
      value: {
        url: "https://docs.example.com/shot.png",
        status: 200,
        contentType: "image/png",
        bytes: PNG,
      },
    });
    expect(network.requests[0]?.init.headers).toMatchObject({
      accept: expect.stringMatching(/^image\//),
    });
  });

  it.each(["image/svg+xml", "text/html", "application/octet-stream"])(
    "rejects %s, including SVG which can carry script",
    async (contentType) => {
      route("https://docs.example.com/shot", image(contentType, "<svg onload=alert(1)>"));

      expect(await safeFetchImage("https://docs.example.com/shot")).toEqual({
        ok: false,
        error: "unsupported_content_type",
      });
    },
  );

  it("keeps the address and redirect guards", async () => {
    dnsRecord("internal.example.com", "10.0.0.5");
    route("https://docs.example.com/shot.png", redirect("https://internal.example.com/shot.png"));

    expect(await safeFetchImage("https://docs.example.com/shot.png")).toEqual({
      ok: false,
      error: "blocked_address",
    });
  });

  it("keeps the size cap", async () => {
    route(
      "https://docs.example.com/big.png",
      () =>
        new Response(streamOf(SAFE_FETCH_LIMITS.maxBytes + 1), {
          headers: { "content-type": "image/png" },
        }),
    );

    expect(await safeFetchImage("https://docs.example.com/big.png")).toEqual({
      ok: false,
      error: "too_large",
    });
  });
});
