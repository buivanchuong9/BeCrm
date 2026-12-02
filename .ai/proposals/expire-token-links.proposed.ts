/**
 * PROPOSED, NOT RUN, NOT WIRED INTO package.json. Copy to scripts/ only after review.
 *
 * Closes the exposure that scripts/audit-token-link-exposure.ts reports:
 *   - expires every still-usable password-reset token (sets usedAt);
 *   - replaces the stored message of every notification that holds a one-time link with the
 *     redaction placeholder the API already uses.
 * Both steps run in one transaction; the default is a dry run that rolls back.
 *
 *   dry run : ts-node ... expire-token-links.ts
 *   apply   : ts-node ... expire-token-links.ts --apply   (also needs CONFIRM_DB=<host/db as printed>)
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PORTAL_LINK_PATHS } from '../src/core/security/portal-link.service';
import { REDACTED_NOTIFICATION_MESSAGE } from '../src/core/notifications/secret-events';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

function target(): string {
  const url = new URL(process.env.DATABASE_URL ?? '');
  return `${url.hostname}${url.pathname}`;
}

class DryRun extends Error {}

async function main() {
  const where = target();
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} against: ${where}`);
  if (apply && process.env.CONFIRM_DB !== where) {
    throw new Error('Refusing to write: set CONFIRM_DB to the target printed above.');
  }
  const now = new Date();
  const markers = [`${PORTAL_LINK_PATHS.passwordReset}?token=`, `${PORTAL_LINK_PATHS.staffActivation}?token=`];

  try {
    await prisma.$transaction(async (tx) => {
      const tokens = await tx.passwordResetToken.updateMany({
        where: { usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      const notifications = await tx.notification.updateMany({
        where: { OR: markers.map((marker) => ({ message: { contains: marker } })) },
        data: { message: REDACTED_NOTIFICATION_MESSAGE },
      });
      console.log(`tokens expired: ${tokens.count}; notifications redacted: ${notifications.count}`);
      if (!apply) throw new DryRun();
    });
  } catch (error) {
    if (!(error instanceof DryRun)) throw error;
    console.log('Dry run: rolled back, nothing was written.');
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
