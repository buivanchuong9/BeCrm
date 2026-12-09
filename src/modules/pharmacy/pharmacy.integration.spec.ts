/**
 * HTTP-level tests of the clinic pharmacy against a real PostgreSQL and Redis: the
 * acceptance list of the pharmacy contract. Opt in like the chat suite, with
 * CHAT_TEST_DATABASE_URL (a throwaway local database with migrations applied) and
 * CHAT_TEST_REDIS_URL.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- the app is imported per boot */
import { generateKeyPairSync, randomUUID } from 'crypto';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import type { INestApplication } from '@nestjs/common';
import { PrismaClient, UserRole } from '@prisma/client';
import sharp from 'sharp';

const DATABASE_URL = process.env.CHAT_TEST_DATABASE_URL ?? '';
const isLocal = /@(localhost|127\.0\.0\.1):\d+\//.test(DATABASE_URL);
if (DATABASE_URL && !isLocal) throw new Error('CHAT_TEST_DATABASE_URL must point at this machine.');
const describeDb = DATABASE_URL ? describe : describe.skip;

const USER_ORIGIN = 'https://user.pharmacy.test';
const ADMIN_ORIGIN = 'https://admin.pharmacy.test';
const SUPER_EMAIL = `super-${randomUUID()}@pharmacy.test`;
const keys = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const storageDir = mkdtempSync(join(tmpdir(), 'pharmacy-storage-'));

function testEnv(demo: boolean): Record<string, string> {
  return {
    NODE_ENV: 'test',
    FRONTEND_ORIGINS: `${USER_ORIGIN},${ADMIN_ORIGIN}`,
    PORTAL_USER_ORIGIN: USER_ORIGIN,
    PORTAL_ADMIN_ORIGIN: ADMIN_ORIGIN,
    PATIENT_DEFAULT_ORGANIZATION_CODE: 'PHARM-TEST',
    APP_PUBLIC_URL: USER_ORIGIN,
    DATABASE_URL,
    REDIS_URL: process.env.CHAT_TEST_REDIS_URL ?? 'redis://127.0.0.1:6379',
    ACCESS_TOKEN_PRIVATE_KEY: keys.privateKey,
    ACCESS_TOKEN_PUBLIC_KEY: keys.publicKey,
    PASSWORD_PEPPER: 'test-only-pepper-test-only-pepper',
    FIELD_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    S3_ENDPOINT: '',
    S3_BUCKET: '',
    S3_ACCESS_KEY: '',
    S3_SECRET_KEY: '',
    SMTP_HOST: '',
    LOCAL_STORAGE_PATH: storageDir,
    RATE_LIMIT_MAX: '100000',
    LOG_LEVEL: 'fatal',
    DEMO_SUPER_ADMIN_FULL_ACCESS: String(demo),
    DEMO_SUPER_ADMIN_EMAIL: SUPER_EMAIL,
  };
}

interface Actor {
  id: string;
  email: string;
  portal: 'user' | 'admin';
  memberships: Array<{
    organizationId: string;
    clinicLocationId: string | null;
    departmentId: null;
    role: UserRole;
  }>;
}

interface Booted {
  app: INestApplication;
  url: string;
  token(actor: Actor): string;
}

async function boot(demo: boolean): Promise<Booted> {
  Object.assign(process.env, testEnv(demo));
  let booted!: Booted;
  // The configuration is read when AppModule is first imported, so each boot imports anew.
  await jest.isolateModulesAsync(async () => {
    const { NestFactory } = require('@nestjs/core');
    const { JwtService } = require('@nestjs/jwt');
    const { AppModule } = require('../../app.module');
    const { configureApp } = require('../../bootstrap');
    const app: INestApplication = await NestFactory.create(AppModule, {
      logger: false,
      bodyParser: false,
      abortOnError: false,
    });
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    const jwt = new JwtService();
    booted = {
      app,
      url: `${await app.getUrl()}/api/v1`,
      token: (actor) =>
        jwt.sign(
          {
            sub: actor.id,
            email: actor.email,
            displayName: 'Test',
            portal: actor.portal,
            memberships: actor.memberships,
          },
          { privateKey: keys.privateKey, algorithm: 'RS256', expiresIn: 600 },
        ),
    };
  });
  return booted;
}

jest.setTimeout(120_000);

describeDb('clinic pharmacy', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: DATABASE_URL || 'postgresql://x@localhost:1/x' } },
  });
  let server: Booted;
  let org: string;
  let location: string;
  let patientId: string;
  const people = {} as Record<
    'patient' | 'otherPatient' | 'doctor' | 'pharmacist' | 'reception' | 'outsider',
    Actor
  >;

  async function actor(role: UserRole, organizationId: string, portal: 'user' | 'admin') {
    const email = `${role}-${randomUUID()}@pharmacy.test`;
    const user = await prisma.user.create({
      data: { email, displayName: `Test ${role}`, status: 'active' },
    });
    await prisma.userMembership.create({ data: { userId: user.id, organizationId, role } });
    return {
      id: user.id,
      email,
      portal,
      memberships: [{ organizationId, clinicLocationId: null, departmentId: null, role }],
    } as Actor;
  }

  async function call(who: Actor | null, method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = { 'Idempotency-Key': randomUUID() };
    if (who) {
      headers.Authorization = `Bearer ${server.token(who)}`;
      headers.Origin = who.portal === 'user' ? USER_ORIGIN : ADMIN_ORIGIN;
    }
    const form = body instanceof FormData;
    if (body !== undefined && !form) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${server.url}${path}`, {
      method,
      headers,
      body: form ? body : body === undefined ? undefined : JSON.stringify(body),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    const json = res.headers.get('content-type')?.includes('json')
      ? JSON.parse(bytes.toString())
      : undefined;
    return {
      status: res.status,
      code: json?.code,
      message: json?.message as string,
      data: json?.data,
      headers: res.headers,
    };
  }

  const ok = async (who: Actor, method: string, path: string, body?: unknown) => {
    const result = await call(who, method, path, body);
    expect([path, result.status < 300, result.message]).toEqual([path, true, result.message]);
    return result.data;
  };

  const product = (name: string, stock: number, price = 100_000) => ({
    name,
    unit: 'tuýp',
    price,
    stock,
    uses: 'Làm dịu da',
    usage: 'Bôi sáng và tối',
    active: true,
  });
  const addProduct = (name: string, stock: number, price?: number) =>
    ok(people.pharmacist, 'POST', '/products', product(name, stock, price));
  const stockOf = async (id: string) =>
    (await prisma.product.findUniqueOrThrow({ where: { id } })).stock;

  let hour = 0;
  /** A visit brought to the doctor's conclusion, through the real APIs. */
  async function examine(conclusion: object = {}) {
    const startAt = new Date(Date.now() + ++hour * 3_600_000);
    const appointment = await prisma.appointment.create({
      data: {
        organizationId: org,
        clinicLocationId: location,
        patientId,
        doctorId: people.doctor.id,
        department: 'Da liễu',
        mode: 'in_person',
        status: 'upcoming',
        startAt,
        endAt: new Date(startAt.getTime() + 60_000),
      },
    });
    const url = `/visits/${appointment.id}`;
    await ok(people.doctor, 'GET', url);
    await prisma.visit.update({
      where: { appointmentId: appointment.id },
      data: { status: 'in_exam' },
    });
    const act = async (action: string, extra: object = {}) => {
      const { version } = await ok(people.doctor, 'GET', url);
      return ok(people.doctor, 'POST', `${url}/actions`, { action, version, ...extra });
    };
    await act('submit_conclusion', { diagnosis: 'Viêm da tiếp xúc', ...conclusion });
    return { id: appointment.id, url, sign: () => act('sign_electronic') };
  }

  const pharmacyVisit = async (id: string) =>
    (await ok(people.pharmacist, 'GET', '/pharmacy/visits')).find(
      (v: { appointmentId: string }) => v.appointmentId === id,
    );

  beforeAll(async () => {
    server = await boot(false);
    const createOrg = async () => {
      const code = `PHM-${randomUUID().slice(0, 8)}`;
      const created = await prisma.organization.create({ data: { code, name: code } });
      const clinic = await prisma.clinicLocation.create({
        data: { organizationId: created.id, code, name: code },
      });
      return { id: created.id, locationId: clinic.id };
    };
    const a = await createOrg();
    const b = await createOrg();
    org = a.id;
    location = a.locationId;
    people.patient = await actor('patient', org, 'user');
    people.otherPatient = await actor('patient', org, 'user');
    people.doctor = await actor('doctor', org, 'admin');
    people.pharmacist = await actor('pharmacist', org, 'admin');
    people.reception = await actor('receptionist', org, 'admin');
    people.outsider = await actor('pharmacist', b.id, 'admin');
    patientId = (
      await prisma.patient.create({
        data: {
          organizationId: org,
          userId: people.patient.id,
          code: `P-${randomUUID().slice(0, 8)}`,
          name: 'Người Bệnh',
          dob: new Date('2005-01-01'),
          phone: '0901234567',
          address: '1 Đường Kín',
        },
      })
    ).id;
  });

  afterAll(async () => {
    await server?.app.close();
    await prisma.$disconnect();
    rmSync(storageDir, { recursive: true, force: true });
  });

  it('keeps a catalogue with public pictures and a counter per clinic', async () => {
    expect((await call(people.pharmacist, 'GET', '/pharmacy/counter')).data).toBeNull();
    const counter = { floor: 'Tầng 1', room: 'P.102', note: '' };
    expect(await ok(people.pharmacist, 'PUT', '/pharmacy/counter', counter)).toEqual({
      floor: 'Tầng 1',
      room: 'P.102',
      note: null,
    });

    const created = await addProduct('Kem B5', 5);
    expect(created).toMatchObject({ version: 1, imageUrl: null, active: true });
    const edit = { ...product('Kem B5', 6), version: 1 };
    expect((await ok(people.pharmacist, 'PATCH', `/products/${created.id}`, edit)).version).toBe(2);
    const stale = await call(people.pharmacist, 'PATCH', `/products/${created.id}`, edit);
    expect([stale.status, stale.code]).toEqual([409, 'OPTIMISTIC_LOCK_FAILED']);

    const form = new FormData();
    const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#fff' } })
      .png()
      .toBuffer();
    form.set('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'a.png');
    const pictured = await ok(people.pharmacist, 'POST', `/products/${created.id}/image`, form);
    const picture = await call(null, 'GET', pictured.imageUrl.replace('/api/v1', ''));
    expect([picture.status, picture.headers.get('content-type')]).toEqual([200, 'image/webp']);
    const missing = `/public/product-images/${randomUUID()}.webp`;
    expect((await call(null, 'GET', missing)).status).toBe(404);

    expect((await ok(people.doctor, 'GET', '/products')).length).toBeGreaterThan(0);
    expect((await call(people.doctor, 'POST', '/products', product('x', 1))).status).toBe(403);
    expect((await call(people.reception, 'GET', '/products')).status).toBe(403);
    expect(await ok(people.outsider, 'GET', '/products')).toEqual([]);
    expect((await call(people.outsider, 'PATCH', `/products/${created.id}`, edit)).status).toBe(
      404,
    );
  });

  it('closes the visit on signing and walks an online order to a sale', async () => {
    const cream = await addProduct('Kem phục hồi', 10, 185_000);
    const gel = await addProduct('Gel rửa mặt', 10);
    const visit = await examine({
      suggestedProducts: [{ productId: cream.id, quantity: 2, note: '' }],
    });

    // Before signing the list is the doctor's draft only.
    expect((await ok(people.patient, 'GET', visit.url)).productSuggestions).toEqual([]);
    expect((await ok(people.doctor, 'GET', visit.url)).productSuggestions).toHaveLength(1);
    expect(await pharmacyVisit(visit.id)).toBeUndefined();
    const { qrCode } = await ok(people.patient, 'GET', visit.url);
    const early = await call(people.pharmacist, 'POST', '/pharmacy/visit-scans', { code: qrCode });
    expect([early.status, early.message]).toEqual([409, 'Phiếu chưa được bác sĩ ký.']);

    expect((await visit.sign()).status).toBe('closed');
    const scanned = await ok(people.pharmacist, 'POST', '/pharmacy/visit-scans', { code: qrCode });
    expect(scanned).toMatchObject({
      appointmentId: visit.id,
      status: 'suggested',
      diagnosis: 'Viêm da tiếp xúc',
      allergies: [],
      suggestions: [{ productId: cream.id, quantity: 2, suggestedBy: 'Test doctor' }],
    });
    expect(JSON.stringify(scanned)).not.toContain('Đường Kín');
    for (const hidden of ['tests', 'attachments', 'history', 'patient']) {
      expect(scanned).not.toHaveProperty(hidden);
    }
    expect(
      (await call(people.outsider, 'POST', '/pharmacy/visit-scans', { code: qrCode })).status,
    ).toBe(404);

    const saved = await ok(people.pharmacist, 'PUT', `/pharmacy/visits/${visit.id}/suggestions`, {
      version: scanned.version,
      items: [
        { productId: cream.id, quantity: 1 },
        { productId: gel.id, quantity: 1, note: 'buổi tối' },
      ],
    });
    expect(saved.suggestions.map((s: { suggestedBy: string }) => s.suggestedBy)).toEqual([
      'Test doctor',
      'Test pharmacist',
    ]);
    const old = await call(people.pharmacist, 'PUT', `/pharmacy/visits/${visit.id}/suggestions`, {
      version: scanned.version,
      items: [],
    });
    expect(old.status).toBe(409);

    const seen = await ok(people.patient, 'GET', visit.url);
    expect(seen).toMatchObject({
      status: 'closed',
      canOrderProducts: true,
      pharmacyCounter: { room: 'P.102' },
    });
    expect(seen.productSuggestions).toHaveLength(2);

    const request = {
      items: [{ productId: cream.id, quantity: 2 }],
      fulfillment: 'delivery',
      phone: '0901234567',
    };
    const orderUrl = `${visit.url}/product-orders`;
    expect((await call(people.patient, 'POST', orderUrl, request)).status).toBe(400);
    expect(
      (await call(people.otherPatient, 'POST', orderUrl, { ...request, address: 'x' })).status,
    ).toBe(404);
    const other = await addProduct('Không gợi ý', 3);
    const unsuggested = {
      ...request,
      address: '12 Lê Lợi',
      items: [{ productId: other.id, quantity: 1 }],
    };
    expect((await call(people.patient, 'POST', orderUrl, unsuggested)).status).toBe(400);

    const order = await ok(people.patient, 'POST', orderUrl, { ...request, address: '12 Lê Lợi' });
    expect(order).toMatchObject({
      status: 'new',
      total: 370_000,
      channel: 'online',
      allowedActions: ['cancel'],
    });
    expect(order.code).toMatch(/^DH-\d{6}$/);
    expect(await stockOf(cream.id)).toBe(10);

    const move = (who: Actor, action: string, version: number, reason?: string) =>
      call(who, 'POST', `/product-orders/${order.id}/actions`, { action, version, reason });
    expect((await move(people.patient, 'confirm', 1)).status).toBe(403);
    expect((await move(people.outsider, 'confirm', 1)).status).toBe(404);
    expect((await move(people.pharmacist, 'complete', 1)).status).toBe(409);
    expect((await move(people.pharmacist, 'confirm', 1)).status).toBe(200);
    expect(await stockOf(cream.id)).toBe(8);
    expect((await move(people.pharmacist, 'confirm', 1)).status).toBe(409);
    expect((await move(people.patient, 'cancel', 2)).status).toBe(403);
    expect((await move(people.pharmacist, 'cancel', 2)).status).toBe(400);
    expect((await move(people.pharmacist, 'ready', 2)).status).toBe(200);
    const done = await move(people.pharmacist, 'complete', 3);
    expect(done.data).toMatchObject({ status: 'completed', allowedActions: [] });
    expect(await stockOf(cream.id)).toBe(8);
    expect((await pharmacyVisit(visit.id)).status).toBe('sold');

    const listed = await ok(people.pharmacist, 'GET', '/product-orders');
    expect(listed[0]).toMatchObject({ id: order.id, patientName: 'Người Bệnh' });
    expect((await call(people.patient, 'GET', '/product-orders')).status).toBe(403);
    expect(await ok(people.outsider, 'GET', '/product-orders')).toEqual([]);
    const notified = await prisma.notification.findMany({
      where: { recipientId: people.patient.id, event: { startsWith: 'pharmacy.' } },
    });
    expect(notified.map((n) => n.event).sort()).toEqual([
      'pharmacy.order_confirmed',
      'pharmacy.order_ready',
      'pharmacy.suggestion',
    ]);
  });

  it('never sells more than there is, and returns stock on cancellation', async () => {
    const plenty = await addProduct('Còn nhiều', 10);
    const last = await addProduct('Còn một', 1);
    const visit = await examine({
      suggestedProducts: [
        { productId: plenty.id, quantity: 1 },
        { productId: last.id, quantity: 1 },
      ],
    });
    await visit.sign();
    const order = () =>
      ok(people.patient, 'POST', `${visit.url}/product-orders`, {
        items: [
          { productId: plenty.id, quantity: 2 },
          { productId: last.id, quantity: 1 },
        ],
        fulfillment: 'pickup',
        phone: '0901234567',
      });
    const [first, second] = [await order(), await order()];
    const confirm = (id: string) =>
      call(people.pharmacist, 'POST', `/product-orders/${id}/actions`, {
        action: 'confirm',
        version: 1,
      });
    // At the same moment, for the last one: exactly one wins and the other changes nothing.
    const results = await Promise.all([confirm(first.id), confirm(second.id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)!.message).toContain('Còn một');
    expect([await stockOf(plenty.id), await stockOf(last.id)]).toEqual([8, 0]);

    const won = results[0].status === 200 ? first : second;
    await ok(people.pharmacist, 'POST', `/product-orders/${won.id}/actions`, {
      action: 'cancel',
      version: 2,
      reason: 'Khách đổi ý',
    });
    expect([await stockOf(plenty.id), await stockOf(last.id)]).toEqual([10, 1]);

    const sale = async (quantity: number) =>
      call(people.pharmacist, 'POST', `/pharmacy/visits/${visit.id}/sales`, {
        version: (await pharmacyVisit(visit.id)).version,
        items: [
          { productId: plenty.id, quantity: 1 },
          { productId: last.id, quantity },
        ],
      });
    const short = await sale(2);
    expect([short.status, short.code]).toEqual([409, 'PRODUCT_OUT_OF_STOCK']);
    expect(await stockOf(plenty.id)).toBe(10);
    expect((await pharmacyVisit(visit.id)).status).toBe('suggested');
    expect((await sale(1)).data).toMatchObject({ status: 'sold' });
    expect([await stockOf(plenty.id), await stockOf(last.id)]).toEqual([9, 0]);
    const counterOrder = (await ok(people.patient, 'GET', visit.url)).productOrders.find(
      (o: { channel: string }) => o.channel === 'counter',
    );
    expect(counterOrder).toMatchObject({ status: 'completed', total: 200_000, fulfillment: null });
  });

  it('lists a signed visit without suggestions as pending', async () => {
    const visit = await examine();
    await visit.sign();
    expect(await pharmacyVisit(visit.id)).toMatchObject({ status: 'pending', suggestions: [] });
    // Recorded after the visit was opened, and still shown to the pharmacist.
    await prisma.allergyIntolerance.create({
      data: { patientId, organizationId: org, substance: 'Neomycin' },
    });
    expect((await pharmacyVisit(visit.id)).allergies).toEqual(['Neomycin']);
  });

  it('signals an open visit stream once per change, to those who may see it', async () => {
    const visit = await examine();
    const events = `${visit.url}/events`;
    expect((await call(people.otherPatient, 'GET', events)).status).toBe(404);
    expect((await call(people.pharmacist, 'GET', events)).status).toBe(403);
    expect((await call(null, 'GET', events)).status).toBe(401);
    // The first GET gives an old appointment its record and code.
    await ok(people.patient, 'GET', visit.url);

    const abort = new AbortController();
    const res = await fetch(`${server.url}${events}`, {
      headers: { Authorization: `Bearer ${server.token(people.patient)}`, Origin: USER_ORIGIN },
      signal: abort.signal,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('x-accel-buffering')).toBe('no');

    let received = '';
    void (async () => {
      const decoder = new TextDecoder();
      for await (const chunk of res.body!) received += decoder.decode(chunk, { stream: true });
    })().catch(() => undefined);
    const signals = () => received.split('data: {"type":"changed"}\n\n').length - 1;
    /** Long enough for several readings, so a second signal would show. */
    const settle = () => new Promise((resolve) => setTimeout(resolve, 5_000));
    const expectSignals = async (count: number) => {
      await settle();
      expect(signals()).toBe(count);
    };

    await expectSignals(1); // on connecting, and nothing while nothing changes
    await visit.sign();
    await expectSignals(2);
    await prisma.pharmacyCounter.upsert({
      where: { clinicLocationId: location },
      create: { clinicLocationId: location, floor: 'Tầng 2', room: 'P.201' },
      update: { floor: 'Tầng 2' },
    });
    await expectSignals(3);
    await prisma.visitAttachment.create({
      data: {
        appointmentId: visit.id,
        kind: 'signed_scan',
        fileName: 'a.pdf',
        mime: 'application/pdf',
        storageKey: 'visit/a.pdf',
        uploadedBy: people.doctor.id,
      },
    });
    await expectSignals(4);
    abort.abort();
  });

  it('keeps the pharmacist out of everything clinical', async () => {
    const visit = await examine();
    const refused = [
      ['GET', '/visits?date=2026-12-08'],
      ['GET', visit.url],
      ['POST', '/visit-scans'],
      ['GET', '/encounters'],
      ['GET', `/patients/${patientId}`],
      ['GET', `/patients/${patientId}/lifetime-medical-record`],
      ['GET', '/workflow-tasks'],
      ['GET', `/queue-tickets?clinicLocationId=${location}`],
    ] as const;
    for (const [method, path] of refused) {
      const body = method === 'POST' ? { code: 'x' } : undefined;
      const result = await call(people.pharmacist, method, path, body);
      expect([path, result.status]).toEqual([path, 403]);
    }
    expect((await call(people.pharmacist, 'GET', '/me/permissions')).status).toBe(200);
  });
});
