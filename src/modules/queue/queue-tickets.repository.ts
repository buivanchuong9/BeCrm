import { Injectable } from '@nestjs/common';
import { Prisma, QueueTicket, QueueTicketStatus } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';

const LIVE_STATUSES: QueueTicketStatus[] = ['waiting', 'called', 'acknowledged', 'in_service'];

@Injectable()
export class QueueTicketsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<QueueTicket | null> {
    return this.prisma.queueTicket.findUnique({ where: { id } });
  }

  findLiveByAppointmentId(appointmentId: string): Promise<QueueTicket | null> {
    return this.prisma.queueTicket.findFirst({
      where: { appointmentId, status: { in: LIVE_STATUSES } },
    });
  }

  async list(params: {
    organizationId: string;
    clinicLocationId: string;
    clinicDate: Date;
    department?: string;
    status?: QueueTicketStatus;
    serviceStation?: string;
  }): Promise<QueueTicket[]> {
    // Fixed ordering (urgent > priority > normal, then issuedAt, then id) —
    // never client-choosable (docs/api.md section 11).
    const rows = await this.prisma.queueTicket.findMany({
      where: {
        organizationId: params.organizationId,
        clinicLocationId: params.clinicLocationId,
        clinicDate: params.clinicDate,
        ...(params.department ? { department: params.department } : {}),
        ...(params.status ? { status: params.status } : {}),
        ...(params.serviceStation ? { serviceStation: params.serviceStation } : {}),
      },
      orderBy: [{ priority: 'desc' }, { issuedAt: 'asc' }, { id: 'asc' }],
    });
    const visits = await this.prisma.visit.findMany({
      where: { appointmentId: { in: rows.flatMap((r) => r.appointmentId ?? []) } },
    });
    const place = (row: QueueTicket) => {
      const visit = visits.find((v) => v.appointmentId === row.appointmentId);
      return {
        priority: ['urgent', 'priority', 'normal'].indexOf(row.priority),
        results: visit?.status === 'results_ready' ? 0 : 1,
        key: visit?.queueKey ?? row.issuedAt.getTime(),
      };
    };
    return rows.sort((x, y) => {
      const a = place(x);
      const b = place(y);
      return a.priority - b.priority || a.results - b.results || a.key - b.key;
    });
  }

  /**
   * Per-station waiting/called/in-service summary for today in the clinic's
   * local timezone.  clinicDate must be computed by the caller using
   * toClinicDate(clinicLocation.timezone) — never setHours(0,0,0,0).
   */
  async stationSummary(
    organizationId: string,
    clinicLocationId: string,
    clinicDate: Date,
  ): Promise<{ serviceStation: string; waiting: number; called: number; inService: number }[]> {
    const rows = await this.prisma.queueTicket.groupBy({
      by: ['serviceStation', 'status'],
      where: {
        organizationId,
        clinicLocationId,
        clinicDate,
        status: { in: LIVE_STATUSES },
      },
      _count: { _all: true },
    });
    const byStation = new Map<string, { waiting: number; called: number; inService: number }>();
    for (const row of rows) {
      const entry = byStation.get(row.serviceStation) ?? { waiting: 0, called: 0, inService: 0 };
      if (row.status === 'waiting') entry.waiting += row._count._all;
      else if (row.status === 'called' || row.status === 'acknowledged')
        entry.called += row._count._all;
      else if (row.status === 'in_service') entry.inService += row._count._all;
      byStation.set(row.serviceStation, entry);
    }
    return [...byStation.entries()].map(([serviceStation, counts]) => ({
      serviceStation,
      ...counts,
    }));
  }

  /**
   * Counts how many active tickets are ahead of a given position in queue.
   * clinicDate must be pre-computed by the caller from the clinic's timezone.
   */
  countWaitingAhead(
    organizationId: string,
    clinicLocationId: string,
    clinicDate: Date,
    department: string,
  ): Promise<number> {
    return this.prisma.queueTicket.count({
      where: {
        organizationId,
        clinicLocationId,
        clinicDate,
        department,
        status: { in: ['waiting', 'called', 'acknowledged', 'in_service'] },
      },
    });
  }

  create(
    tx: Prisma.TransactionClient,
    data: Prisma.QueueTicketUncheckedCreateInput,
  ): Promise<QueueTicket> {
    return tx.queueTicket.create({ data });
  }

  /**
   * Atomically selects and transitions the highest-priority waiting ticket to
   * 'called' in a single transaction.
   *
   * FOR UPDATE SKIP LOCKED guarantees that two concurrent callNext requests
   * can never select the same ticket — the first locks the row; the second
   * skips it and either picks the next or finds nothing.
   *
   * calledByUserId is persisted on the row so the audit trail does not require
   * a separate AuditEvent lookup to answer "who called this ticket".
   *
   * clinicDate must be pre-computed by the service layer from the clinic
   * timezone; never computed inside the repository.
   */
  async callNext(
    tx: Prisma.TransactionClient,
    organizationId: string,
    clinicLocationId: string,
    clinicDate: Date,
    department: string | null,
    calledByUserId: string,
  ): Promise<QueueTicket | null> {
    // The visit decides the order: results first, then the room queue, which already
    // carries the late-arrival penalty. Walk-ins queue by the time they arrived.
    const inDepartment =
      department != null ? Prisma.sql`AND q.department = ${department}` : Prisma.empty;
    const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT q.id FROM queue_tickets q
      LEFT JOIN visits v ON v.appointment_id = q.appointment_id
      WHERE q.organization_id    = ${organizationId}::uuid
        AND q.clinic_location_id = ${clinicLocationId}::uuid
        AND q.clinic_date        = ${clinicDate}::date
        AND q.status             = 'waiting'
        ${inDepartment}
      ORDER BY
        CASE q.priority WHEN 'urgent' THEN 0 WHEN 'priority' THEN 1 ELSE 2 END,
        CASE WHEN v.status = 'results_ready' THEN 0 ELSE 1 END,
        COALESCE(v.queue_key, EXTRACT(EPOCH FROM q.issued_at) * 1000),
        q.id
      FOR UPDATE OF q SKIP LOCKED
      LIMIT 1
    `);

    const ticketId = rows[0]?.id;
    if (!ticketId) return null;

    return tx.queueTicket.update({
      where: { id: ticketId },
      data: {
        status: 'called',
        calledAt: new Date(),
        calledByUserId,
        version: { increment: 1 },
      },
    });
  }

  transition(
    tx: Prisma.TransactionClient,
    id: string,
    expectedVersion: number,
    fromStatuses: QueueTicketStatus[],
    data: Prisma.QueueTicketUpdateManyMutationInput,
  ): Promise<Prisma.BatchPayload> {
    return tx.queueTicket.updateMany({
      where: { id, version: expectedVersion, status: { in: fromStatuses } },
      data: { ...data, version: { increment: 1 } },
    });
  }
}
