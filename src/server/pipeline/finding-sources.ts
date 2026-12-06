import "server-only";
import type { VerificationRecord } from "@/lib/schema";
import { safeFetch } from "@/server/net/safe-fetch";
import { htmlToText, pageTitle } from "./page-text";
import type { ResearchSource } from "./types";
import { hostOf, urlKey } from "./urls";

const MAX_TEXT_LENGTH = 200_000;

// Fetches every official page that verification findings cite, so their quotes are
// matched in code against the page itself. Research may hold the same page in a
// different text form; such a page keeps the research source's id. A page that
// cannot be fetched is skipped and its finding stays unverified.
export async function fetchFindingSources(
  record: VerificationRecord | null,
  known: readonly ResearchSource[],
): Promise<ResearchSource[]> {
  if (record === null) return [];
  const urls = [
    ...new Set(
      record.entries.flatMap((entry) => {
        if (!("sourceUrl" in entry)) return [];
        const key = urlKey(entry.sourceUrl);
        return key === null ? [] : [key];
      }),
    ),
  ];

  const pages = await Promise.all(urls.map((url) => fetchPage(url)));
  let next = known.length;
  return pages.flatMap((page) => {
    if (page === null) return [];
    const existing = known.find((source) => urlKey(source.url) === page.url);
    next += existing === undefined ? 1 : 0;
    return [{ ...page, id: existing?.id ?? `src-${next}` }];
  });
}

async function fetchPage(url: string): Promise<Omit<ResearchSource, "id"> | null> {
  const response = await safeFetch(url);
  if (!response.ok || response.value.status !== 200) return null;
  const body = response.value.body;
  const html = response.value.contentType.includes("html");
  return {
    url,
    title: (html ? pageTitle(body) : null) ?? hostOf(url) ?? url,
    kind: "official",
    text: (html ? htmlToText(body) : body).slice(0, MAX_TEXT_LENGTH),
  };
}
