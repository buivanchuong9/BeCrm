import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { AppConfiguration } from '../configuration/configuration';
import { PortalId, resolvePortalFromOrigin } from './portals';

/** The only reader of the request Origin for portal decisions. The portal is
 * never taken from the body, the query string or any other header. */
@Injectable()
export class PortalOriginService {
  constructor(private readonly config: ConfigService<AppConfiguration, true>) {}

  fromRequest(request: Pick<Request, 'header'>): PortalId | null {
    return resolvePortalFromOrigin(
      request.header('origin'),
      this.config.get('portalOrigins', { infer: true }),
    );
  }
}
