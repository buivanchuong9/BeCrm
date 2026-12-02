import { UserRole } from '@prisma/client';
import { PortalId } from './portals';

export interface MembershipScope {
  organizationId: string;
  clinicLocationId: string | null;
  departmentId: string | null;
  role: UserRole;
}

/** Populated onto `request.user` by JwtStrategy after verifying the access token. */
export interface AuthenticatedPrincipal {
  /** Set only by `applyDemoAccess`; never read from a token. */
  demoFullAccess?: boolean;
  userId: string;
  email: string;
  displayName: string;
  /** Portal the session was issued for; memberships only hold roles that portal allows. */
  portal: PortalId;
  memberships: MembershipScope[];
}

export interface AccessTokenClaims {
  sub: string;
  email: string;
  displayName: string;
  portal: PortalId;
  memberships: MembershipScope[];
}
