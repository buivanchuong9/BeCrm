import { ArgumentsHost, Catch, Injectable, Logger } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { Request } from 'express';
import { PrismaService } from '../../core/database/prisma.service';
import { ForbiddenAppError } from '../../core/errors/app-error';
import { GlobalExceptionFilter } from '../../core/http/global-exception.filter';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { MeetingAccessService } from './meeting-access.service';
import { contextOf } from './meeting.types';

/** Codes that mean "this caller may not". A missing consent is recorded as a refused join. */
const AUDITED = ['AUTH_FORBIDDEN', 'PORTAL_MISMATCH'];

/**
 * Puts every 403 on a meeting route on the record, including those thrown by the
 * platform's own guards before the module is reached. The answer is unchanged.
 */
@Injectable()
@Catch(ForbiddenAppError)
export class MeetingDenialFilter extends GlobalExceptionFilter {
  private readonly auditLogger = new Logger(MeetingDenialFilter.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: MeetingAccessService,
  ) {
    super();
  }

  async catch(exception: ForbiddenAppError, host: ArgumentsHost) {
    const request = host.switchToHttp().getRequest<Request & { user?: AuthenticatedPrincipal }>();
    if (request.user && AUDITED.includes(exception.code)) {
      try {
        await this.record(request, request.user.userId, exception.code);
      } catch {
        this.auditLogger.error(`Refusal not audited, requestId=${request.requestId}`);
      }
    }
    super.catch(exception, host);
  }

  private async record(request: Request, userId: string, reason: string): Promise<void> {
    // Guards run before the id pipes, so the path is still unchecked here.
    const id = (value: unknown) => (typeof value === 'string' && isUUID(value) ? value : undefined);
    const meetingId = id(request.params.meetingId);
    const meeting = meetingId
      ? await this.prisma.meeting.findUnique({ where: { id: meetingId } })
      : null;
    await this.access.recordDenial(userId, contextOf(request), reason, {
      meetingId,
      appointmentId: id(request.params.appointmentId) ?? meeting?.appointmentId,
    });
  }
}
