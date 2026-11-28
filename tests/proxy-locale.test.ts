import { beforeAll, describe, expect, it, mock } from "bun:test";
import { NextRequest } from "next/server";

void mock.module("server-only", () => ({}));

let proxy: typeof import("../src/proxy").proxy;

beforeAll(async () => {
  ({ proxy } = await import("../src/proxy"));
});

async function localeCookieFor(acceptLanguage: string) {
  const request = new NextRequest("http://localhost/", {
    headers: { "accept-language": acceptLanguage },
  });
  const response = await proxy(request);
  return response.cookies.get("locale")?.value;
}

describe("proxy locale negotiation", () => {
  it("falls back to the default locale for a wildcard Accept-Language", async () => {
    expect(await localeCookieFor("*")).toBe("en");
  });

  it("ignores the wildcard when real languages are also listed", async () => {
    expect(await localeCookieFor("hu-HU, *;q=0.5")).toBe("hu");
  });

  it("picks a supported language from the header", async () => {
    expect(await localeCookieFor("de-DE,de;q=0.9,en;q=0.8")).toBe("de");
  });
});
