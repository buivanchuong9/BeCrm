import 'reflect-metadata';
import { INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import { firstValueFrom, of } from 'rxjs';
import { IdempotencyService } from '../../core/idempotency/idempotency.service';
import { multipartFingerprint } from '../../core/idempotency/multipart-fingerprint';
import { SelfSkinAnalysisController } from './self-skin-analysis.controller';
import { SelfSkinIdempotencyInterceptor } from './self-skin-idempotency.interceptor';

jest.mock('argon2', () => ({}));

const image = (text: string) => ({ buffer: Buffer.from(text), mimetype: 'image/jpeg' });

function build() {
  // In-memory stand-in for the idempotency table, behind the real service.
  let record: any = null;
  const prisma: any = {
    idempotencyRecord: {
      findUnique: jest.fn(async () => record),
      create: jest.fn(async ({ data }: any) => (record = { id: 'rec', ...data })),
      update: jest.fn(async ({ data }: any) => Object.assign(record, data)),
    },
  };
  const rebuilt = { data: { caseId: 'case-1', rebuilt: true } };
  const analyses: any = { detail: jest.fn(async () => rebuilt) };
  const interceptor = new SelfSkinIdempotencyInterceptor(new IdempotencyService(prisma, { get: () => ({ inProgressTtlMs: 60_000, ttlMs: 600_000, clinicalTtlMs: 600_000 }) } as never), analyses);
  const handler = {
    handle: jest.fn(() =>
      of({
        data: { caseId: 'case-1', symptoms: ['itch'], images: [{ dataUrl: 'data:image/jpeg;base64,AAAA' }] },
      }),
    ),
  };
  const send = async (bytes: string, bodyRegion = 'arm') => {
    const request = {
      method: 'POST',
      path: '/ai/self-skin-analyses',
      header: () => 'key-1',
      user: { userId: 'u1' },
      body: { bodyRegion },
      files: { closeup: [image(bytes)] },
    };
    const context: any = {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({ statusCode: 200 }) }),
    };
    return firstValueFrom(interceptor.intercept(context, handler));
  };
  return { send, handler, analyses, rebuilt, stored: () => record };
}

describe('self-analysis idempotency', () => {
  it('binds the key to field values and file bytes', () => {
    const base = multipartFingerprint({ a: '1' }, { closeup: [image('x')] });
    expect(multipartFingerprint({ a: '1' }, { closeup: [image('x')] })).toBe(base);
    expect(multipartFingerprint({ a: '2' }, { closeup: [image('x')] })).not.toBe(base);
    expect(multipartFingerprint({ a: '1' }, { closeup: [image('y')] })).not.toBe(base);
    expect(multipartFingerprint({ a: '1' }, { overview: [image('x')] })).not.toBe(base);
  });

  it('stores only the case id: no image bytes, symptoms or other health content', async () => {
    const { send, stored } = build();
    await send('x');
    expect(stored().responseBody).toEqual({ resourceId: 'case-1' });
    expect(stored().responseStatus).toBe(200);
    expect(JSON.stringify(stored())).not.toMatch(/base64|itch|arm/);
  });

  it('rebuilds the result from the case record for the same key and content', async () => {
    const { send, handler, analyses, rebuilt } = build();
    await send('x');
    await expect(send('x')).resolves.toBe(rebuilt);
    expect(handler.handle).toHaveBeenCalledTimes(1);
    expect(analyses.detail).toHaveBeenCalledWith({ userId: 'u1' }, 'case-1');
  });

  it.each([
    ['another image', 'y', 'arm'],
    ['another field value', 'x', 'leg'],
  ])('answers 422 for %s and never the previous result', async (_n, bytes, region) => {
    const { send, handler, analyses } = build();
    await send('x');
    await expect(send(bytes, region)).rejects.toMatchObject({
      status: 422,
      response: { code: 'IDEMPOTENCY_PAYLOAD_MISMATCH' },
    });
    expect(handler.handle).toHaveBeenCalledTimes(1);
    expect(analyses.detail).not.toHaveBeenCalled();
  });

  it('runs after the file interceptor on the route', () => {
    const interceptors = Reflect.getMetadata(
      INTERCEPTORS_METADATA,
      SelfSkinAnalysisController.prototype.analyze,
    );
    expect(interceptors).toHaveLength(2);
    expect(interceptors[1]).toBe(SelfSkinIdempotencyInterceptor);
  });
});
