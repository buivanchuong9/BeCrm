import 'reflect-metadata';
import { readdirSync, statSync } from 'fs';
import { join } from 'path';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { IS_PUBLIC_KEY } from './public.decorator';
import { PORTAL_KEY } from './portal.decorator';
import { isPortalId } from './portals';

// Loading the controllers pulls in services that bind argon2's native module; route metadata
// does not need it.
jest.mock('argon2', () => ({}));

const SRC_ROOT = join(__dirname, '..', '..');

function controllerFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return controllerFiles(path);
    return name.endsWith('.controller.ts') ? [path] : [];
  });
}

interface Route {
  id: string;
  isPublic: boolean;
  portals: unknown;
}

function collectRoutes(): Route[] {
  const routes: Route[] = [];
  for (const file of controllerFiles(SRC_ROOT)) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const exported = require(file) as Record<string, unknown>;
    for (const value of Object.values(exported)) {
      if (typeof value !== 'function' || !Reflect.hasMetadata(PATH_METADATA, value)) continue;
      const proto = value.prototype as Record<string, unknown>;
      for (const key of Object.getOwnPropertyNames(proto)) {
        const handler = proto[key];
        if (typeof handler !== 'function' || !Reflect.hasMetadata(METHOD_METADATA, handler)) continue;
        routes.push({
          id: `${value.name}.${key}`,
          isPublic: Boolean(
            Reflect.getMetadata(IS_PUBLIC_KEY, handler) ?? Reflect.getMetadata(IS_PUBLIC_KEY, value),
          ),
          portals: Reflect.getMetadata(PORTAL_KEY, handler) ?? Reflect.getMetadata(PORTAL_KEY, value),
        });
      }
    }
  }
  return routes;
}

describe('every route declares which portal may call it', () => {
  const routes = collectRoutes();

  it('finds the application routes', () => {
    expect(routes.length).toBeGreaterThan(200);
  });

  it('has a valid @Portal() on every non-public route', () => {
    const undeclared = routes
      .filter((route) => !route.isPublic)
      .filter(
        (route) =>
          !Array.isArray(route.portals) ||
          route.portals.length === 0 ||
          !route.portals.every(isPortalId),
      )
      .map((route) => route.id);
    expect(undeclared).toEqual([]);
  });
});
