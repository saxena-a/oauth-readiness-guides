import "server-only";
import { z } from "zod";
import { err, ok, type Result } from "@/lib/result";
import { getEnv } from "@/server/env";

const TAVILY_SEARCH_URL = "https://api.tavily.com/search";
const SEARCH_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_RESULTS = 5;

export type SearchResult = {
  title: string;
  url: string;
  snippet: string;
  score: number;
  rawContent: string | null;
};

export type SearchError =
  | "timeout"
  | "network_error"
  | "auth_failed"
  | "rate_limited"
  | "quota_exceeded"
  | "http_error"
  | "invalid_response";

export type SearchRequest = {
  query: string;
  maxResults?: number;
  // Restricts results to these hostnames and their subdomains.
  includeDomains?: readonly string[];
};

const TavilyResponseSchema = z.object({
  results: z.array(z.unknown()),
});

const TavilyResultSchema = z.object({
  title: z.string(),
  url: z.url({ protocol: /^https?$/ }),
  content: z.string(),
  score: z.number(),
  raw_content: z.string().nullish(),
});

export async function searchWeb(
  request: SearchRequest,
): Promise<Result<SearchResult[], SearchError>> {
  const response = await postSearch(request);
  if (!response.ok) return response;
  if (!response.value.ok) {
    await response.value.body?.cancel();
    return err(errorForStatus(response.value.status));
  }

  const json = await readJson(response.value);
  if (!json.ok) return json;

  const parsed = TavilyResponseSchema.safeParse(json.value);
  if (!parsed.success) return err("invalid_response");
  return ok(parsed.data.results.flatMap(toSearchResult));
}

async function postSearch(request: SearchRequest): Promise<Result<Response, SearchError>> {
  try {
    const response = await fetch(TAVILY_SEARCH_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${getEnv().TAVILY_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        query: request.query,
        max_results: request.maxResults ?? DEFAULT_MAX_RESULTS,
        search_depth: "basic",
        include_raw_content: "markdown",
        include_answer: false,
        include_images: false,
        ...(request.includeDomains === undefined
          ? {}
          : { include_domains: [...request.includeDomains] }),
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
    return ok(response);
  } catch (error) {
    return err(isTimeout(error) ? "timeout" : "network_error");
  }
}

async function readJson(response: Response): Promise<Result<unknown, SearchError>> {
  try {
    const json: unknown = await response.json();
    return ok(json);
  } catch (error) {
    return err(isTimeout(error) ? "timeout" : "invalid_response");
  }
}

function toSearchResult(item: unknown): SearchResult[] {
  const parsed = TavilyResultSchema.safeParse(item);
  if (!parsed.success) return [];
  const { title, url, content, score, raw_content: rawContent } = parsed.data;
  return [{ title, url, snippet: content, score, rawContent: rawContent ?? null }];
}

function errorForStatus(status: number): SearchError {
  if (status === 401 || status === 403) return "auth_failed";
  if (status === 429) return "rate_limited";
  // Tavily uses 432 to 434 for plan, pay-as-you-go and capacity limits.
  if (status >= 432 && status <= 434) return "quota_exceeded";
  return "http_error";
}

function isTimeout(error: unknown): boolean {
  return error instanceof DOMException && error.name === "TimeoutError";
}
