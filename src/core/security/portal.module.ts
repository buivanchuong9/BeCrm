import { Global, Module } from '@nestjs/common';
import { PortalOriginService } from './portal-origin.service';
import { PortalGuard } from './portal.guard';

@Global()
@Module({
  providers: [PortalOriginService, PortalGuard],
  exports: [PortalOriginService, PortalGuard],
})
export class PortalModule {}
