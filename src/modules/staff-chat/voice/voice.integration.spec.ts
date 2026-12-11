/**
 * HTTP-level tests of voice typing in internal chat, against a real PostgreSQL and Redis
 * and a local stand-in for the speech service. Opt in as for chat.integration.spec.ts:
 * CHAT_TEST_DATABASE_URL (throwaway, migrated, on this machine) and CHAT_TEST_REDIS_URL.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- the app is imported per boot */
import { generateKeyPairSync, randomUUID } from 'crypto';
import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import type { INestApplication } from '@nestjs/common';
import { PrismaClient, UserRole } from '@prisma/client';

const DATABASE_URL = process.env.CHAT_TEST_DATABASE_URL ?? '';
const isLocal = /@(localhost|127\.0\.0\.1):\d+\//.test(DATABASE_URL);
if (DATABASE_URL && !isLocal) throw new Error('CHAT_TEST_DATABASE_URL must point at this machine.');
const describeDb = DATABASE_URL ? describe : describe.skip;

const ADMIN_ORIGIN = 'https://admin.voice.test';
const USER_ORIGIN = 'https://user.voice.test';
const keys = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const SERVICE_TOKEN = 'stub-service-token-stub-service-token';

function wav(seconds: number): Buffer {
  const data = Math.round(seconds * 16_000) * 2;
  const out = Buffer.alloc(44 + data);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + data, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(16_000, 24);
  out.writeUInt32LE(32_000, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(data, 40);
  return out;
}

jest.setTimeout(120_000);

describeDb('voice typing in internal chat', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: DATABASE_URL || 'postgresql://x@localhost:1/x' } },
  });
  let app: INestApplication;
  let url: string;
  let stub: Server;
  let heard: Array<{ authorization?: string; bytes: number }> = [];
  let token: (who: Who, portal?: string) => string;
  type Who = { id: string; org: string; role: UserRole };
  let member: Who;
  let outsider: Who;
  let invited: Who;
  let groupId: string;
  /** A fresh accepted member, so one test's requests do not use up another's allowance. */
  let join: () => Promise<Who>;

  beforeAll(async () => {
    stub = createServer((req, res) => {
      let bytes = 0;
      req.on('data', (chunk: Buffer) => (bytes += chunk.length));
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        if (req.url === '/health/model') return res.end(JSON.stringify({ revision: 'stub-rev' }));
        heard.push({ authorization: req.headers.authorization, bytes });
        res.end(
          JSON.stringify({
            success: true,
            model: 'stub',
            text: 'Ờm... bệnh nhân không... không bị sốt.',
            audio_duration_ms: 1000,
            processing_time_ms: 3,
          }),
        );
      });
    });
    await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve));

    Object.assign(process.env, {
      NODE_ENV: 'test',
      FRONTEND_ORIGINS: `${USER_ORIGIN},${ADMIN_ORIGIN}`,
      PORTAL_USER_ORIGIN: USER_ORIGIN,
      PORTAL_ADMIN_ORIGIN: ADMIN_ORIGIN,
      PATIENT_DEFAULT_ORGANIZATION_CODE: 'VOICE-TEST',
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
      RATE_LIMIT_MAX: '100000',
      LOG_LEVEL: 'fatal',
      ASR_URL: `http://127.0.0.1:${(stub.address() as AddressInfo).port}`,
      ASR_API_TOKEN: SERVICE_TOKEN,
      GEMINI_API_KEY: '',
      CHAT_VOICE_ENABLED: 'true',
    });
    await jest.isolateModulesAsync(async () => {
      const { NestFactory } = require('@nestjs/core');
      const { JwtService } = require('@nestjs/jwt');
      const { AppModule } = require('../../../app.module');
      const { configureApp } = require('../../../bootstrap');
      app = await NestFactory.create(AppModule, {
        logger: false,
        bodyParser: false,
        abortOnError: false,
      });
      configureApp(app);
      await app.listen(0, '127.0.0.1');
      url = `${await app.getUrl()}/api/v1`;
      const jwt = new JwtService();
      token = (who, portal = 'admin') =>
        jwt.sign(
          {
            sub: who.id,
            email: `${who.id}@voice.test`,
            displayName: 'Test',
            portal,
            memberships: [
              {
                organizationId: who.org,
                clinicLocationId: null,
                departmentId: null,
                role: who.role,
              },
            ],
          },
          { privateKey: keys.privateKey, algorithm: 'RS256', expiresIn: 600 },
        );
    });

    const code = `VOI-${randomUUID().slice(0, 8)}`;
    const org = await prisma.organization.create({ data: { code, name: code } });
    const person = async (role: UserRole): Promise<Who> => {
      const user = await prisma.user.create({
        data: { email: `${randomUUID()}@voice.test`, displayName: 'Test', status: 'active' },
      });
      await prisma.userMembership.create({
        data: { userId: user.id, organizationId: org.id, role },
      });
      return { id: user.id, org: org.id, role };
    };
    member = await person(UserRole.doctor);
    outsider = await person(UserRole.doctor);
    invited = await person(UserRole.nurse);
    const group = await prisma.staffGroup.create({
      data: { organizationId: org.id, name: 'Voice', createdBy: member.id },
    });
    groupId = group.id;
    join = async () => {
      const who = await person(UserRole.doctor);
      await prisma.staffGroupMember.create({
        data: { groupId, userId: who.id, invitedBy: member.id, acceptedAt: new Date() },
      });
      return who;
    };
    await prisma.staffGroupMember.createMany({
      data: [
        { groupId, userId: member.id, invitedBy: member.id, acceptedAt: new Date() },
        { groupId, userId: invited.id, invitedBy: member.id },
      ],
    });
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
    await new Promise((resolve) => stub?.close(resolve));
  });

  async function post(who: Who | null, body: Buffer, id = groupId, portal = 'admin') {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(body)], { type: 'audio/wav' }), 'voice.wav');
    const headers: Record<string, string> = {
      Origin: portal === 'admin' ? ADMIN_ORIGIN : USER_ORIGIN,
    };
    if (who) headers.Authorization = `Bearer ${token(who, portal)}`;
    const res = await fetch(`${url}/staff-groups/${id}/voice/transcriptions`, {
      method: 'POST',
      headers,
      body: form,
    });
    const json = (await res.json()) as { code?: string; data?: Record<string, unknown> };
    return { status: res.status, code: json.code, data: json.data };
  }

  it('turns a member recording into text, without sending a message', async () => {
    const res = await post(member, wav(1));
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      provider: 'qwen',
      model: 'stub',
      modelRevision: 'stub-rev',
      rawTranscript: 'Ờm... bệnh nhân không... không bị sốt.',
      cleanedTranscript: 'Bệnh nhân không bị sốt.',
      cleanupApplied: true,
    });
    expect(heard.at(-1)?.authorization).toBe(`Bearer ${SERVICE_TOKEN}`);
    expect(await prisma.staffGroupMessage.count({ where: { groupId } })).toBe(0);
    const audit = await prisma.auditEvent.findMany({
      where: { action: 'chat.voice_transcribed', resourceId: groupId },
    });
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit, (_, v) => (typeof v === 'bigint' ? String(v) : v))).not.toContain(
      'sốt',
    );
  });

  it('reports the feature as on', async () => {
    const res = await fetch(`${url}/staff-groups/voice/status`, {
      headers: { Authorization: `Bearer ${token(member)}`, Origin: ADMIN_ORIGIN },
    });
    expect(await res.json()).toMatchObject({ data: { enabled: true } });
  });

  it('lets no one else reach the speech service', async () => {
    heard = [];
    expect((await post(null, wav(1))).status).toBe(401);
    expect((await post(outsider, wav(1))).status).toBe(404);
    expect((await post(invited, wav(1))).status).toBe(404);
    expect((await post(member, wav(1), randomUUID())).status).toBe(404);
    // A staff account has no session on the patient portal at all.
    expect([401, 403]).toContain((await post(member, wav(1), groupId, 'user')).status);
    expect(heard).toHaveLength(0);
  });

  it('stops answering the moment membership is gone', async () => {
    const where = { groupId_userId: { groupId, userId: invited.id } };
    await prisma.staffGroupMember.update({ where, data: { acceptedAt: new Date() } });
    expect((await post(invited, wav(1))).status).toBe(200);
    await prisma.staffGroupMember.delete({ where });
    expect((await post(invited, wav(1))).status).toBe(404);
  });

  it('refuses bad, short and oversized audio', async () => {
    heard = [];
    const sender = await join();
    expect((await post(sender, Buffer.from('not audio at all'))).status).toBe(415);
    expect((await post(sender, Buffer.alloc(0))).status).toBe(415);
    expect((await post(sender, wav(0.1))).status).toBe(400);
    expect((await post(sender, wav(62))).status).toBe(413);
    expect((await post(sender, Buffer.alloc(3 * 1024 * 1024))).status).toBe(413);
    expect(heard).toHaveLength(0);
  });

  it('limits how often one account may ask', async () => {
    const busy = await join();
    const statuses: number[] = [];
    for (let i = 0; i < 12; i += 1) statuses.push((await post(busy, wav(1))).status);
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(200));
    expect(statuses.slice(10)).toEqual([429, 429]);
    // A colleague behind the same address is not held back by it.
    expect((await post(await join(), wav(1))).status).toBe(200);
  });

  it('answers 503, not an empty success, when the speech service is gone', async () => {
    stub.closeAllConnections();
    await new Promise((resolve) => stub.close(resolve));
    const res = await post(await join(), wav(1));
    expect(res).toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE' });
  });
});
