import { describe, expect, it } from "bun:test";
import {
  attributionFromRequest,
  parseAttribution,
  serializeAttribution,
} from "../src/lib/utils/attribution";

function arrival(path: string, referer: string | null = null) {
  return attributionFromRequest(new URL(`https://fyzz.chat${path}`), referer);
}

describe("first-touch attribution", () => {
  it("reads UTM tags and the landing path", () => {
    expect(arrival("/pricing?utm_source=x&utm_medium=cpc&utm_campaign=launch")).toEqual({
      utmSource: "x",
      utmMedium: "cpc",
      utmCampaign: "launch",
      referrer: null,
      landingPath: "/pricing",
    });
  });

  it("keeps only the host of an external referrer", () => {
    expect(arrival("/", "https://www.google.com/search?q=fizz+ai")?.referrer).toBe(
      "www.google.com"
    );
  });

  it("ignores the site referring to itself", () => {
    expect(arrival("/", "https://fyzz.chat/chat")).toBeNull();
  });

  it("remembers nothing for a direct untagged visit", () => {
    expect(arrival("/")).toBeNull();
  });

  it("caps long values", () => {
    const long = "a".repeat(500);
    expect(arrival(`/?utm_source=${long}`)?.utmSource).toHaveLength(200);
  });

  it("round-trips through the cookie", () => {
    const attribution = arrival(
      "/blog/post?utm_source=x",
      "https://news.ycombinator.com/"
    );
    if (!attribution) throw new Error("expected an attribution");
    expect(parseAttribution(serializeAttribution(attribution))).toEqual(attribution);
  });

  it("reads a missing cookie as empty", () => {
    expect(Object.values(parseAttribution(undefined)).some(Boolean)).toBe(false);
  });
});
