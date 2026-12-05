import "server-only";

const URL_IN_TEXT = /https:\/\/[^\s<>"'`()[\]{}|\\^]+/g;
const TRAILING_PUNCTUATION = /[.,;:!?*_]+$/;
// Analytics parameters that make one page look like several.
const TRACKING_PARAM = /^(utm_|amp(DeviceId|SessionId)$|gclid$|fbclid$|_hs|mc_(cid|eid)$)/;

// Compares URLs by what they point at: no fragment, no trailing slash, lowercase host.
export function urlKey(raw: string): string | null {
  if (!URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== "https:") return null;
  url.hash = "";
  for (const name of [...url.searchParams.keys()]) {
    if (TRACKING_PARAM.test(name)) url.searchParams.delete(name);
  }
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

const SECOND_LEVEL = new Set(["co", "com", "org", "net", "ac", "gov", "edu"]);

// Approximates the registrable domain without a public suffix list: the last two
// labels, or three under country second levels such as co.uk.
export function baseDomain(host: string): string {
  const labels = host
    .toLowerCase()
    .replace(/^www\./, "")
    .split(".");
  const [tld, second] = [labels.at(-1) ?? "", labels.at(-2) ?? ""];
  const take = tld.length === 2 && SECOND_LEVEL.has(second) ? 3 : 2;
  return labels.slice(-take).join(".");
}

const COMMUNITY_HOST = /^(community|forums?|discuss|discussions|answers|support-community)\./i;
const COMMUNITY_PATH =
  /\/(community|communities|forums?|threads?|questions|discussions?|t|answers|ideas)(\/|$)/i;

// Forum threads and Q&A pages on a vendor's domain are written by users, not the vendor.
export function isCommunityPage(raw: string): boolean {
  if (!URL.canParse(raw)) return false;
  const url = new URL(raw);
  return COMMUNITY_HOST.test(url.hostname) || COMMUNITY_PATH.test(url.pathname);
}
