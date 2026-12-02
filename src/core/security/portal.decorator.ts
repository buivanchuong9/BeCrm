import { SetMetadata } from '@nestjs/common';
import { PortalId } from './portals';

export const PORTAL_KEY = 'portals';

/** Declares which portal(s) may call a route. Required on every non-public
 * route; PortalGuard denies a route that does not declare one. */
export const Portal = (...portals: PortalId[]) => SetMetadata(PORTAL_KEY, portals);
