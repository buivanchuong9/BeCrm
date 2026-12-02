import { Global, Module } from '@nestjs/common';
import { PortalLinkService } from './portal-link.service';
import { PortalOriginService } from './portal-origin.service';
import { PortalGuard } from './portal.guard';

@Global()
@Module({
  providers: [PortalOriginService, PortalLinkService, PortalGuard],
  exports: [PortalOriginService, PortalLinkService, PortalGuard],
})
export class PortalModule {}
