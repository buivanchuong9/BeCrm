/**
 * HTTP-level tests of patient <-> clinic chat against a real PostgreSQL and Redis.
 *
 * Opt in with CHAT_TEST_DATABASE_URL (a throwaway database with migrations
 * applied, on this machine only) and CHAT_TEST_REDIS_URL. DATABASE_URL is
 * deliberately not read, so this suite cannot land on a configured database by
 * accident. All data is created by the tests themselves.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- the app is imported per boot */
import { generateKeyPairSync, randomUUID } from 'crypto';
import { mkdtempSync, rmSync, readdirSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import type { INestApplication } from '@nestjs/common';
import { PrismaClient, UserRole } from '@prisma/client';
import sharp from 'sharp';

import { encryptMfaSecret } from '../identity/mfa/mfa-crypto.util';
import { generateBase32Secret, generateTotp } from '../identity/mfa/totp.util';

const FIELD_KEY = Buffer.alloc(32, 7).toString('base64');
const DATABASE_URL = process.env.CHAT_TEST_DATABASE_URL ?? '';
const isLocal = /@(localhost|127\.0\.0\.1):\d+\//.test(DATABASE_URL);
if (DATABASE_URL && !isLocal) throw new Error('CHAT_TEST_DATABASE_URL must point at this machine.');
const describeDb = DATABASE_URL ? describe : describe.skip;

const USER_ORIGIN = 'https://user.chat.test';
const ADMIN_ORIGIN = 'https://admin.chat.test';
const SUPER_EMAIL = `super-${randomUUID()}@chat.test`;
const keys = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const storageDir = mkdtempSync(join(tmpdir(), 'chat-storage-'));

function testEnv(demo: boolean): Record<string, string> {
  return {
    NODE_ENV: 'test',
    FRONTEND_ORIGINS: `${USER_ORIGIN},${ADMIN_ORIGIN}`,
    PORTAL_USER_ORIGIN: USER_ORIGIN,
    PORTAL_ADMIN_ORIGIN: ADMIN_ORIGIN,
    PATIENT_DEFAULT_ORGANIZATION_CODE: 'CHAT-TEST',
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

describeDb('patient <-> clinic chat', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: DATABASE_URL || 'postgresql://x@localhost:1/x' } },
  });
  let server: Booted;
  let orgA: string;
  let orgB: string;
  const people = {} as Record<
    | 'patientA'
    | 'patientB'
    | 'stranger'
    | 'doctorA'
    | 'otherDoctorA'
    | 'adminA'
    | 'receptionA'
    | 'doctorB'
    | 'adminB'
    | 'superAdmin',
    Actor
  >;
  let conversationA: string;
  let conversationB: string;

  async function actor(
    role: UserRole,
    organizationId: string,
    portal: 'user' | 'admin',
    email = `${role}-${randomUUID()}@chat.test`,
  ): Promise<Actor> {
    const user = await prisma.user.create({
      data: { email, displayName: `Test ${role}`, status: 'active' },
    });
    await prisma.userMembership.create({ data: { userId: user.id, organizationId, role } });
    return {
      id: user.id,
      email,
      portal,
      memberships: [{ organizationId, clinicLocationId: null, departmentId: null, role }],
    };
  }

  async function patientRecord(user: Actor, organizationId: string): Promise<string> {
    const patient = await prisma.patient.create({
      data: {
        organizationId,
        userId: user.id,
        code: `P-${randomUUID().slice(0, 8)}`,
        name: 'Test Patient',
        dob: new Date('1990-01-01'),
        phone: '0000000000',
      },
    });
    return patient.id;
  }

  async function call(
    who: Actor,
    method: string,
    path: string,
    body?: unknown,
    target: Booted = server,
    extraHeaders: Record<string, string> = {},
  ) {
    const headers: Record<string, string> = {
      ...extraHeaders,
      Authorization: `Bearer ${target.token(who)}`,
      Origin: who.portal === 'user' ? USER_ORIGIN : ADMIN_ORIGIN,
    };
    const form = body instanceof FormData;
    if (body !== undefined && !form) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${target.url}${path}`, {
      method,
      headers,
      body: form ? body : body === undefined ? undefined : JSON.stringify(body),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    const isJson = res.headers.get('content-type')?.includes('json');
    const json = isJson ? JSON.parse(bytes.toString()) : undefined;
    return { status: res.status, code: json?.code, data: json?.data, bytes, headers: res.headers };
  }

  const send = (who: Actor, conversation: string, extra: Record<string, unknown> = {}) =>
    call(who, 'POST', `/chat/conversations/${conversation}/messages`, {
      body: 'hello',
      clientMessageId: randomUUID(),
      ...extra,
    });

  function upload(
    who: Actor,
    conversation: string,
    bytes: Buffer,
    name = 'x.jpg',
    type = 'image/jpeg',
  ) {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(bytes)], { type }), name);
    return call(who, 'POST', `/chat/conversations/${conversation}/attachments`, form);
  }

  const jpeg = () =>
    sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#a66' } })
      .withExif({
        IFD0: { Artist: 'secret-artist', Make: 'SecretCam' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '21/1 1/1 0/1' },
      })
      .jpeg()
      .toBuffer();

  beforeAll(async () => {
    const org = async () => {
      const code = `CHT-${randomUUID().slice(0, 8)}`;
      const created = await prisma.organization.create({ data: { code, name: code } });
      const location = await prisma.clinicLocation.create({
        data: { organizationId: created.id, code, name: code },
      });
      return { id: created.id, locationId: location.id };
    };
    const a = await org();
    const b = await org();
    orgA = a.id;
    orgB = b.id;
    people.patientA = await actor('patient', orgA, 'user');
    people.patientB = await actor('patient', orgB, 'user');
    people.stranger = await actor('patient', orgA, 'user');
    people.doctorA = await actor('doctor', orgA, 'admin');
    people.otherDoctorA = await actor('doctor', orgA, 'admin');
    people.adminA = await actor('medical_administrator', orgA, 'admin');
    people.receptionA = await actor('receptionist', orgA, 'admin');
    people.doctorB = await actor('doctor', orgB, 'admin');
    people.adminB = await actor('medical_administrator', orgB, 'admin');
    people.superAdmin = await actor('super_administrator', orgA, 'admin', SUPER_EMAIL);
    await patientRecord(people.stranger, orgA); // a record but no appointment or encounter

    for (const [patient, organization, doctor] of [
      [people.patientA, a, people.doctorA],
      [people.patientB, b, people.doctorB],
    ] as const) {
      const patientId = await patientRecord(patient, organization.id);
      await prisma.appointment.create({
        data: {
          organizationId: organization.id,
          clinicLocationId: organization.locationId,
          patientId,
          doctorId: doctor.id,
          department: 'derma',
          mode: 'in_person',
          startAt: new Date(Date.now() + 86_400_000),
          endAt: new Date(Date.now() + 90_000_000),
        },
      });
    }

    server = await boot(false);
    const a1 = await call(people.patientA, 'POST', '/chat/my/conversations', {
      organizationId: orgA,
    });
    const b1 = await call(people.patientB, 'POST', '/chat/my/conversations', {
      organizationId: orgB,
    });
    conversationA = a1.data.id;
    conversationB = b1.data.id;
    expect(conversationA).toBeDefined();
    expect(conversationB).toBeDefined();
  });

  afterAll(async () => {
    await server?.app.close();
    await prisma.$disconnect();
    rmSync(storageDir, { recursive: true, force: true });
  });

  describe('who may start a conversation', () => {
    it('needs an appointment or encounter with that clinic', async () => {
      const refused = await call(people.stranger, 'POST', '/chat/my/conversations', {
        organizationId: orgA,
      });
      expect([refused.status, refused.code]).toEqual([403, 'CHAT_CARE_RELATIONSHIP_REQUIRED']);
      const otherClinic = await call(people.patientA, 'POST', '/chat/my/conversations', {
        organizationId: orgB,
      });
      expect(otherClinic.status).toBe(403);
    });

    it('returns the same conversation when asked again', async () => {
      const again = await call(people.patientA, 'POST', '/chat/my/conversations', {
        organizationId: orgA,
      });
      expect(again.data.id).toBe(conversationA);
    });
  });

  describe('conversations per appointment', () => {
    const start = (who: Actor, organizationId: string, appointmentId?: string) =>
      call(who, 'POST', '/chat/my/conversations', { organizationId, appointmentId });
    const appointmentOf = (who: Actor) =>
      prisma.appointment.findFirstOrThrow({ where: { patient: { userId: who.id } } });

    it('keeps one conversation per appointment, apart from the general one', async () => {
      const first = await appointmentOf(people.patientA);
      const { id: _id, createdAt: _c, updatedAt: _u, ...copy } = first;
      const second = await prisma.appointment.create({
        data: {
          ...copy,
          startAt: new Date(Date.now() + 10 * 86_400_000),
          endAt: new Date(Date.now() + 10 * 86_400_000 + 3_600_000),
        },
      });
      const [one, twin] = await Promise.all([
        start(people.patientA, orgA, first.id),
        start(people.patientA, orgA, first.id),
      ]);
      const other = await start(people.patientA, orgA, second.id);
      expect(twin.data.id).toBe(one.data.id);
      expect(one.data.appointment).toEqual({ id: first.id });
      expect(other.data.appointment).toEqual({ id: second.id });
      expect(new Set([conversationA, one.data.id, other.data.id]).size).toBe(3);
      expect((await start(people.patientA, orgA)).data).toMatchObject({
        id: conversationA,
        appointment: null,
      });

      await send(people.patientA, one.data.id, { body: 'x'.repeat(200) });
      const list = await call(people.patientA, 'GET', '/chat/my/conversations');
      expect(list.data).toHaveLength(3);
      expect(list.data[0]).toMatchObject({
        id: one.data.id,
        appointment: { id: first.id },
        lastMessagePreview: 'x'.repeat(140),
      });
      // Later tests expect this patient to have the general conversation only.
      await prisma.chatConversation.deleteMany({
        where: { id: { in: [one.data.id, other.data.id] } },
      });
    });

    it("refuses another patient's appointment or the wrong clinic", async () => {
      const theirs = await appointmentOf(people.patientB);
      const own = await appointmentOf(people.patientA);
      for (const [organizationId, appointmentId] of [
        [orgB, theirs.id],
        [orgB, own.id],
        [orgA, randomUUID()],
      ]) {
        const result = await start(people.patientA, organizationId, appointmentId);
        expect([result.status, result.code]).toEqual([404, 'APPOINTMENT_NOT_FOUND']);
      }
    });
  });

  describe('visibility', () => {
    const paths = (id: string) => [
      `/chat/conversations/${id}`,
      `/chat/conversations/${id}/messages`,
    ];

    it("hides one patient's conversation from another patient", async () => {
      for (const path of paths(conversationA)) {
        expect((await call(people.patientB, 'GET', path)).status).toBe(404);
      }
      expect((await send(people.patientB, conversationA)).status).toBe(404);
      const read = await call(
        people.patientB,
        'POST',
        `/chat/conversations/${conversationA}/read`,
        { lastReadSeq: 1 },
      );
      expect(read.status).toBe(404);
    });

    it('hides it from staff of another clinic', async () => {
      for (const who of [people.doctorB, people.adminB]) {
        for (const path of paths(conversationA))
          expect((await call(who, 'GET', path)).status).toBe(404);
        expect((await call(who, 'POST', `/chat/conversations/${conversationA}/claim`)).status).toBe(
          404,
        );
        const inbox = await call(who, 'GET', '/chat/inbox?limit=100');
        expect(inbox.data.items.map((item: { id: string }) => item.id)).not.toContain(
          conversationA,
        );
      }
    });

    it('requires a care relationship from a doctor, not just the same clinic', async () => {
      expect((await call(people.otherDoctorA, 'GET', paths(conversationA)[1])).status).toBe(404);
      expect((await call(people.doctorA, 'GET', paths(conversationA)[1])).status).toBe(200);
      expect((await call(people.adminA, 'GET', paths(conversationA)[1])).status).toBe(200);
    });

    it('gives no chat access to a role outside the chat roles', async () => {
      expect((await call(people.receptionA, 'GET', '/chat/inbox')).status).toBe(403);
      expect((await call(people.receptionA, 'GET', paths(conversationA)[1])).status).toBe(403);
    });

    it('answers PORTAL_MISMATCH across portals', async () => {
      const inbox = await call(people.patientA, 'GET', '/chat/inbox');
      expect([inbox.status, inbox.code]).toEqual([403, 'PORTAL_MISMATCH']);
      const mine = await call(people.doctorA, 'GET', '/chat/my/conversations');
      expect([mine.status, mine.code]).toEqual([403, 'PORTAL_MISMATCH']);
    });
  });

  describe.each([false, true])(
    'super_administrator with DEMO_SUPER_ADMIN_FULL_ACCESS=%s',
    (demo) => {
      let target: Booted;
      let attachmentId: string;

      beforeAll(async () => {
        target = demo ? await boot(true) : server;
        const uploaded = await upload(people.patientA, conversationA, await jpeg());
        attachmentId = uploaded.data.id;
        await send(people.patientA, conversationA, { attachmentIds: [attachmentId] });
      });
      afterAll(async () => {
        if (demo) await target.app.close();
      });

      it('is refused message content, attachments and every chat action', async () => {
        const base = `/chat/conversations/${conversationA}`;
        const attempts: Array<[string, string, unknown?]> = [
          ['GET', '/chat/inbox'],
          ['GET', base],
          ['GET', `${base}/messages`],
          ['POST', `${base}/messages`, { body: 'x', clientMessageId: randomUUID() }],
          ['POST', `${base}/read`, { lastReadSeq: 1 }],
          ['POST', `${base}/claim`],
          ['POST', `${base}/close`],
          ['GET', `${base}/transfer-targets`],
          ['GET', `/chat/attachments/${attachmentId}/content`],
          ['GET', `/chat/attachments/${attachmentId}/content?variant=thumb`],
          ['DELETE', `/chat/attachments/${attachmentId}`],
          ['GET', `${base}/events`],
          ['POST', `${base}/typing`],
          ['POST', `${base}/messages/${randomUUID()}/reaction`, { emoji: '👍' }],
        ];
        for (const [method, path, body] of attempts) {
          const result = await call(people.superAdmin, method, path, body, target);
          expect([method, path, result.status]).toEqual([method, path, 403]);
          expect(result.data).toBeUndefined();
        }
        // The same account signed in on the patient portal gets nothing either.
        const asUser: Actor = { ...people.superAdmin, portal: 'user' };
        const viaUser = await call(asUser, 'GET', `${base}/messages`, undefined, target);
        expect(viaUser.data).toBeUndefined();
        expect(viaUser.status).toBeGreaterThanOrEqual(401);
      });

      it('is refused uploads', async () => {
        const form = new FormData();
        form.append('file', new Blob([new Uint8Array(await jpeg())]), 'x.jpg');
        const result = await call(
          people.superAdmin,
          'POST',
          `/chat/conversations/${conversationA}/attachments`,
          form,
          target,
        );
        expect(result.status).toBe(403);
      });

      if (demo) {
        it('really is the elevated demo session elsewhere', async () => {
          const asUser: Actor = { ...people.superAdmin, portal: 'user' };
          // PortalGuard lets the demo account into either portal; chat must not follow.
          const result = await call(asUser, 'GET', '/chat/my/conversations', undefined, target);
          expect(result.status).toBeGreaterThanOrEqual(401);
        });
      }
    },
  );

  describe('sending', () => {
    const messagesOf = (id: string) =>
      prisma.chatMessage.findMany({ where: { conversationId: id }, orderBy: { seq: 'asc' } });

    it('returns the original for a repeat and 422 for the same id with other content', async () => {
      const clientMessageId = randomUUID();
      const first = await send(people.patientB, conversationB, { body: 'one', clientMessageId });
      const repeat = await send(people.patientB, conversationB, { body: 'one', clientMessageId });
      expect(first.status).toBe(201);
      expect(repeat.data.id).toBe(first.data.id);
      const changed = await send(people.patientB, conversationB, { body: 'two', clientMessageId });
      expect([changed.status, changed.code]).toEqual([422, 'IDEMPOTENCY_PAYLOAD_MISMATCH']);

      // The same holds after the idempotency record has expired.
      await prisma.idempotencyRecord.deleteMany({ where: { idempotencyKey: clientMessageId } });
      const later = await send(people.patientB, conversationB, { body: 'one', clientMessageId });
      expect(later.data.id).toBe(first.data.id);
      await prisma.idempotencyRecord.deleteMany({ where: { idempotencyKey: clientMessageId } });
      const laterChanged = await send(people.patientB, conversationB, {
        body: 'two',
        clientMessageId,
      });
      expect(laterChanged.status).toBe(422);
      expect(
        (await messagesOf(conversationB)).filter((m) => m.clientMessageId === clientMessageId),
      ).toHaveLength(1);
    });

    it('stores one message for concurrent duplicates', async () => {
      const clientMessageId = randomUUID();
      const results = await Promise.all(
        Array.from({ length: 6 }, () =>
          send(people.patientB, conversationB, { body: 'dup', clientMessageId }),
        ),
      );
      for (const result of results) expect([201, 409]).toContain(result.status);
      expect(
        (await messagesOf(conversationB)).filter((m) => m.clientMessageId === clientMessageId),
      ).toHaveLength(1);
    });

    it('numbers parallel sends without duplicates or gaps', async () => {
      const results = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          send(people.patientB, conversationB, { body: `p${i}` }),
        ),
      );
      expect(results.map((r) => r.status)).toEqual(Array(20).fill(201));
      const seqs = (await messagesOf(conversationB)).map((m) => m.seq);
      expect(seqs).toEqual(seqs.map((_, i) => i + 1));
      const conversation = await prisma.chatConversation.findUniqueOrThrow({
        where: { id: conversationB },
      });
      expect(conversation.lastSeq).toBe(seqs.length);
    });

    it('lets someone type fast without being refused', async () => {
      // More than the old limit of 60 a minute.
      for (let i = 0; i < 70; i += 1) {
        expect((await send(people.patientA, conversationA)).status).toBe(201);
      }
      await prisma.chatMessage.deleteMany({ where: { conversationId: conversationA } });
      await prisma.chatConversation.update({
        where: { id: conversationA },
        data: { lastSeq: 0, status: 'open' },
      });
    });

    it('counts the limit per account, and a delta read leaves the extras out', async () => {
      const path = `/chat/conversations/${conversationB}/messages?afterSeq=0`;
      const remaining = async (who: Actor) =>
        Number((await call(who, 'GET', path)).headers.get('x-ratelimit-remaining'));
      const first = await remaining(people.patientB);
      expect(await remaining(people.patientB)).toBe(first - 1);
      // Same address, another account: its own allowance.
      expect(await remaining(people.adminB)).toBeGreaterThan(first - 1);

      const delta = await call(people.patientB, 'GET', `${path}&delta=true`);
      expect(delta.data.items).toBeDefined();
      expect(delta.data.status).toBeDefined();
      for (const key of ['reactions', 'pinned', 'peerReadSeq', 'peerOnline']) {
        expect(delta.data[key]).toBeUndefined();
      }
    });

    it('pages forward with afterSeq', async () => {
      const total = (await messagesOf(conversationB)).length;
      const page = await call(
        people.patientB,
        'GET',
        `/chat/conversations/${conversationB}/messages?afterSeq=2&limit=3`,
      );
      expect(page.data.items.map((m: { seq: number }) => m.seq)).toEqual([3, 4, 5]);
      expect(page.data.hasMore).toBe(true);
      const end = await call(
        people.patientB,
        'GET',
        `/chat/conversations/${conversationB}/messages?afterSeq=${total}`,
      );
      expect(end.data).toMatchObject({ items: [], hasMore: false, lastSeq: total });
    });

    it('pages backward with beforeSeq, newest page first', async () => {
      const all = (await messagesOf(conversationB)).map((m) => m.seq);
      const get = (query: string) =>
        call(people.patientB, 'GET', `/chat/conversations/${conversationB}/messages?${query}`);
      const latest = await get('beforeSeq=2147483647&limit=20');
      expect(latest.data.items.map((m: { seq: number }) => m.seq)).toEqual(all.slice(-20));
      expect(latest.data.hasMore).toBe(all.length > 20);
      const first = await get('beforeSeq=3&limit=20');
      expect(first.data.items.map((m: { seq: number }) => m.seq)).toEqual([1, 2]);
      expect(first.data.hasMore).toBe(false);

      const target = (await messagesOf(conversationB))[0];
      await call(
        people.patientB,
        'POST',
        `/chat/conversations/${conversationB}/messages/${target.id}/reaction`,
        { emoji: '👍' },
      );
      expect((await get('afterSeq=0&reactionsFromSeq=1')).data.reactions).toHaveLength(1);
      expect((await get('afterSeq=0&reactionsFromSeq=2')).data.reactions).toEqual([]);
      await prisma.chatMessageReaction.deleteMany({ where: { messageId: target.id } });
    });

    it('keeps text as plain text and limits its length', async () => {
      const markup = '<img src=x onerror=alert(1)>';
      const sent = await send(people.patientB, conversationB, { body: markup });
      expect(sent.data.body).toBe(markup);
      expect((await send(people.patientB, conversationB, { body: 'a'.repeat(4001) })).status).toBe(
        400,
      );
      expect((await send(people.patientB, conversationB, { body: undefined })).status).toBe(400);
    });
  });

  describe('staff workflow', () => {
    it('claim, reply, unread, read, transfer, close and reopen', async () => {
      const base = `/chat/conversations/${conversationB}`;
      const unread = await call(people.doctorB, 'GET', '/chat/inbox?unread=true');
      expect(unread.data.items.map((i: { id: string }) => i.id)).toContain(conversationB);

      const claims = await Promise.all([
        call(people.doctorB, 'POST', `${base}/claim`),
        call(people.adminB, 'POST', `${base}/claim`),
      ]);
      expect(claims.map((c) => c.status).sort()).toEqual([200, 409]);
      const owner = claims[0].status === 200 ? people.doctorB : people.adminB;
      if (owner !== people.doctorB) {
        await call(people.adminB, 'POST', `${base}/transfer`, { staffUserId: people.doctorB.id });
      }

      const reply = await send(people.doctorB, conversationB, { body: 'reply' });
      expect(reply.status).toBe(201);
      expect(reply.data.senderRole).toBe('doctor');
      const mine = await call(people.patientB, 'GET', '/chat/my/conversations');
      expect(mine.data[0]).toMatchObject({ status: 'waiting_patient', unreadCount: 1 });
      await call(people.patientB, 'POST', `${base}/read`, { lastReadSeq: 999_999 });
      const after = await call(people.patientB, 'GET', '/chat/my/conversations');
      expect(after.data[0].unreadCount).toBe(0);

      await call(people.doctorB, 'POST', `${base}/read`, { lastReadSeq: reply.data.seq });
      const read = await call(people.doctorB, 'GET', '/chat/inbox?unread=true');
      expect(read.data.items.map((i: { id: string }) => i.id)).not.toContain(conversationB);

      const outsider = await call(people.doctorB, 'POST', `${base}/transfer`, {
        staffUserId: people.doctorA.id,
      });
      expect(outsider.status).toBe(404);

      expect((await call(people.doctorB, 'POST', `${base}/close`)).data.status).toBe('closed');
      expect((await send(people.doctorB, conversationB)).status).toBe(409);
      expect((await call(people.doctorB, 'POST', `${base}/reopen`)).data.status).toBe(
        'waiting_patient',
      );
      await call(people.doctorB, 'POST', `${base}/close`);
      expect((await send(people.patientB, conversationB)).status).toBe(201);
      const reopened = await call(people.patientB, 'GET', base);
      expect(reopened.data.status).toBe('waiting_staff');
      expect(reopened.data.patient).toBeUndefined();

      // Staff see the patient's own picture, in the inbox and in the detail.
      const asStaff = await call(people.adminB, 'GET', base);
      expect(asStaff.data.patient.avatarUrl).toBeNull();
      const file = await prisma.uploadObject.create({
        data: {
          ownerId: people.patientB.id,
          fileName: 'me.jpg',
          contentType: 'image/jpeg',
          context: 'avatar',
          storageKey: `avatar-${randomUUID()}`,
          status: 'confirmed',
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      });
      await prisma.user.update({
        where: { id: people.patientB.id },
        data: { avatarFileId: file.id },
      });
      expect((await call(people.adminB, 'GET', base)).data.patient.avatarUrl).toContain(file.id);
      const inbox = await call(people.adminB, 'GET', '/chat/inbox');
      expect(inbox.data.items[0].patient.avatarUrl).toContain(file.id);
    });

    it('pages the inbox with a cursor', async () => {
      const second = await actor('patient', orgA, 'user');
      const patientId = await patientRecord(second, orgA);
      const location = await prisma.clinicLocation.findFirstOrThrow({
        where: { organizationId: orgA },
      });
      await prisma.appointment.create({
        data: {
          organizationId: orgA,
          clinicLocationId: location.id,
          patientId,
          doctorId: people.doctorA.id,
          department: 'derma',
          mode: 'in_person',
          startAt: new Date(Date.now() + 5 * 86_400_000),
          endAt: new Date(Date.now() + 5 * 86_400_000 + 3_600_000),
        },
      });
      const newer = await call(second, 'POST', '/chat/my/conversations', { organizationId: orgA });
      const page1 = await call(people.adminA, 'GET', '/chat/inbox?limit=1');
      expect(page1.data.items[0].id).toBe(newer.data.id);
      const page2 = await call(
        people.adminA,
        'GET',
        `/chat/inbox?limit=1&cursor=${page1.data.nextCursor}`,
      );
      expect(page2.data.items[0].id).toBe(conversationA);
      expect(page2.data.nextCursor).toBeNull();
      const first = await call(people.adminA, 'GET', '/chat/inbox?limit=1');
      expect(first.data.items).toHaveLength(1);
      expect((await call(people.adminA, 'GET', '/chat/inbox?cursor=garbage')).status).toBe(400);
      const waiting = await call(people.adminA, 'GET', '/chat/inbox?status=closed');
      expect(waiting.data.items).toEqual([]);
    });
  });

  describe('images', () => {
    it('re-encodes, strips EXIF/GPS, downscales and serves privately to members only', async () => {
      const original = await jpeg();
      expect((await sharp(original).metadata()).exif).toBeDefined();
      const uploaded = await upload(people.patientA, conversationA, original, '../../evil.php');
      expect(uploaded.status).toBe(201);
      expect(uploaded.data).toMatchObject({ width: 2048, height: 1024 });
      const id = uploaded.data.id;
      const url = `/chat/attachments/${id}/content`;

      // Unsent: only the uploader.
      expect((await call(people.doctorA, 'GET', url)).status).toBe(404);
      await send(people.patientA, conversationA, { body: undefined, attachmentIds: [id] });

      for (const variant of ['', '?variant=thumb']) {
        const served = await call(people.doctorA, 'GET', url + variant);
        expect(served.status).toBe(200);
        expect(served.headers.get('content-type')).toBe('image/webp');
        expect(served.headers.get('cache-control')).toBe('private, no-store');
        expect(served.headers.get('x-content-type-options')).toBe('nosniff');
        const metadata = await sharp(served.bytes).metadata();
        expect(metadata.exif).toBeUndefined();
        expect(metadata.xmp).toBeUndefined();
        expect(served.bytes.includes('SecretCam')).toBe(false);
      }
      for (const who of [people.patientB, people.doctorB, people.adminB, people.otherDoctorA]) {
        expect((await call(who, 'GET', url)).status).toBe(404);
      }
      const row = await prisma.chatAttachment.findUniqueOrThrow({ where: { id } });
      expect(row.storageKey).toMatch(/^chat\/[0-9a-f-]{36}\.webp$/);
      const actions = await prisma.auditEvent.findMany({ where: { resourceId: id } });
      expect(actions.map((a) => a.action)).toEqual(
        expect.arrayContaining(['chat.attachment.upload', 'chat.attachment.view']),
      );
    });

    it("cannot attach another user's upload", async () => {
      const uploaded = await upload(people.patientA, conversationA, await jpeg());
      await call(people.doctorA, 'POST', `/chat/conversations/${conversationA}/claim`);
      const stolen = await send(people.doctorA, conversationA, {
        attachmentIds: [uploaded.data.id],
      });
      expect([stolen.status, stolen.code]).toEqual([409, 'CHAT_ATTACHMENT_UNAVAILABLE']);
      expect(
        (await call(people.doctorA, 'DELETE', `/chat/attachments/${uploaded.data.id}`)).status,
      ).toBe(404);
      expect(
        (await call(people.patientA, 'DELETE', `/chat/attachments/${uploaded.data.id}`)).status,
      ).toBe(200);
      const actions = await prisma.auditEvent.findMany({ where: { resourceId: uploaded.data.id } });
      expect(actions.map((a) => a.action)).toContain('chat.attachment.delete');
    });

    it('judges the type by content', async () => {
      const fake = await upload(
        people.patientA,
        conversationA,
        Buffer.from('<?php echo 1; ?>'.repeat(10)),
      );
      expect([fake.status, fake.code]).toEqual([400, 'CHAT_IMAGE_INVALID']);
      const gif = await upload(
        people.patientA,
        conversationA,
        Buffer.from('GIF89a' + 'x'.repeat(40)),
      );
      expect(gif.status).toBe(400);
      const truncated = await upload(
        people.patientA,
        conversationA,
        Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(40)]),
      );
      expect(truncated.status).toBe(400);
      const heic = await upload(
        people.patientA,
        conversationA,
        Buffer.from('\0\0\0\x18ftypheic\0\0\0\0'),
      );
      expect([heic.status, heic.code]).toEqual([415, 'CHAT_IMAGE_HEIC_UNSUPPORTED']);
      // A real PNG is accepted whatever it claims to be.
      const png = await sharp({
        create: { width: 10, height: 10, channels: 4, background: '#0000' },
      })
        .png()
        .toBuffer();
      expect(
        (await upload(people.patientA, conversationA, png, 'a.txt', 'text/plain')).status,
      ).toBe(201);
    });

    it('refuses a file over 10 MB', async () => {
      const big = Buffer.concat([await jpeg(), Buffer.alloc(10 * 1024 * 1024)]);
      const result = await upload(people.patientA, conversationA, big);
      expect([result.status, result.code]).toEqual([413, 'PAYLOAD_TOO_LARGE']);
    });

    it('refuses more than five images in one message', async () => {
      const ids = Array.from({ length: 6 }, () => randomUUID());
      expect((await send(people.patientA, conversationA, { attachmentIds: ids })).status).toBe(400);
    });

    it('stops serving expired images and removes files, thumbnails and rows', async () => {
      const uploaded = await upload(people.patientA, conversationA, await jpeg());
      const id = uploaded.data.id;
      const sent = await send(people.patientA, conversationA, { attachmentIds: [id] });
      const row = await prisma.chatAttachment.findUniqueOrThrow({ where: { id } });
      const days = (row.expiresAt.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(29);
      expect(days).toBeLessThanOrEqual(30);
      const files = [row.storageKey, row.thumbKey].map((key) => join(storageDir, key));
      expect(files.map((file) => existsSync(file))).toEqual([true, true]);

      await prisma.chatAttachment.update({
        where: { id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      expect((await call(people.patientA, 'GET', `/chat/attachments/${id}/content`)).status).toBe(
        404,
      );

      const { ChatAttachmentsService } = require('./chat-attachments.service');
      const { ObjectStorageService } = require('../../core/storage/object-storage.service');
      const { AuditService } = require('../../core/audit/audit.service');
      const storage = new ObjectStorageService({
        get: () => ({ localPath: storageDir, publicUrl: USER_ORIGIN, signingSecret: 'x' }),
      });
      const cleaner = new ChatAttachmentsService(prisma, {}, storage, new AuditService(prisma));
      expect(await cleaner.purgeExpired()).toBeGreaterThanOrEqual(1);

      expect(await prisma.chatAttachment.findUnique({ where: { id } })).toBeNull();
      expect(files.map((file) => existsSync(file))).toEqual([false, false]);
      expect(
        readdirSync(join(storageDir, 'chat')).some((name) => row.storageKey.endsWith(name)),
      ).toBe(false);
      const list = await call(
        people.patientA,
        'GET',
        `/chat/conversations/${conversationA}/messages?afterSeq=${sent.data.seq - 1}`,
      );
      expect(list.data.items[0]).toMatchObject({ attachmentCount: 1, attachments: [] });
    });
  });

  describe('replying without claiming', () => {
    it('lets only the assignee answer', async () => {
      await prisma.chatConversation.update({
        where: { id: conversationA },
        data: { assignedStaffId: null, status: 'open' },
      });
      expect((await send(people.doctorA, conversationA)).status).toBe(403);
      await call(people.doctorA, 'POST', `/chat/conversations/${conversationA}/claim`);
      expect((await send(people.doctorA, conversationA)).status).toBe(201);
      expect((await send(people.adminA, conversationA)).status).toBe(403);
    });
  });

  describe('replies and reactions', () => {
    const list = (who: Actor) =>
      call(who, 'GET', `/chat/conversations/${conversationA}/messages?limit=100`);
    const react = (who: Actor, messageId: string, emoji: string | null) =>
      call(who, 'POST', `/chat/conversations/${conversationA}/messages/${messageId}/reaction`, {
        emoji,
      });

    it('quotes a message of the same conversation only', async () => {
      const original = await send(people.patientA, conversationA, { body: 'câu hỏi' });
      const reply = await send(people.doctorA, conversationA, { replyToId: original.data.id });
      expect(reply.data.replyTo).toMatchObject({ seq: original.data.seq, excerpt: 'câu hỏi' });
      const other = await send(people.patientB, conversationB, { body: 'khác' });
      const leak = await send(people.patientA, conversationA, { replyToId: other.data.id });
      expect(leak.status).toBe(404);
    });

    it('keeps one reaction per person and removes it on null', async () => {
      const sent = await send(people.patientA, conversationA);
      await react(people.doctorA, sent.data.id, '👍');
      await react(people.doctorA, sent.data.id, '❤️');
      const mine = (await list(people.doctorA)).data.reactions.filter(
        (r: { messageId: string }) => r.messageId === sent.data.id,
      );
      expect(mine).toEqual([{ messageId: sent.data.id, emoji: '❤️', count: 1, mine: true }]);
      await react(people.doctorA, sent.data.id, null);
      expect(JSON.stringify((await list(people.patientA)).data.reactions)).not.toContain(
        sent.data.id,
      );
      expect((await react(people.doctorA, sent.data.id, '💩')).status).toBe(400);
      expect((await react(people.patientB, sent.data.id, '👍')).status).toBe(404);
    });
  });

  describe('staff groups', () => {
    it('lets only invited colleagues of the clinic in, after they accept', async () => {
      const created = await call(people.doctorA, 'POST', '/staff-groups', {
        organizationId: orgA,
        name: 'Hội chẩn',
      });
      expect(created.status).toBe(201);
      const base = `/staff-groups/${created.data.id}`;
      const invite = (email: string) =>
        call(people.doctorA, 'POST', `${base}/invitations`, { email });

      for (const email of [people.doctorB.email, people.patientA.email]) {
        expect((await invite(email)).status).toBe(404);
      }
      expect((await invite(people.otherDoctorA.email)).status).toBe(201);
      expect((await invite(people.otherDoctorA.email)).status).toBe(409);

      // Invited is not joined.
      expect((await call(people.otherDoctorA, 'GET', `${base}/messages`)).status).toBe(404);
      const pending = await call(people.otherDoctorA, 'GET', '/staff-groups');
      expect(pending.data.invitations.map((i: { groupId: string }) => i.groupId)).toContain(
        created.data.id,
      );
      expect((await call(people.adminA, 'POST', `${base}/accept`)).status).toBe(404);
      expect((await call(people.otherDoctorA, 'POST', `${base}/accept`)).status).toBe(200);

      const clientMessageId = randomUUID();
      const message = {
        body: '@bạn xem giúp',
        clientMessageId,
        mentionIds: [people.otherDoctorA.id, people.adminA.id],
      };
      const first = await call(people.doctorA, 'POST', `${base}/messages`, message);
      const again = await call(people.doctorA, 'POST', `${base}/messages`, message);
      expect(first.status).toBe(201);
      expect(again.data.id).toBe(first.data.id);
      // adminA is not in the group, so the tag is dropped.
      expect(first.data.mentions.map((m: { id: string }) => m.id)).toEqual([
        people.otherDoctorA.id,
      ]);
      const mine = await call(people.otherDoctorA, 'GET', '/staff-groups');
      expect(mine.data.groups[0]).toMatchObject({ unreadCount: 1, mentioned: true });

      for (const who of [people.adminA, people.doctorB]) {
        expect((await call(who, 'GET', `${base}/messages`)).status).toBe(404);
      }
      expect((await call(people.receptionA, 'GET', '/staff-groups')).status).toBe(403);
      expect((await call(people.receptionA, 'GET', `${base}/messages`)).status).toBe(403);

      // The director gets in by invitation and acceptance only.
      expect((await call(people.superAdmin, 'GET', `${base}/messages`)).status).toBe(404);
      expect((await invite(people.superAdmin.email)).status).toBe(201);
      expect((await call(people.superAdmin, 'GET', `${base}/messages`)).status).toBe(404);
      expect((await call(people.superAdmin, 'POST', `${base}/accept`)).status).toBe(200);
      expect((await call(people.superAdmin, 'GET', `${base}/messages`)).status).toBe(200);
      // Patient conversations stay closed to that role.
      expect(
        (await call(people.superAdmin, 'GET', `/chat/conversations/${conversationA}/messages`))
          .status,
      ).toBe(403);
      expect((await call(people.patientA, 'GET', '/staff-groups')).status).toBe(403);

      await call(people.otherDoctorA, 'POST', `${base}/leave`);
      expect((await call(people.otherDoctorA, 'GET', `${base}/messages`)).status).toBe(404);
    });
  });

  describe('staff role changes', () => {
    it('needs an owner, an unused authenticator code and a licence for doctors', async () => {
      const secret = generateBase32Secret();
      await prisma.user.update({
        where: { id: people.superAdmin.id },
        data: { mfaEnabled: true, mfaSecretEnc: encryptMfaSecret(secret, FIELD_KEY) },
      });
      const location = await prisma.clinicLocation.findFirstOrThrow({
        where: { organizationId: orgA },
      });
      const target = people.patientB;
      const code = 'user.role.assign';
      await prisma.permission.upsert({
        where: { code },
        create: { code, description: code },
        update: {},
      });
      await prisma.rolePermission.createMany({
        data: [{ role: 'super_administrator', permissionCode: code }],
        skipDuplicates: true,
      });
      const body = {
        userId: target.id,
        role: 'nurse',
        clinicLocationId: location.id,
        reason: 'Tuyển dụng điều dưỡng mới',
        mfaCode: generateTotp(secret),
      };
      const grant = (who: Actor, extra = {}) =>
        call(who, 'POST', '/owner/staff-roles', { ...body, ...extra });

      expect((await grant(people.doctorA)).status).toBe(403);
      expect((await grant(people.superAdmin, { role: 'super_administrator' })).status).toBe(400);
      expect((await grant(people.superAdmin, { role: 'doctor' })).status).toBe(400);
      expect((await grant(people.superAdmin, { mfaCode: '000000' })).status).toBe(403);
      expect((await grant(people.superAdmin)).status).toBe(200);
      const where = { userId: target.id, role: 'nurse' as const, status: 'active' as const };
      expect(await prisma.userMembership.count({ where })).toBe(1);
      // The same code does not approve a second change.
      const revoke = await call(people.superAdmin, 'POST', '/owner/staff-roles/revocations', {
        userId: target.id,
        role: 'nurse',
        organizationId: location.organizationId,
        reason: 'Kết thúc hợp đồng lao động',
        mfaCode: body.mfaCode,
      });
      expect(revoke.status).toBe(403);
    });
  });

  describe('avatars', () => {
    it('gives the patient an avatar link or null for the assigned staff', async () => {
      const url = `/chat/conversations/${conversationA}`;
      await call(people.doctorA, 'POST', `${url}/claim`);
      const staff = async () => (await call(people.patientA, 'GET', url)).data.assignedStaff;
      const { id, avatarUrl } = await staff();
      expect(avatarUrl).toBeNull();
      const file = await prisma.uploadObject.create({
        data: {
          ownerId: id,
          context: 'avatar',
          status: 'confirmed',
          fileName: 'a.webp',
          contentType: 'image/webp',
          storageKey: `avatar/${randomUUID()}.webp`,
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      await prisma.user.update({ where: { id }, data: { avatarFileId: file.id } });
      expect((await staff()).avatarUrl).toContain(file.id);
      const list = await call(people.patientA, 'GET', '/practitioners');
      expect(list.status).toBe(200);
      expect(list.data.every((p: object) => 'avatarUrl' in p)).toBe(true);
    });
  });

  describe('system load', () => {
    it('is for the super administrator only and reports what was served', async () => {
      for (const who of [people.doctorA, people.adminA, people.patientA]) {
        expect((await call(who, 'GET', '/owner/system-load')).status).toBe(403);
      }
      const result = await call(people.superAdmin, 'GET', '/owner/system-load');
      expect(result.status).toBe(200);
      expect(result.data.lastMinute.requests).toBeGreaterThan(0);
      expect(result.data.database.ok).toBe(true);
      expect(result.data.redis.ok).toBe(true);
      // Route templates only, never the ids that were asked for.
      expect(JSON.stringify(result.data.topRoutes)).not.toContain(conversationA);
    });
  });

  describe('self load test', () => {
    it('runs for the super administrator only, past the rate limit, and reports', async () => {
      const refused = await call(people.adminA, 'POST', '/owner/system-load/test', {
        secondsPerStep: 5,
      });
      expect(refused.status).toBe(403);
      const started = await call(people.superAdmin, 'POST', '/owner/system-load/test', {
        secondsPerStep: 5,
      });
      expect(started.status).toBe(200);
      const again = await call(people.superAdmin, 'POST', '/owner/system-load/test', {
        secondsPerStep: 5,
      });
      expect(again.status).toBe(409);
      await new Promise((resolve) => setTimeout(resolve, 7_000));
      const { data } = await call(people.superAdmin, 'GET', '/owner/system-load');
      expect(data.test.steps[0]).toMatchObject({ users: 5, failed: 0, successPercent: 100 });
      const stopped = await call(people.superAdmin, 'POST', '/owner/system-load/test/stop');
      expect(stopped.data.running).toBe(false);
    });
  });

  describe('appointment conversations: doctor, expiry and deleting', () => {
    const start = (appointmentId: string) =>
      call(people.patientA, 'POST', '/chat/my/conversations', {
        organizationId: orgA,
        appointmentId,
      });
    // Later tests must not see these: they would change who may read and what is unread.
    const made: string[] = [];
    afterEach(async () => {
      const where = { appointmentId: { in: made } };
      await prisma.chatConversation.deleteMany({ where });
      await prisma.appointment.deleteMany({ where: { id: { in: made.splice(0) } } });
    });

    async function appointment(startAt: Date) {
      const base = await prisma.appointment.findFirstOrThrow({
        where: { patient: { userId: people.patientA.id } },
      });
      const { id: _id, createdAt: _c, updatedAt: _u, ...copy } = base;
      const created = await prisma.appointment.create({
        data: { ...copy, startAt, endAt: new Date(startAt.getTime() + 3_600_000) },
      });
      made.push(created.id);
      return created;
    }
    const messages = (who: Actor, id: string) =>
      call(who, 'GET', `/chat/conversations/${id}/messages`);

    it('gives it to the doctor, follows a change, and closes after the appointment', async () => {
      const upcoming = await appointment(new Date(Date.now() + 20 * 86_400_000));
      const created = await start(upcoming.id);
      const id = created.data.id;
      expect(created.data.assignedStaff.id).toBe(people.doctorA.id);
      await prisma.appointment.update({
        where: { id: upcoming.id },
        data: { doctorId: people.otherDoctorA.id },
      });
      expect(
        (await call(people.patientA, 'GET', `/chat/conversations/${id}`)).data.assignedStaff.id,
      ).toBe(people.otherDoctorA.id);
      expect((await send(people.doctorA, id)).status).toBe(403);
      expect((await send(people.otherDoctorA, id)).status).toBe(201);

      await prisma.appointment.update({
        where: { id: upcoming.id },
        data: {
          startAt: new Date(Date.now() - 3 * 3_600_000),
          endAt: new Date(Date.now() - 2.5 * 3_600_000),
        },
      });
      for (const who of [people.patientA, people.otherDoctorA]) {
        const refused = await send(who, id);
        expect([refused.status, refused.code]).toEqual([409, 'CHAT_CONVERSATION_CLOSED']);
        expect(
          (
            await upload(
              who,
              id,
              await sharp({ create: { width: 5, height: 5, channels: 3, background: '#000' } })
                .jpeg()
                .toBuffer(),
            )
          ).status,
        ).toBe(409);
      }
      expect((await start(upcoming.id)).data).toMatchObject({ id, status: 'closed' });
      const closed = await call(people.adminA, 'GET', '/chat/inbox?status=closed');
      expect(closed.data.items.map((i: { id: string }) => i.id)).toContain(id);
      const past = await appointment(new Date(Date.now() - 5 * 3_600_000));
      expect((await start(past.id)).status).toBe(409);
    });

    it('deletes a message for both sides, and a conversation for one side only', async () => {
      const next = await appointment(new Date(Date.now() + 30 * 86_400_000));
      const id = (await start(next.id)).data.id;
      const base = `/chat/conversations/${id}`;
      const first = (await send(people.patientA, id, { body: 'first' })).data;
      const reply = (await send(people.doctorA, id, { body: 'reply', replyToId: first.id })).data;
      expect((await call(people.doctorA, 'DELETE', `${base}/messages/${first.id}`)).status).toBe(
        403,
      );
      expect((await call(people.patientB, 'DELETE', `${base}/messages/${first.id}`)).status).toBe(
        404,
      );
      await call(people.patientA, 'POST', `${base}/messages/${first.id}/pin`, { pinned: true });
      expect((await call(people.patientA, 'DELETE', `${base}/messages/${first.id}`)).status).toBe(
        200,
      );
      for (const who of [people.patientA, people.doctorA]) {
        const { data } = await messages(who, id);
        expect(data.items.map((m: { id: string }) => m.id)).toEqual([reply.id]);
        expect(data.items[0].replyTo).toBeNull();
        expect(data.pinned).toEqual([]);
        expect(data.deletedIds).toEqual([first.id]);
      }

      const listed = async (who: Actor) => {
        const result = await call(
          who,
          'GET',
          who.portal === 'user' ? '/chat/my/conversations' : '/chat/inbox?limit=100',
        );
        const items = who.portal === 'user' ? result.data : result.data.items;
        return items.find((i: { id: string }) => i.id === id);
      };
      expect((await call(people.patientA, 'DELETE', base)).status).toBe(200);
      expect(await listed(people.patientA)).toBeUndefined();
      expect(await listed(people.doctorA)).toBeDefined();
      expect((await messages(people.doctorA, id)).data.items).toHaveLength(1);

      // Opening the appointment again shows it, without what came before.
      expect((await start(next.id)).data.id).toBe(id);
      expect(await listed(people.patientA)).toMatchObject({
        unreadCount: 0,
        lastMessagePreview: null,
      });
      expect((await messages(people.patientA, id)).data.items).toEqual([]);

      // The clinic deletes; a new message brings it back with only what is new.
      expect((await call(people.doctorA, 'DELETE', base)).status).toBe(200);
      expect(await listed(people.doctorA)).toBeUndefined();
      await send(people.patientA, id, { body: 'again' });
      expect(await listed(people.doctorA)).toMatchObject({ unreadCount: 1 });
      const seen = (await messages(people.doctorA, id)).data.items;
      expect(seen.map((m: { body: string }) => m.body)).toEqual(['again']);
    });
  });

  describe('appointment conversations: hidden list and cancelled', () => {
    it('lists deleted ones for every device and closes a cancelled appointment', async () => {
      const base = await prisma.appointment.findFirstOrThrow({
        where: { patient: { userId: people.patientA.id } },
      });
      const { id: _id, createdAt: _c, updatedAt: _u, ...copy } = base;
      const startAt = new Date(Date.now() + 40 * 86_400_000);
      const make = (offset: number) =>
        prisma.appointment.create({
          data: {
            ...copy,
            status: 'upcoming',
            startAt: new Date(startAt.getTime() + offset),
            endAt: new Date(startAt.getTime() + offset + 3_600_000),
          },
        });
      const first = await make(0);
      const second = await make(7_200_000);
      const start = (appointmentId: string) =>
        call(people.patientA, 'POST', '/chat/my/conversations', {
          organizationId: orgA,
          appointmentId,
        });
      const hidden = async (who: Actor) =>
        (await call(who, 'GET', '/chat/my/hidden-appointments')).data.appointmentIds;
      try {
        const id = (await start(first.id)).data.id;
        expect(await hidden(people.patientA)).not.toContain(first.id);
        await call(people.patientA, 'DELETE', `/chat/conversations/${id}`);
        expect(await hidden(people.patientA)).toContain(first.id);
        expect(await hidden(people.patientB)).not.toContain(first.id);
        // A new message brings the appointment back.
        await send(people.doctorA, id);
        expect(await hidden(people.patientA)).not.toContain(first.id);

        await prisma.appointment.updateMany({
          where: { id: { in: [first.id, second.id] } },
          data: { status: 'cancelled' },
        });
        for (const who of [people.patientA, people.doctorA]) {
          const refused = await send(who, id);
          expect([refused.status, refused.code]).toEqual([409, 'CHAT_CONVERSATION_CLOSED']);
        }
        expect((await start(second.id)).status).toBe(409);
        expect((await start(first.id)).data).toMatchObject({ id, status: 'closed' });
        const closed = await call(people.adminA, 'GET', '/chat/inbox?status=closed&limit=100');
        expect(closed.data.items.map((i: { id: string }) => i.id)).toContain(id);
      } finally {
        const where = { appointmentId: { in: [first.id, second.id] } };
        await prisma.chatConversation.deleteMany({ where });
        await prisma.appointment.deleteMany({ where: { id: { in: [first.id, second.id] } } });
      }
    });
  });

  describe('visit journey', () => {
    it('goes from booking to pharmacy, with roles, versions and the old queue', async () => {
      const lab = await actor('lab_technician', orgA, 'admin');
      const pharmacist = await actor('pharmacist', orgA, 'admin');
      const base = await prisma.appointment.findFirstOrThrow({
        where: { patient: { userId: people.patientA.id } },
      });
      const { id: _id, createdAt: _c, updatedAt: _u, ...copy } = base;
      const startAt = new Date(Date.now() - 20 * 60_000);
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(startAt);
      const appointment = await prisma.appointment.create({
        data: {
          ...copy,
          status: 'upcoming',
          startAt,
          endAt: new Date(startAt.getTime() + 60_000),
        },
      });
      const id = appointment.id;
      const url = `/visits/${id}`;
      const view = async (who: Actor) => (await call(who, 'GET', url)).data;
      const act = async (who: Actor, action: string, extra: object = {}) => {
        const { version } = await view(who);
        return call(who, 'POST', `${url}/actions`, { action, version, ...extra }, server, {
          'Idempotency-Key': randomUUID(),
        });
      };
      const ok = async (who: Actor, action: string, extra: object = {}) => {
        const result = await act(who, action, extra);
        expect([action, result.status, result.code]).toEqual([action, 200, undefined]);
        return result.data;
      };

      const opened = await view(people.receptionA);
      expect(opened.allowedActions).toEqual(['cancel', 'check_in', 'mark_no_show']);
      expect(opened.qrCode).toMatch(/^DHV1\.[\w-]{32}$/);
      expect((await view(people.patientA)).qrCode).toBe(opened.qrCode);
      expect((await view(people.doctorA)).qrCode).toBeNull();
      const scan = (who: Actor, scanned: string) =>
        call(who, 'POST', '/visit-scans', { code: scanned });
      expect((await scan(people.receptionA, opened.qrCode)).data.appointmentId).toBe(id);
      expect((await scan(people.doctorA, opened.qrCode)).status).toBe(200);
      expect((await scan(people.otherDoctorA, opened.qrCode)).status).toBe(404);
      expect((await scan(people.patientA, opened.qrCode)).status).toBeGreaterThanOrEqual(401);
      expect((await scan(people.receptionA, 'DHV1.wrong')).status).toBe(404);
      expect((await call(people.patientB, 'GET', url)).status).toBe(404);
      expect((await act(people.doctorA, 'check_in')).status).toBe(403);
      const stale = await call(
        people.receptionA,
        'POST',
        `${url}/actions`,
        { action: 'check_in', version: 99 },
        server,
        { 'Idempotency-Key': randomUUID() },
      );
      expect(stale.status).toBe(409);

      const waiting = await ok(people.receptionA, 'check_in');
      expect(waiting).toMatchObject({ status: 'waiting', queuePosition: 1 });
      expect(waiting.lateMinutes).toBeGreaterThanOrEqual(20);
      expect(await prisma.queueTicket.count({ where: { appointmentId: id } })).toBe(1);

      await ok(people.doctorA, 'call');
      await ok(people.doctorA, 'save_preliminary', { note: 'nấm' });
      const asked = await ok(people.doctorA, 'request_tests', { tests: ['Soi nấm', 'Cấy'] });
      expect(asked.tests[0].sampleCode).toMatch(/^XN-\d{6}$/);
      await ok(lab, 'collect_sample');
      const [first, second] = asked.tests;
      const part = await ok(lab, 'record_results', {
        results: [{ testId: first.id, result: 'dương tính' }],
      });
      expect(part.status).toBe('awaiting_results');
      const full = await ok(lab, 'record_results', {
        results: [{ testId: second.id, result: 'âm tính' }],
      });
      expect(full).toMatchObject({ status: 'results_ready', queuePosition: 1 });
      await ok(people.doctorA, 'call');
      await ok(people.doctorA, 'submit_conclusion', {
        diagnosis: 'Nấm da',
        medications: [{ name: 'A', dose: '1', frequency: '2', durationDays: 7 }],
      });
      // Nothing clinical reaches the patient before signing, nor reception at all.
      expect((await view(people.patientA)).diagnosis).toBeNull();
      expect((await view(people.receptionA)).diagnosis).toBeNull();
      const signed = await ok(people.doctorA, 'sign_electronic');
      expect(signed.status).toBe('awaiting_pharmacy');
      expect((await view(people.patientA)).diagnosis).toBe('Nấm da');
      expect(
        await prisma.notification.count({
          where: { event: 'visit.prescription', recipientId: pharmacist.id },
        }),
      ).toBe(1);
      const done = await ok(pharmacist, 'dispense');
      expect(done.status).toBe('closed');
      await ok(people.doctorA, 'add_addendum', { note: 'tái khám' });
      const row = await prisma.appointment.findUniqueOrThrow({ where: { id } });
      expect(row.status).toBe('done');

      const listed = await call(people.receptionA, 'GET', `/visits?date=${day}&status=closed`);
      expect(listed.data.map((v: { appointmentId: string }) => v.appointmentId)).toContain(id);

      // Rooms and shifts.
      const location = base.clinicLocationId;
      const room = await call(people.adminA, 'POST', '/clinic-rooms', {
        clinicLocationId: location,
        name: 'P.201',
      });
      expect(room.status).toBe(201);
      expect(
        (await call(people.receptionA, 'POST', '/clinic-rooms', {
          clinicLocationId: location,
          name: 'P.202',
        })).status,
      ).toBe(403);
      expect((await call(people.receptionA, 'GET', '/clinic-rooms')).data).toHaveLength(1);
    });
  });

  describe('visits with booking and the old queue', () => {
    it('opens the visit with the booking, within the rostered shift, and follows old queue actions', async () => {
      const code = `V-${randomUUID().slice(0, 6)}`;
      // A fresh test database has no grants; real deployments set them per role.
      for (const [role, permissionCode] of [
        ['patient', 'appointment.book'],
        ['receptionist', 'queue.call'],
        ['receptionist', 'queue.view'],
      ] as const) {
        await prisma.permission.upsert({
          where: { code: permissionCode },
          create: { code: permissionCode, description: permissionCode },
          update: {},
        });
        await prisma.rolePermission.createMany({
          data: [{ role, permissionCode }],
          skipDuplicates: true,
        });
      }
      const location = await prisma.clinicLocation.create({
        data: { organizationId: orgA, code, name: code },
      });
      const department = await prisma.department.create({
        data: { organizationId: orgA, clinicLocationId: location.id, code, name: code },
      });
      const doctor = await actor('doctor', orgA, 'admin');
      await prisma.practitionerProfile.create({
        data: { userId: doctor.id, licenseNumber: code },
      });
      const assignment = await prisma.practitionerClinicAssignment.create({
        data: {
          practitionerUserId: doctor.id,
          organizationId: orgA,
          clinicLocationId: location.id,
          departmentId: department.id,
        },
      });
      const date = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
      await prisma.practitionerSchedule.create({
        data: {
          assignmentId: assignment.id,
          dayOfWeek: new Date(`${date}T00:00:00Z`).getUTCDay(),
          startMinute: 480,
          endMinute: 1020,
          effectiveFrom: new Date('2020-01-01'),
        },
      });
      const key = () => ({ 'Idempotency-Key': randomUUID() });
      const slots = async () =>
        (
          await call(
            people.patientA,
            'GET',
            `/practitioners/${doctor.id}/availability?date=${date}&clinicLocationId=${location.id}`,
          )
        ).data.slots as Array<{ slotId: string; startsAt: string; selectable: boolean }>;
      const open = async () => (await slots()).filter((slot) => slot.selectable);
      const before = (await open()).length;
      expect(before).toBeGreaterThan(0);

      // Once rooms are rostered, only the doctor's shift is offered.
      const room = await call(people.adminA, 'POST', '/clinic-rooms', {
        clinicLocationId: location.id,
        name: code,
      });
      const shift = { roomId: room.data.id, practitionerId: doctor.id, date, shift: 'morning' };
      expect((await call(people.adminA, 'POST', '/room-shifts', shift)).status).toBe(201);
      expect((await call(people.adminA, 'POST', '/room-shifts', shift)).status).toBe(409);
      const mornings = await open();
      expect(mornings.length).toBeLessThan(before);

      const booked = await call(
        people.patientA,
        'POST',
        '/appointments',
        { slotId: mornings[0].slotId, mode: 'in_person', reason: 'Nổi mẩn đỏ' },
        server,
        key(),
      );
      expect([booked.status, booked.code]).toEqual([201, undefined]);
      expect(booked.data).toMatchObject({ status: 'upcoming' });
      expect(booked.data.checkInToken).toBeTruthy();
      const id = booked.data.id;
      expect((await open()).map((slot) => slot.startsAt)).not.toContain(mornings[0].startsAt);

      const view = async (who: Actor) => (await call(who, 'GET', `/visits/${id}`)).data;
      const stored = await prisma.visit.findUniqueOrThrow({ where: { appointmentId: id } });
      expect(stored.qrHash).toBeTruthy();
      const sheet = await view(people.patientA);
      expect(sheet).toMatchObject({
        roomName: code,
        status: 'confirmed',
        visitReason: 'Nổi mẩn đỏ',
      });
      expect(sheet.qrCode).not.toBe(stored.qrEnc);
      expect(sheet.patient.code).toBeTruthy();
      expect(sheet.history).toHaveLength(1);
      // The button shows on any confirmed visit; another day is refused with a reason.
      const early = await view(people.receptionA);
      expect(early.allowedActions).toContain('check_in');
      const refused = await call(
        people.receptionA,
        'POST',
        `/visits/${id}/actions`,
        { action: 'check_in', version: early.version },
        server,
        key(),
      );
      expect(refused.status).toBe(409);
      const soon = new Date();
      await prisma.appointment.update({
        where: { id },
        data: { startAt: soon, endAt: new Date(soon.getTime() + 60_000) },
      });
      for (const action of ['check_in']) {
        const { version } = await view(people.receptionA);
        const result = await call(
          people.receptionA,
          'POST',
          `/visits/${id}/actions`,
          { action, version },
          server,
          key(),
        );
        expect([action, result.status, result.code]).toEqual([action, 200, undefined]);
      }

      // Move it to today so the old queue screens see it.
      await prisma.queueTicket.updateMany({
        where: { appointmentId: id },
        data: {
          clinicDate: new Date(
            new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()),
          ),
        },
      });
      const called = await call(
        people.receptionA,
        'POST',
        '/queue-tickets/calls',
        { clinicLocationId: location.id },
        server,
        key(),
      );
      expect([called.status, called.code]).toEqual([200, undefined]);
      expect((await view(people.receptionA)).status).toBe('in_exam');
      const list = await call(
        people.receptionA,
        'GET',
        `/queue-tickets?clinicLocationId=${location.id}`,
      );
      expect(list.status).toBe(200);

      const png = await sharp({
        create: { width: 8, height: 8, channels: 3, background: '#fff' },
      })
        .png()
        .toBuffer();
      const form = new FormData();
      form.append('kind', 'photo');
      form.append('file', new Blob([new Uint8Array(png)]), 'da.png');
      const uploaded = await call(doctor, 'POST', `/visits/${id}/attachments`, form);
      expect([uploaded.status, uploaded.code]).toEqual([201, undefined]);
      const file = uploaded.data.attachments[0].url.replace('/api/v1', '');
      expect((await call(doctor, 'GET', file)).status).toBe(200);
      expect((await call(people.patientA, 'GET', file)).status).toBe(404);
      expect((await call(people.receptionA, 'GET', file)).status).toBe(404);
    });
  });

  describe('older appointment APIs and concurrent actions', () => {
    const key = () => ({ 'Idempotency-Key': randomUUID() });
    const reception = () => people.receptionA;

    beforeAll(async () => {
      for (const [role, permissionCode] of [
        ['patient', 'appointment.book'],
        ['receptionist', 'appointment.manage'],
      ] as const) {
        await prisma.permission.upsert({
          where: { code: permissionCode },
          create: { code: permissionCode, description: permissionCode },
          update: {},
        });
        await prisma.rolePermission.createMany({
          data: [{ role, permissionCode }],
          skipDuplicates: true,
        });
      }
    });

    /** A checked-in visit of its own patient and doctor, today. */
    const checkedIn = async () => {
      const patient = await actor('patient', orgA, 'user');
      const doctor = await actor('doctor', orgA, 'admin');
      const startAt = new Date();
      const location = await prisma.clinicLocation.findFirstOrThrow({
        where: { organizationId: orgA },
      });
      const { id } = await prisma.appointment.create({
        data: {
          organizationId: orgA,
          clinicLocationId: location.id,
          patientId: await patientRecord(patient, orgA),
          doctorId: doctor.id,
          department: 'derma',
          mode: 'in_person',
          startAt,
          endAt: new Date(startAt.getTime() + 60_000),
        },
      });
      const act = (who: Actor, action: string, version: number, extra: object = {}) =>
        call(who, 'POST', `/visits/${id}/actions`, { action, version, ...extra }, server, key());
      const view = async () => (await call(reception(), 'GET', `/visits/${id}`)).data;
      expect((await act(reception(), 'check_in', (await view()).version)).status).toBe(200);
      const old = async (who: Actor, path: string, body: object = {}) => {
        const { version } = await prisma.appointment.findUniqueOrThrow({ where: { id } });
        const url = `/appointments/${id}/${path}`;
        return call(who, 'POST', url, { version, ...body }, server, key());
      };
      return { id, patient, doctor, act, view, old };
    };

    it('does not let a checked-in patient cancel, move or miss the appointment', async () => {
      const visit = await checkedIn();
      const refused = [
        await visit.old(visit.patient, 'cancellations', { reason: 'bận' }),
        await visit.old(reception(), 'reschedules', { slotId: 'x'.repeat(40) }),
        await visit.old(reception(), 'missed-markings'),
      ];
      expect(refused.map((r) => [r.status, r.code])).toEqual(
        Array(3).fill([409, 'APPOINTMENT_NOT_CANCELLABLE']),
      );
      expect((await visit.view()).status).toBe('waiting');
    });

    it('takes a waiting patient out of the old queue when reception cancels', async () => {
      const visit = await checkedIn();
      const cancelled = await visit.old(reception(), 'cancellations', { reason: 'về sớm' });
      expect(cancelled.status).toBeLessThan(300);
      expect((await visit.view()).status).toBe('cancelled');
      const ticket = await prisma.queueTicket.findFirstOrThrow({
        where: { appointmentId: visit.id },
      });
      expect(ticket.status).toBe('cancelled');
    });

    it('refuses to cancel once the doctor has the patient', async () => {
      const visit = await checkedIn();
      const { version } = await visit.view();
      expect((await visit.act(visit.doctor, 'call', version)).status).toBe(200);
      const refused = await visit.old(reception(), 'cancellations', { reason: 'nhầm' });
      expect(refused.status).toBe(409);
      expect((await visit.view()).status).toBe('in_exam');
    });

    it('applies only one of several actions sent with the same version', async () => {
      const visit = await checkedIn();
      await visit.act(visit.doctor, 'call', (await visit.view()).version);
      const { version } = await visit.view();
      const results = await Promise.all(
        ['một', 'hai', 'ba', 'bốn'].map((note) =>
          visit.act(visit.doctor, 'save_preliminary', version, { note }),
        ),
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
    });
  });

  describe('staff group rename', () => {
    it('lets the owner and deputies rename, and nobody else', async () => {
      const member = await actor('nurse', orgA, 'admin');
      const group = await call(people.doctorA, 'POST', '/staff-groups', {
        organizationId: orgA,
        name: 'Tên cũ',
      });
      const id = group.data.id;
      const base = `/staff-groups/${id}`;
      const rename = (who: Actor, body: object) => call(who, 'PATCH', base, body);
      const stored = async () =>
        (await prisma.staffGroup.findUniqueOrThrow({ where: { id } })).name;
      const logged = () =>
        prisma.auditEvent.count({ where: { action: 'chat.group.rename', resourceId: id } });

      // Not in the group, then only invited: the group does not exist for them.
      expect((await rename(member, { name: 'x' })).status).toBe(404);
      await call(people.doctorA, 'POST', `${base}/invitations`, { email: member.email });
      expect((await rename(member, { name: 'x' })).status).toBe(404);
      await call(member, 'POST', `${base}/accept`);
      expect((await rename(member, { name: 'x' })).status).toBe(403);
      expect((await rename(member, { name: 'a'.repeat(81) })).status).toBe(403);
      expect((await rename(people.patientA, { name: 'x' })).status).toBe(403);
      expect((await rename(people.doctorB, { name: 'x' })).status).toBe(404);

      const done = await rename(people.doctorA, { name: '  Tên mới  ' });
      expect([done.status, done.data]).toEqual([200, { id, name: 'Tên mới' }]);
      expect((await call(member, 'GET', base)).data.name).toBe('Tên mới');
      const list = await call(member, 'GET', '/staff-groups');
      expect(list.data.groups.find((g: { id: string }) => g.id === id).name).toBe('Tên mới');
      expect(await logged()).toBe(1);
      // Everyone reads who renamed it; it does not count as unread.
      const notices = async () =>
        (await call(member, 'GET', `${base}/messages`)).data.items.filter(
          (m: { system: boolean }) => m.system,
        );
      const [notice] = await notices();
      expect(notice).toMatchObject({
        body: 'đã đổi tên nhóm thành “Tên mới”',
        senderId: people.doctorA.id,
        mine: false,
      });
      expect(list.data.groups.find((g: { id: string }) => g.id === id).unreadCount).toBe(0);
      const target = `${base}/messages/${notice.id}`;
      expect((await call(people.doctorA, 'DELETE', target)).status).toBe(403);
      expect((await call(member, 'POST', `${target}/pin`, { pinned: true })).status).toBe(404);
      const reply = { body: 'ok', clientMessageId: randomUUID(), replyToId: notice.id };
      expect((await call(member, 'POST', `${base}/messages`, reply)).status).toBe(404);
      // The same name again changes and logs nothing.
      expect((await rename(people.doctorA, { name: 'Tên mới' })).status).toBe(200);
      expect(await logged()).toBe(1);
      expect(await notices()).toHaveLength(1);

      for (const body of [
        { name: '   ' },
        { name: 'a'.repeat(81) },
        { name: 'a\u0000b' },
        { name: 5 },
        { name: null },
        {},
        { name: 'ổn', avatarFileId: randomUUID() },
      ]) {
        expect([body, (await rename(people.doctorA, body)).status]).toEqual([body, 400]);
      }
      expect(await stored()).toBe('Tên mới');
      const created = await call(people.doctorA, 'POST', '/staff-groups', {
        organizationId: orgA,
        name: 'a\u0000b',
      });
      expect(created.status).toBe(400);

      await call(people.doctorA, 'POST', `${base}/members/${member.id}/role`, { role: 'deputy' });
      expect((await rename(member, { name: 'Phó đổi' })).status).toBe(200);

      const direct = await call(people.doctorA, 'POST', `${base}/members/${member.id}/direct`);
      const refused = await call(people.doctorA, 'PATCH', `/staff-groups/${direct.data.id}`, {
        name: 'x',
      });
      expect(refused.status).toBe(400);

      await call(people.doctorA, 'DELETE', base);
      expect((await rename(people.doctorA, { name: 'x' })).status).toBe(404);
    });
  });

  describe('staff group history', () => {
    it('reads the newest 20, then the ones before, for members only', async () => {
      const group = await call(people.doctorA, 'POST', '/staff-groups', {
        organizationId: orgA,
        name: 'Lịch sử',
      });
      const base = `/staff-groups/${group.data.id}`;
      for (let i = 1; i <= 23; i += 1) {
        await call(people.doctorA, 'POST', `${base}/messages`, {
          body: `m${i}`,
          clientMessageId: randomUUID(),
        });
      }
      const seqs = (data: { items: Array<{ seq: number }> }) => data.items.map((m) => m.seq);
      const latest = await call(people.doctorA, 'GET', `${base}/messages?beforeSeq=2147483647`);
      expect(seqs(latest.data)).toEqual(Array.from({ length: 20 }, (_, i) => i + 4));
      expect(latest.data.hasMore).toBe(true);
      const first = await call(people.doctorA, 'GET', `${base}/messages?beforeSeq=4`);
      expect(seqs(first.data)).toEqual([1, 2, 3]);
      expect(first.data.hasMore).toBe(false);
      for (const path of ['messages?beforeSeq=4', 'events']) {
        expect((await call(people.otherDoctorA, 'GET', `${base}/${path}`)).status).toBe(404);
      }
    });
  });

  describe('deleting in staff groups', () => {
    it('lets the sender delete a message and only the owner delete the group', async () => {
      const group = await call(people.doctorA, 'POST', '/staff-groups', {
        organizationId: orgA,
        name: 'Xoá',
      });
      const base = `/staff-groups/${group.data.id}`;
      const other = people.otherDoctorA;
      await call(people.doctorA, 'POST', `${base}/invitations`, { email: other.email });
      await call(other, 'POST', `${base}/accept`);
      const say = (who: Actor, body: string, extra: object = {}) =>
        call(who, 'POST', `${base}/messages`, { body, clientMessageId: randomUUID(), ...extra });
      const clientMessageId = randomUUID();
      const secret = await say(people.doctorA, 'bỏ', { clientMessageId });
      const reply = await say(other, 'ừ', { replyToId: secret.data.id });
      await call(people.doctorA, 'POST', `${base}/messages/${secret.data.id}/pin`, {
        pinned: true,
      });
      const url = `${base}/messages/${secret.data.id}`;

      expect((await call(other, 'DELETE', url)).status).toBe(403);
      expect((await call(people.adminA, 'DELETE', url)).status).toBe(404);
      expect((await call(people.doctorA, 'DELETE', url)).status).toBe(200);
      expect((await call(people.doctorA, 'DELETE', url)).status).toBe(200);

      for (const query of ['afterSeq=0', `afterSeq=${reply.data.seq}&delta=true`]) {
        const page = await call(other, 'GET', `${base}/messages?${query}`);
        expect(page.data.deletedIds).toEqual([secret.data.id]);
        expect(page.data.items.map((m: { id: string }) => m.id)).not.toContain(secret.data.id);
        expect(page.data.pinned ?? []).toEqual([]);
      }
      const page = await call(other, 'GET', `${base}/messages?beforeSeq=2147483647`);
      expect(page.data.items).toHaveLength(1);
      expect(page.data.items[0].replyTo).toBeNull();
      const unread = await call(other, 'GET', '/staff-groups');
      expect(
        unread.data.groups.find((g: { id: string }) => g.id === group.data.id).unreadCount,
      ).toBe(0);
      expect((await say(people.doctorA, 'bỏ', { clientMessageId })).status).toBe(409);
      expect((await say(other, 'trích', { replyToId: secret.data.id })).status).toBe(404);

      const dm = await call(other, 'POST', `${base}/members/${people.doctorA.id}/direct`);
      expect((await call(other, 'DELETE', `/staff-groups/${dm.data.id}`)).status).toBe(403);
      expect((await call(other, 'DELETE', base)).status).toBe(403);
      expect((await call(people.doctorA, 'DELETE', base)).status).toBe(200);
      for (const who of [people.doctorA, other]) {
        expect((await call(who, 'GET', base)).status).toBe(404);
        expect((await call(who, 'GET', `${base}/messages`)).status).toBe(404);
        expect((await call(who, 'POST', `${base}/leave`)).status).toBe(404);
        const list = await call(who, 'GET', '/staff-groups');
        expect(list.data.groups.map((g: { id: string }) => g.id)).not.toContain(group.data.id);
      }
      // Soft delete: the rows are still there.
      expect(await prisma.staffGroupMessage.count({ where: { groupId: group.data.id } })).toBe(2);
    });
  });

  describe('staff group roles and direct messages', () => {
    it('lets keys remove, ban and appoint, and members message privately', async () => {
      const group = await call(people.doctorA, 'POST', '/staff-groups', {
        organizationId: orgA,
        name: 'Quyền',
      });
      const base = `/staff-groups/${group.data.id}`;
      const other = people.otherDoctorA;
      const invite = () =>
        call(people.doctorA, 'POST', `${base}/invitations`, { email: other.email });
      const on = (who: Actor, target: Actor, action: string, body?: object) =>
        call(who, 'POST', `${base}/members/${target.id}/${action}`, body);

      await invite();
      await call(other, 'POST', `${base}/accept`);
      expect((await call(other, 'GET', `${base}/candidates`)).status).toBe(403);
      expect((await on(other, people.doctorA, 'remove', {})).status).toBe(403);
      expect((await on(other, people.doctorA, 'role', { role: 'member' })).status).toBe(403);

      expect((await on(people.doctorA, other, 'role', { role: 'deputy' })).status).toBe(200);
      const detail = await call(other, 'GET', base);
      expect(detail.data).toMatchObject({ myRole: 'deputy', maxMembers: 100, maxDeputies: 3 });
      expect((await on(other, people.doctorA, 'remove', {})).status).toBe(403);

      const png = await sharp({
        create: { width: 8, height: 8, channels: 3, background: '#fff' },
      })
        .png()
        .toBuffer();
      const picture = (who: Actor) => {
        const form = new FormData();
        form.append('file', new Blob([new Uint8Array(png)]), 'a.png');
        return call(who, 'POST', `${base}/avatar`, form);
      };
      expect((await picture(people.adminA)).status).toBe(404);
      expect((await picture(other)).status).toBe(200);
      expect((await picture(people.doctorA)).status).toBe(200);
      expect((await call(other, 'GET', base)).data.avatarUrl).toContain('/content?');

      const dm = await on(other, people.doctorA, 'direct');
      expect(dm.status).toBe(200);
      expect((await on(people.doctorA, other, 'direct')).data.id).toBe(dm.data.id);
      const dmUrl = `/staff-groups/${dm.data.id}`;
      expect((await call(people.doctorA, 'GET', `${dmUrl}/messages`)).status).toBe(200);
      expect((await call(people.superAdmin, 'GET', `${dmUrl}/messages`)).status).toBe(404);
      expect((await call(other, 'POST', `${dmUrl}/leave`)).status).toBe(403);

      expect((await on(people.doctorA, other, 'remove', { ban: true })).status).toBe(200);
      expect((await call(other, 'GET', `${base}/messages`)).status).toBe(404);
      expect((await invite()).status).toBe(409);
      expect((await on(people.doctorA, other, 'unban')).status).toBe(200);
      expect((await invite()).status).toBe(201);

      await call(other, 'POST', `${base}/accept`);
      await call(people.doctorA, 'POST', `${base}/leave`);
      expect((await call(other, 'GET', base)).data.myRole).toBe('owner');
    });
  });

  describe('staff groups across the two spellings of one hospital', () => {
    it('lists and admits a colleague of the twin organisation, never another hospital', async () => {
      const { code } = await prisma.organization.findUniqueOrThrow({ where: { id: orgA } });
      const twin = await prisma.organization.create({
        data: { code: code.toLowerCase(), name: code },
      });
      const director = await actor('super_administrator', twin.id, 'admin');
      const created = await call(people.doctorA, 'POST', '/staff-groups', {
        organizationId: orgA,
        name: 'Hai mã',
      });
      const base = `/staff-groups/${created.data.id}`;
      const candidates = await call(people.doctorA, 'GET', `${base}/candidates`);
      const ids = candidates.data.map((c: { id: string }) => c.id);
      expect(ids).toContain(director.id);
      expect(ids).toContain(people.otherDoctorA.id);
      for (const outsider of [people.doctorA, people.doctorB, people.patientA, people.receptionA]) {
        expect(ids).not.toContain(outsider.id);
      }
      const invited = await call(people.doctorA, 'POST', `${base}/invitations`, {
        email: director.email,
      });
      expect(invited.status).toBe(201);
      expect((await call(director, 'GET', `${base}/candidates`)).status).toBe(404);
      expect((await call(director, 'POST', `${base}/accept`)).status).toBe(200);
      expect((await call(director, 'GET', `${base}/messages`)).status).toBe(200);
      expect((await call(director, 'GET', '/staff-groups')).data.clinics).toHaveLength(1);
      expect((await call(people.doctorB, 'GET', `${base}/candidates`)).status).toBe(404);
    });
  });

  describe('pins, group replies and the unread badge', () => {
    const pin = (who: Actor, message: string, pinned = true) =>
      call(who, 'POST', `/chat/conversations/${conversationA}/messages/${message}/pin`, { pinned });

    it('shares pins inside a conversation only, and counts unread until read', async () => {
      const sent = await send(people.patientA, conversationA);
      expect((await call(people.doctorA, 'GET', '/chat/unread')).data.count).toBeGreaterThan(0);
      await call(people.doctorA, 'POST', `/chat/conversations/${conversationA}/read`, {
        lastReadSeq: sent.data.seq,
      });
      expect((await call(people.doctorA, 'GET', '/chat/unread')).data.count).toBe(0);
      expect((await pin(people.patientB, sent.data.id)).status).toBe(404);
      expect((await pin(people.superAdmin, sent.data.id)).status).toBe(403);
      expect((await call(people.superAdmin, 'GET', '/chat/unread')).status).toBe(403);
      expect((await pin(people.doctorA, sent.data.id)).status).toBe(200);
      const url = `/chat/conversations/${conversationA}/messages?afterSeq=0&limit=100`;
      const ids = async () =>
        (await call(people.patientA, 'GET', url)).data.pinned.map((p: { id: string }) => p.id);
      expect(await ids()).toContain(sent.data.id);
      await pin(people.patientA, sent.data.id, false);
      expect(await ids()).not.toContain(sent.data.id);
    });

    it('quotes and pins only messages of the same group', async () => {
      const group = async () =>
        `/staff-groups/${
          (await call(people.doctorA, 'POST', '/staff-groups', { organizationId: orgA, name: 'G' }))
            .data.id
        }`;
      const [one, two] = [await group(), await group()];
      const say = (base: string, extra = {}) =>
        call(people.doctorA, 'POST', `${base}/messages`, {
          body: 'gốc',
          clientMessageId: randomUUID(),
          ...extra,
        });
      const first = await say(one);
      expect((await say(one, { replyToId: first.data.id })).data.replyTo.excerpt).toBe('gốc');
      expect((await say(two, { replyToId: first.data.id })).status).toBe(404);
      const body = { pinned: true };
      const at = (base: string) => `${base}/messages/${first.data.id}/pin`;
      expect((await call(people.doctorA, 'POST', at(two), body)).status).toBe(404);
      expect((await call(people.otherDoctorA, 'POST', at(one), body)).status).toBe(404);
      expect((await call(people.doctorA, 'POST', at(one), body)).status).toBe(200);
      const page = await call(people.doctorA, 'GET', `${one}/messages`);
      expect(page.data.pinned.map((p: { id: string }) => p.id)).toEqual([first.data.id]);
    });
  });

  describe('documents', () => {
    const pdf = Buffer.from('%PDF-1.4\n%%EOF');
    const zip = (...names: string[]) => Buffer.from(`PK\u0003\u0004${names.join(' ')}`, 'latin1');

    it('stores allowed types by content and serves them as downloads', async () => {
      const done = await upload(people.doctorA, conversationA, pdf, 'a.exe', 'text/html');
      expect(done.status).toBe(201);
      expect(done.data).toMatchObject({ kind: 'document', name: 'a.pdf' });
      const sent = await send(people.doctorA, conversationA, { attachmentIds: [done.data.id] });
      expect(sent.data.attachments[0].kind).toBe('document');
      const got = await call(people.patientA, 'GET', `/chat/attachments/${done.data.id}/content`);
      expect(got.bytes.equals(pdf)).toBe(true);
      expect(got.headers.get('content-disposition')).toContain('attachment');
      for (const bad of [
        Buffer.from('<html><script></script>'),
        zip('hello.txt'),
        zip('[Content_Types].xml', 'word/vbaProject.bin'),
      ]) {
        expect((await upload(people.doctorA, conversationA, bad, 'x.docx')).status).toBe(400);
      }
    });

    it('keeps group files inside the group', async () => {
      const group = await call(people.doctorA, 'POST', '/staff-groups', {
        organizationId: orgA,
        name: 'Tài liệu',
      });
      const base = `/staff-groups/${group.data.id}`;
      const form = () => {
        const body = new FormData();
        const bytes = zip('[Content_Types].xml', 'xl/workbook.xml');
        body.append('file', new Blob([new Uint8Array(bytes)]), 'so lieu.xlsx');
        return body;
      };
      const id = randomUUID();
      const path = `${base}/files?clientMessageId=${id}`;
      const first = await call(people.doctorA, 'POST', path, form());
      expect(first.status).toBe(201);
      expect((await call(people.doctorA, 'POST', path, form())).data.id).toBe(first.data.id);
      const url = `${base}/messages/${first.data.id}/file`;
      expect((await call(people.doctorA, 'GET', url)).status).toBe(200);
      for (const who of [people.otherDoctorA, people.superAdmin]) {
        expect((await call(who, 'GET', url)).status).toBe(404);
      }
      expect((await call(people.otherDoctorA, 'POST', path, form())).status).toBe(404);
    });
  });

  describe('realtime', () => {
    async function listen(who: Actor, conversation: string) {
      const abort = new AbortController();
      const res = await fetch(`${server.url}/chat/conversations/${conversation}/events`, {
        headers: { Authorization: `Bearer ${server.token(who)}` },
        signal: abort.signal,
      });
      let text = '';
      const reader = res.body!.getReader();
      void (async () => {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) return;
          text += Buffer.from(value).toString();
        }
      })().catch(() => undefined);
      const waitFor = async (part: string) => {
        for (let i = 0; i < 100 && !text.includes(part); i += 1) {
          await new Promise((resolve) => setTimeout(resolve, 30));
        }
        return text.includes(part);
      };
      return { res, waitFor, text: () => text, close: () => abort.abort() };
    }
    const page = (who: Actor) =>
      call(who, 'GET', `/chat/conversations/${conversationA}/messages?limit=1`);

    it('signals new messages and typing without carrying content', async () => {
      await call(people.doctorA, 'POST', `/chat/conversations/${conversationA}/claim`);
      const stream = await listen(people.patientA, conversationA);
      expect(stream.res.headers.get('content-type')).toContain('text/event-stream');
      expect(stream.res.headers.get('x-accel-buffering')).toBe('no');
      await call(people.doctorA, 'POST', `/chat/conversations/${conversationA}/typing`);
      expect(await stream.waitFor('{"type":"typing","side":"staff"}')).toBe(true);
      await send(people.doctorA, conversationA, { body: 'private words' });
      expect(await stream.waitFor('{"type":"changed"}')).toBe(true);
      expect(stream.text()).not.toContain('private words');
      stream.close();
    });

    it('reports how far the other side read and whether it is there', async () => {
      const sent = await send(people.patientA, conversationA, { body: 'seen?' });
      const before = (await page(people.patientA)).data;
      expect(before.peerReadSeq).toBeLessThan(sent.data.seq);
      expect(before.peerOnline).toBe(false);

      const stream = await listen(people.doctorA, conversationA);
      await call(people.doctorA, 'POST', `/chat/conversations/${conversationA}/read`, {
        lastReadSeq: sent.data.seq,
      });
      const during = (await page(people.patientA)).data;
      expect(during).toMatchObject({ peerReadSeq: sent.data.seq, peerOnline: true });
      stream.close();
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect((await page(people.patientA)).data.peerOnline).toBe(false);
    });

    it('refuses the stream and typing to people outside the conversation', async () => {
      const base = `/chat/conversations/${conversationA}`;
      for (const who of [people.patientB, people.doctorB, people.otherDoctorA]) {
        expect((await call(who, 'GET', `${base}/events`)).status).toBe(404);
        expect((await call(who, 'POST', `${base}/typing`)).status).toBe(404);
      }
    });
  });
});
