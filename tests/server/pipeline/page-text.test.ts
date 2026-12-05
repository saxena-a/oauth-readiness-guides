import { describe, expect, it } from "vitest";
import { htmlToText, pageTitle } from "@/server/pipeline/page-text";

describe("htmlToText", () => {
  it("keeps visible text, drops scripts and decodes entities", () => {
    expect(
      htmlToText(
        "<p>Rate&nbsp;limits: <b>1 request</b> per minute &amp; 15 objects</p><script>x()</script>&#8217;&#x2014;",
      ),
    ).toBe("Rate limits: 1 request per minute & 15 objects ’—");
  });

  it("reads the page title", () => {
    expect(pageTitle("<head><title> Slack &amp; you </title></head>")).toBe("Slack & you");
    expect(pageTitle("<p>none</p>")).toBeNull();
  });
});
