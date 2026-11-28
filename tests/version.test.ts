import { afterEach, beforeAll, describe, expect, it, mock } from "bun:test";
import packageJson from "../package.json";

void mock.module("server-only", () => ({}));

let getVersion: typeof import("../src/lib/backend/version").getVersion;

beforeAll(async () => {
  ({ getVersion } = await import("../src/lib/backend/version"));
});

const originalAppVersion = process.env.APP_VERSION;

afterEach(() => {
  if (originalAppVersion === undefined) delete process.env.APP_VERSION;
  else process.env.APP_VERSION = originalAppVersion;
});

describe("getVersion", () => {
  it("prefers APP_VERSION so a reused image reports the released version", () => {
    process.env.APP_VERSION = "v9.9.9";

    expect(getVersion()).toBe("9.9.9");
  });

  it("falls back to package.json when APP_VERSION is unset", () => {
    delete process.env.APP_VERSION;

    expect(getVersion()).toBe(packageJson.version);
  });

  it("falls back to package.json when a push without a release sets APP_VERSION empty", () => {
    process.env.APP_VERSION = "";

    expect(getVersion()).toBe(packageJson.version);
  });
});
