import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { ForbiddenAppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ORDER_INCLUDE, orderView, storeProductView } from './pharmacy-flow';
import { StoreOrderRequest } from './pharmacy.dto';
import { ProductOrdersService } from './product-orders.service';

/** "My orders" is a recent list, not a history export. */
const MY_ORDERS_LIMIT = 100;

/** The patient store: browse what the clinic sells and order it without a visit. */
@Injectable()
export class StoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: ProductOrdersService,
  ) {}

  /** The signed-in patient and the clinic whose store they see. */
  private async patientOf(principal: AuthenticatedPrincipal) {
    const patient = await this.prisma.patient.findUnique({
      where: { userId: principal.userId },
      select: { id: true, organizationId: true },
    });
    if (!patient) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Chỉ bệnh nhân mới dùng được cửa hàng.');
    }
    return patient;
  }

  async products(principal: AuthenticatedPrincipal) {
    const { organizationId } = await this.patientOf(principal);
    const rows = await this.prisma.product.findMany({
      where: { organizationId, active: true },
      // The id breaks ties so the order never shuffles between two requests.
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return { data: rows.map(storeProductView) };
  }

  async order(principal: AuthenticatedPrincipal, dto: StoreOrderRequest) {
    const patient = await this.patientOf(principal);
    const id = await this.orders.place(
      principal,
      { organizationId: patient.organizationId, patientId: patient.id, appointmentId: null },
      dto,
    );
    const order = await this.prisma.productOrder.findUniqueOrThrow({
      where: { id },
      include: ORDER_INCLUDE,
    });
    return { data: orderView(order, 'owner') };
  }

  /** Only the caller's own online orders, those from a visit's suggestions included. */
  async myOrders(principal: AuthenticatedPrincipal) {
    const patient = await this.patientOf(principal);
    const rows = await this.prisma.productOrder.findMany({
      where: { patientId: patient.id, channel: 'online' },
      include: ORDER_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MY_ORDERS_LIMIT,
    });
    return { data: rows.map((row) => orderView(row, 'owner')) };
  }
}
