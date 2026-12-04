import "server-only";

const URL_IN_TEXT = /https:\/\/[^\s<>"'`()[\]{}|\\^]+/g;
const TRAILING_PUNCTUATION = /[.,;:!?*_]+$/;

// Compares URLs by what they point at: no fragment, no trailing slash, lowercase host.
export function urlKey(raw: string): string | null {
  if (!URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== "https:") return null;
  url.hash = "";
  const path = url.pathname.replace(/\/+$/, "");
  return `${url.origin}${path}${url.search}`;
}

export function urlsInText(text: string): string[] {
  return [...text.matchAll(URL_IN_TEXT)].map((match) => match[0].replace(TRAILING_PUNCTUATION, ""));
}

export function keySet(urls: readonly string[]): Set<string> {
  return new Set(urls.flatMap((url) => urlKey(url) ?? []));
}

export function withoutQuery(raw: string): string | null {
  const key = urlKey(raw);
  if (key === null) return null;
  const url = new URL(key);
  url.search = "";
  return url.href.replace(/\/+$/, "");
}

export function hostOf(raw: string): string | null {
  return URL.canParse(raw) ? new URL(raw).hostname.replace(/^www\./, "") : null;
}

export function isSameOrSubdomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}
