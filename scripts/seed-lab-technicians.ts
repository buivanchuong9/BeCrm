import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

/**
 * Creates the lab technician accounts used to try the lab screens (role `lab_technician`).
 * Safe to run again: an account that exists keeps its record and gets the password reset.
 *
 * Needs an organization and clinic location to exist already (seed-demo-doctors creates them).
 *
 * Usage:
 *   npx ts-node -r tsconfig-paths/register scripts/seed-lab-technicians.ts
 *   LAB_TECH_PASSWORD=... to use another password.
 */
const prisma = new PrismaClient();

const ORG_CODE = process.env.ORG_CODE?.trim() || 'dermahealth';
const CLINIC_CODE = 'main-clinic';
const PASSWORD = process.env.LAB_TECH_PASSWORD ?? 'Admin1234567@@';

const TECHNICIANS = [
  { email: 'ktv.xetnghiem1@demo.dermahealth.vn', displayName: 'KTV. Nguyễn Văn An' },
  { email: 'ktv.xetnghiem2@demo.dermahealth.vn', displayName: 'KTV. Trần Thị Bích' },
];

async function main() {
  const pepper = process.env.PASSWORD_PEPPER?.trim();
  if (!pepper) throw new Error('PASSWORD_PEPPER must be set.');

  const organization = await prisma.organization.findUnique({ where: { code: ORG_CODE } });
  if (!organization) throw new Error(`Organization "${ORG_CODE}" not found.`);
  const clinic = await prisma.clinicLocation.findFirst({
    where: { organizationId: organization.id, code: CLINIC_CODE },
  });
  if (!clinic) throw new Error(`Clinic location "${CLINIC_CODE}" not found.`);

  // Same hashing as the login: argon2id over the password and the server's pepper.
  const passwordHash = await argon2.hash(`${PASSWORD}${pepper}`, { type: argon2.argon2id });

  for (const { email, displayName } of TECHNICIANS) {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.upsert({
        where: { email },
        update: {
          displayName,
          passwordHash,
          status: 'active',
          failedLoginCount: 0,
          lockedUntil: null,
        },
        create: {
          email,
          displayName,
          passwordHash,
          status: 'active',
          emailVerifiedAt: new Date(),
        },
      });
      const membership = {
        userId: user.id,
        organizationId: organization.id,
        role: 'lab_technician' as const,
      };
      if (!(await tx.userMembership.findFirst({ where: membership }))) {
        await tx.userMembership.create({
          data: { ...membership, clinicLocationId: clinic.id, status: 'active' },
        });
      }
    });
    console.log(`OK ${displayName} <${email}>`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(`Lab technician seed failed: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
