import { toNotificationResponse } from './notification.mapper';
import {
  PASSWORD_RESET_REQUESTED_EVENT,
  REDACTED_NOTIFICATION_MESSAGE,
} from '../../../../core/notifications/secret-events';

const row = (event: string, message: string) =>
  ({
    id: 'n1',
    event,
    recipientId: 'u1',
    recipientRole: 'patient',
    channel: 'email',
    status: 'queued',
    message,
    relatedPatientId: null,
    relatedEncounterId: null,
    relatedWorkflowTaskId: null,
    deliveredAt: null,
    failureReason: null,
    retryCount: 0,
    read: false,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  }) as never;

describe('toNotificationResponse', () => {
  it('never repeats a password-reset link, whoever asks', () => {
    const response = toNotificationResponse(
      row(PASSWORD_RESET_REQUESTED_EVENT, 'https://app.example/reset-password?token=SECRET'),
    );
    expect(response.message).toBe(REDACTED_NOTIFICATION_MESSAGE);
    expect(JSON.stringify(response)).not.toContain('SECRET');
  });

  it('leaves ordinary notification messages untouched', () => {
    expect(toNotificationResponse(row('appointment_reminder', 'Lịch hẹn ngày mai')).message).toBe(
      'Lịch hẹn ngày mai',
    );
  });
});
