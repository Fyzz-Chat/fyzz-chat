import { beforeAll, describe, expect, it, mock } from "bun:test";
import Transport from "winston-transport";

void mock.module("server-only", () => ({}));

let logger: typeof import("../src/lib/logger").logger;

beforeAll(async () => {
  ({ logger } = await import("../src/lib/logger"));
});

type LoggedInfo = Record<string, unknown>;

class PrismaLikeError extends Error {
  name = "PrismaClientValidationError";
  clientVersion = "7.8.0";
}

class CaptureTransport extends Transport {
  entries: LoggedInfo[] = [];

  log(info: LoggedInfo, callback: () => void) {
    this.entries.push({ ...info });
    callback();
  }
}

function captureError(error: Error) {
  const capture = new CaptureTransport();
  logger.add(capture);
  logger.error(error);
  logger.remove(capture);
  return capture.entries[0] ?? {};
}

describe("logger", () => {
  it("keeps the message and stack when a transport copies the log entry", () => {
    const entry = captureError(
      new PrismaLikeError("Invalid `prisma.user.update()` invocation")
    );

    expect(String(entry.message)).toContain("Invalid `prisma.user.update()` invocation");
    expect(String(entry.stack)).toContain("logger.test.ts");
    expect(entry.name).toBe("PrismaClientValidationError");
  });
});
