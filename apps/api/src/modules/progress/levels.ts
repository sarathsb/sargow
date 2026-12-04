import type { Prisma } from '@prisma/client';

/** Level n starts at 100 * n(n-1)/2 XP: 100, 300, 600, 1000 for levels 2 to 5. */
export function levelForXp(totalXp: number): number {
  return Math.floor((1 + Math.sqrt(1 + 8 * (Math.max(0, totalXp) / 100))) / 2);
}

/** Adds XP and moves the level with it. Use this for every XP award. */
export async function awardXp(
  tx: Prisma.TransactionClient,
  userId: string,
  gain: number,
) {
  const row = await tx.userXp.upsert({
    where: { userId },
    create: { userId, totalXp: gain, level: levelForXp(gain) },
    update: { totalXp: { increment: gain } },
  });
  const level = levelForXp(row?.totalXp ?? gain);
  if (row && row.level !== level)
    await tx.userXp.update({ where: { userId }, data: { level } });
}
