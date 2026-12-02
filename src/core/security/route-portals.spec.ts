import 'reflect-metadata';
import { PORTAL_KEY } from './portal.decorator';
import { isPortalId } from './portals';
import { collectRoutes } from './route-inventory.spec-helper';

// Loading the controllers pulls in services that bind argon2's native module; route metadata
// does not need it.
jest.mock('argon2', () => ({}));

describe('every route declares which portal may call it', () => {
  const routes = collectRoutes();

  it('finds the application routes', () => {
    expect(routes.length).toBeGreaterThan(200);
  });

  it('has a valid @Portal() on every non-public route', () => {
    const undeclared = routes
      .filter((route) => !route.isPublic)
      .filter((route) => {
        const portals: unknown =
          Reflect.getMetadata(PORTAL_KEY, route.handlerFn) ??
          Reflect.getMetadata(PORTAL_KEY, route.controllerClass);
        return !Array.isArray(portals) || portals.length === 0 || !portals.every(isPortalId);
      })
      .map((route) => route.id);
    expect(undeclared).toEqual([]);
  });
});
