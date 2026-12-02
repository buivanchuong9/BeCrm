/**
 * PROPOSED, NOT RUN, NOT WIRED INTO package.json. Copy to scripts/ only after review.
 *
 * Idempotency records written before the content-free rollout by the two clinical/upload
 * routes hold the whole response (images included). This empties `response_body` on those
 * records. Nothing else is changed, and nothing is printed except counts.
 *
 *   dry run : ROLLOUT_AT=<ISO time the new version went live> ts-node ... minimise-stored-responses.ts
 *   apply   : the same, plus --apply and CONFIRM_DB=<host/db as printed>
 *
 * Irreversible. Backups taken earlier still contain the old data.
 */
import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

/** `route` is stored as "<METHOD> <path>"; only these upload routes stored full responses. */
const ROUTE_SUFFIXES = ['/ai/skin-analysis-cases', '/uploads'];

function target(): string {
  const url = new URL(process.env.DATABASE_URL ?? '');
  return `${url.hostname}${url.pathname}`;
}

class DryRun extends Error {}

async function main() {
  const where = target();
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} against: ${where}`);
  const rolloutAt = new Date(process.env.ROLLOUT_AT ?? '');
  if (Number.isNaN(rolloutAt.getTime())) {
    throw new Error('Set ROLLOUT_AT to the ISO time the new version went live.');
  }
  if (apply && process.env.CONFIRM_DB !== where) {
    throw new Error('Refusing to write: set CONFIRM_DB to the target printed above.');
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const suffix of ROUTE_SUFFIXES) {
        const { count } = await tx.idempotencyRecord.updateMany({
          where: {
            route: { startsWith: 'POST ', endsWith: suffix },
            createdAt: { lt: rolloutAt },
            AND: [
              { responseBody: { not: Prisma.DbNull } },
              { responseBody: { not: {} } },
            ],
          },
          data: { responseBody: {} },
        });
        console.log(`${suffix}: ${count} record(s) ${apply ? 'emptied' : 'would be emptied'}`);
      }
      if (!apply) throw new DryRun();
    });
  } catch (error) {
    if (!(error instanceof DryRun)) throw error;
    console.log('Dry run: rolled back, nothing was written.');
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'failed');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
