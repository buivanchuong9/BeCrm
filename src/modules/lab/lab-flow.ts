/**
 * Changes to lab tests, shared by the lab API and the older visit actions so that both
 * give the same result. Plain functions over a transaction, like visit-flow.
 */
import { Appointment, LabTest, Prisma } from '@prisma/client';
import { ConflictAppError, ValidationAppError } from '../../core/errors/app-error';
import {
  effectiveStatus,
  ensureVisit,
  moveVisit,
  reopenTicket,
  VisitStatus,
} from '../visits/visit-flow';
import { LabFlag, LabStatus, visitStatusAfterLabChange } from './lab-rules';

type Tx = Prisma.TransactionClient;

/** Who made the change. */
export interface By {
  id: string;
  name: string;
}

export interface ResultInput {
  value: string;
  unit?: string | null;
  referenceRange?: string | null;
  flag?: LabFlag | null;
  note?: string | null;
  attachmentIds?: string[];
}

export const MAX_RESULT_FILES = 5;

/** The test as the doctor sees it on the visit. */
export interface VisitTest {
  id: string;
  name: string;
  sampleCode: string | null;
  result: string | null;
  rejectedReason: string | null;
  unit: string | null;
  referenceRange: string | null;
  flag: string | null;
  resultNote: string | null;
  resultedAt: string | null;
  resultedBy: string | null;
}

export const staleTest = () =>
  new ConflictAppError(
    'OPTIMISTIC_LOCK_FAILED',
    'Xét nghiệm vừa được người khác cập nhật. Vui lòng tải lại và thử lại.',
  );

export const wrongTestState = () =>
  new ConflictAppError(
    'INVALID_STATE_TRANSITION',
    'Xét nghiệm không còn ở trạng thái cho phép thao tác này.',
  );

/** Tests of a visit, with the current result of each. */
export async function visitTests(db: Tx, appointmentId: string): Promise<VisitTest[]> {
  const tests = await db.labTest.findMany({
    where: { appointmentId },
    orderBy: { seq: 'asc' },
    include: { results: { orderBy: { revision: 'desc' }, take: 1 } },
  });
  return tests.map((test) => {
    const [result] = test.results;
    return {
      id: test.id,
      name: test.name,
      sampleCode: test.sampleCode,
      result: result?.value ?? null,
      rejectedReason: test.rejectedReason,
      unit: result?.unit ?? null,
      referenceRange: result?.referenceRange ?? null,
      flag: result?.flag ?? null,
      resultNote: result?.note ?? null,
      resultedAt: test.resultedAt?.toISOString() ?? null,
      resultedBy: test.resultedBy,
    };
  });
}

// ---- Notifications ---------------------------------------------------------------------

interface Recipient {
  userId: string;
  role: string;
}

async function tell(
  tx: Tx,
  event: string,
  recipients: Recipient[],
  message: string,
  patientId: string,
) {
  if (!recipients.length) return;
  await tx.notification.createMany({
    data: recipients.map(({ userId, role }) => ({
      event,
      recipientId: userId,
      recipientRole: role,
      channel: 'in_app',
      message,
      relatedPatientId: patientId,
    })),
  });
}

const doctorOf = (appointment: Appointment): Recipient[] => [
  { userId: appointment.doctorId, role: 'doctor' },
];

async function labTechniciansOf(tx: Tx, organizationId: string): Promise<Recipient[]> {
  const members = await tx.userMembership.findMany({
    where: { organizationId, role: 'lab_technician', status: 'active' },
    select: { userId: true },
    distinct: ['userId'],
  });
  return members.map(({ userId }) => ({ userId, role: 'lab_technician' }));
}

/** The nurses looking after this patient. */
async function nursesOf(tx: Tx, patientId: string): Promise<Recipient[]> {
  const now = new Date();
  const team = await tx.patientCareTeamMember.findMany({
    where: {
      patientId,
      relationship: 'assigned_nurse',
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    select: { userId: true },
    distinct: ['userId'],
  });
  return team.map(({ userId }) => ({ userId, role: 'nurse' }));
}

// ---- Tests -------------------------------------------------------------------------------

/** The doctor orders tests: one row each, waiting for a sample. */
export async function orderTests(tx: Tx, appointment: Appointment, names: string[]) {
  await tx.labTest.createMany({
    data: names.map((name) => ({
      appointmentId: appointment.id,
      organizationId: appointment.organizationId,
      name,
      status: 'awaiting_sample',
    })),
  });
  await tell(
    tx,
    'lab.ordered',
    await labTechniciansOf(tx, appointment.organizationId),
    `Có ${names.length} xét nghiệm mới chờ lấy mẫu.`,
    appointment.patientId,
  );
}

/** Saves a change to a test, refusing it when someone else changed the test first. */
async function update(tx: Tx, test: LabTest, data: Prisma.LabTestUncheckedUpdateManyInput) {
  const { count } = await tx.labTest.updateMany({
    where: { id: test.id, version: test.version },
    data: { ...data, version: { increment: 1 } },
  });
  if (!count) throw staleTest();
}

function requireStatus(test: LabTest, ...allowed: LabStatus[]) {
  if (!allowed.includes(test.status as LabStatus)) throw wrongTestState();
}

/** Takes the sample and gives it a code that is used only once. */
export async function collectTest(tx: Tx, test: LabTest, by: By) {
  requireStatus(test, 'awaiting_sample');
  const [{ nextval }] = await tx.$queryRaw<
    [{ nextval: bigint }]
  >`SELECT nextval('visit_sample_seq')`;
  await update(tx, test, {
    status: 'awaiting_result',
    sampleCode: `XN-${String(nextval).padStart(6, '0')}`,
    collectedAt: new Date(),
    collectedBy: by.name,
  });
}

/** The sample is spoilt: keep a record of it and wait for a new one. */
export async function rejectTest(
  tx: Tx,
  test: LabTest,
  appointment: Appointment,
  reason: string,
  by: By,
) {
  requireStatus(test, 'awaiting_result');
  await tx.labRejection.create({
    data: {
      labTestId: test.id,
      organizationId: test.organizationId,
      sampleCode: test.sampleCode!,
      reason,
      rejectedBy: by.name,
    },
  });
  await update(tx, test, {
    status: 'awaiting_sample',
    sampleCode: null,
    collectedAt: null,
    collectedBy: null,
    rejectedReason: reason,
  });
  await tell(
    tx,
    'lab.rejected',
    [...doctorOf(appointment), ...(await nursesOf(tx, appointment.patientId))],
    `Mẫu xét nghiệm "${test.name}" bị hỏng, cần lấy lại: ${reason}`,
    appointment.patientId,
  );
}

/** Files must belong to this test, and a result takes at most five. */
async function checkFiles(tx: Tx, test: LabTest, ids: string[] = []) {
  const unique = [...new Set(ids)];
  if (unique.length > MAX_RESULT_FILES) {
    throw invalid('attachmentIds', `Mỗi kết quả chỉ đính kèm tối đa ${MAX_RESULT_FILES} tệp.`);
  }
  const found = await tx.labAttachment.count({ where: { labTestId: test.id, id: { in: unique } } });
  if (found !== unique.length) throw invalid('attachmentIds', 'Có tệp đính kèm không hợp lệ.');
  return unique;
}

const invalid = (field: string, message: string) =>
  new ValidationAppError([{ field, code: 'VALIDATION_ERROR', message }], message);

const blank = (text: string | null | undefined) => text?.trim() || null;

/** Adds a version of the result and marks the test done. */
async function writeResult(
  tx: Tx,
  test: LabTest,
  input: ResultInput,
  by: By,
  amendReason: string | null,
) {
  const value = input.value?.trim();
  if (!value) throw invalid('value', 'Kết quả không được để trống.');
  const attachmentIds = await checkFiles(tx, test, input.attachmentIds);
  const last = await tx.labResult.aggregate({
    where: { labTestId: test.id },
    _max: { revision: true },
  });
  await tx.labResult.create({
    data: {
      labTestId: test.id,
      revision: (last._max.revision ?? 0) + 1,
      value,
      unit: blank(input.unit),
      referenceRange: blank(input.referenceRange),
      flag: input.flag ?? null,
      note: blank(input.note),
      attachmentIds,
      amendReason,
      createdById: by.id,
      createdBy: by.name,
    },
  });
  await update(tx, test, { status: 'resulted', resultedAt: new Date(), resultedBy: by.name });
}

/** The first result of a test; a critical one reaches the doctor at once. */
export async function recordResult(
  tx: Tx,
  test: LabTest,
  appointment: Appointment,
  input: ResultInput,
  by: By,
) {
  requireStatus(test, 'awaiting_result');
  await writeResult(tx, test, input, by, null);
  if (input.flag === 'critical') {
    await tell(
      tx,
      'lab.critical_result',
      doctorOf(appointment),
      `Kết quả xét nghiệm "${test.name}" ở mức nguy kịch.`,
      appointment.patientId,
    );
  }
}

/**
 * A result already sent is not changed: the new version becomes the current one and the
 * old stays. A signed visit gets a line in its addenda so that the signer knows.
 */
export async function amendResult(
  tx: Tx,
  test: LabTest,
  appointment: Appointment,
  input: ResultInput,
  reason: string,
  by: By,
) {
  requireStatus(test, 'resulted');
  await writeResult(tx, test, input, by, reason);
  await tell(
    tx,
    input.flag === 'critical' ? 'lab.critical_result' : 'lab.amended',
    doctorOf(appointment),
    `Kết quả xét nghiệm "${test.name}" đã được sửa: ${reason}`,
    appointment.patientId,
  );
  const visit = await ensureVisit(tx, appointment);
  const status = effectiveStatus(appointment.status, visit.status);
  if (status === 'awaiting_pharmacy' || status === 'closed') {
    const data = visit.data as { addenda?: Array<{ text: string; by: string; at: string }> };
    const addendum = {
      text: `Kết quả xét nghiệm "${test.name}" đã được sửa: ${reason}`,
      by: by.name,
      at: new Date().toISOString(),
    };
    await moveVisit(tx, appointment, visit, status, {
      actorId: by.id,
      actorName: by.name,
      data: { addenda: [...(data.addenda ?? []), addendum] },
    });
  }
}

/**
 * Brings the visit in line with its tests after any change to them. Once every result is
 * in, the visit goes back to the doctor, who is told and the patient rejoins the queue.
 */
export async function syncVisit(tx: Tx, appointmentId: string, by: By): Promise<VisitStatus> {
  const appointment = await tx.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
  const visit = await ensureVisit(tx, appointment);
  const current = effectiveStatus(appointment.status, visit.status);
  const tests = await tx.labTest.findMany({ where: { appointmentId }, select: { status: true } });
  const next = visitStatusAfterLabChange(
    current,
    tests.map((test) => test.status as LabStatus),
  );
  if (next === current) return current;
  await moveVisit(tx, appointment, visit, next, { actorId: by.id, actorName: by.name });
  if (next === 'results_ready') {
    await reopenTicket(tx, appointmentId);
    await tell(
      tx,
      'visit.results_ready',
      doctorOf(appointment),
      'Đã đủ kết quả xét nghiệm.',
      appointment.patientId,
    );
  }
  return next;
}
