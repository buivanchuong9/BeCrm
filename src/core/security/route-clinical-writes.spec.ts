import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthenticatedPrincipal } from './auth.types';
import { CLINICAL_WRITE_KEY } from './clinical-write.decorator';
import { ClinicalWriteGuard } from './clinical-write.guard';
import { RouteInfo, collectRoutes } from './route-inventory.spec-helper';

jest.mock('argon2', () => ({}));

/**
 * Every state-changing route is either a clinical write (marked @ClinicalWrite,
 * so platform administration cannot use it) or listed here with the reason it
 * is not clinical authorship. A new route that is in neither place fails this
 * test, which forces the author to decide.
 */
const NON_CLINICAL_WRITES: Record<string, string> = {
  'VisitScansController.scan': 'looks a visit up by its QR code, changes nothing',
  ProductsController: 'shop catalogue and stock, no clinical record',
  PharmacyController: 'retail: counter, product suggestions and sales; the visit is not changed',
  ProductOrdersController: 'retail orders',
  VisitProductOrdersController: "a patient's own purchase",
  StoreController: "a patient's own purchase from the store, no visit or clinical record",
  AiCommercialRequestsController: 'commercial approval of AI credit/plan requests',
  ClinicRoomsController: 'room setup, no clinical record',
  RoomShiftsController: 'staff rostering, no clinical record',
  AuditController: 'client-reported audit events',
  PatientCallsController: 'live audio/video from a chat, nothing is recorded',
  // Patient conversations refuse the platform administrator (ChatAccessService).
  StaffCallsController: 'live audio/video from a chat; the director may join staff groups',
  BreakGlassController: 'owner governance: the audited way platform admins reach clinical data',
  DangerousActionsController: 'owner governance approvals',
  FeatureFlagsController: 'platform configuration',
  IntegrationsController: 'integration operations',
  KioskDevicesController: 'device registration',
  MeController: "the caller's own account settings",
  NotificationsController: 'notification state',
  PractitionersController: 'practitioner schedules',
  SelfSkinAnalysisController: "the caller's own informational AI analysis, no clinical record",
  SelfSkin3dController: 'stateless 3D view of a photo held by the caller, nothing is stored',
  QueueContractController: 'queue operations, no clinical record is written',
  QueueTicketsController: 'queue operations, no clinical record is written',
  RolePermissionsController: 'platform authorization settings',
  SelfAiEntitlementsController: "a patient's own AI plan purchases",
  AiCreditGrantsController: 'free AI analysis credits, an account setting and not clinical data',
  SkinAnalysisController: 'stateless image analysis, nothing is stored for a patient',
  StaffGroupsController: 'staff-only group talk; the director may join by invitation',
  VoiceController: 'speech to text for a staff group message; nothing is stored or written to a record',
  SystemLoadController: 'self load test of the server, touches no records',
  StaffRolesController: 'account administration: staff role changes by a platform owner',
  SupportController: 'support tickets',
  UploadsController: 'file upload bookkeeping, owner-scoped',
  UserOperationsController: 'account data deletion request',
  UsersController: 'account administration',
  WorkflowTemplateVersionsController: 'process template design',
  WorkflowTemplatesController: 'process template design',
  // Rescheduling and cancelling are scheduling actions; only booking creates an encounter.
  'AppointmentsController.cancel': 'scheduling',
  'AppointmentsController.reschedule': 'scheduling',
  'AppointmentsController.markMissed': 'scheduling',
  'AppointmentsController.setStatus': 'scheduling',
  'AppointmentsController.issueCheckInToken': 'scheduling',
  'AppointmentsController.revokeCheckInToken': 'scheduling',
  'AppointmentsController.issueCheckInTokenAlias': 'scheduling',
  'AppointmentsController.revokeCheckInTokenAlias': 'scheduling',
};

const SAFE = new Set<RequestMethod>([RequestMethod.GET, RequestMethod.HEAD, RequestMethod.OPTIONS]);
const HTTP_VERB: Record<number, string> = {
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.PATCH]: 'PATCH',
  [RequestMethod.DELETE]: 'DELETE',
};

const isMarked = (route: RouteInfo): boolean =>
  Boolean(
    Reflect.getMetadata(CLINICAL_WRITE_KEY, route.handlerFn) ??
      Reflect.getMetadata(CLINICAL_WRITE_KEY, route.controllerClass),
  );

const isListedNonClinical = (route: RouteInfo): boolean =>
  route.id in NON_CLINICAL_WRITES || route.controller in NON_CLINICAL_WRITES;

const platformAdmin: AuthenticatedPrincipal = {
  userId: 'super',
  email: 'super@example.com',
  displayName: 'Super',
  portal: 'admin',
  memberships: [
    {
      organizationId: 'org-1',
      clinicLocationId: null,
      departmentId: null,
      role: 'super_administrator',
    },
  ],
};

function guardOutcome(route: RouteInfo): 'allowed' | 'forbidden' {
  const context = {
    getHandler: () => route.handlerFn,
    getClass: () => route.controllerClass,
    switchToHttp: () => ({
      getRequest: () => ({ method: HTTP_VERB[route.method], user: platformAdmin }),
    }),
  } as unknown as ExecutionContext;
  try {
    new ClinicalWriteGuard(new Reflector()).canActivate(context);
    return 'allowed';
  } catch (error) {
    expect((error as { getStatus(): number }).getStatus()).toBe(403);
    return 'forbidden';
  }
}

describe('super_administrator is read-only on clinical data', () => {
  const writes = collectRoutes().filter((route) => !route.isPublic && !SAFE.has(route.method));

  it('finds the state-changing routes', () => {
    expect(writes.length).toBeGreaterThan(100);
  });

  it('classifies every state-changing route as clinical or explicitly non-clinical', () => {
    const unclassified = writes
      .filter((route) => !isMarked(route) && !isListedNonClinical(route))
      .map((route) => route.id);
    expect(unclassified).toEqual([]);
  });

  it('keeps the non-clinical list free of stale or contradictory entries', () => {
    const known = new Set(writes.flatMap((route) => [route.id, route.controller]));
    expect(Object.keys(NON_CLINICAL_WRITES).filter((key) => !known.has(key))).toEqual([]);
    expect(
      writes.filter((route) => isMarked(route) && isListedNonClinical(route)).map((route) => route.id),
    ).toEqual([]);
  });

  it('answers 403 to a super_administrator-only principal on every clinical write route', () => {
    const clinical = writes.filter(isMarked);
    expect(clinical.length).toBeGreaterThan(80);
    const notRefused = clinical.filter((route) => guardOutcome(route) !== 'forbidden');
    expect(notRefused.map((route) => route.id)).toEqual([]);
  });

  it.each([
    ['POST /encounters', 'EncountersController.create'],
    ['POST /appointments', 'AppointmentsController.book'],
  ])('covers %s explicitly', (_label, id) => {
    const route = writes.find((candidate) => candidate.id === id);
    expect(route).toBeDefined();
    expect(guardOutcome(route as RouteInfo)).toBe('forbidden');
  });
});
