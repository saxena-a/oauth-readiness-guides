import { describe, expect, it } from "vitest";
import { MAX_INPUT_LENGTH, SlugSchema, normalizeAppInput, slugify } from "@/lib/slug";

describe("slugify", () => {
  it.each([
    ["GitHub", "github"],
    ["Google (Gmail)", "google-gmail"],
    ["  Microsoft   Outlook  ", "microsoft-outlook"],
    ["Café Créme", "cafe-creme"],
    ["AT&T", "at-t"],
    ["--Notion--", "notion"],
  ])("%s -> %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it("caps length without leaving a trailing dash", () => {
    const slug = slugify(`${"a".repeat(63)} b`);
    expect(slug).toBe("a".repeat(63));
    expect(SlugSchema.safeParse(slug).success).toBe(true);
  });

  it("returns an empty string when nothing is sluggable", () => {
    expect(slugify("!!! ???")).toBe("");
  });
});

describe("normalizeAppInput", () => {
  it("normalizes an app name", () => {
    expect(normalizeAppInput("  Google \n (Gmail) ")).toEqual({
      ok: true,
      value: { kind: "name", name: "Google (Gmail)", slug: "google-gmail" },
    });
  });

  it.each([
    ["https://www.hubspot.com/", "https://www.hubspot.com", "hubspot.com", "hubspot"],
    ["slack.com", "https://slack.com", "slack.com", "slack"],
    [
      "http://developers.google.com/gmail?utm=x#top",
      "https://developers.google.com/gmail",
      "developers.google.com",
      "google",
    ],
    ["https://example.co.uk/app", "https://example.co.uk/app", "example.co.uk", "example"],
  ])("normalizes URL %s", (input, url, hostname, slug) => {
    expect(normalizeAppInput(input)).toEqual({
      ok: true,
      value: { kind: "url", url, hostname, slug },
    });
  });

  it.each([
    ["", "empty"],
    ["   \t\n ", "empty"],
    ["a".repeat(MAX_INPUT_LENGTH + 1), "too_long"],
    ["javascript:alert(1)", "invalid_url"],
    ["ftp://files.example.com", "invalid_url"],
    ["https://user:pass@example.com", "invalid_url"],
    ["https://127.0.0.1/admin", "invalid_url"],
    ["https://[::1]/", "invalid_url"],
    ["https://localhost", "invalid_url"],
    ["https://", "invalid_url"],
    ["!!!", "no_slug"],
  ])("rejects %j as %s", (input, error) => {
    expect(normalizeAppInput(input)).toEqual({ ok: false, error });
  });

  it("accepts input at the length limit", () => {
    const result = normalizeAppInput("a".repeat(MAX_INPUT_LENGTH));
    expect(result.ok).toBe(true);
  });

  it("always yields a valid slug", () => {
    for (const input of ["GitHub", "Microsoft (Outlook)", "https://www.notion.so", "Ünïcödé App"]) {
      const result = normalizeAppInput(input);
      if (!result.ok) throw new Error(`expected ${input} to normalize`);
      expect(SlugSchema.safeParse(result.value.slug).success).toBe(true);
    }
  });
});
