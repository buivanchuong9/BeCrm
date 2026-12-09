import { Injectable } from '@nestjs/common';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import {
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { createOrder, priceLines, returnStock, takeStock } from './order-writes';
import {
  invalidItems,
  ORDER_INCLUDE,
  OrderRow,
  orderView,
  setPharmacyStatus,
  stalePharmacyData,
} from './pharmacy-flow';
import { notifyPatient, notifyPharmacists } from './pharmacy-notify';
import {
  clinicFilter,
  HOLDS_STOCK,
  inScope,
  ORDER_RULES,
  orderActions,
  OrderStatus,
  OrderViewer,
  PHARMACY_ROLES,
  pharmacyScope,
} from './pharmacy-rules';
import { CreateOrderRequest, OrderActionRequest } from './pharmacy.dto';

/** Finished orders shown beside the open ones. */
const RECENT_LIMIT = 200;
const OPEN: OrderStatus[] = ['new', 'confirmed', 'ready'];

const PATIENT_MESSAGES: Partial<Record<OrderStatus, (code: string) => string>> = {
  confirmed: (code) => `Đơn ${code} đã được phòng khám xác nhận.`,
  ready: (code) => `Đơn ${code} đã chuẩn bị xong.`,
  cancelled: (code) => `Đơn ${code} đã bị phòng khám hủy.`,
};

const invalid = (field: string, message: string) =>
  new ValidationAppError([{ field, code: 'VALIDATION_ERROR', message }], message);

@Injectable()
export class ProductOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(principal: AuthenticatedPrincipal) {
    const scope = clinicFilter(pharmacyScope(principal));
    const query = { include: ORDER_INCLUDE, orderBy: { createdAt: 'desc' } } as const;
    const [open, finished] = await Promise.all([
      this.prisma.productOrder.findMany({ ...query, where: { ...scope, status: { in: OPEN } } }),
      this.prisma.productOrder.findMany({
        ...query,
        where: { ...scope, status: { notIn: OPEN } },
        take: RECENT_LIMIT,
      }),
    ]);
    const rows = [...open, ...finished].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
    return { data: rows.map((row) => orderView(row, 'pharmacy')) };
  }

  /** The patient orders from what their signed visit suggests. */
  async order(principal: AuthenticatedPrincipal, appointmentId: string, dto: CreateOrderRequest) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, patient: { userId: principal.userId } },
      include: { pharmacyRecord: true, productSuggestions: { select: { productId: true } } },
    });
    // Someone else's visit looks like one that does not exist.
    if (!appointment) {
      throw new NotFoundAppError('Không tìm thấy lượt khám.', 'APPOINTMENT_NOT_FOUND');
    }
    if (!appointment.pharmacyRecord) {
      throw new ConflictAppError('INVALID_STATE_TRANSITION', 'Phiếu chưa được bác sĩ ký.');
    }
    const suggested = new Set(appointment.productSuggestions.map((s) => s.productId));
    if (dto.items.some((item) => !suggested.has(item.productId))) {
      throw invalidItems('Chỉ đặt được sản phẩm được gợi ý trên phiếu khám.');
    }
    const id = await this.place(
      principal,
      {
        organizationId: appointment.organizationId,
        patientId: appointment.patientId,
        appointmentId,
        clinicLocationId: appointment.clinicLocationId,
      },
      dto,
    );
    return { data: orderView(await this.read(id), 'owner') };
  }

  /**
   * Puts an online order in the queue, for a visit's suggestions or from the store. Prices
   * come from the server now; stock is only checked here and taken when the pharmacy confirms.
   */
  async place(
    principal: AuthenticatedPrincipal,
    ctx: {
      organizationId: string;
      patientId: string;
      appointmentId: string | null;
      clinicLocationId?: string;
    },
    dto: Pick<CreateOrderRequest, 'items' | 'fulfillment' | 'phone' | 'address' | 'note'>,
  ): Promise<string> {
    const delivery = dto.fulfillment === 'delivery';
    if (delivery && !dto.address) throw invalid('address', 'Cần nhập địa chỉ giao hàng.');

    return this.prisma.$transaction(async (tx) => {
      const priced = await priceLines(tx, ctx.organizationId, dto.items);
      const empty = priced.lines.find((line) => line.stock <= 0);
      if (empty) {
        throw new ConflictAppError(
          'PRODUCT_OUT_OF_STOCK',
          `Sản phẩm "${empty.name}" tạm hết hàng.`,
        );
      }
      const order = await createOrder(
        tx,
        {
          organizationId: ctx.organizationId,
          appointmentId: ctx.appointmentId,
          patientId: ctx.patientId,
          channel: 'online',
          status: 'new',
          fulfillment: dto.fulfillment,
          phone: dto.phone.trim(),
          address: delivery ? dto.address!.trim() : null,
          note: dto.note?.trim() || null,
          createdBy: principal.userId,
        },
        priced,
      );
      await notifyPharmacists(
        tx,
        ctx.organizationId,
        ctx.patientId,
        'pharmacy.order_new',
        `Có đơn đặt mới ${order.code}.`,
      );
      await this.audit.write(
        {
          actorId: principal.userId,
          action: 'product_order.create',
          resourceType: 'product_order',
          resourceId: order.id,
          patientId: ctx.patientId,
          organizationId: ctx.organizationId,
          clinicLocationId: ctx.clinicLocationId,
          result: 'success',
        },
        tx,
      );
      return order.id;
    });
  }

  private read(id: string): Promise<OrderRow> {
    return this.prisma.productOrder.findUniqueOrThrow({ where: { id }, include: ORDER_INCLUDE });
  }

  private viewer(principal: AuthenticatedPrincipal, order: OrderRow): OrderViewer {
    // On the patient portal a person is only ever the patient.
    if (principal.portal === 'user') {
      return order.patient.userId === principal.userId ? 'owner' : 'other';
    }
    const staff = principal.memberships.some((m) => PHARMACY_ROLES.includes(m.role));
    return staff && inScope(pharmacyScope(principal), order.organizationId) ? 'pharmacy' : 'other';
  }

  async act(principal: AuthenticatedPrincipal, id: string, dto: OrderActionRequest) {
    const order = await this.prisma.productOrder.findUnique({
      where: { id },
      include: ORDER_INCLUDE,
    });
    const viewer = order ? this.viewer(principal, order) : 'other';
    if (!order || viewer === 'other') throw new NotFoundAppError('Không tìm thấy đơn hàng.');
    if (order.version !== dto.version) throw stalePharmacyData();

    const from = order.status as OrderStatus;
    if (!orderActions(from, viewer).includes(dto.action)) {
      // Right time but the wrong person, or the wrong time for anyone.
      if (orderActions(from, 'pharmacy').includes(dto.action)) {
        throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không được thực hiện thao tác này.');
      }
      throw new ConflictAppError(
        'INVALID_STATE_TRANSITION',
        'Đơn hàng không còn ở trạng thái cho phép thao tác này.',
      );
    }
    const reason = dto.action === 'cancel' ? (dto.reason?.trim() ?? null) : null;
    if (dto.action === 'cancel' && viewer === 'pharmacy' && !reason) {
      throw invalid('reason', 'Cần nhập lý do hủy đơn.');
    }
    const to = ORDER_RULES[dto.action].to;

    await this.prisma.$transaction(async (tx) => {
      // First, so that of two people acting at once only one touches the stock.
      const { count } = await tx.productOrder.updateMany({
        where: { id, version: dto.version },
        data: { status: to, cancelReason: reason, version: { increment: 1 } },
      });
      if (!count) throw stalePharmacyData();
      if (dto.action === 'confirm') await takeStock(tx, order.items);
      if (dto.action === 'cancel' && HOLDS_STOCK.includes(from)) {
        await returnStock(tx, order.items);
      }
      // An order from the store has no visit whose pharmacy status could change.
      if (dto.action === 'complete' && order.appointmentId) {
        await tx.visitPharmacy.updateMany({
          where: { appointmentId: order.appointmentId, status: { not: 'sold' } },
          data: setPharmacyStatus('sold'),
        });
      }
      await tx.productOrderEvent.create({
        data: { orderId: id, status: to, byUserId: principal.userId, note: reason },
      });
      const message = viewer === 'pharmacy' ? PATIENT_MESSAGES[to] : undefined;
      if (message) {
        await notifyPatient(
          tx,
          { id: order.patientId, userId: order.patient.userId },
          `pharmacy.order_${to}`,
          message(order.code),
        );
      }
      await this.audit.write(
        {
          actorId: principal.userId,
          action: `product_order.${dto.action}`,
          resourceType: 'product_order',
          resourceId: id,
          patientId: order.patientId,
          organizationId: order.organizationId,
          result: 'success',
        },
        tx,
      );
    });
    return { data: orderView(await this.read(id), viewer) };
  }
}
