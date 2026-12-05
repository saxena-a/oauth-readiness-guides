import "server-only";
import { err, ok, type Result } from "@/lib/result";
import { searchWeb, type SearchResult } from "@/server/search/tavily";
import type { ResearchSource, ResolvedApp } from "./types";
import { hostOf, isCommunityPage, isSameOrSubdomain, urlKey } from "./urls";

export type ResearchError = "search_failed" | "no_sources";

const RESEARCH_LIMITS = { maxSources: 8, maxCharsPerSource: 8_000, resultsPerQuery: 5 };

function researchQueries(name: string): string[] {
  return [
    `${name} create OAuth app developer`,
    `${name} OAuth app review verification marketplace publish`,
    `${name} OAuth scopes`,
    `${name} API rate limits`,
  ];
}

// Guides are built from the vendor's own documentation only: the search is limited
// to official domains and anything else that slips through is dropped.
export async function researchApp(
  app: ResolvedApp,
): Promise<Result<ResearchSource[], ResearchError>> {
  const domains = officialDomains(app);
  const searches = await Promise.all(
    researchQueries(app.name).map((query) =>
      searchWeb({ query, maxResults: RESEARCH_LIMITS.resultsPerQuery, includeDomains: domains }),
    ),
  );
  const results = searches.flatMap((search) => (search.ok ? search.value : []));
  if (searches.every((search) => !search.ok)) return err("search_failed");

  const sources = selectSources(results, domains);
  return sources.length === 0 ? err("no_sources") : ok(sources);
}

function officialDomains(app: ResolvedApp): string[] {
  const websiteHost = hostOf(app.website);
  return [websiteHost, app.developerDomain].filter((domain) => domain !== null);
}

function selectSources(
  results: readonly SearchResult[],
  domains: readonly string[],
): ResearchSource[] {
  const isOfficial = (url: string) => {
    const host = hostOf(url);
    return (
      host !== null &&
      domains.some((domain) => isSameOrSubdomain(host, domain)) &&
      !isCommunityPage(url)
    );
  };

  const seen = new Set<string>();
  const unique = results.filter((result) => {
    const key = urlKey(result.url);
    if (key === null || seen.has(key)) return false;
    seen.add(key);
    return textOf(result).length > 0;
  });

  return unique
    .filter((result) => isOfficial(result.url))
    .sort((a, b) => b.score - a.score)
    .slice(0, RESEARCH_LIMITS.maxSources)
    .map((result, index) => ({
      id: `src-${index + 1}`,
      url: result.url,
      title: result.title.trim() || result.url,
      kind: "official",
      text: textOf(result).slice(0, RESEARCH_LIMITS.maxCharsPerSource),
    }));
}

function textOf(result: SearchResult): string {
  return (result.rawContent ?? result.snippet).trim();
}
