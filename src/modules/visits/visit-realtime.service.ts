import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';
import { PrismaService } from '../../core/database/prisma.service';
import { clinicDay, queuePositions, roomsFor } from './visit-flow';

const CHECK_MS = 2_000;
const HEARTBEAT_MS = 15_000;
/** The client reconnects, so access is checked again at least this often. */
const MAX_STREAM_MS = 5 * 60_000;
const MAX_STREAMS_PER_USER = 6;
const CHANGED = `data: ${JSON.stringify({ type: 'changed' })}\n\n`;

interface Watcher {
  appointmentId: string;
  res: Response;
  /** What this stream was last told about. Unset until the first reading. */
  seen?: string;
}

/**
 * Server-sent events for open visit records. A record is written by the visit, queue,
 * lab, pharmacy, appointment and shift APIs, so instead of each of them announcing its
 * writes, the records being watched are compared with the database. That also covers
 * writes made by another API process. One reading serves every open stream.
 */
@Injectable()
export class VisitRealtimeService implements OnModuleDestroy {
  private readonly logger = new Logger(VisitRealtimeService.name);
  private readonly watchers = new Set<Watcher>();
  private readonly perUser = new Map<string, number>();
  private timer?: NodeJS.Timeout;
  private stopped = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    for (const { res } of this.watchers) res.end();
  }

  /** The caller must already have been authorised for the visit. */
  async open(appointmentId: string, userId: string, res: Response): Promise<void> {
    const mine = this.perUser.get(userId) ?? 0;
    if (mine >= MAX_STREAMS_PER_USER) {
      res.status(204).end(); // enough tabs already; this one keeps polling
      return;
    }
    this.perUser.set(userId, mine + 1);
    const watcher: Watcher = { appointmentId, res };
    const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
    const limit = setTimeout(() => res.end(), MAX_STREAM_MS);
    res.on('close', () => {
      clearInterval(heartbeat);
      clearTimeout(limit);
      this.watchers.delete(watcher);
      const left = (this.perUser.get(userId) ?? 1) - 1;
      if (left > 0) this.perUser.set(userId, left);
      else this.perUser.delete(userId);
    });

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
    // Tells nginx not to hold events back, without changing its configuration.
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write(': open\n\n');

    watcher.seen = (await this.read([appointmentId])).get(appointmentId);
    if (res.writableEnded || res.destroyed) return;
    // Whatever changed between the client's last GET and this reading is not lost.
    res.write(CHANGED);
    this.watchers.add(watcher);
    this.schedule();
  }

  /** The next reading starts only after the previous one ended. */
  private schedule(): void {
    if (this.timer || this.stopped || !this.watchers.size) return;
    this.timer = setTimeout(async () => {
      await this.check();
      this.timer = undefined;
      this.schedule();
    }, CHECK_MS);
  }

  private async check(): Promise<void> {
    const watching = [...this.watchers];
    if (!watching.length) return;
    try {
      const now = await this.read([...new Set(watching.map((w) => w.appointmentId))]);
      for (const watcher of watching) {
        const next = now.get(watcher.appointmentId);
        if (next === watcher.seen || watcher.res.writableEnded) continue;
        watcher.seen = next;
        watcher.res.write(CHANGED);
      }
    } catch (error) {
      this.logger.warn(`visit signals: ${(error as Error).message}`);
    }
  }

  /** One value per visit that differs whenever anything its record shows differs. */
  private async read(ids: string[]): Promise<Map<string, string>> {
    const rows = await this.prisma.$queryRaw<Array<{ id: string; mark: string }>>`
      SELECT a.id::text AS id, md5(concat_ws('|',
        a::text,
        (SELECT v::text FROM visits v WHERE v.appointment_id = a.id),
        (SELECT string_agg(e.id::text, ',') FROM medical_encounters e
          WHERE e.appointment_id = a.id),
        (SELECT string_agg(f.id::text, ',' ORDER BY f.id) FROM visit_attachments f
          WHERE f.appointment_id = a.id),
        (SELECT string_agg(t::text, ',' ORDER BY t.id) FROM lab_tests t
          WHERE t.appointment_id = a.id),
        (SELECT string_agg(r::text, ',' ORDER BY r.id) FROM lab_results r
          JOIN lab_tests t ON t.id = r.lab_test_id WHERE t.appointment_id = a.id),
        (SELECT string_agg(concat(s::text, p::text), ',' ORDER BY s.product_id)
          FROM visit_product_suggestions s JOIN products p ON p.id = s.product_id
          WHERE s.appointment_id = a.id),
        (SELECT string_agg(o::text, ',' ORDER BY o.id) FROM product_orders o
          WHERE o.appointment_id = a.id),
        (SELECT c::text FROM pharmacy_counters c
          WHERE c.clinic_location_id = a.clinic_location_id)
      )) AS mark
      FROM appointments a
      WHERE a.id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})`;

    // The room and the place in its queue depend on shifts and on other patients.
    const appointments = await this.prisma.appointment.findMany({
      where: { id: { in: ids } },
      select: { id: true, doctorId: true, startAt: true, organizationId: true },
    });
    const rooms = await roomsFor(this.prisma, appointments);
    const positions = new Map<string, number>();
    const queues = new Set(appointments.map((a) => `${clinicDay(a.startAt)}|${a.organizationId}`));
    for (const queue of queues) {
      const [day, organizationId] = queue.split('|');
      for (const [id, position] of await queuePositions(this.prisma, day, organizationId)) {
        positions.set(id, position);
      }
    }
    return new Map(
      rows.map(({ id, mark }) => [
        id,
        `${mark}|${rooms.get(id)?.name ?? ''}|${positions.get(id) ?? ''}`,
      ]),
    );
  }
}
