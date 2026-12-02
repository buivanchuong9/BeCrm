import { Notification } from '@prisma/client';
import {
  REDACTED_NOTIFICATION_MESSAGE,
  SECRET_BEARING_NOTIFICATION_EVENTS,
} from '../../../../core/notifications/secret-events';
import { NotificationResponseDto } from '../../presentation/responses/notification-response.dto';

export function toNotificationResponse(notification: Notification): NotificationResponseDto {
  return {
    id: notification.id,
    event: notification.event,
    recipientId: notification.recipientId,
    recipientRole: notification.recipientRole,
    channel: notification.channel,
    status: notification.status,
    message: SECRET_BEARING_NOTIFICATION_EVENTS.includes(notification.event)
      ? REDACTED_NOTIFICATION_MESSAGE
      : notification.message,
    relatedPatientId: notification.relatedPatientId,
    relatedEncounterId: notification.relatedEncounterId,
    relatedWorkflowTaskId: notification.relatedWorkflowTaskId,
    deliveredAt: notification.deliveredAt ? notification.deliveredAt.toISOString() : null,
    failureReason: notification.failureReason,
    retryCount: notification.retryCount,
    read: notification.read,
    createdAt: notification.createdAt.toISOString(),
  };
}
