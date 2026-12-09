import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { isUUID } from 'class-validator';
import { AuditService } from '../../core/audit/audit.service';
import { REDIS_CLIENT } from '../../core/cache/redis.module';
import { PrismaService } from '../../core/database/prisma.service';
import { AppError, ForbiddenAppError, NotFoundAppError } from '../../core/errors/app-error';
import { ERROR_CATALOG } from '../../core/errors/error-codes';
import { MeetingService } from './meeting.service';
import { ProviderEvent, VIDEO_PROVIDER, VideoProvider } from './video-provider';

const JOINED = 'participant_joined';
const LEFT = ['participant_left', 'participant_connection_aborted'];
const SEEN_TTL_SECONDS = 24 * 60 * 60;

/** Participant presence as the media server reports it, never as a browser claims it. */
@Injectable()
export class MeetingWebhookService {
  private readonly logger = new Logger(MeetingWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly meetings: MeetingService,
    @Inject(VIDEO_PROVIDER) private readonly provider: VideoProvider,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async receive(body: unknown, authorization: string | undefined): Promise<{ received: true }> {
    // Still heard with calls switched off: a late join has to be shut out.
    if (!this.provider.configured) throw new NotFoundAppError();
    if (!Buffer.isBuffer(body)) {
      throw new AppError(
        'UNSUPPORTED_MEDIA_TYPE',
        ERROR_CATALOG.UNSUPPORTED_MEDIA_TYPE.message,
        415,
      );
    }
    let event: ProviderEvent;
    try {
      event = await this.provider.verifyWebhook(body.toString('utf8'), authorization);
    } catch {
      this.logger.warn('Refused a webhook with an invalid signature or payload');
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Chữ ký webhook không hợp lệ.');
    }
    if (event.type !== JOINED && !LEFT.includes(event.type)) return { received: true };

    const key = `meeting:webhook:${event.id}`;
    if (!(await this.redis.set(key, '1', 'EX', SEEN_TTL_SECONDS, 'NX'))) return { received: true };
    try {
      await this.apply(event);
    } catch (error) {
      await this.redis.del(key);
      throw error;
    }
    return { received: true };
  }

  private async apply(event: ProviderEvent): Promise<void> {
    const { roomName, identity, sessionId, createdAt } = event;
    if (!roomName || !identity || !sessionId || !isUUID(identity)) return;
    const meeting = await this.prisma.meeting.findFirst({
      where: { OR: [{ providerRoomName: roomName }, { retiredRoomNames: { has: roomName } }] },
    });
    if (!meeting) return;
    const participant = await this.prisma.meetingParticipant.findFirst({
      where: { id: identity, meetingId: meeting.id },
    });
    if (!participant) return;

    const joined = event.type === JOINED;
    const replaced = meeting.providerRoomName !== roomName;
    // A removed seat got in with a credential it still held: disconnect it again, record
    // nothing as presence, and leave everyone else in the room alone.
    if (joined && participant.removedAt && !replaced) {
      await this.meetings.kick(roomName, participant.id);
      await this.audit.write({
        actorId: participant.userId,
        resourceType: 'meeting',
        resourceId: meeting.id,
        organizationId: meeting.organizationId,
        clinicLocationId: meeting.clinicLocationId,
        sourceModule: 'meetings',
        action: 'meeting.join_refused',
        result: 'denied',
        reason: 'SEAT_REMOVED',
        afterRedacted: { appointmentId: meeting.appointmentId },
      });
      return;
    }
    // Leaving a replaced room says nothing about presence in the current one.
    if (replaced && !joined) return;
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: meeting.appointmentId },
      select: { patientId: true },
    });
    const seat = {
      actorId: participant.userId,
      resourceType: 'meeting',
      resourceId: meeting.id,
      patientId: appointment?.patientId,
      organizationId: meeting.organizationId,
      clinicLocationId: meeting.clinicLocationId,
      sourceModule: 'meetings',
      afterRedacted: { appointmentId: meeting.appointmentId },
    };
    // A token still valid after the end, or for a replaced room, got in: shut it again.
    if (joined && (replaced || meeting.status !== 'in_progress')) {
      if (replaced) await this.meetings.closeRetiredRooms(meeting.id);
      else await this.meetings.closeRoom(meeting);
      await this.audit.write({
        ...seat,
        action: 'meeting.join_refused',
        result: 'denied',
        reason: replaced ? 'ROOM_REPLACED' : 'MEETING_ENDED',
      });
      if (replaced) return;
    }

    // Events arrive late and out of order. A join must be newer, or another
    // connection of the same second; a leave only ends the connection it names.
    const { count } = await this.prisma.meetingParticipant.updateMany({
      where: {
        id: participant.id,
        OR: joined
          ? [
              { lastEventAt: null },
              { lastEventAt: { lt: createdAt } },
              { lastEventAt: createdAt, NOT: { providerSessionId: sessionId } },
            ]
          : [{ providerSessionId: null }, { providerSessionId: sessionId }],
      },
      data: joined
        ? {
            state: 'joined',
            providerSessionId: sessionId,
            lastEventAt: createdAt,
            firstJoinedAt: participant.firstJoinedAt ?? createdAt,
          }
        : {
            state: 'left',
            providerSessionId: sessionId,
            lastEventAt: createdAt,
            lastLeftAt: createdAt,
          },
    });
    if (count === 0) return;
    await this.audit.write({
      ...seat,
      action: joined ? 'meeting.participant_joined' : 'meeting.participant_left',
      result: 'success',
    });
    // A connection starts without media rights (gated credential). A reconnection starts
    // over too, so the seat is checked and admitted here as well as when the browser asks.
    if (joined && meeting.status === 'in_progress') {
      await this.meetings.admitSeat(roomName, meeting.id, participant.id).catch(() => {
        this.logger.warn('A joined participant could not be admitted yet; the browser will ask');
      });
    }
  }
}
