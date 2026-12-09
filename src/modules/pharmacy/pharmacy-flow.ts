/**
 * The pharmacy data shared by the pharmacy APIs and the visit APIs (a doctor suggests
 * products with the conclusion, signing opens the pharmacy record, the visit shows both).
 * Plain functions over a transaction, like visit-flow: no module depends on another.
 */
import { Prisma, Product } from '@prisma/client';
import { ConflictAppError, ValidationAppError } from '../../core/errors/app-error';
import {
  OrderStatus,
  OrderViewer,
  orderActions,
  pharmacyStatus,
  PharmacyStatus,
} from './pharmacy-rules';

type Db = Prisma.TransactionClient;

export const PRODUCT_IMAGE_PREFIX = 'product/';
export const imageUrl = (path: string | null) =>
  path ? `/api/v1/public/product-images/${path.slice(PRODUCT_IMAGE_PREFIX.length)}` : null;

export const productView = (p: Product) => ({
  id: p.id,
  name: p.name,
  unit: p.unit,
  price: p.price,
  stock: p.stock,
  uses: p.uses,
  usage: p.usage,
  imageUrl: imageUrl(p.imagePath),
  active: p.active,
  version: p.version,
});

export const invalidItems = (message: string) =>
  new ValidationAppError([{ field: 'items', code: 'VALIDATION_ERROR', message }], message);

export const stalePharmacyData = () =>
  new ConflictAppError(
    'OPTIMISTIC_LOCK_FAILED',
    'Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại và thử lại.',
  );

export function assertDistinct(items: Array<{ productId: string }>) {
  if (new Set(items.map((i) => i.productId)).size !== items.length) {
    throw invalidItems('Mỗi sản phẩm chỉ được chọn một dòng.');
  }
}

/** Suggestions of several appointments at once, in the order they were chosen. */
export async function suggestionsFor(db: Db, appointmentIds: string[]) {
  const rows = appointmentIds.length
    ? await db.visitProductSuggestion.findMany({
        where: { appointmentId: { in: appointmentIds } },
        include: { product: true },
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      })
    : [];
  const authors = rows.length
    ? await db.user.findMany({
        where: { id: { in: [...new Set(rows.map((r) => r.suggestedByUserId))] } },
        select: { id: true, displayName: true },
      })
    : [];
  const names = new Map(authors.map((u) => [u.id, u.displayName]));
  const byVisit = new Map(appointmentIds.map((id) => [id, [] as ReturnType<typeof view>[]]));
  function view({ product, ...row }: (typeof rows)[number]) {
    return {
      productId: product.id,
      name: product.name,
      unit: product.unit,
      price: product.price,
      uses: product.uses,
      usage: product.usage,
      imageUrl: imageUrl(product.imagePath),
      available: product.active && product.stock > 0,
      quantity: row.quantity,
      note: row.note,
      suggestedBy: names.get(row.suggestedByUserId) ?? '',
    };
  }
  for (const row of rows) byVisit.get(row.appointmentId)!.push(view(row));
  return byVisit;
}

/**
 * Replaces the whole list. A product that stays keeps whoever first suggested it, and may
 * stay even after it stopped being sold; a new one must be on sale. Returns whether any
 * product is new to the list. The caller holds the lock that serialises writers.
 */
export async function replaceSuggestions(
  tx: Db,
  visit: { appointmentId: string; organizationId: string },
  items: Array<{ productId: string; quantity: number; note?: string }>,
  userId: string,
): Promise<boolean> {
  assertDistinct(items);
  const { appointmentId, organizationId } = visit;
  const previous = new Map(
    (await tx.visitProductSuggestion.findMany({ where: { appointmentId } })).map((row) => [
      row.productId,
      row,
    ]),
  );
  const products = await tx.product.findMany({
    where: { id: { in: items.map((i) => i.productId) }, organizationId },
    select: { id: true, name: true, active: true },
  });
  const known = new Map(products.map((p) => [p.id, p]));
  for (const item of items) {
    const product = known.get(item.productId);
    if (!product) throw invalidItems('Có sản phẩm không tồn tại ở phòng khám này.');
    if (!product.active && !previous.has(product.id)) {
      throw invalidItems(`Sản phẩm "${product.name}" đã ngừng bán.`);
    }
  }
  await tx.visitProductSuggestion.deleteMany({ where: { appointmentId } });
  await tx.visitProductSuggestion.createMany({
    data: items.map((item, position) => {
      const kept = previous.get(item.productId);
      return {
        appointmentId,
        productId: item.productId,
        quantity: item.quantity,
        note: item.note?.trim() || null,
        position,
        suggestedByUserId: kept?.suggestedByUserId ?? userId,
        createdAt: kept?.createdAt,
      };
    }),
  });
  return items.some((item) => !previous.has(item.productId));
}

/** Called in the signing transaction: the visit enters the pharmacy's list. */
export async function openPharmacyVisit(
  tx: Db,
  visit: { appointmentId: string; organizationId: string },
  signedAt: Date,
): Promise<void> {
  const suggestions = await tx.visitProductSuggestion.count({
    where: { appointmentId: visit.appointmentId },
  });
  await tx.visitPharmacy.createMany({
    data: [{ ...visit, signedAt, status: pharmacyStatus('pending', suggestions) }],
    skipDuplicates: true,
  });
}

export const setPharmacyStatus = (status: PharmacyStatus) => ({
  status,
  version: { increment: 1 },
});

export const ORDER_INCLUDE = {
  items: { orderBy: { position: 'asc' } },
  patient: { select: { name: true, code: true, userId: true } },
} satisfies Prisma.ProductOrderInclude;
export type OrderRow = Prisma.ProductOrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

export const orderView = (order: OrderRow, viewer: OrderViewer) => ({
  id: order.id,
  code: order.code,
  appointmentId: order.appointmentId,
  channel: order.channel,
  status: order.status as OrderStatus,
  patientName: order.patient.name,
  patientCode: order.patient.code,
  phone: order.phone,
  fulfillment: order.fulfillment,
  address: order.address,
  note: order.note,
  items: order.items.map(({ productId, name, unit, price, quantity }) => ({
    productId,
    name,
    unit,
    price,
    quantity,
  })),
  total: order.total,
  createdAt: order.createdAt.toISOString(),
  cancelReason: order.cancelReason,
  allowedActions: orderActions(order.status as OrderStatus, viewer),
  version: order.version,
});

/** What the store shows a patient: never the stock itself, only whether there is any. */
export const storeProductView = (p: Product) => ({
  id: p.id,
  name: p.name,
  unit: p.unit,
  price: p.price,
  uses: p.uses,
  usage: p.usage,
  imageUrl: imageUrl(p.imagePath),
  available: p.stock > 0,
});

export const counterView = (counter: { floor: string; room: string; note: string | null } | null) =>
  counter && { floor: counter.floor, room: counter.room, note: counter.note };

export const counterAt = async (db: Db, clinicLocationId: string) =>
  counterView(await db.pharmacyCounter.findUnique({ where: { clinicLocationId } }));
