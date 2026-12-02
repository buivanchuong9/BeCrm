import { Injectable } from '@nestjs/common';
import { AuthenticatedPrincipal } from '../../../../core/security/auth.types';
import { NotificationsRepository } from '../../infrastructure/repositories/notifications.repository';
import { resolveListRecipientScope } from '../../domain/policies/notification-policies';
import { toNotificationResponse } from '../mappers/notification.mapper';
import { NotificationVisibilityService } from '../notification-visibility.service';

@Injectable()
export class ListNotificationsUseCase {
  constructor(
    private readonly notifications: NotificationsRepository,
    private readonly visibility: NotificationVisibilityService,
  ) {}

  async execute(principal: AuthenticatedPrincipal, userId: string | undefined, all: boolean) {
    const recipientId = resolveListRecipientScope(principal, userId, all);
    if (recipientId !== undefined) {
      await this.visibility.assertCanSeeRecipient(principal, recipientId);
    }
    const recipients =
      recipientId ?? (await this.visibility.visibleRecipientIds(principal)) ?? undefined;
    const rows = await this.notifications.findMany(recipients);
    return { data: rows.map(toNotificationResponse) };
  }
}
