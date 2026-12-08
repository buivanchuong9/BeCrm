import { Request } from 'express';

export interface MeetingRequestContext {
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

export const contextOf = (req: Request): MeetingRequestContext => ({
  requestId: req.requestId,
  ip: req.ip,
  userAgent: req.header('user-agent'),
});
