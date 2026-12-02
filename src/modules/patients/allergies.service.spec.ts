import { AllergiesService } from './allergies.service';
import { PatientAccessService } from './patient-access.service';
import { AppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';

const ORG = 'org-1';
const OTHER_ORG = 'org-2';
const OWN_PATIENT = 'patient-own';
const OTHER_PATIENT = 'patient-other';

function principal(userId: string, role: string): AuthenticatedPrincipal {
  return {
    userId,
    email: `${userId}@example.com`,
    displayName: userId,
    portal: role === 'patient' ? 'user' : 'admin',
    memberships: [
      { organizationId: ORG, clinicLocationId: null, departmentId: null, role: role as never },
    ],
  };
}

const patientUser = principal('user-own', 'patient');
const doctor = principal('user-doctor', 'doctor');
const nurse = principal('user-nurse', 'nurse');
const receptionist = principal('user-reception', 'receptionist');
const superAdmin = principal('user-super', 'super_administrator');

function patientRow(id: string, userId: string | null) {
  return { id, userId, organizationId: ORG };
}

function allergyRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'allergy-1',
    patientId: OWN_PATIENT,
    organizationId: ORG,
    clinicLocationId: null,
    encounterId: null,
    category: 'medication',
    substance: 'Penicillin',
    substanceCode: null,
    reaction: null,
    severity: null,
    onsetDate: null,
    effectiveAt: null,
    verificationStatus: 'patient_reported',
    verifiedAt: null,
    verifiedByUserId: null,
    note: null,
    active: true,
    recordedAt: new Date('2026-01-01T00:00:00.000Z'),
    sourceType: 'patient_reported',
    supersedesId: null,
    enteredInErrorAt: null,
    ...overrides,
  };
}

async function failure(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    return error as AppError;
  }
  throw new Error('Expected the call to be rejected');
}

function codeOf(error: AppError): string {
  return (error.getResponse() as { code: string }).code;
}

describe('AllergiesService — patient visibility, write authority and reference ownership', () => {
  let prisma: any;
  let audit: any;
  let patients: any;
  let service: AllergiesService;
  // Which patients each user can see through the shared visibility check.
  let visibleTo: Record<string, string[]>;

  beforeEach(() => {
    visibleTo = {
      [patientUser.userId]: [OWN_PATIENT],
      [doctor.userId]: [OWN_PATIENT],
      [nurse.userId]: [OWN_PATIENT],
      [receptionist.userId]: [OWN_PATIENT, OTHER_PATIENT],
      [superAdmin.userId]: [OWN_PATIENT, OTHER_PATIENT],
    };
    const owners: Record<string, string | null> = {
      [OWN_PATIENT]: patientUser.userId,
      [OTHER_PATIENT]: 'user-someone-else',
    };

    patients = {
      findVisibleById: jest.fn(async (p: AuthenticatedPrincipal, id: string) =>
        (visibleTo[p.userId] ?? []).includes(id) ? patientRow(id, owners[id] ?? null) : null,
      ),
    };
    prisma = {
      // Legacy lookup: succeeds for any existing patient with no access check.
      patient: {
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
          where.id in owners ? patientRow(where.id, owners[where.id]) : null,
        ),
      },
      allergyIntolerance: {
        findMany: jest.fn(async () => [allergyRow()]),
        findUnique: jest.fn(async () => allergyRow({ patientId: OWN_PATIENT })),
        create: jest.fn(async ({ data }: any) => allergyRow({ ...data, id: 'allergy-new' })),
        update: jest.fn(async ({ data }: any) => allergyRow(data)),
        count: jest.fn(async () => 0),
      },
      allergyKnowledgeAssessment: {
        findFirst: jest.fn(async () => null),
        create: jest.fn(async ({ data }: any) => ({
          id: 'assessment-1',
          assessedAt: new Date('2026-01-01T00:00:00.000Z'),
          ...data,
        })),
      },
      medicalEncounter: {
        findFirst: jest.fn(async ({ where }: any) =>
          where.patientId === OWN_PATIENT && where.id === 'enc-own' ? { id: 'enc-own' } : null,
        ),
      },
      clinicLocation: {
        findFirst: jest.fn(async ({ where }: any) =>
          where.organizationId === ORG && where.id === 'clinic-org1' ? { id: 'clinic-org1' } : null,
        ),
      },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    audit = { write: jest.fn(async () => null) };
    service = new AllergiesService(prisma, audit, new PatientAccessService(patients));
  });

  describe('list', () => {
    it('returns allergies of a patient the caller can see', async () => {
      await expect(service.list(patientUser, OWN_PATIENT)).resolves.toHaveLength(1);
    });

    it('hides another patient behind 404 and never queries their allergies', async () => {
      const error = await failure(service.list(patientUser, OTHER_PATIENT));
      expect(codeOf(error)).toBe('PATIENT_NOT_FOUND');
      expect(error.getStatus()).toBe(404);
      expect(prisma.allergyIntolerance.findMany).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    const dto = { category: 'medication', substance: 'Penicillin' } as never;

    it('lets a patient record an allergy on their own record', async () => {
      const result = await service.create(patientUser, OWN_PATIENT, dto);
      expect(result.id).toBe('allergy-new');
      expect(prisma.allergyIntolerance.create).toHaveBeenCalledTimes(1);
    });

    it('rejects a patient writing to another patient and writes nothing', async () => {
      const error = await failure(service.create(patientUser, OTHER_PATIENT, dto));
      expect(codeOf(error)).toBe('PATIENT_NOT_FOUND');
      expect(prisma.allergyIntolerance.create).not.toHaveBeenCalled();
    });

    it('lets a doctor who can see the patient record an allergy', async () => {
      await expect(service.create(doctor, OWN_PATIENT, dto)).resolves.toBeDefined();
    });

    it('rejects a doctor who cannot see the patient', async () => {
      const error = await failure(service.create(doctor, OTHER_PATIENT, dto));
      expect(codeOf(error)).toBe('PATIENT_NOT_FOUND');
      expect(prisma.allergyIntolerance.create).not.toHaveBeenCalled();
    });

    it.each([
      ['receptionist', receptionist, OTHER_PATIENT],
      ['super_administrator', superAdmin, OTHER_PATIENT],
    ])('rejects a visible %s who is neither the patient nor a doctor/nurse', async (_n, user, id) => {
      const error = await failure(service.create(user, id, dto));
      expect(error.getStatus()).toBe(403);
      expect(prisma.allergyIntolerance.create).not.toHaveBeenCalled();
    });

    it('rejects an encounterId that belongs to a different patient', async () => {
      const error = await failure(
        service.create(patientUser, OWN_PATIENT, {
          category: 'medication',
          substance: 'Penicillin',
          encounterId: 'enc-of-someone-else',
        } as never),
      );
      expect(codeOf(error)).toBe('VALIDATION_ERROR');
      expect(prisma.allergyIntolerance.create).not.toHaveBeenCalled();
    });

    it('rejects a clinicLocationId from a different organization', async () => {
      prisma.clinicLocation.findFirst.mockImplementation(async ({ where }: any) =>
        where.organizationId === OTHER_ORG ? { id: where.id } : null,
      );
      const error = await failure(
        service.create(patientUser, OWN_PATIENT, {
          category: 'medication',
          substance: 'Penicillin',
          clinicLocationId: 'clinic-org2',
        } as never),
      );
      expect(codeOf(error)).toBe('VALIDATION_ERROR');
      expect(prisma.allergyIntolerance.create).not.toHaveBeenCalled();
    });

    it('accepts references that belong to the patient', async () => {
      await expect(
        service.create(patientUser, OWN_PATIENT, {
          category: 'medication',
          substance: 'Penicillin',
          encounterId: 'enc-own',
          clinicLocationId: 'clinic-org1',
        } as never),
      ).resolves.toBeDefined();
    });
  });

  describe.each([
    ['verify', (user: AuthenticatedPrincipal, id: string) => service.verify(user, id, 'allergy-1')],
    [
      'correct',
      (user: AuthenticatedPrincipal, id: string) =>
        service.correct(user, id, 'allergy-1', { reason: 'typo' } as never),
    ],
    [
      'enterInError',
      (user: AuthenticatedPrincipal, id: string) =>
        service.enterInError(user, id, 'allergy-1', { reason: 'wrong chart' } as never),
    ],
  ])('%s', (_name, call) => {
    it('still requires a clinician (unchanged)', async () => {
      const error = await failure(call(patientUser, OWN_PATIENT));
      expect(codeOf(error)).toBe('CLINICIAN_REQUIRED');
    });

    it('lets a doctor who can see the patient proceed', async () => {
      await expect(call(doctor, OWN_PATIENT)).resolves.toBeDefined();
    });

    it('rejects a nurse who cannot see the patient', async () => {
      const error = await failure(call(nurse, OTHER_PATIENT));
      expect(codeOf(error)).toBe('PATIENT_NOT_FOUND');
      expect(prisma.allergyIntolerance.update).not.toHaveBeenCalled();
    });
  });

  describe('assessKnowledgeState', () => {
    it('still requires a clinician for no_known_allergies (unchanged)', async () => {
      const error = await failure(
        service.assessKnowledgeState(patientUser, OWN_PATIENT, {
          knowledgeState: 'no_known_allergies',
        } as never),
      );
      expect(codeOf(error)).toBe('CLINICIAN_REQUIRED');
    });

    it('lets a patient set the unknown state on their own record', async () => {
      await expect(
        service.assessKnowledgeState(patientUser, OWN_PATIENT, { knowledgeState: 'unknown' } as never),
      ).resolves.toBeDefined();
    });

    it('rejects a patient assessing another patient', async () => {
      const error = await failure(
        service.assessKnowledgeState(patientUser, OTHER_PATIENT, { knowledgeState: 'unknown' } as never),
      );
      expect(codeOf(error)).toBe('PATIENT_NOT_FOUND');
      expect(prisma.allergyKnowledgeAssessment.create).not.toHaveBeenCalled();
    });

    it('rejects a visible receptionist who is neither the patient nor a clinician', async () => {
      const error = await failure(
        service.assessKnowledgeState(receptionist, OTHER_PATIENT, {
          knowledgeState: 'unknown',
        } as never),
      );
      expect(error.getStatus()).toBe(403);
      expect(prisma.allergyKnowledgeAssessment.create).not.toHaveBeenCalled();
    });

    it('rejects an encounterId that belongs to a different patient', async () => {
      const error = await failure(
        service.assessKnowledgeState(doctor, OWN_PATIENT, {
          knowledgeState: 'known_allergies',
          encounterId: 'enc-of-someone-else',
        } as never),
      );
      expect(codeOf(error)).toBe('VALIDATION_ERROR');
      expect(prisma.allergyKnowledgeAssessment.create).not.toHaveBeenCalled();
    });
  });
});
