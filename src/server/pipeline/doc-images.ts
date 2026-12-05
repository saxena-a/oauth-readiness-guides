import "server-only";
import { safeFetch, safeFetchImage } from "@/server/net/safe-fetch";
import type { ResearchSource } from "./types";

// A screenshot candidate found on an official documentation page. Its alt text is
// untrusted page content, used only to let the model match it to a step.
export type DocImage = { id: string; url: string; alt: string; sourceId: string };

type Candidate = { url: string; alt: string };

const LIMITS = {
  pages: 6,
  perPage: 4,
  total: 12,
  minAltLength: 8,
  maxAltLength: 200,
  minDimension: 200,
};

const DECORATIVE =
  /logo|icon|avatar|badge|favicon|sprite|banner|emoji|spinner|placeholder|pixel|tracking|thumbnail/i;
const IMG_TAG = /<img\b[^>]*>/gi;
const HEADING = /<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/gi;
const ATTRIBUTE = /([a-zA-Z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const MARKDOWN_IMAGE = /!\[([^\]\n]{1,300})\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

export async function findDocImages(sources: readonly ResearchSource[]): Promise<DocImage[]> {
  const pages = sources.filter((source) => source.kind === "official").slice(0, LIMITS.pages);
  const perPage = await Promise.all(
    pages.map(async (source) => {
      const page = await safeFetch(source.url);
      const html =
        page.ok && page.value.status === 200 && page.value.contentType.includes("html")
          ? page.value.body
          : "";
      const pageUrl = page.ok ? page.value.url : source.url;
      return [...htmlImages(html, pageUrl), ...markdownImages(source.text, source.url)]
        .slice(0, LIMITS.perPage)
        .map((candidate) => ({ ...candidate, sourceId: source.id }));
    }),
  );

  const seen = new Set<string>();
  return perPage
    .flat()
    .filter((image) => {
      if (seen.has(image.url)) return false;
      seen.add(image.url);
      return true;
    })
    .slice(0, LIMITS.total)
    .map((image, index) => ({ id: `img-c-${index + 1}`, ...image }));
}

// Keeps only the images that are actually reachable raster images right now.
export async function confirmImages(images: readonly DocImage[]): Promise<DocImage[]> {
  const checks = await Promise.all(
    images.map(async (image) => {
      const response = await safeFetchImage(image.url);
      return response.ok && response.value.status === 200 ? [image] : [];
    }),
  );
  return checks.flat();
}

// Docs sites often leave alt empty, so such an image is described by the heading it
// sits under and the words of its file name, e.g. "Create your app (app name)".
export function htmlImages(html: string, pageUrl: string): Candidate[] {
  const headings = [...html.matchAll(HEADING)].map((match) => ({
    at: match.index,
    text: plainText(match[1] ?? ""),
  }));
  return [...html.matchAll(IMG_TAG)].flatMap((match) => {
    const [tag] = match;
    const attributes = new Map(
      [...tag.matchAll(ATTRIBUTE)].map((match) => [
        (match[1] ?? "").toLowerCase(),
        decodeEntities(match[2] ?? match[3] ?? ""),
      ]),
    );
    const tooSmall = ["width", "height"].some((name) => {
      const size = Number.parseInt(attributes.get(name) ?? "", 10);
      return Number.isFinite(size) && size < LIMITS.minDimension;
    });
    if (tooSmall) return [];
    const src = attributes.get("src") ?? attributes.get("data-src") ?? "";
    const alt = (attributes.get("alt") ?? attributes.get("title") ?? "").trim();
    if (alt.length >= LIMITS.minAltLength) return candidate(src, alt, pageUrl);
    const heading = headings.findLast((candidateHeading) => candidateHeading.at < match.index);
    return candidate(src, describe(heading?.text ?? "", fileWords(src)), pageUrl);
  });
}

function describe(heading: string, words: string): string {
  if (heading === "") return words;
  return words === "" ? heading : `${heading} (${words})`;
}

// "/img/UBF-app-name_2x.png" -> "UBF app name". Hash-like and numeric parts are dropped.
function fileWords(src: string): string {
  const file = src.split(/[?#]/)[0]?.split("/").at(-1) ?? "";
  return file
    .replace(/\.[a-z0-9]+$/i, "")
    .split(/[-_.\s]+/)
    .filter((word) => /[a-z]/i.test(word) && !/^\d*x$|^(?=.*\d)[\da-f]{8,}$/i.test(word))
    .join(" ");
}

// Heading permalinks render as a lone "#", "¶" or "§"; they are not part of the title.
function plainText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, " "))
    .split(/\s+/)
    .filter((word) => word !== "" && !/^[#¶§]+$/.test(word))
    .join(" ");
}

export function markdownImages(markdown: string, pageUrl: string): Candidate[] {
  return [...markdown.matchAll(MARKDOWN_IMAGE)].flatMap((match) =>
    candidate(match[2] ?? "", match[1] ?? "", pageUrl),
  );
}

function candidate(src: string, rawAlt: string, pageUrl: string): Candidate[] {
  const alt = rawAlt.replace(/\s+/g, " ").trim();
  if (alt.length < LIMITS.minAltLength || DECORATIVE.test(alt) || DECORATIVE.test(src)) return [];
  if (src.startsWith("data:") || !URL.canParse(src, pageUrl)) return [];
  const url = new URL(src, pageUrl);
  if (url.protocol !== "https:" || /\.svg$/i.test(url.pathname)) return [];
  url.hash = "";
  return [{ url: url.href, alt: alt.slice(0, LIMITS.maxAltLength) }];
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
    if (code.startsWith("#x") || code.startsWith("#X")) {
      return String.fromCodePoint(Number.parseInt(code.slice(2), 16) || 32);
    }
    if (code.startsWith("#")) return String.fromCodePoint(Number.parseInt(code.slice(1), 10) || 32);
    return ENTITIES[code.toLowerCase()] ?? entity;
  });
}
