import { describe, expect, it } from "bun:test";
import { cachedLoader } from "../src/lib/utils/cached-loader";

describe("cachedLoader", () => {
  it("shares one load between concurrent callers and caches the value", async () => {
    let calls = 0;
    const loader = cachedLoader(async () => ++calls);

    expect(loader.get()).toBeNull();
    const [a, b] = await Promise.all([loader.load(), loader.load()]);

    expect([a, b, calls]).toEqual([1, 1, 1]);
    expect(loader.get()).toBe(1);
  });

  it("retries after a failed load instead of keeping the rejection", async () => {
    let calls = 0;
    const loader = cachedLoader(async () => {
      calls++;
      if (calls === 1) throw new Error("chunk failed");
      return "loaded";
    });

    await expect(loader.load()).rejects.toThrow("chunk failed");
    expect(loader.get()).toBeNull();
    expect(await loader.load()).toBe("loaded");
    expect(calls).toBe(2);
  });
});
