import { Injectable } from '@nestjs/common';
import { organizationIdsWithAnyRole } from '../../../common/authorization/organization-scope.util';
import { NotFoundAppError } from '../../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../../core/security/auth.types';
import { NotificationsRepository } from '../infrastructure/repositories/notifications.repository';
import {
  NOTIFICATION_ADMIN_ROLES,
  assertNotificationAdmin,
  isPlatformAdministrator,
} from '../domain/policies/notification-policies';

/**
 * Which notification recipients an administrator may see. A medical or system
 * administrator is limited to users who share one of their organizations;
 * super_administrator is not. Notifications of anyone else are reported missing.
 */
@Injectable()
export class NotificationVisibilityService {
  constructor(private readonly notifications: NotificationsRepository) {}

  /** User ids visible to the administrator, or null when unrestricted. */
  async visibleRecipientIds(principal: AuthenticatedPrincipal): Promise<string[] | null> {
    assertNotificationAdmin(principal);
    if (isPlatformAdministrator(principal)) return null;
    return this.notifications.findUserIdsInOrganizations(
      organizationIdsWithAnyRole(principal, NOTIFICATION_ADMIN_ROLES),
    );
  }

  async assertCanSeeRecipient(principal: AuthenticatedPrincipal, recipientId: string) {
    if (recipientId === principal.userId) return;
    const visible = await this.visibleRecipientIds(principal);
    if (visible !== null && !visible.includes(recipientId)) {
      throw new NotFoundAppError('Không tìm thấy thông báo.');
    }
  }
}
