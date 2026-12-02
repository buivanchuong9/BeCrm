import { PatientsService } from './patients.service';

jest.mock('argon2', () => ({}));

const admin = {
  userId: 'admin-1',
  email: 'a@example.com',
  displayName: 'Admin',
  portal: 'admin',
  memberships: [
    { organizationId: 'org-a', clinicLocationId: null, departmentId: null, role: 'medical_administrator' },
  ],
} as any;

const patient = {
  id: 'p1',
  organizationId: 'org-a',
  code: 'PT-1',
  name: 'P',
  userId: 'patient-user',
  dob: new Date('1990-01-01T00:00:00.000Z'),
  gender: 'male',
  phone: '0900000000',
  email: 'p@example.com',
  address: null,
  bloodType: 'unknown',
  heightCm: null,
  weightKg: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  version: 1,
  primaryDoctorId: null,
  primaryDoctor: null,
} as any;

describe('PatientsService.update primaryDoctorId', () => {
  let prisma: any;
  let patients: any;
  let service: PatientsService;
  let doctorMembership: unknown;

  beforeEach(() => {
    doctorMembership = { id: 'm1' };
    prisma = {
      userMembership: { findFirst: jest.fn(async () => doctorMembership) },
      $transaction: jest.fn(async (cb: any) =>
        cb({ patient: { updateMany: jest.fn(async () => ({ count: 1 })), findUniqueOrThrow: jest.fn(async () => patient) } }),
      ),
    };
    patients = {
      findVisibleById: jest.fn(async () => patient),
      replacePrimaryDoctorCareTeamRow: jest.fn(),
    };
    service = new PatientsService(prisma, patients, {} as any, { write: jest.fn() } as any);
  });

  it("accepts a doctor who works in the patient's organization", async () => {
    await service.update(admin, 'p1', { version: 1, primaryDoctorId: 'doc-a' } as any, {});
    expect(prisma.userMembership.findFirst).toHaveBeenCalledWith({
      where: { userId: 'doc-a', organizationId: 'org-a', role: 'doctor', status: 'active' },
      select: { id: true },
    });
    expect(patients.replacePrimaryDoctorCareTeamRow).toHaveBeenCalled();
  });

  it('refuses a user who is not an active doctor of that organization and grants nothing', async () => {
    doctorMembership = null;
    await expect(
      service.update(admin, 'p1', { version: 1, primaryDoctorId: 'user-of-other-org' } as any, {}),
    ).rejects.toMatchObject({ status: 400 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(patients.replacePrimaryDoctorCareTeamRow).not.toHaveBeenCalled();
  });

  it('still lets the primary doctor be cleared', async () => {
    await service.update(admin, 'p1', { version: 1, primaryDoctorId: null } as any, {});
    expect(prisma.userMembership.findFirst).not.toHaveBeenCalled();
  });
});
