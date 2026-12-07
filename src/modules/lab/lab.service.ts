import { Injectable } from '@nestjs/common';
import { Appointment, LabOrder, Prisma, UserRole } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import { ConflictAppError, ForbiddenAppError, NotFoundAppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ObjectStorageService } from '../../core/storage/object-storage.service';
import { detectDocument, documentName } from '../chat/chat-document';
import { processChatImage, STORED_MIME } from '../chat/chat-image';
import { clinicDay, dayRange, ensureVisit, lockVisit } from '../visits/visit-flow';
import { qrHash } from '../visits/visit-qr';
import {
  By,
  completeOrder,
  invalid,
  receiveOrder,
  staleOrder,
  startOrder,
  syncVisit,
  updateOrder,
} from './lab-flow';
import { LabOrderStatus, labOrderActions } from './lab-rules';
import { LabOrderActionRequest, ListLabOrdersQuery } from './lab.dto';

/** Roles that may open the lab screens, and the ones of them that may change lab data. */
const READERS: UserRole[] = ['lab_technician', 'medical_administrator', 'super_administrator'];
const WRITERS: UserRole[] = ['lab_technician', 'medical_administrator'];

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 5;

const INCLUDE = {
  appointment: {
    select: {
      patient: { select: { name: true, code: true, dob: true, gender: true } },
      doctor: { select: { displayName: true } },
      visit: { select: { data: true } },
    },
  },
  tests: {
    orderBy: { seq: 'asc' },
    include: { results: { orderBy: { revision: 'desc' }, take: 1 } },
  },
  attachments: { orderBy: { uploadedAt: 'asc' } },
} satisfies Prisma.LabOrderInclude;
type Row = Prisma.LabOrderGetPayload<{ include: typeof INCLUDE }>;

const notFound = () => new NotFoundAppError('Không tìm thấy phiếu xét nghiệm.');
const iso = (at: Date | null) => at?.toISOString() ?? null;

interface Context {
  requestId?: string;
  ip?: string;
}

@Injectable()
export class LabService {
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

  private present(principal: AuthenticatedPrincipal, order: Row) {
    const { patient, doctor, visit } = order.appointment;
    const reason = (visit?.data as { visitReason?: string | null } | null)?.visitReason;
    return {
      id: order.id,
      appointmentId: order.appointmentId,
      status: order.status,
      patientName: patient.name,
      patientCode: patient.code,
      dateOfBirth: patient.dob.toISOString().slice(0, 10),
      gender: patient.gender === 'unknown' ? null : patient.gender,
      doctorName: doctor.displayName,
      visitReason: reason || null,
      note: order.note,
      tests: order.tests.map((test) => ({
        id: test.id,
        name: test.name,
        result: test.results[0]?.value ?? null,
      })),
      orderedAt: order.orderedAt.toISOString(),
      receivedAt: iso(order.receivedAt),
      receivedBy: order.receivedBy,
      processingAt: iso(order.processingAt),
      processingBy: order.processingBy,
      completedAt: iso(order.completedAt),
      completedBy: order.completedBy,
      attachments: order.attachments.map((file) => ({
        id: file.id,
        fileName: file.fileName,
        url: `/api/v1/lab/orders/${order.id}/attachments/${file.id}`,
      })),
      allowedActions: labOrderActions(
        order.status as LabOrderStatus,
        this.canWrite(principal, order.organizationId),
      ),
      version: order.version,
    };
  }

  /** Every order still open, whatever its day, and those finished on `date`. */
  async list(principal: AuthenticatedPrincipal, query: ListLabOrdersQuery) {
    const date = query.date ?? clinicDay(new Date());
    const orders = await this.prisma.labOrder.findMany({
      where: {
        ...this.scope(principal),
        OR: [
          { status: { in: ['pending', 'received', 'processing'] } },
          { status: 'completed', completedAt: dayRange(date) },
        ],
      },
      include: INCLUDE,
      orderBy: { orderedAt: 'asc' },
      take: 500,
    });
    return { data: orders.map((order) => this.present(principal, order)) };
  }

  private async readable(principal: AuthenticatedPrincipal, id: string) {
    const order = await this.prisma.labOrder.findFirst({
      where: { id, ...this.scope(principal) },
      include: INCLUDE,
    });
    if (!order) throw notFound();
    return order;
  }

  private async detail(principal: AuthenticatedPrincipal, id: string) {
    return { data: this.present(principal, await this.readable(principal, id)) };
  }

  /** Finds the order a visit's QR code leads to. Changes nothing and grants nothing. */
  async scan(principal: AuthenticatedPrincipal, code: string) {
    const scope = this.scope(principal);
    const visit = await this.prisma.visit.findUnique({
      where: { qrHash: qrHash(code.trim()) },
      select: { appointmentId: true },
    });
    const appointment = visit
      ? await this.prisma.appointment.findFirst({
          where: { id: visit.appointmentId, ...scope },
          select: { id: true },
        })
      : null;
    if (!appointment) throw new NotFoundAppError('Mã QR không đúng.');
    const orders = await this.prisma.labOrder.findMany({
      where: { appointmentId: appointment.id },
      select: { id: true, status: true },
      orderBy: { orderedAt: 'asc' },
    });
    if (!orders.length) {
      throw new ConflictAppError(
        'INVALID_STATE_TRANSITION',
        'Lượt khám này chưa có chỉ định xét nghiệm.',
      );
    }
    const open = orders.find((order) => order.status !== 'completed');
    return this.detail(principal, (open ?? orders[orders.length - 1]).id);
  }

  // ---- Changing -------------------------------------------------------------------------

  /**
   * One change to one order. The visit's row is held first, so two people acting on the
   * same visit queue up and the second sees what the first did.
   */
  private async change(
    principal: AuthenticatedPrincipal,
    id: string,
    version: number,
    action: string,
    ctx: Context,
    run: (tx: Prisma.TransactionClient, order: LabOrder, appointment: Appointment) => Promise<void>,
  ) {
    const found = await this.readable(principal, id);
    if (!this.canWrite(principal, found.organizationId)) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không được thay đổi dữ liệu xét nghiệm.');
    }
    await this.prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findUniqueOrThrow({
        where: { id: found.appointmentId },
      });
      await lockVisit(tx, appointment.id);
      await ensureVisit(tx, appointment);
      const order = await tx.labOrder.findUniqueOrThrow({ where: { id } });
      if (order.version !== version) throw staleOrder();
      await run(tx, order, appointment);
      await syncVisit(tx, appointment.id, this.by(principal));
      await this.audit.write(
        {
          actorId: principal.userId,
          action: `lab.${action}`,
          resourceType: 'lab_order',
          resourceId: id,
          patientId: appointment.patientId,
          organizationId: appointment.organizationId,
          clinicLocationId: appointment.clinicLocationId,
          result: 'success',
          requestId: ctx.requestId ?? null,
          ip: ctx.ip ?? null,
        },
        tx,
      );
    });
    return this.detail(principal, id);
  }

  act(principal: AuthenticatedPrincipal, id: string, dto: LabOrderActionRequest, ctx: Context) {
    const by = this.by(principal);
    return this.change(
      principal,
      id,
      dto.version,
      dto.action,
      ctx,
      async (tx, order, appointment) => {
        switch (dto.action) {
          case 'receive':
            return await receiveOrder(tx, order, by);
          case 'start_processing':
            return await startOrder(tx, order, by);
          case 'return_results':
            if (!dto.results?.length) throw invalid('results', 'Cần nhập kết quả.');
            return await completeOrder(tx, order, appointment, dto.results, by);
        }
      },
    );
  }

  // ---- Files ----------------------------------------------------------------------------

  async addAttachment(
    principal: AuthenticatedPrincipal,
    id: string,
    file: { buffer: Buffer; originalname?: string } | undefined,
  ) {
    const found = await this.readable(principal, id);
    if (!this.canWrite(principal, found.organizationId)) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không được tải tệp lên.');
    }
    if (found.status !== 'processing') {
      throw new ConflictAppError(
        'INVALID_STATE_TRANSITION',
        'Chỉ tải tệp lên khi phiếu đang xử lý.',
      );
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
    await this.prisma.$transaction(async (tx) => {
      await lockVisit(tx, found.appointmentId);
      const order = await tx.labOrder.findUniqueOrThrow({ where: { id } });
      if (order.status !== 'processing') {
        throw new ConflictAppError(
          'INVALID_STATE_TRANSITION',
          'Chỉ tải tệp lên khi phiếu đang xử lý.',
        );
      }
      const count = await tx.labAttachment.count({ where: { labOrderId: id } });
      if (count >= MAX_FILES) throw invalid('file', `Mỗi phiếu chỉ có tối đa ${MAX_FILES} tệp.`);
      await tx.labAttachment.create({
        data: {
          labOrderId: id,
          fileName: documentName(file.originalname, ext),
          mime,
          storageKey,
          uploadedBy: principal.userId,
        },
      });
      await updateOrder(tx, order, {});
    });
    return this.detail(principal, id);
  }

  async readAttachment(principal: AuthenticatedPrincipal, id: string, attachmentId: string) {
    await this.readable(principal, id);
    const file = await this.prisma.labAttachment.findFirst({
      where: { id: attachmentId, labOrderId: id },
    });
    if (!file) throw new NotFoundAppError('Không tìm thấy tệp.');
    return {
      bytes: Buffer.from(await this.storage.readObjectBytes(file.storageKey)),
      mime: file.mime,
      fileName: file.fileName,
    };
  }
}
