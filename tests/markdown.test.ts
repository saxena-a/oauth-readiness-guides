import { describe, expect, it } from "vitest";
import { guideToMarkdown } from "@/lib/markdown";
import { GuideSchema } from "@/lib/schema";
import fixture from "./fixtures/guide.json";

const guide = GuideSchema.parse(fixture);

describe("guideToMarkdown", () => {
  it("renders the fixture guide", () => {
    expect(guideToMarkdown(guide)).toMatchSnapshot();
  });

  it("keeps untrusted text inert and table cells intact", () => {
    const hostile = GuideSchema.parse({
      ...fixture,
      summary: { ...fixture.summary, verdict: "<script>alert(1)</script>\nsecond line" },
      claims: [{ ...fixture.claims[0], text: "Pipes | and <b>tags</b>" }, fixture.claims[1]],
    });
    const markdown = guideToMarkdown(hostile);

    expect(markdown).not.toContain("<script>");
    expect(markdown).toContain("> &lt;script&gt;alert(1)&lt;/script&gt; second line");
    expect(markdown).toContain("Pipes | and &lt;b&gt;tags&lt;/b&gt;");
  });
});
