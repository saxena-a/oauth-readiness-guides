import { describe, expect, it } from "vitest";
import type { AppInput } from "@/lib/slug";
import { alignedWebsite, groundIdentity, hostNamedAfter } from "@/server/pipeline/resolve";
import { baseDomain } from "@/server/pipeline/urls";

const candidates = (...urls: string[]) => urls.map((url) => ({ title: url, url }));
const byName = (name: string, slug: string): AppInput => ({ kind: "name", name, slug });

describe("baseDomain", () => {
  it.each([
    ["developers.zoom.us", "zoom.us"],
    ["www.example.co.uk", "example.co.uk"],
    ["learn.microsoft.com", "microsoft.com"],
  ])("%s -> %s", (host, base) => {
    expect(baseDomain(host)).toBe(base);
  });
});

describe("hostNamedAfter", () => {
  it.each([
    ["whatsapp.com", ["whatsapp"], true],
    ["mail.google.com", ["googlegmail", "google", "gmail"], true],
    ["quickbooks.intuit.com", ["quickbooks"], true],
    ["gurusup.com", ["whatsapp"], false],
    ["zoomweb.cc", ["zoom"], false],
    ["whatsapp-download.net", ["whatsapp"], false],
  ])("%s for %j is %s", (host, tokens, expected) => {
    expect(hostNamedAfter(host, tokens)).toBe(expected);
  });
});

describe("groundIdentity", () => {
  it("rejects a third-party blog the model called the official website (WhatsApp)", () => {
    const app = groundIdentity(
      byName("WhatsApp", "whatsapp"),
      "WhatsApp",
      { name: "WhatsApp", website: "https://gurusup.com", developerDomain: "gurusup.com" },
      candidates(
        "https://gurusup.com/blog/whatsapp-api-developers",
        "https://www.whatsapp.com/",
        "https://developers.facebook.com/docs/whatsapp/cloud-api/get-started",
      ),
    );
    expect(app).toMatchObject({ website: "https://whatsapp.com", developerDomain: null });
  });

  it("accepts parent-platform docs about the app (WhatsApp on developers.facebook.com)", () => {
    const app = groundIdentity(
      byName("WhatsApp", "whatsapp"),
      "WhatsApp",
      {
        name: "WhatsApp",
        website: "https://www.whatsapp.com",
        developerDomain: "developers.facebook.com",
      },
      candidates(
        "https://www.whatsapp.com/",
        "https://developers.facebook.com/docs/whatsapp/cloud-api/get-started",
      ),
    );
    expect(app).toMatchObject({
      website: "https://www.whatsapp.com",
      developerDomain: "developers.facebook.com",
    });
  });

  it("refuses platform docs that are not about the app", () => {
    const app = groundIdentity(
      byName("WhatsApp", "whatsapp"),
      "WhatsApp",
      {
        name: "WhatsApp",
        website: "https://www.whatsapp.com",
        developerDomain: "developers.facebook.com",
      },
      candidates("https://www.whatsapp.com/", "https://developers.facebook.com/docs/graph-api"),
    );
    expect(app?.developerDomain).toBeNull();
  });

  it("keeps a product on its parent's site next to its platform docs (Gmail)", () => {
    const app = groundIdentity(
      byName("Gmail", "gmail"),
      "Gmail",
      {
        name: "Gmail",
        website: "https://mail.google.com",
        developerDomain: "developers.google.com",
      },
      candidates("https://mail.google.com/", "https://developers.google.com/workspace/gmail/api"),
    );
    expect(app).toMatchObject({
      website: "https://mail.google.com",
      developerDomain: "developers.google.com",
    });
  });

  it("replaces a lookalike website with the app's own domain (Zoom)", () => {
    const app = groundIdentity(
      byName("Zoom", "zoom"),
      "Zoom",
      { name: "Zoom", website: "https://zoomweb.cc", developerDomain: "developers.zoom.us" },
      candidates("https://zoomweb.cc/download", "https://developers.zoom.us/docs/integrations"),
    );
    expect(app).toMatchObject({
      website: "https://zoom.us",
      developerDomain: "developers.zoom.us",
    });
  });

  it("returns null when no official site can be confirmed", () => {
    const app = groundIdentity(
      byName("WhatsApp", "whatsapp"),
      "WhatsApp",
      { name: "WhatsApp", website: "https://gurusup.com", developerDomain: "gurusup.com" },
      candidates("https://gurusup.com/blog/whatsapp-api-developers"),
    );
    expect(app).toBeNull();
  });

  it("never second-guesses a website the user typed", () => {
    const app = groundIdentity(
      { kind: "url", url: "https://example.dev/", hostname: "example.dev", slug: "example-dev" },
      "example.dev",
      { name: "Example", website: "https://other.com", developerDomain: "docs.example.dev" },
      candidates("https://docs.example.dev/oauth"),
    );
    expect(app).toMatchObject({
      website: "https://example.dev",
      developerDomain: "docs.example.dev",
    });
  });
});

describe("alignedWebsite", () => {
  it("keeps the website when the docs live with a parent company", () => {
    expect(alignedWebsite("https://www.linkedin.com", "learn.microsoft.com", ["linkedin"])).toBe(
      "https://www.linkedin.com",
    );
  });

  it("keeps the website when the docs domain is unknown", () => {
    expect(alignedWebsite("https://linear.app", null, ["linear"])).toBe("https://linear.app");
  });
});
