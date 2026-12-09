import "server-only";

import prisma from "@/lib/prisma/prisma";
import type { Attribution } from "@/lib/utils/attribution";

// Separate from dao/users.ts, which imports @/auth: auth.ts calls this, so
// living there would be a circular import.
export async function saveUserAcquisition(
  userId: string,
  attribution: Attribution
): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: attribution });
}
