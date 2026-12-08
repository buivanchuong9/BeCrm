import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

/**
 * Creates the clinic's pharmacist account (role `pharmacist` only), in the same organization
 * and location as a doctor. Safe to run again: the account is not duplicated and keeps its
 * password unless SEED_PHARMACIST_RESET_PASSWORD=true.
 *
 * Usage:
 *   SEED_PHARMACIST_PASSWORD=... npm run db:seed:pharmacist
 *   Optional: SEED_PHARMACIST_EMAIL, ORG_CODE.
 */
const prisma = new PrismaClient();

const ORG_CODE = process.env.ORG_CODE?.trim() || 'dermahealth';
const EMAIL = (process.env.SEED_PHARMACIST_EMAIL?.trim() || 'duocsi@dermahealth.vn').toLowerCase();
const RESET = process.env.SEED_PHARMACIST_RESET_PASSWORD === 'true';

async function main() {
  const pepper = process.env.PASSWORD_PEPPER?.trim();
  if (!pepper) throw new Error('PASSWORD_PEPPER must be set.');
  const password = process.env.SEED_PHARMACIST_PASSWORD ?? '';
  if (password.length < 12) {
    throw new Error('SEED_PHARMACIST_PASSWORD must be set and at least 12 characters long.');
  }

  const organization = await prisma.organization.findFirst({
    where: { code: { equals: ORG_CODE, mode: 'insensitive' } },
  });
  if (!organization) throw new Error(`Organization "${ORG_CODE}" not found.`);

  const doctor = await prisma.userMembership.findFirst({
    where: {
      organizationId: organization.id,
      role: 'doctor',
      status: 'active',
      clinicLocationId: { not: null },
    },
    orderBy: { createdAt: 'asc' },
  });
  const clinicLocationId =
    doctor?.clinicLocationId ??
    (
      await prisma.clinicLocation.findFirst({
        where: { organizationId: organization.id, status: 'active' },
        orderBy: { createdAt: 'asc' },
      })
    )?.id;
  if (!clinicLocationId) throw new Error('The organization has no active clinic location.');

  await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { email: EMAIL },
      include: { memberships: true },
    });
    // Never take over someone's account just because the address matches.
    if (existing?.memberships.some((m) => m.role !== 'pharmacist')) {
      throw new Error(`${EMAIL} already belongs to an account with other roles.`);
    }
    // Same hashing as the login: argon2id over the password and the server's pepper.
    const credentials =
      !existing?.passwordHash || RESET
        ? {
            passwordHash: await argon2.hash(`${password}${pepper}`, { type: argon2.argon2id }),
            failedLoginCount: 0,
            lockedUntil: null,
          }
        : {};
    const user = await tx.user.upsert({
      where: { email: EMAIL },
      update: { status: 'active', ...credentials },
      create: {
        email: EMAIL,
        displayName: 'Dược sĩ phòng khám',
        status: 'active',
        emailVerifiedAt: new Date(),
        ...credentials,
      },
    });
    const membership = existing?.memberships.find((m) => m.organizationId === organization.id);
    if (!membership) {
      await tx.userMembership.create({
        data: {
          userId: user.id,
          organizationId: organization.id,
          clinicLocationId,
          role: 'pharmacist',
        },
      });
    } else if (membership.status !== 'active') {
      await tx.userMembership.update({ where: { id: membership.id }, data: { status: 'active' } });
    }
  });
  console.log(`OK pharmacist <${EMAIL}>`);
}

main()
  .catch((error: unknown) => {
    console.error(`Pharmacist seed failed: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
