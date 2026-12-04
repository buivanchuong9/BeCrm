import { AppointmentStatus, ChatConversation, Prisma } from '@prisma/client';
import { ConflictAppError } from '../../core/errors/app-error';
import { PortalId } from '../../core/security/portals';

/** An appointment's conversation closes this long after the appointment starts,
 * or as soon as the appointment is cancelled. */
export const EXPIRE_AFTER_MS = 2 * 60 * 60 * 1000;
export const EXPIRED_MESSAGE =
  'Lịch khám đã hết hạn, không thể nhắn thêm trong cuộc trò chuyện này.';

export const CANCELLED_MESSAGE =
  'Lịch khám đã huỷ, không thể nhắn thêm trong cuộc trò chuyện này.';

/** Appointments that started before this are expired. */
export const expiryCutoff = (now = Date.now()) => new Date(now - EXPIRE_AFTER_MS);

type AppointmentState = { startAt: Date; status: AppointmentStatus } | null;

/** Why nothing more may be written about this appointment, or null while it is open. */
const closedReason = (appointment: AppointmentState, now = Date.now()) => {
  if (!appointment) return null;
  if (appointment.status === 'cancelled' || appointment.status === 'rejected') {
    return CANCELLED_MESSAGE;
  }
  return appointment.startAt < expiryCutoff(now) ? EXPIRED_MESSAGE : null;
};

export const isOver = (appointment: AppointmentState) => closedReason(appointment) !== null;

export function assertAppointmentOpen(appointment: AppointmentState): void {
  const reason = closedReason(appointment);
  if (reason) throw new ConflictAppError('CHAT_CONVERSATION_CLOSED', reason);
}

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
