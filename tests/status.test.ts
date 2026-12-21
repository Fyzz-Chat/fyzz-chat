import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";
import { resetStatusCache, status } from "@/lib/backend/status";

const realFetch = globalThis.fetch;
let calls = 0;

function serveStatusPages(respond: (init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = ((_url: string, init?: RequestInit) => {
    calls++;
    return respond(init);
  }) as unknown as typeof fetch;
}

const operational = () =>
  Promise.resolve(
    Response.json({
      components: [
        { name: "Responses", status: "operational" },
        { name: "Claude API (api.anthropic.com)", status: "operational" },
        { name: "API", status: "operational" },
      ],
    })
  );

describe("status", () => {
  beforeEach(() => {
    calls = 0;
    resetStatusCache();
    setSystemTime(new Date("2026-12-21T10:00:00Z"));
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    setSystemTime();
  });

  it("reuses one check of the status pages for a minute", async () => {
    serveStatusPages(operational);

    expect((await status()).all).toBe(true);
    await status();
    expect(calls).toBe(3);

    setSystemTime(new Date("2026-12-21T10:01:01Z"));
    await status();
    expect(calls).toBe(6);
  });

  it("checks again on the next call after a failed check", async () => {
    serveStatusPages(() => Promise.reject(new Error("network down")));
    await expect(status()).rejects.toThrow("network down");

    serveStatusPages(operational);
    expect((await status()).all).toBe(true);
  });

  it("gives up on a status page that does not answer", async () => {
    serveStatusPages(
      (init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        })
    );

    await expect(status({ timeoutMs: 20 })).rejects.toThrow();
  });
});
