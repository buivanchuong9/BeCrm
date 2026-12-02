/**
 * READ-ONLY. Lists the places where a one-time link may have been stored in clear text:
 *   1. password_reset_tokens that are still usable (unused and not expired);
 *   2. notifications whose stored message holds a password-reset or activation link.
 *
 * It only issues SELECT-equivalent calls (findMany/count) and never prints a message body,
 * a token or a hash. Staff activation tokens are stored hashed only, so none can appear
 * here; pending invitations are counted because their raw link left the server once, in the
 * invite response.
 *
 *   npx ts-node -r tsconfig-paths/register scripts/audit-token-link-exposure.ts
 *
 * The target database comes from DATABASE_URL; only its host and database name are echoed
 * so the operator can confirm which environment is being read. Run it on a restored copy
 * first; do not point it at production without the owner's go-ahead.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PORTAL_LINK_PATHS } from '../src/core/security/portal-link.service';

const prisma = new PrismaClient();

function describeTarget(): string {
  try {
    const url = new URL(process.env.DATABASE_URL ?? '');
    return `${url.hostname}${url.pathname}`;
  } catch {
    return '(DATABASE_URL missing or unparsable)';
  }
}

async function main() {
  console.log(`READ-ONLY audit against: ${describeTarget()}`);
  const now = new Date();

  const liveTokens = await prisma.passwordResetToken.findMany({
    where: { usedAt: null, expiresAt: { gt: now } },
    select: { id: true, userId: true, createdAt: true, expiresAt: true },
    orderBy: { createdAt: 'asc' },
  });
  console.log(`\nUsable password-reset tokens: ${liveTokens.length}`);
  for (const t of liveTokens) {
    console.log(`  token=${t.id} user=${t.userId} created=${t.createdAt.toISOString()} expires=${t.expiresAt.toISOString()}`);
  }

  const linkMarkers = [
    `${PORTAL_LINK_PATHS.passwordReset}?token=`,
    `${PORTAL_LINK_PATHS.staffActivation}?token=`,
  ];
  const holdsLink = { OR: linkMarkers.map((marker) => ({ message: { contains: marker } })) };
  const notifications = await prisma.notification.findMany({
    where: holdsLink,
    select: { id: true, event: true, recipientId: true, status: true, channel: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  console.log(`\nNotifications whose message holds a one-time link: ${notifications.length}`);
  const byStatus = new Map<string, number>();
  for (const n of notifications) byStatus.set(`${n.event}/${n.status}`, (byStatus.get(`${n.event}/${n.status}`) ?? 0) + 1);
  for (const [key, count] of byStatus) console.log(`  ${key}: ${count}`);
  for (const n of notifications) {
    console.log(`  notification=${n.id} event=${n.event} status=${n.status} recipient=${n.recipientId} created=${n.createdAt.toISOString()}`);
  }

  const pendingInvitations = await prisma.staffInvitation.count({
    where: { status: 'pending', expiresAt: { gt: now } },
  });
  console.log(`\nPending staff invitations whose link was handed out once: ${pendingInvitations} (hash-only at rest)`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
