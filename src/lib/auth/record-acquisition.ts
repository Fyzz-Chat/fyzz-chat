import "server-only";

import { cookies } from "next/headers";
import { saveUserAcquisition } from "@/lib/dao/acquisition";
import { logger } from "@/lib/logger";
import {
  ATTRIBUTION_COOKIE,
  hasAttribution,
  parseAttribution,
} from "@/lib/utils/attribution";

// Written after creation rather than as part of it: better-auth owns the insert,
// and a signup must never fail because a cookie was unreadable.
export async function recordAcquisition(userId: string): Promise<void> {
  try {
    const attribution = parseAttribution(
      (await cookies()).get(ATTRIBUTION_COOKIE)?.value
    );
    if (!hasAttribution(attribution)) return;

    await saveUserAcquisition(userId, attribution);
  } catch (error) {
    logger.error(`Could not record acquisition for ${userId}: ${String(error)}`);
  }
}
