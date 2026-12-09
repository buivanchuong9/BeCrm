import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Appointment, Prisma, UserRole, Visit } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import {
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ObjectStorageService } from '../../core/storage/object-storage.service';
import { detectDocument, documentName } from '../chat/chat-document';
import { processChatImage, STORED_MIME } from '../chat/chat-image';
import {
  collectTest,
  orderTests,
  recordResult,
  rejectTest,
  syncVisit,
  visitTests,
} from '../lab/lab-flow';
import {
  counterAt,
  openPharmacyVisit,
  ORDER_INCLUDE,
  orderView,
  replaceSuggestions,
  suggestionsFor,
} from '../pharmacy/pharmacy-flow';
import { allocateQueueNumber } from '../queue/queue-number-allocator';
import { toClinicDate } from '../queue/clinic-date.util';
import {
  clinicDay,
  dayRange,
  effectiveStatus,
  enterQueue,
  ensureVisit,
  isCheckInDay,
  lockVisit,
  moveVisit,
  queuePositions,
  roomsFor,
  staleVisit,
  VisitData,
  VisitStatus,
} from './visit-flow';
import { qrHash, visitQr } from './visit-qr';
import { Actor, allowedActions } from './visit-rules';
import { ListVisitsQuery, VisitAction, VisitActionRequest } from './visits.dto';

/** Roles that see every visit of their clinic. */
const CLINIC_VIEWERS: UserRole[] = [
  'receptionist',
  'nurse',
  'lab_technician',
  'medical_administrator',
];
/** Roles that read the clinical content. Reception sees the flow only. */
const CLINICAL_READERS: Actor[] = [
  'own_doctor',
  'nurse',
  'lab_technician',
  'medical_administrator',
  'super_administrator',
];
const SIGNED: VisitStatus[] = ['closed'];
/** Who besides the patient sees what was ordered: orders carry a phone and an address. */
const ORDER_READERS: Actor[] = ['own_doctor', 'medical_administrator', 'super_administrator'];

const INCLUDE = {
  patient: { select: { userId: true, name: true } },
  doctor: { select: { displayName: true } },
  encounter: { select: { id: true } },
  visit: true,
} satisfies Prisma.AppointmentInclude;
type Row = Prisma.AppointmentGetPayload<{ include: typeof INCLUDE }>;

const invalid = (field: string, message: string) =>
  new ValidationAppError([{ field, code: 'VALIDATION_ERROR', message }], message);
const required = (value: string | undefined, field: string, message: string) => {
  const text = value?.trim();
  if (!text) throw invalid(field, message);
  return text;
};
const notFound = () => new NotFoundAppError('Không tìm thấy lượt khám.', 'APPOINTMENT_NOT_FOUND');

@Injectable()
export class VisitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: ObjectStorageService,
    private readonly config: ConfigService,
  ) {}

  /** Finds the visit a QR code belongs to. Scanning grants nothing and changes nothing. */
  async scan(principal: AuthenticatedPrincipal, code: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { qrHash: qrHash(code.trim()) },
      select: { appointmentId: true },
    });
    if (!visit) throw new NotFoundAppError('Mã QR không đúng.', 'APPOINTMENT_NOT_FOUND');
    const { row } = await this.load(principal, visit.appointmentId);
    const status = effectiveStatus(row.status, row.visit?.status);
    if (status === 'cancelled' || status === 'no_show') {
      throw new ConflictAppError(
        'INVALID_STATE_TRANSITION',
        status === 'cancelled'
          ? 'Lịch hẹn đã hủy, mã QR không còn dùng được.'
          : 'Bệnh nhân đã được ghi nhận không đến, mã QR không còn dùng được.',
      );
    }
    return this.detail(principal, visit.appointmentId);
  }

  private actorsFor(principal: AuthenticatedPrincipal, row: Row): Set<Actor> {
    const actors = new Set<Actor>();
    for (const m of principal.memberships) {
      if (m.role === 'super_administrator') actors.add(m.role);
      else if (m.organizationId === row.organizationId) actors.add(m.role);
    }
    if (row.patient.userId === principal.userId) actors.add('own_patient');
    if (row.doctorId === principal.userId && actors.has('doctor')) actors.add('own_doctor');
    // On the patient portal a person is only ever the patient.
    if (principal.portal === 'user') {
      return new Set<Actor>(actors.has('own_patient') ? ['own_patient'] : []);
    }
    actors.delete('own_patient');
    return actors;
  }

  private maySee(actors: Set<Actor>): boolean {
    return (
      actors.has('own_patient') ||
      actors.has('own_doctor') ||
      actors.has('super_administrator') ||
      CLINIC_VIEWERS.some((role) => actors.has(role))
    );
  }

  private async load(principal: AuthenticatedPrincipal, appointmentId: string) {
    const row = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: INCLUDE,
    });
    const actors = row ? this.actorsFor(principal, row) : new Set<Actor>();
    // Someone else's visit looks like one that does not exist.
    if (!row || !this.maySee(actors)) throw notFound();
    return { row, actors };
  }

  /** Same visibility as detail(), without reading the record. */
  async assertMaySee(principal: AuthenticatedPrincipal, appointmentId: string): Promise<void> {
    await this.load(principal, appointmentId);
  }

  async list(principal: AuthenticatedPrincipal, query: ListVisitsQuery) {
    const mine: Prisma.AppointmentWhereInput[] = [];
    if (principal.portal === 'user') {
      mine.push({ patient: { userId: principal.userId } });
    } else if (principal.memberships.some((m) => m.role === 'super_administrator')) {
      mine.push({});
    } else {
      const clinics = principal.memberships
        .filter((m) => CLINIC_VIEWERS.includes(m.role))
        .map((m) => m.organizationId);
      if (clinics.length) mine.push({ organizationId: { in: clinics } });
      if (principal.memberships.some((m) => m.role === 'doctor')) {
        mine.push({ doctorId: principal.userId });
      }
    }
    if (!mine.length) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Vai trò của bạn không được xem lượt khám.');
    }
    const rows = await this.prisma.appointment.findMany({
      where: { startAt: dayRange(query.date), OR: mine },
      include: INCLUDE,
      orderBy: { startAt: 'asc' },
      take: 1000,
    });
    const summaries = await this.summaries(rows);
    const order = (s: (typeof summaries)[number]) =>
      s.status === 'in_exam' ? 0 : (s.queuePosition ?? Number.MAX_SAFE_INTEGER);
    return {
      data: summaries
        .filter((s) => !query.status || s.status === query.status)
        .sort((a, b) => order(a) - order(b) || a.startAt.localeCompare(b.startAt)),
    };
  }

  private async summaries(rows: Row[]) {
    const rooms = await roomsFor(this.prisma, rows);
    const positions = new Map<string, number>();
    for (const key of new Set(rows.map((r) => `${clinicDay(r.startAt)}|${r.organizationId}`))) {
      const [day, organizationId] = key.split('|');
      for (const [id, position] of await queuePositions(this.prisma, day, organizationId)) {
        positions.set(id, position);
      }
    }
    return rows.map((row) => ({
      appointmentId: row.id,
      encounterId: row.encounter?.id ?? null,
      status: effectiveStatus(row.status, row.visit?.status),
      patientName: row.patient.name,
      doctorName: row.doctor.displayName,
      roomName: rooms.get(row.id)?.name ?? null,
      startAt: row.startAt.toISOString(),
      queuePosition: positions.get(row.id) ?? null,
      lateMinutes: row.visit?.lateMinutes ?? null,
      version: row.visit?.version ?? 1,
    }));
  }

  async detail(principal: AuthenticatedPrincipal, appointmentId: string) {
    const { row, actors } = await this.load(principal, appointmentId);
    // Appointments booked before visits had a record or a code get them now.
    const visit = await ensureVisit(this.prisma, row);
    row.visit = visit;
    const [summary] = await this.summaries([row]);
    const data = visit.data as unknown as VisitData;
    const showQr =
      (actors.has('own_patient') || actors.has('receptionist')) &&
      summary.status !== 'cancelled' &&
      summary.status !== 'no_show';
    const qrCode = showQr
      ? await visitQr(
          this.prisma,
          appointmentId,
          this.config.getOrThrow<string>('auth.fieldEncryptionKey'),
        )
      : null;
    // The patient gets the record once it is signed; reception never gets it.
    const clinical =
      CLINICAL_READERS.some((who) => actors.has(who)) ||
      (actors.has('own_patient') && !!data.signature && SIGNED.includes(summary.status));
    const attachments = clinical
      ? await this.prisma.visitAttachment.findMany({
          where: { appointmentId },
          orderBy: { uploadedAt: 'asc' },
        })
      : [];
    const signed = !!data.signature && SIGNED.includes(summary.status);
    // Until signing, suggestions are the doctor's draft.
    const suggestions =
      actors.has('own_doctor') || (signed && clinical)
        ? (await suggestionsFor(this.prisma, [appointmentId])).get(appointmentId)!
        : [];
    const orders =
      actors.has('own_patient') || ORDER_READERS.some((who) => actors.has(who))
        ? await this.prisma.productOrder.findMany({
            where: { appointmentId },
            include: ORDER_INCLUDE,
            orderBy: { createdAt: 'desc' },
          })
        : [];
    return {
      data: {
        ...summary,
        qrCode,
        patient: data.patient!,
        visitReason: data.visitReason ?? null,
        allowedActions: allowedActions(summary.status, actors),
        reason: data.reason ?? row.cancelReason ?? null,
        preliminaryNote: (clinical && data.preliminaryNote) || null,
        tests: clinical ? await visitTests(this.prisma, appointmentId) : [],
        diagnosis: (clinical && data.diagnosis) || null,
        advice: (clinical && data.advice) || null,
        medications: clinical ? (data.medications ?? []) : [],
        attachments: attachments.map((file) => ({
          id: file.id,
          kind: file.kind,
          fileName: file.fileName,
          url: `/api/v1/visits/${appointmentId}/attachments/${file.id}`,
          uploadedAt: file.uploadedAt.toISOString(),
        })),
        signature: (clinical && data.signature) || null,
        addenda: clinical ? (data.addenda ?? []) : [],
        history: data.history ?? [],
        productSuggestions: suggestions,
        productOrders: orders.map((order) =>
          orderView(order, actors.has('own_patient') ? 'owner' : 'other'),
        ),
        pharmacyCounter: await counterAt(this.prisma, row.clinicLocationId),
        canOrderProducts: actors.has('own_patient') && signed,
      },
    };
  }

  async act(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    dto: VisitActionRequest,
    context: { requestId?: string; ip?: string },
  ) {
    const { row, actors } = await this.load(principal, appointmentId);
    const status = effectiveStatus(row.status, row.visit?.status);
    if ((row.visit?.version ?? 1) !== dto.version) throw staleVisit();
    if (!allowedActions(status, actors).includes(dto.action)) {
      // Right person at the wrong time, or the wrong person.
      const everyone = allowedActions(
        status,
        new Set<Actor>([
          'receptionist',
          'own_doctor',
          'nurse',
          'lab_technician',
          'own_patient',
        ]),
      );
      if (everyone.includes(dto.action)) {
        throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không được thực hiện thao tác này.');
      }
      throw new ConflictAppError(
        'INVALID_STATE_TRANSITION',
        'Lượt khám không còn ở trạng thái cho phép thao tác này.',
      );
    }
    // The button shows on every confirmed visit; the day is checked here.
    if (dto.action === 'check_in' && !isCheckInDay(row.startAt)) {
      const day = clinicDay(row.startAt).split('-').reverse().join('/');
      throw new ConflictAppError(
        'INVALID_STATE_TRANSITION',
        `Chỉ tiếp nhận được trong ngày hẹn (${day}).`,
      );
    }
    const by = { actorId: principal.userId, actorName: principal.displayName };

    await this.prisma.$transaction(async (tx) => {
      if (dto.action === 'check_in') {
        await enterQueue(tx, row, by);
        await this.issueTicket(tx, row);
      } else {
        // Someone may have acted since the version was compared above.
        const current = await lockVisit(tx, appointmentId);
        if ((current?.version ?? 1) !== dto.version) throw staleVisit();
        const visit = await ensureVisit(tx, row);
        await this.apply(tx, row, visit, status, dto, by);
        await this.syncTickets(tx, appointmentId, dto.action);
      }
      await this.audit.write(
        {
          actorId: principal.userId,
          action: `visit.${dto.action}`,
          resourceType: 'appointment',
          resourceId: appointmentId,
          patientId: row.patientId,
          organizationId: row.organizationId,
          clinicLocationId: row.clinicLocationId,
          result: 'success',
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
        },
        tx,
      );
    });
    return this.detail(principal, appointmentId);
  }

  private async apply(
    tx: Prisma.TransactionClient,
    row: Row,
    visit: Visit,
    status: VisitStatus,
    dto: VisitActionRequest,
    by: { actorId: string; actorName: string },
  ) {
    const data = visit.data as unknown as VisitData;
    const now = new Date().toISOString();
    const labBy = { id: by.actorId, name: by.actorName };
    const move = (
      to: VisitStatus,
      change: { note?: string | null; data?: Partial<VisitData> } = {},
    ) => moveVisit(tx, row, visit, to, { ...by, ...change });
    const reason = () => required(dto.reason, 'reason', 'Cần nhập lý do.');
    const testById = async (id: string | undefined) => {
      const test = await tx.labTest.findFirst({ where: { id, appointmentId: row.id } });
      if (!test) throw invalid('testId', 'Không tìm thấy xét nghiệm trong lượt khám này.');
      return test;
    };

    switch (dto.action) {
      case 'cancel': {
        const why = reason();
        await move('cancelled', { note: why, data: { reason: why } });
        await this.revokeTokens(tx, row.id);
        return;
      }
      case 'mark_no_show':
        return move('no_show');
      case 'call':
        return move('in_exam');
      case 'save_preliminary':
        return move('in_exam', {
          data: { preliminaryNote: required(dto.note, 'note', 'Cần nhập nhận định.') },
        });
      case 'request_tests': {
        const names = (dto.tests ?? []).map((name) => name.trim()).filter(Boolean);
        if (!names.length) throw invalid('tests', 'Cần ít nhất một xét nghiệm.');
        await orderTests(tx, row, names);
        return move('awaiting_sample');
      }
      // The three lab actions below do what the lab API does; the visit follows the tests.
      case 'collect_sample': {
        const waiting = await tx.labTest.findMany({
          where: { appointmentId: row.id, status: 'awaiting_sample' },
          orderBy: { seq: 'asc' },
        });
        for (const test of waiting) await collectTest(tx, test, labBy);
        await syncVisit(tx, row.id, labBy);
        return;
      }
      case 'reject_sample': {
        await rejectTest(tx, await testById(dto.testId), row, reason(), labBy);
        await syncVisit(tx, row.id, labBy);
        return;
      }
      case 'record_results': {
        if (!dto.results?.length) throw invalid('results', 'Cần nhập ít nhất một kết quả.');
        for (const entered of dto.results) {
          const test = await testById(entered.testId);
          await recordResult(tx, test, row, { value: entered.result }, labBy);
        }
        await syncVisit(tx, row.id, labBy);
        return;
      }
      case 'submit_conclusion':
        if (dto.suggestedProducts) {
          await replaceSuggestions(
            tx,
            { appointmentId: row.id, organizationId: row.organizationId },
            dto.suggestedProducts,
            by.actorId,
          );
        }
        return move('awaiting_signature', {
          data: {
            diagnosis: required(dto.diagnosis, 'diagnosis', 'Cần nhập chẩn đoán.'),
            advice: dto.advice?.trim() ?? '',
            medications: (dto.medications ?? []).map((m) => ({ ...m })),
          },
        });
      case 'return_to_exam':
        return move('in_exam');
      case 'sign_electronic':
      case 'confirm_paper_signature': {
        await move('closed', {
          data: {
            signature: {
              method: dto.action === 'sign_electronic' ? 'electronic' : 'paper',
              signedBy: by.actorName,
              signedAt: now,
            },
          },
        });
        await openPharmacyVisit(
          tx,
          { appointmentId: row.id, organizationId: row.organizationId },
          new Date(now),
        );
        await this.notify(tx, row, 'visit.signed', ['patient'], 'Phiếu khám của bạn đã được ký.');
        return;
      }
      case 'add_addendum':
        return move(status, {
          data: {
            addenda: [
              ...(data.addenda ?? []),
              {
                text: required(dto.note, 'note', 'Cần nhập nội dung bổ sung.'),
                by: by.actorName,
                at: now,
              },
            ],
          },
        });
      default:
        return;
    }
  }

  private revokeTokens(tx: Prisma.TransactionClient, appointmentId: string) {
    return tx.appointmentCheckInToken.updateMany({
      where: { appointmentId, status: 'active' },
      data: { status: 'revoked', revokedAt: new Date(), revokedReason: 'Visit closed' },
    });
  }

  /** The queue ticket the older screens show, created exactly once. */
  private async issueTicket(tx: Prisma.TransactionClient, row: Row) {
    const location = await tx.clinicLocation.findUniqueOrThrow({
      where: { id: row.clinicLocationId },
      select: { timezone: true },
    });
    const clinicDate = toClinicDate(location.timezone || 'Asia/Ho_Chi_Minh', row.startAt);
    const first = row.department.trim().charAt(0).toUpperCase();
    const { seqNumber, displayCode } = await allocateQueueNumber(tx, {
      organizationId: row.organizationId,
      clinicLocationId: row.clinicLocationId,
      clinicDate,
      department: row.department,
      prefix: /^[A-Z]$/.test(first) ? first : 'Q',
    });
    await tx.queueTicket.create({
      data: {
        organizationId: row.organizationId,
        clinicLocationId: row.clinicLocationId,
        appointmentId: row.id,
        patientId: row.patientId,
        encounterId: row.encounter?.id ?? null,
        sourceType: 'appointment',
        clinicDate,
        number: displayCode,
        seqNumber,
        department: row.department,
        serviceStation: row.department,
        waitingArea: row.department,
      },
    });
    await tx.appointmentCheckInToken.updateMany({
      where: { appointmentId: row.id, status: 'active' },
      data: { status: 'used', usedAt: new Date() },
    });
  }

  /** Keeps the old queue screens telling the same story. */
  private async syncTickets(
    tx: Prisma.TransactionClient,
    appointmentId: string,
    action: VisitAction,
  ) {
    const now = new Date();
    const change: Partial<Record<VisitAction, Prisma.QueueTicketUpdateManyMutationInput>> = {
      call: { status: 'in_service', calledAt: now, serviceStartedAt: now },
      cancel: { status: 'cancelled', cancelledAt: now },
      request_tests: { status: 'skipped', skippedAt: now },
      submit_conclusion: { status: 'completed', completedAt: now },
      return_to_exam: { status: 'in_service' },
    };
    const data = change[action];
    if (!data) return;
    const ticket = await tx.queueTicket.findFirst({
      where: { appointmentId },
      orderBy: { issuedAt: 'desc' },
    });
    if (!ticket) return;
    await tx.queueTicket.update({
      where: { id: ticket.id },
      data: { ...data, version: { increment: 1 } },
    });
  }

  private async notify(
    tx: Prisma.TransactionClient,
    row: Appointment & { patient: { userId: string | null } },
    event: string,
    to: Array<'doctor' | 'patient'>,
    message: string,
  ) {
    for (const who of to) {
      const recipientId = who === 'doctor' ? row.doctorId : row.patient.userId;
      if (!recipientId) continue;
      await tx.notification.create({
        data: {
          event,
          recipientId,
          recipientRole: who,
          channel: 'in_app',
          message,
          relatedPatientId: row.patientId,
        },
      });
    }
  }

  async addAttachment(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    kind: 'photo' | 'signed_scan',
    file: { buffer: Buffer; originalname?: string } | undefined,
  ) {
    const { row, actors } = await this.load(principal, appointmentId);
    if (!actors.has('own_doctor') && !actors.has('nurse')) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ bác sĩ của lượt khám hoặc điều dưỡng được tải tệp lên.',
      );
    }
    const status = effectiveStatus(row.status, row.visit?.status);
    if (['cancelled', 'no_show'].includes(status)) {
      throw new ConflictAppError('INVALID_STATE_TRANSITION', 'Lượt khám này chưa nhận tệp.');
    }
    // A signed record is not changed; only its signed paper may still be filed.
    if (kind === 'photo' && SIGNED.includes(status)) {
      throw new ConflictAppError('INVALID_STATE_TRANSITION', 'Phiếu đã ký, không thêm ảnh được.');
    }
    if (!file?.buffer?.length) throw invalid('file', 'Cần chọn một tệp.');
    const doc = detectDocument(file.buffer);
    if (doc && (kind === 'photo' || doc.ext !== 'pdf')) {
      throw invalid('file', kind === 'photo' ? 'Chỉ nhận ảnh.' : 'Chỉ nhận ảnh hoặc PDF.');
    }
    // Images are re-encoded, which drops camera and location data.
    const image = doc ? null : await processChatImage(file.buffer);
    const bytes = image ? image.data : file.buffer;
    const mime = doc ? doc.mime : STORED_MIME;
    const ext = doc ? doc.ext : 'webp';
    const storageKey = `visit/${randomUUID()}.${ext}`;
    await this.storage.putObject(storageKey, mime, bytes);
    await this.prisma.visitAttachment.create({
      data: {
        appointmentId,
        kind,
        fileName: documentName(file.originalname, ext),
        mime,
        storageKey,
        uploadedBy: principal.userId,
      },
    });
    return this.detail(principal, appointmentId);
  }

  async readAttachment(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    attachmentId: string,
  ) {
    // Same visibility as the record: whatever detail() lists may be downloaded.
    const { data } = await this.detail(principal, appointmentId);
    if (!data.attachments.some((a) => a.id === attachmentId)) {
      throw new NotFoundAppError('Không tìm thấy tệp.');
    }
    const file = await this.prisma.visitAttachment.findUniqueOrThrow({
      where: { id: attachmentId },
    });
    return {
      bytes: Buffer.from(await this.storage.readObjectBytes(file.storageKey)),
      mime: file.mime,
      fileName: file.fileName,
    };
  }
}
