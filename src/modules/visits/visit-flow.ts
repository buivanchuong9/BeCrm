/**
 * The visit state shared by the visit APIs and the older check-in and queue APIs, so
 * that both are one flow. Plain functions over a transaction: no module depends on
 * another for them.
 */
import { Appointment, AppointmentStatus, Prisma, Visit } from '@prisma/client';
import { ConflictAppError } from '../../core/errors/app-error';

export const VISIT_STATUSES = [
  'confirmed',
  'cancelled',
  'no_show',
  'waiting',
  'in_exam',
  'awaiting_sample',
  'awaiting_results',
  'results_ready',
  'awaiting_signature',
  'awaiting_pharmacy',
  'closed',
] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export interface PatientSnapshot {
  code: string;
  dateOfBirth: string | null;
  gender: 'male' | 'female' | 'other' | null;
  phone: string | null;
  address: string | null;
  nationalId: string | null;
  insuranceNumber: string | null;
  insuranceValidUntil: string | null;
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
}

export interface VisitData {
  /** The patient as they were when the visit was opened. */
  patient?: PatientSnapshot;
  visitReason?: string | null;
  reason?: string;
  preliminaryNote?: string;
  diagnosis?: string;
  advice?: string;
  medications?: Array<Record<string, string | number>>;
  signature?: { method: 'electronic' | 'paper'; signedBy: string; signedAt: string };
  addenda?: Array<{ text: string; by: string; at: string }>;
  history?: Array<{ status: VisitStatus; by: string; at: string; note: string | null }>;
}

export const LATE_PENALTY_MINUTES = 10;
const PENALTY_PLACES = 5;

/**
 * Sort key of a patient joining a room's queue. `waiting` are the keys already there,
 * ascending; `own` is the appointment time. Ten minutes late or more moves back five
 * places, or to the end when fewer than five are behind.
 */
export function queueKey(waiting: number[], own: number, lateMinutes: number): number {
  const ahead = waiting.filter((key) => key <= own).length;
  if (lateMinutes < LATE_PENALTY_MINUTES || ahead === waiting.length) return own;
  const after = ahead + PENALTY_PLACES;
  if (after >= waiting.length) return waiting[waiting.length - 1] + 1;
  return (waiting[after - 1] + waiting[after]) / 2;
}

/** The status an appointment shows for a visit status. */
export function appointmentStatusFor(status: VisitStatus): AppointmentStatus {
  if (status === 'cancelled') return status;
  if (status === 'closed') return 'done';
  if (status === 'no_show') return 'missed';
  return 'upcoming';
}

/**
 * The visit status in force. The appointment may have been changed by an older API
 * (cancelled, marked missed), or have no visit row yet.
 */
export function effectiveStatus(
  appointment: AppointmentStatus,
  visit: string | null | undefined,
): VisitStatus {
  const stored = (visit ?? null) as VisitStatus | null;
  if (appointment === 'cancelled') return 'cancelled';
  if (appointment === 'missed') return 'no_show';
  if (appointment === 'done') return 'closed';
  if (!stored || appointmentStatusFor(stored) !== 'upcoming') return 'confirmed';
  return stored;
}

type Tx = Prisma.TransactionClient;

async function snapshot(tx: Tx, patientId: string): Promise<PatientSnapshot> {
  const patient = await tx.patient.findUniqueOrThrow({ where: { id: patientId } });
  const [allergies, problems, medications] = await Promise.all([
    tx.allergyIntolerance.findMany({ where: { patientId, active: true } }),
    tx.patientProblemListEntry.findMany({ where: { patientId, status: 'active' } }),
    tx.patientCurrentMedication.findMany({ where: { patientId, active: true } }),
  ]);
  return {
    code: patient.code,
    dateOfBirth: patient.dob.toISOString().slice(0, 10),
    gender: patient.gender === 'unknown' ? null : patient.gender,
    phone: patient.phone || null,
    address: patient.address,
    // The patient record has no columns for these yet.
    nationalId: null,
    insuranceNumber: null,
    insuranceValidUntil: null,
    allergies: allergies.map((a) => a.substance),
    chronicConditions: problems.map((p) => p.conditionName),
    currentMedications: medications.map((m) => m.medicationName),
  };
}

/**
 * The visit of an appointment, opened if it has none: booking does that, and older
 * appointments get theirs the first time they are touched.
 */
export async function ensureVisit(
  tx: Tx,
  appointment: Appointment,
  opened: { by?: string; visitReason?: string | null } = {},
): Promise<Visit> {
  const where = { appointmentId: appointment.id };
  const existing = await tx.visit.findUnique({ where });
  const data = (existing?.data ?? {}) as unknown as VisitData;
  if (existing && data.patient) return existing;

  const status = effectiveStatus(appointment.status, existing?.status);
  const filled = {
    ...data,
    patient: await snapshot(tx, appointment.patientId),
    visitReason: opened.visitReason?.trim() || null,
    history: data.history ?? [
      {
        status: 'confirmed' as const,
        by: opened.by ?? 'Hệ thống',
        at: appointment.createdAt.toISOString(),
        note: null,
      },
    ],
  } as unknown as Prisma.InputJsonValue;
  if (existing) {
    await tx.visit.updateMany({
      where: { ...where, version: existing.version },
      data: { data: filled },
    });
  } else {
    await tx.visit.createMany({
      data: [{ ...where, status, data: filled }],
      skipDuplicates: true,
    });
  }
  return tx.visit.findUniqueOrThrow({ where });
}

/**
 * Holds the visit's row until the transaction ends, so that the status and version read
 * here are still the ones in force when the caller writes. Null when there is no row yet.
 */
export async function lockVisit(tx: Tx, appointmentId: string) {
  await tx.$queryRaw`
    SELECT appointment_id FROM visits WHERE appointment_id = ${appointmentId}::uuid FOR UPDATE`;
  return tx.visit.findUnique({
    where: { appointmentId },
    select: { status: true, version: true },
  });
}

/** Records a change made through an older appointment API in the visit's history. */
export async function noteStatus(
  tx: Tx,
  appointmentId: string,
  status: 'cancelled' | 'no_show',
  by: string,
  note: string | null = null,
): Promise<void> {
  const visit = await tx.visit.findUnique({ where: { appointmentId } });
  if (!visit) return;
  const data = visit.data as unknown as VisitData;
  const history = [...(data.history ?? []), { status, by, at: new Date().toISOString(), note }];
  await tx.visit.update({
    where: { appointmentId },
    data: {
      status,
      data: {
        ...data,
        history,
        ...(note ? { reason: note } : {}),
      } as unknown as Prisma.InputJsonValue,
      version: { increment: 1 },
      updatedAt: new Date(),
    },
  });
}

/** Moves the visit, its history and the appointment together. */
export async function moveVisit(
  tx: Tx,
  appointment: Appointment,
  visit: Visit,
  status: VisitStatus,
  change: {
    actorId: string | null;
    actorName: string;
    note?: string | null;
    data?: Partial<VisitData>;
    queueKey?: number;
    lateMinutes?: number;
  },
): Promise<void> {
  const data = { ...(visit.data as unknown as VisitData), ...change.data };
  if (status !== effectiveStatus(appointment.status, visit.status)) {
    data.history = [
      ...(data.history ?? []),
      {
        status,
        by: change.actorName,
        at: new Date().toISOString(),
        note: change.note ?? null,
      },
    ];
  }
  // The version check makes the second of two people acting at once lose.
  const { count } = await tx.visit.updateMany({
    where: { appointmentId: appointment.id, version: visit.version },
    data: {
      status,
      data: data as unknown as Prisma.InputJsonValue,
      queueKey: change.queueKey,
      lateMinutes: change.lateMinutes,
      version: { increment: 1 },
      updatedAt: new Date(),
    },
  });
  if (!count) throw staleVisit();

  const next = appointmentStatusFor(status);
  if (next === appointment.status) return;
  await tx.appointment.update({
    where: { id: appointment.id },
    data: {
      status: next,
      ...(status === 'cancelled' ? { cancelReason: change.note ?? null } : {}),
      version: { increment: 1 },
    },
  });
  await tx.appointmentHistory.create({
    data: {
      appointmentId: appointment.id,
      actorId: change.actorId,
      action: `visit.${status}`,
      fromStatus: appointment.status,
      toStatus: next,
      startsAt: appointment.startAt,
      endsAt: appointment.endAt,
      reason: change.note ?? null,
    },
  });
}

export const staleVisit = () =>
  new ConflictAppError(
    'OPTIMISTIC_LOCK_FAILED',
    'Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại.',
  );

const VN_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const VN_HOUR = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  hourCycle: 'h23',
});

export const clinicDay = (at: Date) => VN_DATE.format(at);
export const dayRange = (day: string) => {
  const from = new Date(`${day}T00:00:00+07:00`);
  return { gte: from, lt: new Date(from.getTime() + 86_400_000) };
};
/** Check-in is possible at any hour of the appointment's own day, however early or late. */
export const checkInPeriod = (startAt: Date) => {
  const { gte, lt } = dayRange(clinicDay(startAt));
  return { validFrom: gte, expiresAt: new Date(lt.getTime() - 1) };
};
export const isCheckInDay = (startAt: Date, now = new Date()) =>
  clinicDay(startAt) === clinicDay(now);
/** Shift hours are not decided yet; these are the defaults. */
export const shiftOf = (at: Date) => {
  const hour = Number(VN_HOUR.format(at));
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
};

type Placed = Pick<Appointment, 'id' | 'doctorId' | 'startAt'>;

/** Room of each appointment, from the doctor's shift at that time. */
export async function roomsFor(db: Tx, appointments: Placed[]) {
  const shifts = appointments.length
    ? await db.roomShift.findMany({
        where: {
          practitionerId: { in: appointments.map((a) => a.doctorId) },
          date: { in: [...new Set(appointments.map((a) => clinicDay(a.startAt)))].map(asDate) },
        },
        include: { room: true },
      })
    : [];
  return new Map(
    appointments.map((a) => {
      const shift = shifts.find(
        (s) =>
          s.practitionerId === a.doctorId &&
          s.shift === shiftOf(a.startAt) &&
          s.date.getTime() === asDate(clinicDay(a.startAt)).getTime(),
      );
      return [a.id, shift?.room ?? null] as const;
    }),
  );
}
export const asDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

/**
 * Position of everyone queueing on a day, 1 being next. Each room has its own queue;
 * a doctor without a shift counts as a room. Patients back with results go first.
 */
export async function queuePositions(db: Tx, day: string, organizationId: string) {
  const rows = await db.appointment.findMany({
    where: {
      organizationId,
      startAt: dayRange(day),
      status: 'upcoming',
      visit: { status: { in: ['waiting', 'results_ready'] } },
    },
    include: { visit: true },
  });
  const rooms = await roomsFor(db, rows);
  const rank = (row: (typeof rows)[number]) => (row.visit!.status === 'results_ready' ? 0 : 1);
  rows.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (rank(a) === 0
        ? a.visit!.updatedAt.getTime() - b.visit!.updatedAt.getTime()
        : (a.visit!.queueKey ?? 0) - (b.visit!.queueKey ?? 0)) ||
      a.id.localeCompare(b.id),
  );
  const counts = new Map<string, number>();
  return new Map(
    rows.map((row) => {
      const queue = rooms.get(row.id)?.id ?? row.doctorId;
      const position = (counts.get(queue) ?? 0) + 1;
      counts.set(queue, position);
      return [row.id, position] as const;
    }),
  );
}

/** People ahead of a visit in its room, or null when it is not queueing. */
export async function peopleAheadOf(db: Tx, appointmentId: string | null): Promise<number | null> {
  if (!appointmentId) return null;
  const appointment = await db.appointment.findUnique({ where: { id: appointmentId } });
  if (!appointment) return null;
  const positions = await queuePositions(
    db,
    clinicDay(appointment.startAt),
    appointment.organizationId,
  );
  const position = positions.get(appointmentId);
  return position === undefined ? null : position - 1;
}

/** Check-in, from the desk, a QR code or a kiosk: join the room's queue once. */
export async function enterQueue(
  tx: Tx,
  appointment: Appointment,
  actor: { actorId: string | null; actorName: string },
): Promise<void> {
  const day = clinicDay(appointment.startAt);
  const room = (await roomsFor(tx, [appointment])).get(appointment.id);
  // Two check-ins into one room must not take the same place.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`visit-queue:${room?.id ?? appointment.doctorId}:${day}`}))`;
  const visit = await ensureVisit(tx, appointment);
  if (effectiveStatus(appointment.status, visit.status) !== 'confirmed') {
    throw notCheckable(effectiveStatus(appointment.status, visit.status));
  }
  const others = await tx.appointment.findMany({
    where: {
      organizationId: appointment.organizationId,
      startAt: dayRange(day),
      status: 'upcoming',
      visit: { status: 'waiting' },
    },
    include: { visit: true },
  });
  const rooms = await roomsFor(tx, others);
  const mine = room?.id ?? appointment.doctorId;
  const keys = others
    .filter((o) => (rooms.get(o.id)?.id ?? o.doctorId) === mine)
    .map((o) => o.visit!.queueKey ?? o.startAt.getTime())
    .sort((a, b) => a - b);
  const late = Math.max(0, Math.floor((Date.now() - appointment.startAt.getTime()) / 60_000));
  await moveVisit(tx, appointment, visit, 'waiting', {
    ...actor,
    queueKey: queueKey(keys, appointment.startAt.getTime(), late),
    lateMinutes: late,
  });
}

/** The patient is back with results: the queue ticket they left shows them waiting again. */
export async function reopenTicket(tx: Tx, appointmentId: string): Promise<void> {
  const ticket = await tx.queueTicket.findFirst({
    where: { appointmentId },
    orderBy: { issuedAt: 'desc' },
  });
  if (!ticket) return;
  await tx.queueTicket.update({
    where: { id: ticket.id },
    data: { status: 'waiting', skippedAt: null, version: { increment: 1 } },
  });
}

const NOT_CHECKABLE: Partial<Record<VisitStatus, string>> = {
  cancelled: 'Lịch hẹn đã hủy.',
  no_show: 'Lịch hẹn đã được đánh dấu không đến.',
};
export const notCheckable = (status: VisitStatus) =>
  new ConflictAppError(
    'INVALID_STATE_TRANSITION',
    NOT_CHECKABLE[status] ?? 'Lịch hẹn này đã check-in.',
  );

/** An action on an old queue ticket moves the visit with it. */
export async function followTicket(
  tx: Tx,
  appointmentId: string | null,
  to: 'in_exam' | 'no_show' | 'cancelled',
  actor: { actorId: string | null; actorName: string },
): Promise<void> {
  if (!appointmentId) return; // walk-ins have no visit
  const appointment = await tx.appointment.findUnique({ where: { id: appointmentId } });
  if (!appointment) return;
  const visit = await ensureVisit(tx, appointment);
  const from = effectiveStatus(appointment.status, visit.status);
  const allowed: Record<typeof to, VisitStatus[]> = {
    in_exam: ['confirmed', 'waiting', 'results_ready'],
    no_show: ['confirmed', 'waiting', 'in_exam'],
    cancelled: ['confirmed', 'waiting'],
  };
  if (allowed[to].includes(from)) await moveVisit(tx, appointment, visit, to, actor);
}
