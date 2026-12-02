import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { AccessTokenClaims, AuthenticatedPrincipal } from './auth.types';
import { AppConfiguration } from '../configuration/configuration';
import { UnauthorizedAppError } from '../errors/app-error';
import { principalFromClaims } from './principal';
import { applyDemoAccess, DemoModeSettings } from './demo-mode';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly demoMode: DemoModeSettings;

  constructor(config: ConfigService<AppConfiguration, true>) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => ExtractJwt.fromAuthHeaderAsBearerToken()(req),
        // `EventSource` cannot set an Authorization header, so the SSE
        // stream is the one legitimate caller that must pass the access
        // token via query string. Scoped to that exact route only — this
        // extractor used to accept `?token=` on every authenticated
        // endpoint in the app, which meant a full-power access token could
        // leak into any URL an attacker convinced a client to hit, and from
        // there into proxy/access logs and the Referer header.
        (req: Request) => {
          if (req.path.endsWith('/queue/stream') && typeof req.query.token === 'string') {
            return req.query.token;
          }
          return null;
        },
      ]),
      ignoreExpiration: false,
      algorithms: ['RS256'],
      secretOrKey: config.get('auth', { infer: true }).accessTokenPublicKey,
    });
    this.demoMode = config.get('demoMode', { infer: true });
  }

  validate(payload: AccessTokenClaims): AuthenticatedPrincipal {
    const principal = principalFromClaims(payload, this.demoMode);
    if (!principal) {
      throw new UnauthorizedAppError(
        'AUTH_TOKEN_INVALID',
        'Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
      );
    }
    return applyDemoAccess(principal, this.demoMode);
  }
}
