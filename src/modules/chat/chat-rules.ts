import { ChatConversation, Prisma } from '@prisma/client';
import { ConflictAppError } from '../../core/errors/app-error';
import { PortalId } from '../../core/security/portals';

/** An appointment's conversation closes this long after the appointment starts. */
export const EXPIRE_AFTER_MS = 2 * 60 * 60 * 1000;
export const EXPIRED_MESSAGE =
  'Lịch khám đã hết hạn, không thể nhắn thêm trong cuộc trò chuyện này.';

/** Appointments that started before this are expired. */
export const expiryCutoff = (now = Date.now()) => new Date(now - EXPIRE_AFTER_MS);
export const isExpired = (appointment: { startAt: Date } | null, now = Date.now()) =>
  !!appointment && appointment.startAt < expiryCutoff(now);

export const expiredError = () => new ConflictAppError('CHAT_CONVERSATION_CLOSED', EXPIRED_MESSAGE);

/** Messages up to this sequence were deleted by the caller's side. */
export const clearedSeq = (
  conversation: Pick<ChatConversation, 'patientClearedSeq' | 'clinicClearedSeq'>,
  portal: PortalId,
) => (portal === 'user' ? conversation.patientClearedSeq : conversation.clinicClearedSeq);

/** The same, as a column of `conversations c` for raw queries. */
export const clearedColumn = (principal: { portal: PortalId }) =>
  principal.portal === 'user'
    ? Prisma.sql`c.patient_cleared_seq`
    : Prisma.sql`c.clinic_cleared_seq`;
