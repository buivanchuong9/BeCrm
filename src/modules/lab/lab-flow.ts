/**
 * Changes to lab tests, shared by the lab API and the older visit actions so that both
 * give the same result. Plain functions over a transaction, like visit-flow.
 */
import { Appointment, LabOrder, LabTest, Prisma } from '@prisma/client';
import { ConflictAppError, ValidationAppError } from '../../core/errors/app-error';
import {
  effectiveStatus,
  ensureVisit,
  moveVisit,
  reopenTicket,
  VisitStatus,
} from '../visits/visit-flow';
import {
  LabFlag,
  LabOrderStatus,
  LabStatus,
  orderStatusFromTests,
  visitStatusAfterLabChange,
} from './lab-rules';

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

/** The doctor orders tests: one order holding one row per test, waiting for a sample. */
export async function orderTests(
  tx: Tx,
  appointment: Appointment,
  names: string[],
  note?: string | null,
) {
  const order = await tx.labOrder.create({
    data: {
      appointmentId: appointment.id,
      organizationId: appointment.organizationId,
      status: 'pending',
      note: note?.trim() || null,
    },
  });
  await tx.labTest.createMany({
    data: names.map((name) => ({
      appointmentId: appointment.id,
      labOrderId: order.id,
      organizationId: appointment.organizationId,
      name,
      status: 'awaiting_sample',
    })),
  });
  await tell(
    tx,
    'lab.ordered',
    await labTechniciansOf(tx, appointment.organizationId),
    `Có phiếu xét nghiệm mới (${names.length} xét nghiệm) chờ tiếp nhận.`,
    appointment.patientId,
  );
  return order;
}

/** Saves a change to an order, refusing it when someone else changed the order first. */
export async function updateOrder(
  tx: Tx,
  order: LabOrder,
  data: Prisma.LabOrderUncheckedUpdateManyInput,
) {
  const { count } = await tx.labOrder.updateMany({
    where: { id: order.id, version: order.version },
    data: { ...data, version: { increment: 1 } },
  });
  if (!count) throw staleOrder();
}

export const staleOrder = () =>
  new ConflictAppError(
    'OPTIMISTIC_LOCK_FAILED',
    'Phiếu xét nghiệm vừa được người khác cập nhật. Vui lòng tải lại và thử lại.',
  );

export const wrongOrderState = () =>
  new ConflictAppError(
    'INVALID_STATE_TRANSITION',
    'Phiếu xét nghiệm không còn ở trạng thái cho phép thao tác này.',
  );

/** The lab takes the samples of an order. */
export async function receiveOrder(tx: Tx, order: LabOrder, by: By) {
  if (order.status !== 'pending') throw wrongOrderState();
  const tests = await tx.labTest.findMany({
    where: { labOrderId: order.id, status: 'awaiting_sample' },
    orderBy: { seq: 'asc' },
  });
  for (const test of tests) await collectTest(tx, test, by);
  await updateOrder(tx, order, { status: 'received', receivedAt: new Date(), receivedBy: by.name });
}

export async function startOrder(tx: Tx, order: LabOrder, by: By) {
  if (order.status !== 'received') throw wrongOrderState();
  await updateOrder(tx, order, {
    status: 'processing',
    processingAt: new Date(),
    processingBy: by.name,
  });
}

/** One result for every test of the order, then the order is done and the doctor is told. */
export async function completeOrder(
  tx: Tx,
  order: LabOrder,
  appointment: Appointment,
  results: Array<{ testId: string; result: string }>,
  by: By,
) {
  if (order.status !== 'processing') throw wrongOrderState();
  const tests = await tx.labTest.findMany({ where: { labOrderId: order.id } });
  const given = new Map(results.map((r) => [r.testId, r.result.trim()]));
  if (
    given.size !== results.length ||
    given.size !== tests.length ||
    !tests.every((test) => given.get(test.id))
  ) {
    throw invalid(
      'results',
      'Cần nhập kết quả cho mọi xét nghiệm của phiếu, mỗi xét nghiệm một lần.',
    );
  }
  for (const test of tests) {
    await recordResult(tx, test, appointment, { value: given.get(test.id)! }, by);
  }
  // The result sheets go to the doctor's visit.
  const files = await tx.labAttachment.findMany({
    where: { labOrderId: order.id },
    orderBy: { uploadedAt: 'asc' },
  });
  if (files.length) {
    await tx.visitAttachment.createMany({
      data: files.map((file) => ({
        appointmentId: appointment.id,
        kind: 'lab_result',
        fileName: file.fileName,
        mime: file.mime,
        storageKey: file.storageKey,
        uploadedBy: file.uploadedBy,
      })),
    });
  }
  await updateOrder(tx, order, {
    status: 'completed',
    completedAt: new Date(),
    completedBy: by.name,
  });
  await tell(
    tx,
    'lab.completed',
    doctorOf(appointment),
    'Phòng xét nghiệm đã trả kết quả.',
    appointment.patientId,
  );
}

/** Keeps the orders of a visit in line with their tests after a change made to the tests. */
export async function syncOrders(tx: Tx, appointmentId: string, by: By) {
  const orders = await tx.labOrder.findMany({
    where: { appointmentId },
    include: { tests: { select: { status: true } } },
  });
  for (const order of orders) {
    const next = orderStatusFromTests(
      order.status as LabOrderStatus,
      order.tests.map((test) => test.status as LabStatus),
    );
    if (next === order.status) continue;
    const now = new Date();
    await updateOrder(tx, order, {
      status: next,
      ...(next === 'pending'
        ? { receivedAt: null, receivedBy: null, processingAt: null, processingBy: null }
        : {}),
      ...(next === 'received' ? { receivedAt: now, receivedBy: by.name } : {}),
      ...(next === 'completed' ? { completedAt: now, completedBy: by.name } : {}),
    });
  }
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

export const invalid = (field: string, message: string) =>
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
 * Brings the visit in line with its tests after any change to them. Once every result is
 * in, the visit goes back to the doctor, who is told and the patient rejoins the queue.
 */
export async function syncVisit(tx: Tx, appointmentId: string, by: By): Promise<VisitStatus> {
  await syncOrders(tx, appointmentId, by);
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
