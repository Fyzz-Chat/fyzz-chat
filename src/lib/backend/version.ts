import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";

export function getVersion() {
  if (process.env.APP_VERSION) {
    return process.env.APP_VERSION.replace(/^v/, "");
  }

  try {
    const packageJson = JSON.parse(
      readFileSync(join(process.cwd(), "package.json"), "utf8")
    );
    return packageJson.version as string;
  } catch {
    return "unknown";
  }
}
