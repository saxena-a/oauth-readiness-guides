import { describe, expect, it } from "vitest";
import { htmlImages, markdownImages } from "@/server/pipeline/doc-images";
import { verifyExtraction } from "@/server/pipeline/verify";
import { extraction, NOW, SOURCES } from "./fixtures";

const PAGE = "https://developers.linear.app/docs/oauth/authentication";

describe("htmlImages", () => {
  it("keeps described screenshots and resolves relative URLs", () => {
    const html = `
      <img src="/images/create-app.png" alt="Create OAuth application form in Linear settings">
      <img data-src='https://cdn.linear.app/shot.webp' alt='Callback URL field &amp; scopes'>`;
    expect(htmlImages(html, PAGE)).toEqual([
      {
        url: "https://developers.linear.app/images/create-app.png",
        alt: "Create OAuth application form in Linear settings",
      },
      { url: "https://cdn.linear.app/shot.webp", alt: "Callback URL field & scopes" },
    ]);
  });

  it("describes an image without alt text by its heading and file name", () => {
    const html = `<h2 id="x">Create <code>your</code> app <a href="#x">#</a></h2><p>Name it.</p>
      <img src="/img/UBF-app-name_2x.png" alt="" class="rounded">
      <img src="/img/scopes-3f9a2b7c8d.png" alt="">`;
    expect(htmlImages(html, PAGE).map((image) => image.alt)).toEqual([
      "Create your app (UBF app name)",
      "Create your app (scopes)",
    ]);
  });

  it.each([
    ['<img src="/a.png">', "no alt, no heading, no usable file name"],
    ['<img src="/a.png" alt="hi">', "alt too short to describe anything"],
    ['<img src="/logo.png" alt="Linear company logo mark">', "decorative"],
    ['<img src="/diagram.svg" alt="Sequence diagram of the flow">', "svg"],
    ['<img src="http://x.example/a.png" alt="Insecure screenshot of settings">', "not https"],
    ['<img src="data:image/png;base64,AAAA" alt="Inline screenshot of settings">', "data URL"],
    ['<img src="/a.png" width="32" alt="Tiny screenshot of the settings page">', "too small"],
  ])("drops %s (%s)", (html) => {
    expect(htmlImages(html, PAGE)).toEqual([]);
  });
});

describe("markdownImages", () => {
  it("reads markdown image syntax from the fetched page text", () => {
    expect(
      markdownImages('Intro ![Authorize screen with scopes](./img/consent.png "Consent")', PAGE),
    ).toEqual([
      {
        url: "https://developers.linear.app/docs/oauth/img/consent.png",
        alt: "Authorize screen with scopes",
      },
    ]);
  });
});

describe("verifyExtraction images", () => {
  const base = extraction();
  const candidates = [
    {
      id: "img-c-1",
      url: "https://developers.linear.app/a.png",
      alt: "Create app form",
      sourceId: "src-1",
    },
    {
      id: "img-c-2",
      url: "https://developers.linear.app/b.png",
      alt: "Callback field",
      sourceId: "src-1",
    },
    {
      id: "img-c-3",
      url: "https://developers.linear.app/c.png",
      alt: "Scopes list",
      sourceId: "src-1",
    },
    {
      id: "img-c-4",
      url: "https://elsewhere.example/d.png",
      alt: "Unknown page",
      sourceId: "src-99",
    },
  ];

  function verify(imageIds: string[], images = candidates) {
    const step = base.devTrack[0];
    if (step === undefined) throw new Error("fixture needs a step");
    return verifyExtraction({
      slug: "linear",
      extraction: { ...base, devTrack: [{ ...step, imageIds }] },
      sources: SOURCES,
      probes: [],
      images,
      record: null,
      now: NOW,
    });
  }

  it("attaches confirmed screenshots with server ids, at most two per step", () => {
    const result = verify(["img-c-2", "img-c-1", "img-c-3"]);
    expect(result.devTrack[0]?.imageIds).toEqual(["img-1", "img-2"]);
    expect(result.images).toEqual([
      {
        id: "img-1",
        url: "https://developers.linear.app/b.png",
        alt: "Callback field",
        sourceId: "src-1",
      },
      {
        id: "img-2",
        url: "https://developers.linear.app/a.png",
        alt: "Create app form",
        sourceId: "src-1",
      },
    ]);
  });

  it("drops invented ids, unconfirmed screenshots and screenshots from unknown pages", () => {
    const result = verify(
      ["made-up", "img-c-4", "img-c-3"],
      candidates.slice(0, 2).concat(candidates[3] ?? []),
    );
    expect(result.devTrack[0]?.imageIds).toEqual([]);
    expect(result.images).toEqual([]);
  });
});
