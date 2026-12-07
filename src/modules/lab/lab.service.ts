import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Appointment, LabTest, Prisma, UserRole } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import {
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ObjectStorageService } from '../../core/storage/object-storage.service';
import { detectDocument, documentName } from '../chat/chat-document';
import { processChatImage, STORED_MIME } from '../chat/chat-image';
import { clinicDay, dayRange, ensureVisit, lockVisit } from '../visits/visit-flow';
import {
  amendResult,
  By,
  collectTest,
  recordResult,
  rejectTest,
  ResultInput,
  staleTest,
  syncVisit,
} from './lab-flow';
import { LabAction, labActions, LabStatus } from './lab-rules';
import {
  AmendLabResultRequest,
  LabResultRequest,
  ListLabTestsQuery,
  RejectLabTestRequest,
} from './lab.dto';

/** Roles that may open the lab screens, and the ones of them that may change lab data. */
const READERS: UserRole[] = ['lab_technician', 'medical_administrator', 'super_administrator'];
const WRITERS: UserRole[] = ['lab_technician', 'medical_administrator'];

const UNUSED_FILE_HOURS = 24;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const INCLUDE = {
  appointment: {
    select: {
      patient: { select: { name: true, code: true, dob: true, gender: true } },
      doctor: { select: { displayName: true } },
    },
  },
  results: { orderBy: { revision: 'desc' }, take: 1 },
  attachments: { orderBy: { uploadedAt: 'asc' } },
} satisfies Prisma.LabTestInclude;
type Row = Prisma.LabTestGetPayload<{ include: typeof INCLUDE }>;

const invalid = (field: string, message: string) =>
  new ValidationAppError([{ field, code: 'VALIDATION_ERROR', message }], message);
const notFound = () => new NotFoundAppError('Không tìm thấy xét nghiệm.');

/** A rejection is shown as a test of its own: the test itself is back to waiting for a sample. */
interface Rejected {
  sampleCode: string;
  reason: string;
}

@Injectable()
export class LabService {
  private readonly logger = new Logger(LabService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: ObjectStorageService,
  ) {}

  // ---- Who may do what ------------------------------------------------------------------

  /** The clinics the caller sees; null means every clinic. */
  private clinics(principal: AuthenticatedPrincipal): string[] | null {
    const held = principal.memberships.filter((m) => READERS.includes(m.role));
    if (!held.length) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ kỹ thuật viên xét nghiệm hoặc quản trị được dùng phòng xét nghiệm.',
      );
    }
    return held.some((m) => m.role === 'super_administrator')
      ? null
      : held.map((m) => m.organizationId);
  }

  private scope(principal: AuthenticatedPrincipal) {
    const clinics = this.clinics(principal);
    return clinics ? { organizationId: { in: clinics } } : {};
  }

  private canWrite(principal: AuthenticatedPrincipal, organizationId: string) {
    return principal.memberships.some(
      (m) => WRITERS.includes(m.role) && m.organizationId === organizationId,
    );
  }

  private by(principal: AuthenticatedPrincipal): By {
    return { id: principal.userId, name: principal.displayName };
  }

  // ---- Reading --------------------------------------------------------------------------

  private present(principal: AuthenticatedPrincipal, test: Row, rejected?: Rejected) {
    const { patient, doctor } = test.appointment;
    const current = rejected ? undefined : test.results[0];
    const files = new Set(current?.attachmentIds);
    return {
      id: test.id,
      appointmentId: test.appointmentId,
      name: test.name,
      status: rejected ? 'rejected' : test.status,
      sampleCode: rejected ? rejected.sampleCode : test.sampleCode,
      patientName: patient.name,
      patientCode: patient.code,
      dateOfBirth: patient.dob.toISOString().slice(0, 10),
      gender: patient.gender === 'unknown' ? null : patient.gender,
      doctorName: doctor.displayName,
      orderNote: test.orderNote,
      urgent: test.urgent,
      orderedAt: test.orderedAt.toISOString(),
      collectedAt: rejected ? null : (test.collectedAt?.toISOString() ?? null),
      collectedBy: rejected ? null : test.collectedBy,
      resultedAt: rejected ? null : (test.resultedAt?.toISOString() ?? null),
      resultedBy: rejected ? null : test.resultedBy,
      rejectedReason: rejected ? rejected.reason : test.rejectedReason,
      result: current
        ? {
            value: current.value,
            unit: current.unit,
            referenceRange: current.referenceRange,
            flag: current.flag,
            note: current.note,
            attachments: test.attachments
              .filter((file) => files.has(file.id))
              .map((file) => ({
                id: file.id,
                fileName: file.fileName,
                url: `/api/v1/lab/tests/${test.id}/attachments/${file.id}`,
              })),
          }
        : null,
      allowedActions: rejected
        ? []
        : labActions(test.status as LabStatus, this.canWrite(principal, test.organizationId)),
      version: test.version,
    };
  }

  async list(principal: AuthenticatedPrincipal, query: ListLabTestsQuery) {
    const scope = this.scope(principal);
    const search = query.search?.trim();
    const patientMatch: Prisma.LabTestWhereInput[] = search
      ? [
          { appointment: { patient: { name: { contains: search, mode: 'insensitive' } } } },
          { appointment: { patient: { code: { contains: search, mode: 'insensitive' } } } },
        ]
      : [];

    if (query.status === 'rejected') {
      if (!query.date) throw invalid('date', 'Cần chọn ngày để xem mẫu hỏng.');
      const rejections = await this.prisma.labRejection.findMany({
        where: {
          ...scope,
          rejectedAt: dayRange(query.date),
          ...(search
            ? {
                OR: [
                  { sampleCode: { contains: search, mode: 'insensitive' } },
                  ...patientMatch.map((labTest) => ({ labTest })),
                ],
              }
            : {}),
        },
        orderBy: { rejectedAt: 'desc' },
        distinct: ['labTestId'],
        include: { labTest: { include: INCLUDE } },
        take: 500,
      });
      return {
        data: rejections.map((r) =>
          this.present(principal, r.labTest, { sampleCode: r.sampleCode, reason: r.reason }),
        ),
      };
    }

    const where: Prisma.LabTestWhereInput = { ...scope };
    if (query.status === 'resulted') {
      if (!query.date) throw invalid('date', 'Cần chọn ngày để xem kết quả đã trả.');
      where.status = 'resulted';
      where.resultedAt = dayRange(query.date);
    } else {
      // Still waiting: every day counts, however old the order is.
      where.status = query.status ?? { in: ['awaiting_sample', 'awaiting_result'] };
    }
    if (search) {
      where.OR = [{ sampleCode: { contains: search, mode: 'insensitive' } }, ...patientMatch];
    }
    const tests = await this.prisma.labTest.findMany({
      where,
      include: INCLUDE,
      orderBy: [{ urgent: 'desc' }, { orderedAt: 'asc' }],
      take: 500,
    });
    return { data: tests.map((test) => this.present(principal, test)) };
  }

  async summary(principal: AuthenticatedPrincipal, date = clinicDay(new Date())) {
    const scope = this.scope(principal);
    const waiting = { ...scope, status: { in: ['awaiting_sample', 'awaiting_result'] } };
    const [awaitingSample, awaitingResult, urgent, resultedToday, rejected] = await Promise.all([
      this.prisma.labTest.count({ where: { ...scope, status: 'awaiting_sample' } }),
      this.prisma.labTest.count({ where: { ...scope, status: 'awaiting_result' } }),
      this.prisma.labTest.count({ where: { ...waiting, urgent: true } }),
      this.prisma.labTest.count({
        where: { ...scope, status: 'resulted', resultedAt: dayRange(date) },
      }),
      this.prisma.labRejection.findMany({
        where: { ...scope, rejectedAt: dayRange(date) },
        distinct: ['labTestId'],
        select: { id: true },
      }),
    ]);
    return {
      data: {
        awaitingSample,
        awaitingResult,
        resultedToday,
        rejectedToday: rejected.length,
        urgent,
      },
    };
  }

  private async readable(principal: AuthenticatedPrincipal, where: Prisma.LabTestWhereInput) {
    const test = await this.prisma.labTest.findFirst({
      where: { ...where, ...this.scope(principal) },
      include: INCLUDE,
    });
    if (!test) throw notFound();
    return test;
  }

  async bySample(principal: AuthenticatedPrincipal, sampleCode: string) {
    const test = await this.readable(principal, { sampleCode: sampleCode.trim() });
    return { data: this.present(principal, test) };
  }

  private async detail(principal: AuthenticatedPrincipal, id: string) {
    return { data: this.present(principal, await this.readable(principal, { id })) };
  }

  // ---- Changing -------------------------------------------------------------------------

  /**
   * One change to one test. The visit's row is held first, so two people acting on tests
   * of the same visit queue up and the second sees what the first did.
   */
  private async change(
    principal: AuthenticatedPrincipal,
    id: string,
    version: number,
    action: LabAction,
    context: { requestId?: string; ip?: string },
    run: (tx: Prisma.TransactionClient, test: LabTest, appointment: Appointment) => Promise<void>,
  ) {
    const found = await this.readable(principal, { id });
    if (!this.canWrite(principal, found.organizationId)) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không được thay đổi dữ liệu xét nghiệm.');
    }
    await this.prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findUniqueOrThrow({
        where: { id: found.appointmentId },
      });
      await lockVisit(tx, appointment.id);
      await ensureVisit(tx, appointment);
      const test = await tx.labTest.findUniqueOrThrow({ where: { id } });
      if (test.version !== version) throw staleTest();
      await run(tx, test, appointment);
      await syncVisit(tx, appointment.id, this.by(principal));
      await this.audit.write(
        {
          actorId: principal.userId,
          action: `lab.${action}`,
          resourceType: 'lab_test',
          resourceId: id,
          patientId: appointment.patientId,
          organizationId: appointment.organizationId,
          clinicLocationId: appointment.clinicLocationId,
          result: 'success',
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
        },
        tx,
      );
    });
    return this.detail(principal, id);
  }

  collect(principal: AuthenticatedPrincipal, id: string, version: number, ctx: Context) {
    return this.change(principal, id, version, 'collect', ctx, (tx, test) =>
      collectTest(tx, test, this.by(principal)),
    );
  }

  reject(principal: AuthenticatedPrincipal, id: string, dto: RejectLabTestRequest, ctx: Context) {
    const reason = dto.reason.trim();
    if (!reason) throw invalid('reason', 'Cần nhập lý do.');
    return this.change(principal, id, dto.version, 'reject', ctx, (tx, test, appointment) =>
      rejectTest(tx, test, appointment, reason, this.by(principal)),
    );
  }

  record(principal: AuthenticatedPrincipal, id: string, dto: LabResultRequest, ctx: Context) {
    return this.change(principal, id, dto.version, 'record_result', ctx, (tx, test, appointment) =>
      recordResult(tx, test, appointment, this.input(dto), this.by(principal)),
    );
  }

  amend(principal: AuthenticatedPrincipal, id: string, dto: AmendLabResultRequest, ctx: Context) {
    const reason = dto.reason.trim();
    if (!reason) throw invalid('reason', 'Cần nhập lý do sửa kết quả.');
    return this.change(principal, id, dto.version, 'amend_result', ctx, (tx, test, appointment) =>
      amendResult(tx, test, appointment, this.input(dto), reason, this.by(principal)),
    );
  }

  private input(dto: LabResultRequest): ResultInput {
    const { value, unit, referenceRange, flag, note, attachmentIds } = dto;
    return { value, unit, referenceRange, flag, note, attachmentIds };
  }

  // ---- Files ----------------------------------------------------------------------------

  async addAttachment(
    principal: AuthenticatedPrincipal,
    id: string,
    file: { buffer: Buffer; originalname?: string } | undefined,
  ) {
    const test = await this.readable(principal, { id });
    if (!this.canWrite(principal, test.organizationId)) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không được tải tệp lên.');
    }
    if (!file?.buffer?.length) throw invalid('file', 'Cần chọn một tệp.');
    if (file.buffer.length > MAX_FILE_BYTES) throw invalid('file', 'Tệp tối đa 10 MB.');
    const doc = detectDocument(file.buffer);
    if (doc && doc.ext !== 'pdf') throw invalid('file', 'Chỉ nhận PDF, JPG hoặc PNG.');
    // Images are re-encoded, which drops camera and location data.
    const image = doc ? null : await processChatImage(file.buffer);
    const bytes = image ? image.data : file.buffer;
    const mime = doc ? doc.mime : STORED_MIME;
    const ext = doc ? doc.ext : 'webp';
    const storageKey = `lab/${randomUUID()}.${ext}`;
    await this.storage.putObject(storageKey, mime, bytes);
    const saved = await this.prisma.labAttachment.create({
      data: {
        labTestId: id,
        fileName: documentName(file.originalname, ext),
        mime,
        storageKey,
        uploadedBy: principal.userId,
      },
    });
    return {
      data: {
        id: saved.id,
        fileName: saved.fileName,
        url: `/api/v1/lab/tests/${id}/attachments/${saved.id}`,
      },
    };
  }

  async readAttachment(principal: AuthenticatedPrincipal, id: string, attachmentId: string) {
    await this.readable(principal, { id });
    const file = await this.prisma.labAttachment.findFirst({
      where: { id: attachmentId, labTestId: id },
    });
    if (!file) throw new NotFoundAppError('Không tìm thấy tệp.');
    return {
      bytes: Buffer.from(await this.storage.readObjectBytes(file.storageKey)),
      mime: file.mime,
      fileName: file.fileName,
    };
  }

  /** Files that no result names after a day were never used. */
  @Cron(CronExpression.EVERY_HOUR)
  async removeUnusedFiles(now = new Date()): Promise<number> {
    const old = await this.prisma.labAttachment.findMany({
      where: { uploadedAt: { lt: new Date(now.getTime() - UNUSED_FILE_HOURS * 3_600_000) } },
      orderBy: { uploadedAt: 'asc' },
      take: 500,
    });
    if (!old.length) return 0;
    const results = await this.prisma.labResult.findMany({
      where: { attachmentIds: { hasSome: old.map((file) => file.id) } },
      select: { attachmentIds: true },
    });
    const used = new Set(results.flatMap((r) => r.attachmentIds));
    let removed = 0;
    for (const file of old.filter((f) => !used.has(f.id))) {
      try {
        await this.storage.deleteObject(file.storageKey);
        await this.prisma.labAttachment.deleteMany({ where: { id: file.id } });
        removed += 1;
      } catch (error) {
        // The row stays, so the next run tries again.
        this.logger.error(`Could not remove lab file ${file.id}: ${(error as Error).name}`);
      }
    }
    return removed;
  }
}

interface Context {
  requestId?: string;
  ip?: string;
}
