import { describe, expect, it } from "bun:test";
import type { HighlightOptions } from "streamdown";
import { hasMath, lazyCode } from "../src/lib/markdown/plugins";

const options: HighlightOptions = {
  code: "const x = 1;",
  language: "ts",
  themes: ["github-light", "github-dark"],
};

function highlightOnceLoaded(): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const immediate = lazyCode.highlight(options, resolve);
    if (immediate) resolve(immediate);
    setTimeout(() => reject(new Error("no highlight within 10s")), 10_000);
  });
}

describe("lazy code highlighter", () => {
  it("loads shiki on first use and hands the tokens to the callback", async () => {
    const tokens = await new Promise<unknown>((resolve, reject) => {
      const first = lazyCode.highlight(options, resolve);
      expect(first).toBeNull();
      setTimeout(() => reject(new Error("no highlight within 10s")), 10_000);
    });
    expect(tokens).toHaveProperty("tokens");
  });

  it("returns cached tokens synchronously once loaded", async () => {
    await highlightOnceLoaded();
    expect(lazyCode.highlight(options)).toHaveProperty("tokens");
  });
});

describe("math detection", () => {
  it("needs a $$ block", () => {
    expect(hasMath("Costs $5 and $10")).toBe(false);
    expect(hasMath("$$E = mc^2$$")).toBe(true);
    expect(hasMath(undefined)).toBe(false);
  });
});
