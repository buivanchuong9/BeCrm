import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import { REQUIRE_IDEMPOTENCY_KEY } from '../../core/idempotency/idempotency-key.decorator';
import { MultipartIdempotencyInterceptor } from '../../core/idempotency/multipart-idempotency.interceptor';
import { collectRoutes } from '../../core/security/route-inventory.spec-helper';

jest.mock('argon2', () => ({}));

/** A route that reads an upload and requires a key must hash the upload, not an empty body. */
describe('multipart routes with an Idempotency-Key', () => {
  const uploads = collectRoutes().filter((route) => {
    const interceptors = Reflect.getMetadata(INTERCEPTORS_METADATA, route.handlerFn) ?? [];
    return (
      route.method !== RequestMethod.GET &&
      interceptors.length > 0 &&
      Reflect.getMetadata(REQUIRE_IDEMPOTENCY_KEY, route.handlerFn)
    );
  });

  it('covers the three upload routes', () => {
    expect(uploads.map((route) => route.controller).sort()).toEqual([
      'SelfSkinAnalysisController',
      'SkinAnalysisCaseController',
      'UploadsController',
    ]);
  });

  it.each(uploads.map((route) => [route.id, route] as const))('%s', (_id, route) => {
    expect(Reflect.getMetadata(REQUIRE_IDEMPOTENCY_KEY, route.handlerFn).multipart).toBe(true);
    const interceptors = Reflect.getMetadata(INTERCEPTORS_METADATA, route.handlerFn);
    expect(interceptors.at(-1).prototype).toBeInstanceOf(MultipartIdempotencyInterceptor);
  });
});
