import { Injectable, Logger } from '@nestjs/common';
import { Prisma, Product } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import { NotFoundAppError, ValidationAppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ObjectStorageService } from '../../core/storage/object-storage.service';
import { processChatImage, STORED_MIME } from '../chat/chat-image';
import { PRODUCT_IMAGE_PREFIX, productView, stalePharmacyData } from './pharmacy-flow';
import { clinicFilter, PHARMACY_ROLES, pharmacyScope } from './pharmacy-rules';
import { ProductRequest, UpdateProductRequest } from './pharmacy.dto';

export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_NAME = /^[0-9a-f-]{36}\.webp$/;

const fields = (dto: ProductRequest) => ({
  name: dto.name.trim(),
  unit: dto.unit.trim(),
  price: dto.price,
  stock: dto.stock,
  uses: dto.uses.trim(),
  usage: dto.usage.trim(),
  active: dto.active,
});

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: ObjectStorageService,
  ) {}

  /** Doctors read the catalogue to suggest from it; only the pharmacy changes it. */
  async list(principal: AuthenticatedPrincipal) {
    const clinics = pharmacyScope(principal, [...PHARMACY_ROLES, 'doctor']);
    const rows = await this.prisma.product.findMany({ where: clinicFilter(clinics) });
    rows.sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.id.localeCompare(b.id));
    return { data: rows.map(productView) };
  }

  async create(principal: AuthenticatedPrincipal, dto: ProductRequest) {
    pharmacyScope(principal);
    // The shelf a new product goes on: the clinic the caller works at.
    const organizationId = principal.memberships.find((m) =>
      PHARMACY_ROLES.includes(m.role),
    )!.organizationId;
    const product = await this.prisma.$transaction(async (tx) => {
      const created = await tx.product.create({ data: { organizationId, ...fields(dto) } });
      await this.record(tx, principal, 'product.create', created);
      return created;
    });
    return { data: productView(product) };
  }

  async update(principal: AuthenticatedPrincipal, id: string, dto: UpdateProductRequest) {
    await this.find(principal, id);
    const product = await this.prisma.$transaction(async (tx) => {
      // A sale bumps the version too, so an old form cannot put sold stock back.
      const { count } = await tx.product.updateMany({
        where: { id, version: dto.version },
        data: { ...fields(dto), version: { increment: 1 }, updatedAt: new Date() },
      });
      if (!count) throw stalePharmacyData();
      const updated = await tx.product.findUniqueOrThrow({ where: { id } });
      await this.record(tx, principal, 'product.update', updated);
      return updated;
    });
    return { data: productView(product) };
  }

  async setImage(
    principal: AuthenticatedPrincipal,
    id: string,
    file: { buffer: Buffer } | undefined,
  ) {
    const current = await this.find(principal, id);
    if (!file?.buffer?.length) {
      const message = 'Cần chọn một ảnh.';
      throw new ValidationAppError([{ field: 'file', code: 'VALIDATION_ERROR', message }], message);
    }
    // Re-encoding checks it really is a picture and drops camera and location data.
    const image = await processChatImage(file.buffer);
    const imagePath = `${PRODUCT_IMAGE_PREFIX}${randomUUID()}.webp`;
    await this.storage.putObject(imagePath, STORED_MIME, image.data);
    const product = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id },
        data: { imagePath, version: { increment: 1 } },
      });
      await this.record(tx, principal, 'product.image', updated);
      return updated;
    });
    if (current.imagePath) {
      await this.storage
        .deleteObject(current.imagePath)
        .catch((error) => this.logger.warn(`Could not delete a replaced image: ${error}`));
    }
    return { data: productView(product) };
  }

  /** Public: only a picture a product currently shows can be read. */
  async readImage(fileName: string): Promise<Buffer> {
    const imagePath = `${PRODUCT_IMAGE_PREFIX}${fileName}`;
    const known =
      IMAGE_NAME.test(fileName) &&
      (await this.prisma.product.findFirst({ where: { imagePath }, select: { id: true } }));
    if (!known) throw new NotFoundAppError('Không tìm thấy ảnh.');
    return Buffer.from(await this.storage.readObjectBytes(imagePath));
  }

  private async find(principal: AuthenticatedPrincipal, id: string): Promise<Product> {
    const product = await this.prisma.product.findFirst({
      where: { id, ...clinicFilter(pharmacyScope(principal)) },
    });
    if (!product) throw new NotFoundAppError('Không tìm thấy sản phẩm.');
    return product;
  }

  private record(
    tx: Prisma.TransactionClient,
    principal: AuthenticatedPrincipal,
    action: string,
    product: Product,
  ) {
    return this.audit.write(
      {
        actorId: principal.userId,
        action,
        resourceType: 'product',
        resourceId: product.id,
        organizationId: product.organizationId,
        result: 'success',
      },
      tx,
    );
  }
}
