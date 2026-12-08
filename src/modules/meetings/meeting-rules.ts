import { AppointmentMode, AppointmentStatus, UserRole } from '@prisma/client';

/** A call may be started and joined from this long before the appointment… */
export const JOIN_OPENS_BEFORE_MS = 15 * 60_000;
/** …until this long after it (same closing time as the appointment chat). */
export const JOIN_CLOSES_AFTER_MS = 2 * 60 * 60_000;
/** A call is ended by the server after this long. */
export const MAX_MEETING_MS = 2 * 60 * 60_000;
/** Only used to connect; the provider refreshes it for a connection that is already up. */
export const ACCESS_TOKEN_TTL_SECONDS = 5 * 60;
/**
 * How long after a call ends its room is closed again on every reconcile. Longer than
 * any credential lives, so a token from before the end cannot bring the room back.
 */
export const REVOCATION_SWEEP_MS = 15 * 60_000;
/** Seats in one call, the host included. */
export const MAX_PARTICIPANTS = 5;
/** Staff roles the host may invite. They also need a care relationship with the patient. */
export const GUEST_ROLES: UserRole[] = ['doctor', 'nurse'];
/** Telemedicine wording that tells the patient other medical staff may be invited. */
export const GROUP_CONSENT_VERSIONS = ['telemedicine-v2'];
/** The existing consent a patient must have granted before joining. */
export const TELEMEDICINE_CONSENT = 'telemedicine';

/** The appointment states in which a running call is cut off. */
export const ABANDONED_APPOINTMENT_STATUSES: AppointmentStatus[] = [
  'pending',
  'rejected',
  'cancelled',
  'missed',
];

export type MeetingUnavailableReason =
  | 'disabled'
  | 'not_video'
  | 'appointment_not_active'
  | 'patient_has_no_account'
  | 'too_early'
  | 'too_late';

export interface JoinableAppointment {
  mode: AppointmentMode;
  status: AppointmentStatus;
  startAt: Date;
}

export function joinWindow(startAt: Date): { opensAt: Date; closesAt: Date } {
  return {
    opensAt: new Date(startAt.getTime() - JOIN_OPENS_BEFORE_MS),
    closesAt: new Date(startAt.getTime() + JOIN_CLOSES_AFTER_MS),
  };
}

/** Why this appointment cannot have a call opened now; null when it can. */
export function appointmentBlock(
  appointment: JoinableAppointment,
  now: Date,
): MeetingUnavailableReason | null {
  if (appointment.mode !== 'video') return 'not_video';
  if (appointment.status !== 'upcoming') return 'appointment_not_active';
  const { opensAt, closesAt } = joinWindow(appointment.startAt);
  if (now < opensAt) return 'too_early';
  if (now > closesAt) return 'too_late';
  return null;
}

export const UNAVAILABLE_MESSAGES: Record<MeetingUnavailableReason, string> = {
  disabled: 'Tính năng gọi video chưa được bật trên hệ thống này.',
  not_video: 'Lịch hẹn này không phải lịch khám trực tuyến.',
  appointment_not_active: 'Lịch hẹn không còn ở trạng thái sắp diễn ra.',
  patient_has_no_account: 'Người bệnh chưa có tài khoản để tham gia cuộc gọi.',
  too_early: 'Chỉ mở được cuộc gọi từ 15 phút trước giờ hẹn.',
  too_late: 'Đã quá thời gian có thể gọi cho lịch hẹn này.',
};
