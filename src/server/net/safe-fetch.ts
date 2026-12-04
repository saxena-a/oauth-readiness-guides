import "server-only";
import type { LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import { isIP, type LookupFunction } from "node:net";
import { Agent, fetch, type Response } from "undici";
import { err, ok, type Result } from "@/lib/result";
import { isPublicAddress } from "./address-policy";

export const SAFE_FETCH_LIMITS = {
  maxRedirects: 3,
  timeoutMs: 10_000,
  maxBytes: 2 * 1024 * 1024,
} as const;

export type SafeFetchError =
  | "invalid_url"
  | "not_https"
  | "dns_failed"
  | "blocked_address"
  | "too_many_redirects"
  | "unsupported_content_type"
  | "too_large"
  | "timeout"
  | "network_error";

export type SafeFetchOptions = {
  // Sent only to the origin of the initial URL, never forwarded across a redirect.
  headers?: Record<string, string>;
};

export type SafeResponse = {
  url: string;
  status: number;
  contentType: string;
  body: string;
};

type PublicAddresses = readonly [LookupAddress, ...LookupAddress[]];

type Hop = { kind: "redirect"; location: string } | { kind: "final"; response: SafeResponse };

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const TEXT_MEDIA_TYPES = new Set(["application/json", "application/xml", "application/xhtml+xml"]);
const REQUEST_HEADERS = {
  accept: "text/html,application/xhtml+xml,application/json,text/plain;q=0.9,*/*;q=0.1",
  "user-agent": "OAuthReadinessGuides/1.0",
};

export async function safeFetch(
  url: string,
  options: SafeFetchOptions = {},
): Promise<Result<SafeResponse, SafeFetchError>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SAFE_FETCH_LIMITS.timeoutMs);
  try {
    return await followRedirects(url, options, controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function followRedirects(
  startUrl: string,
  options: SafeFetchOptions,
  signal: AbortSignal,
): Promise<Result<SafeResponse, SafeFetchError>> {
  const first = parseHttpsUrl(startUrl);
  if (!first.ok) return first;
  const startOrigin = first.value.origin;

  let currentUrl = startUrl;
  for (let redirects = 0; ; redirects += 1) {
    const target = parseHttpsUrl(currentUrl);
    if (!target.ok) return target;

    const addresses = await resolvePublicAddresses(target.value.hostname, signal);
    if (!addresses.ok) return addresses;

    const extraHeaders = target.value.origin === startOrigin ? options.headers : undefined;
    const hop = await fetchHop(target.value, addresses.value, extraHeaders, signal);
    if (!hop.ok) return hop;
    if (hop.value.kind === "final") return ok(hop.value.response);

    if (redirects >= SAFE_FETCH_LIMITS.maxRedirects) return err("too_many_redirects");
    if (!URL.canParse(hop.value.location, target.value)) return err("invalid_url");
    currentUrl = new URL(hop.value.location, target.value).href;
  }
}

function parseHttpsUrl(raw: string): Result<URL, SafeFetchError> {
  if (!URL.canParse(raw)) return err("invalid_url");
  const url = new URL(raw);
  if (url.protocol !== "https:") return err("not_https");
  if (url.username !== "" || url.password !== "") return err("invalid_url");
  return ok(url);
}

async function resolvePublicAddresses(
  hostname: string,
  signal: AbortSignal,
): Promise<Result<PublicAddresses, SafeFetchError>> {
  const literal = hostname.replace(/^\[(.*)\]$/, "$1");
  const literalFamily = isIP(literal);
  if (literalFamily !== 0) {
    return isPublicAddress(literal)
      ? ok([{ address: literal, family: literalFamily }])
      : err("blocked_address");
  }

  const resolved = await settle(untilAborted(lookup(hostname, { all: true }), signal));
  if (!resolved.ok) return err(signal.aborted ? "timeout" : "dns_failed");

  const [first, ...rest] = resolved.value;
  if (first === undefined) return err("dns_failed");
  // Every record must be public: the connection may use any of them.
  if (!resolved.value.every((record) => isPublicAddress(record.address))) {
    return err("blocked_address");
  }
  return ok([first, ...rest]);
}

async function fetchHop(
  url: URL,
  addresses: PublicAddresses,
  extraHeaders: Record<string, string> | undefined,
  signal: AbortSignal,
): Promise<Result<Hop, SafeFetchError>> {
  // The agent connects only to the addresses validated above, so a second DNS answer
  // (DNS rebinding) can never redirect the connection to a private host.
  const agent = new Agent({ connect: { lookup: pinnedLookup(addresses) } });
  try {
    const outcome = await settle(requestHop(url, agent, extraHeaders, signal));
    if (!outcome.ok) return err(signal.aborted ? "timeout" : "network_error");
    return outcome.value;
  } finally {
    await agent.destroy();
  }
}

async function requestHop(
  url: URL,
  agent: Agent,
  extraHeaders: Record<string, string> | undefined,
  signal: AbortSignal,
): Promise<Result<Hop, SafeFetchError>> {
  const response = await fetch(url, {
    method: "GET",
    redirect: "manual",
    headers: { ...extraHeaders, ...REQUEST_HEADERS },
    dispatcher: agent,
    signal,
  });

  const location = response.headers.get("location");
  if (REDIRECT_STATUSES.has(response.status) && location !== null) {
    await response.body?.cancel();
    return ok({ kind: "redirect", location });
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!isTextContentType(contentType)) {
    await response.body?.cancel();
    return err("unsupported_content_type");
  }

  const body = await readCappedText(response, contentType);
  if (!body.ok) return body;
  return ok({
    kind: "final",
    response: { url: url.href, status: response.status, contentType, body: body.value },
  });
}

function pinnedLookup(addresses: PublicAddresses): LookupFunction {
  return (_hostname, options, callback) => {
    const family = options.family;
    const matching =
      family === 4 || family === 6
        ? addresses.filter((record) => record.family === family)
        : [...addresses];
    const [first] = matching;
    if (first === undefined) {
      callback(Object.assign(new Error("no validated address"), { code: "ENOTFOUND" }), "", 0);
      return;
    }
    if (options.all === true) callback(null, matching);
    else callback(null, first.address, first.family);
  };
}

function isTextContentType(contentType: string): boolean {
  const mediaType = mediaTypeOf(contentType);
  return (
    mediaType.startsWith("text/") ||
    TEXT_MEDIA_TYPES.has(mediaType) ||
    mediaType.endsWith("+json") ||
    mediaType.endsWith("+xml")
  );
}

function mediaTypeOf(contentType: string): string {
  return (contentType.split(";")[0] ?? "").trim().toLowerCase();
}

async function readCappedText(
  response: Response,
  contentType: string,
): Promise<Result<string, SafeFetchError>> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (declaredLength > SAFE_FETCH_LIMITS.maxBytes) {
    await response.body?.cancel();
    return err("too_large");
  }
  if (response.body === null) return ok("");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    // Content-Length can lie or be absent, so the cap is enforced on the bytes received.
    if (totalBytes > SAFE_FETCH_LIMITS.maxBytes) {
      await reader.cancel();
      return err("too_large");
    }
    chunks.push(value);
  }
  return ok(decoderFor(contentType).decode(Buffer.concat(chunks)));
}

function decoderFor(contentType: string): TextDecoder {
  const charset = /charset="?([\w-]+)"?/i.exec(contentType)?.[1];
  if (charset === undefined) return new TextDecoder();
  const decoder = settleSync(() => new TextDecoder(charset));
  return decoder.ok ? decoder.value : new TextDecoder();
}

function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

async function settle<T>(promise: Promise<T>): Promise<Result<T, unknown>> {
  try {
    return ok(await promise);
  } catch (error) {
    return err(error);
  }
}

function settleSync<T>(run: () => T): Result<T, unknown> {
  try {
    return ok(run());
  } catch (error) {
    return err(error);
  }
}
