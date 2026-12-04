import { z } from "zod";
import { err, ok, type Result } from "./result";

export const MAX_INPUT_LENGTH = 200;
const MAX_SLUG_LENGTH = 64;

export const SlugSchema = z
  .string()
  .max(MAX_SLUG_LENGTH)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export type AppInput =
  | { kind: "name"; name: string; slug: string }
  | { kind: "url"; url: string; hostname: string; slug: string };

export type AppInputError = "empty" | "too_long" | "invalid_url" | "no_slug";

const EXPLICIT_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const BARE_DOMAIN = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i;
const IPV4_HOST = /^\d{1,3}(?:\.\d{1,3}){3}$/;
// Second-level labels under country-code TLDs, so "hubspot.co.uk" slugs to "hubspot".
const COUNTRY_SECOND_LEVEL = new Set(["co", "com", "net", "org", "gov", "edu", "ac"]);

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, "");
}

export function normalizeAppInput(raw: string): Result<AppInput, AppInputError> {
  const trimmed = raw.replace(/\p{Cc}/gu, " ").trim();
  if (trimmed.length === 0) return err("empty");
  if (trimmed.length > MAX_INPUT_LENGTH) return err("too_long");

  if (EXPLICIT_SCHEME.test(trimmed)) return normalizeUrl(trimmed);
  if (BARE_DOMAIN.test(trimmed)) return normalizeUrl(`https://${trimmed}`);
  return normalizeName(trimmed);
}

function normalizeName(text: string): Result<AppInput, AppInputError> {
  const name = text.replace(/\s+/g, " ");
  const slug = slugify(name);
  if (slug.length === 0) return err("no_slug");
  return ok({ kind: "name", name, slug });
}

function normalizeUrl(text: string): Result<AppInput, AppInputError> {
  if (!URL.canParse(text)) return err("invalid_url");
  const parsed = new URL(text);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return err("invalid_url");
  if (parsed.username !== "" || parsed.password !== "") return err("invalid_url");

  const hostname = parsed.hostname.replace(/^www\./, "");
  if (!isPublicDomainName(hostname)) return err("invalid_url");

  const slug = slugify(primaryLabel(hostname));
  if (slug.length === 0) return err("no_slug");

  const path = parsed.pathname === "/" ? "" : parsed.pathname;
  return ok({ kind: "url", url: `https://${parsed.host}${path}`, hostname, slug });
}

function isPublicDomainName(hostname: string): boolean {
  return hostname.includes(".") && !hostname.startsWith("[") && !IPV4_HOST.test(hostname);
}

function primaryLabel(hostname: string): string {
  const labels = hostname.split(".");
  const topLevel = labels.pop() ?? "";
  const secondLevel = labels.at(-1);
  if (
    labels.length > 1 &&
    topLevel.length === 2 &&
    secondLevel !== undefined &&
    COUNTRY_SECOND_LEVEL.has(secondLevel)
  ) {
    labels.pop();
  }
  return labels.at(-1) ?? "";
}
