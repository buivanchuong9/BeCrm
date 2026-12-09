/** The writes behind an order: numbering, prices, stock. Always inside a transaction. */
import { Prisma } from '@prisma/client';
import { ConflictAppError, ValidationAppError } from '../../core/errors/app-error';
import { assertDistinct, invalidItems } from './pharmacy-flow';
import { OrderStatus } from './pharmacy-rules';

type Tx = Prisma.TransactionClient;
type Line = { productId: string; quantity: number };

const MAX_TOTAL = 2_000_000_000;

/** One order of locking everywhere, so two sales of the same products cannot deadlock. */
const sorted = <T extends Line>(lines: T[]) =>
  [...lines].sort((a, b) => a.productId.localeCompare(b.productId));

/** Takes the quantities from stock, or none of them: the caller's transaction rolls back. */
export async function takeStock(tx: Tx, lines: Array<Line & { name: string }>) {
  for (const line of sorted(lines)) {
    // The condition is part of the update, so two sales cannot both take the last one.
    const { count } = await tx.product.updateMany({
      where: { id: line.productId, stock: { gte: line.quantity } },
      data: { stock: { decrement: line.quantity }, version: { increment: 1 } },
    });
    if (!count) {
      throw new ConflictAppError(
        'PRODUCT_OUT_OF_STOCK',
        `Sản phẩm "${line.name}" không đủ hàng trong kho.`,
      );
    }
  }
}

export async function returnStock(tx: Tx, lines: Line[]) {
  for (const line of sorted(lines)) {
    await tx.product.update({
      where: { id: line.productId },
      data: { stock: { increment: line.quantity }, version: { increment: 1 } },
    });
  }
}

/** Names and prices as the server has them now; nothing about money comes from the client. */
export async function priceLines(tx: Tx, organizationId: string, items: Line[]) {
  assertDistinct(items);
  const products = new Map(
    (
      await tx.product.findMany({
        where: { id: { in: items.map((i) => i.productId) }, organizationId },
      })
    ).map((p) => [p.id, p]),
  );
  const lines = items.map(({ productId, quantity }, position) => {
    const product = products.get(productId);
    if (!product) throw invalidItems('Có sản phẩm không tồn tại ở phòng khám này.');
    if (!product.active) {
      throw new ConflictAppError(
        'PRODUCT_OUT_OF_STOCK',
        `Sản phẩm "${product.name}" đã ngừng bán.`,
      );
    }
    const { name, unit, price, stock } = product;
    return { productId, quantity, position, name, unit, price, stock };
  });
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  if (total > MAX_TOTAL) {
    const message = 'Giá trị đơn hàng quá lớn.';
    throw new ValidationAppError([{ field: 'items', code: 'VALIDATION_ERROR', message }], message);
  }
  return { lines, total };
}

export async function createOrder(
  tx: Tx,
  order: {
    organizationId: string;
    appointmentId: string | null;
    patientId: string;
    channel: 'online' | 'counter';
    status: OrderStatus;
    fulfillment?: string | null;
    phone?: string | null;
    address?: string | null;
    note?: string | null;
    createdBy: string;
  },
  priced: Awaited<ReturnType<typeof priceLines>>,
) {
  const [{ n }] = await tx.$queryRaw<
    Array<{ n: bigint }>
  >`SELECT nextval('product_order_code_seq') AS n`;
  return tx.productOrder.create({
    data: {
      ...order,
      code: `DH-${String(n).padStart(6, '0')}`,
      total: priced.total,
      items: { create: priced.lines.map(({ stock: _stock, ...line }) => line) },
      events: { create: { status: order.status, byUserId: order.createdBy } },
    },
  });
}
