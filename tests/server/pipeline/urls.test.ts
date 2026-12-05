import { describe, expect, it } from "vitest";
import { isCommunityPage, urlKey } from "@/server/pipeline/urls";

describe("urlKey", () => {
  it("treats a page with analytics parameters as the same page", () => {
    expect(
      urlKey(
        "https://developers.zoom.us/docs/internal-apps/create?ampDeviceId=12bf&ampSessionId=undefined",
      ),
    ).toBe(urlKey("https://developers.zoom.us/docs/internal-apps/create/"));
    expect(urlKey("https://docs.example.com/a?utm_source=x&tab=web#top")).toBe(
      "https://docs.example.com/a?tab=web",
    );
  });
});

describe("isCommunityPage", () => {
  it.each([
    ["https://developers.facebook.com/community/threads/947926634367943", true],
    ["https://community.hubspot.com/t5/APIs/oauth/td-p/1", true],
    ["https://forum.example.com/t/oauth-help/12", true],
    ["https://learn.microsoft.com/en-us/answers/questions/1", true],
    [
      "https://developers.facebook.com/documentation/business-messaging/whatsapp/permissions",
      false,
    ],
    ["https://developers.zoom.us/docs/integrations/create", false],
  ])("%s -> %s", (url, expected) => {
    expect(isCommunityPage(url)).toBe(expected);
  });
});
