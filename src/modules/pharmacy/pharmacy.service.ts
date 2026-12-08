import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import { ConflictAppError, NotFoundAppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { VisitData } from '../visits/visit-flow';
import { qrHash } from '../visits/visit-qr';
import { createOrder, priceLines, takeStock } from './order-writes';
import {
  counterAt,
  counterView,
  replaceSuggestions,
  setPharmacyStatus,
  stalePharmacyData,
  suggestionsFor,
} from './pharmacy-flow';
import { notifyPatient } from './pharmacy-notify';
import {
  clinicFilter,
  inScope,
  PHARMACY_ROLES,
  pharmacyScope,
  PharmacyStatus,
  pharmacyStatus,
} from './pharmacy-rules';
import { CounterRequest, SaleRequest, SuggestionsRequest } from './pharmacy.dto';

/** Finished visits shown beside the ones still waiting. */
const RECENT_LIMIT = 200;

const INCLUDE = {
  appointment: {
    include: {
      patient: { select: { id: true, userId: true, name: true, code: true } },
      doctor: { select: { displayName: true } },
      visit: { select: { data: true } },
    },
  },
} satisfies Prisma.VisitPharmacyInclude;
type Row = Prisma.VisitPharmacyGetPayload<{ include: typeof INCLUDE }>;

const unsigned = () =>
  new ConflictAppError('INVALID_STATE_TRANSITION', 'Phiếu chưa được bác sĩ ký.');
const notFound = () => new NotFoundAppError('Không tìm thấy phiếu khám.', 'APPOINTMENT_NOT_FOUND');

@Injectable()
export class PharmacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The location whose counter the caller keeps: their own, else the clinic's first. */
  private async location(principal: AuthenticatedPrincipal): Promise<string> {
    pharmacyScope(principal);
    const held = principal.memberships.filter((m) => PHARMACY_ROLES.includes(m.role));
    const own = held.find((m) => m.clinicLocationId)?.clinicLocationId;
    if (own) return own;
    const first = await this.prisma.clinicLocation.findFirst({
      where: { organizationId: held[0].organizationId, status: 'active' },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!first) {
      throw new NotFoundAppError('Không tìm thấy cơ sở khám.', 'CLINIC_LOCATION_NOT_FOUND');
    }
    return first.id;
  }

  async counter(principal: AuthenticatedPrincipal) {
    return { data: await counterAt(this.prisma, await this.location(principal)) };
  }

  async saveCounter(principal: AuthenticatedPrincipal, dto: CounterRequest) {
    const clinicLocationId = await this.location(principal);
    const values = {
      floor: dto.floor.trim(),
      room: dto.room.trim(),
      note: dto.note?.trim() || null,
    };
    const saved = await this.prisma.pharmacyCounter.upsert({
      where: { clinicLocationId },
      update: values,
      create: { clinicLocationId, ...values },
    });
    return { data: counterView(saved) };
  }

  /** Every visit waiting for a suggestion, and the latest of the others. */
  async list(principal: AuthenticatedPrincipal) {
    const scope = clinicFilter(pharmacyScope(principal));
    const query = { include: INCLUDE, orderBy: { signedAt: 'desc' } } as const;
    const [pending, others] = await Promise.all([
      this.prisma.visitPharmacy.findMany({ ...query, where: { ...scope, status: 'pending' } }),
      this.prisma.visitPharmacy.findMany({
        ...query,
        where: { ...scope, status: { not: 'pending' } },
        take: RECENT_LIMIT,
      }),
    ]);
    const rows = [...pending, ...others].sort(
      (a, b) => b.signedAt.getTime() - a.signedAt.getTime(),
    );
    return { data: await this.views(rows) };
  }

  async scan(principal: AuthenticatedPrincipal, code: string) {
    const clinics = pharmacyScope(principal);
    const visit = await this.prisma.visit.findUnique({
      where: { qrHash: qrHash(code.trim()) },
      select: { appointmentId: true, appointment: { select: { organizationId: true } } },
    });
    // Another clinic's code looks like a wrong one.
    if (!visit || !inScope(clinics, visit.appointment.organizationId)) {
      throw new NotFoundAppError('Mã QR không đúng.', 'APPOINTMENT_NOT_FOUND');
    }
    const row = await this.prisma.visitPharmacy.findUnique({
      where: { appointmentId: visit.appointmentId },
      include: INCLUDE,
    });
    if (!row) throw unsigned();
    return { data: await this.view(row) };
  }

  async suggest(principal: AuthenticatedPrincipal, appointmentId: string, dto: SuggestionsRequest) {
    const row = await this.load(principal, appointmentId);
    await this.prisma.$transaction(async (tx) => {
      // The version check also locks the row until the list is written.
      const status = pharmacyStatus(row.status as PharmacyStatus, dto.items.length);
      await this.claim(tx, appointmentId, dto.version, status);
      const added = await replaceSuggestions(tx, row, dto.items, principal.userId);
      if (added) {
        await notifyPatient(
          tx,
          row.appointment.patient,
          'pharmacy.suggestion',
          'Phòng khám vừa gợi ý sản phẩm trên phiếu khám của bạn.',
        );
      }
      await this.record(tx, principal, 'pharmacy.suggest', row);
    });
    return { data: await this.view(await this.load(principal, appointmentId)) };
  }

  /** A sale at the counter: stock, order and status change together or not at all. */
  async sell(principal: AuthenticatedPrincipal, appointmentId: string, dto: SaleRequest) {
    const row = await this.load(principal, appointmentId);
    await this.prisma.$transaction(async (tx) => {
      await this.claim(tx, appointmentId, dto.version, 'sold');
      const priced = await priceLines(tx, row.organizationId, dto.items);
      await takeStock(tx, priced.lines);
      await createOrder(
        tx,
        {
          organizationId: row.organizationId,
          appointmentId,
          patientId: row.appointment.patientId,
          channel: 'counter',
          status: 'completed',
          createdBy: principal.userId,
        },
        priced,
      );
      await this.record(tx, principal, 'pharmacy.sale', row);
    });
    return { data: await this.view(await this.load(principal, appointmentId)) };
  }

  private async claim(
    tx: Prisma.TransactionClient,
    appointmentId: string,
    version: number,
    status: PharmacyStatus,
  ) {
    const { count } = await tx.visitPharmacy.updateMany({
      where: { appointmentId, version },
      data: setPharmacyStatus(status),
    });
    if (!count) throw stalePharmacyData();
  }

  private async load(principal: AuthenticatedPrincipal, appointmentId: string): Promise<Row> {
    const clinics = pharmacyScope(principal);
    const row = await this.prisma.visitPharmacy.findFirst({
      where: { appointmentId, ...clinicFilter(clinics) },
      include: INCLUDE,
    });
    if (row) return row;
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, ...clinicFilter(clinics) },
      select: { id: true },
    });
    throw appointment ? unsigned() : notFound();
  }

  private async view(row: Row) {
    return (await this.views([row]))[0];
  }

  /**
   * What a pharmacist may see of a visit. Built field by field on purpose: photos, tests,
   * history, national id, address and insurance must never travel with it.
   */
  private async views(rows: Row[]) {
    const suggestions = await suggestionsFor(
      this.prisma,
      rows.map((r) => r.appointmentId),
    );
    // The visit's copy dates from booking. An allergy recorded since, during the exam for
    // one, must still reach whoever picks the product.
    const recorded = await this.prisma.allergyIntolerance.findMany({
      where: { patientId: { in: rows.map((r) => r.appointment.patientId) }, active: true },
      select: { patientId: true, substance: true },
    });
    return rows.map((row) => {
      const { appointment } = row;
      const data = (appointment.visit?.data ?? {}) as unknown as VisitData;
      return {
        appointmentId: row.appointmentId,
        status: row.status as PharmacyStatus,
        signedAt: row.signedAt.toISOString(),
        doctorName: appointment.doctor.displayName,
        patientName: appointment.patient.name,
        patientCode: appointment.patient.code,
        dateOfBirth: data.patient?.dateOfBirth ?? null,
        gender: data.patient?.gender ?? null,
        allergies: [
          ...new Set([
            ...(data.patient?.allergies ?? []),
            ...recorded
              .filter((a) => a.patientId === appointment.patientId)
              .map((a) => a.substance),
          ]),
        ],
        chronicConditions: data.patient?.chronicConditions ?? [],
        currentMedications: data.patient?.currentMedications ?? [],
        diagnosis: data.diagnosis ?? null,
        advice: data.advice || null,
        medications: data.medications ?? [],
        suggestions: suggestions.get(row.appointmentId) ?? [],
        version: row.version,
      };
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    principal: AuthenticatedPrincipal,
    action: string,
    row: Row,
  ) {
    return this.audit.write(
      {
        actorId: principal.userId,
        action,
        resourceType: 'appointment',
        resourceId: row.appointmentId,
        patientId: row.appointment.patientId,
        organizationId: row.organizationId,
        clinicLocationId: row.appointment.clinicLocationId,
        result: 'success',
      },
      tx,
    );
  }
}
