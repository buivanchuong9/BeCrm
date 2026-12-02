import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@prisma/client';
import { AppConfiguration } from '../configuration/configuration';
import { portalForRoles } from './portals';

/** Frontend routes that carry a one-time token. Also read by the leak-audit scripts. */
export const PORTAL_LINK_PATHS = {
  passwordReset: '/reset-password',
  staffActivation: '/activate-account',
} as const;

/** Builds absolute links into a portal's frontend. The host comes from the configured
 * portal origins and the portal from the account's roles; nothing is hardcoded. */
@Injectable()
export class PortalLinkService {
  constructor(private readonly config: ConfigService<AppConfiguration, true>) {}

  /** `path` starts with "/"; `token` is URL-encoded here. */
  forRoles(roles: readonly UserRole[], path: string, token: string): string {
    const portal = portalForRoles(roles);
    if (!portal) {
      throw new Error('No portal can serve any of the given roles');
    }
    const origin = this.config.get('portalOrigins', { infer: true })[portal].replace(/\/+$/, '');
    return `${origin}${path}?token=${encodeURIComponent(token)}`;
  }
}
