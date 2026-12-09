/**
 * HTTP-level tests of chat calls against a real PostgreSQL, Redis and LiveKit server.
 * Same MEETING_TEST_* variables and rules as meetings.integration.spec.ts.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- the app is imported per boot */
/* eslint-disable @typescript-eslint/no-explicit-any -- loose HTTP payloads */
import { generateKeyPairSync, randomUUID } from 'crypto';
import type { INestApplication } from '@nestjs/common';
import { PrismaClient, UserRole } from '@prisma/client';
import { RoomServiceClient } from 'livekit-server-sdk';

const DATABASE_URL = process.env.MEETING_TEST_DATABASE_URL ?? '';
const LIVEKIT_URL = process.env.MEETING_TEST_LIVEKIT_URL ?? '';
const API_KEY = process.env.MEETING_TEST_LIVEKIT_API_KEY ?? '';
const API_SECRET = process.env.MEETING_TEST_LIVEKIT_API_SECRET ?? '';
if (DATABASE_URL && !/@(localhost|127\.0\.0\.1):\d+\//.test(DATABASE_URL)) {
  throw new Error('MEETING_TEST_DATABASE_URL must point at this machine.');
}
if (LIVEKIT_URL && !/^ws:\/\/(localhost|127\.0\.0\.1):\d+$/.test(LIVEKIT_URL)) {
  throw new Error('MEETING_TEST_LIVEKIT_URL must point at this machine.');
}
const configured = !!(DATABASE_URL && LIVEKIT_URL && API_KEY && API_SECRET);
if (process.env.MEETING_TESTS_REQUIRED && !configured) {
  throw new Error('MEETING_TESTS_REQUIRED is set but the MEETING_TEST_* variables are not.');
}
const describeLive = configured ? describe : describe.skip;
const LIVEKIT_HTTP = LIVEKIT_URL.replace(/^ws/, 'http');

const USER_ORIGIN = 'https://user.meet.test';
const ADMIN_ORIGIN = 'https://admin.meet.test';
const keys = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

function testEnv(): Record<string, string> {
  return {
    NODE_ENV: 'test',
    FRONTEND_ORIGINS: `${USER_ORIGIN},${ADMIN_ORIGIN}`,
    PORTAL_USER_ORIGIN: USER_ORIGIN,
    PORTAL_ADMIN_ORIGIN: ADMIN_ORIGIN,
    PATIENT_DEFAULT_ORGANIZATION_CODE: 'MEET-TEST',
    APP_PUBLIC_URL: USER_ORIGIN,
    DATABASE_URL,
    REDIS_URL: process.env.MEETING_TEST_REDIS_URL ?? 'redis://127.0.0.1:6379',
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
    DEMO_SUPER_ADMIN_FULL_ACCESS: 'false',
    MEETINGS_ENABLED: 'true',
    LIVEKIT_URL,
    LIVEKIT_API_URL: LIVEKIT_HTTP,
    LIVEKIT_API_KEY: API_KEY,
    LIVEKIT_API_SECRET: API_SECRET,
  };
}

interface Actor {
  id: string;
  portal: 'user' | 'admin';
  memberships: Array<{
    organizationId: string;
    clinicLocationId: string | null;
    departmentId: null;
    role: UserRole;
  }>;
}

jest.setTimeout(120_000);

describeLive('chat calls', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: DATABASE_URL || 'postgresql://x@localhost:1/x' } },
  });
  const rooms = new RoomServiceClient(LIVEKIT_HTTP || 'http://127.0.0.1:1', API_KEY, API_SECRET);
  let app: INestApplication;
  let url: string;
  let sign: (actor: Actor) => string;
  let reconcile: () => Promise<void>;
  let clearRateLimits: () => void;
  let provider: { config: { enabled: boolean } };
  let organizationId: string;
  let patient: Actor;
  let patientId: string;
  let doctor: Actor;
  let conversationId: string;

  async function actor(role: UserRole, portal: 'user' | 'admin' = 'admin'): Promise<Actor> {
    const user = await prisma.user.create({
      data: {
        email: `${role}-${randomUUID()}@call.test`,
        displayName: `Test ${role}`,
        status: 'active',
      },
    });
    await prisma.userMembership.create({ data: { userId: user.id, organizationId, role } });
    return {
      id: user.id,
      portal,
      memberships: [{ organizationId, clinicLocationId: null, departmentId: null, role }],
    };
  }

  async function call(who: Actor, method: string, path: string) {
    const res = await fetch(`${url}/calls/${who.portal === 'user' ? 'my' : 'staff'}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${sign(who)}`,
        Origin: who.portal === 'user' ? USER_ORIGIN : ADMIN_ORIGIN,
      },
    });
    const json = (await res.json()) as { code?: string; data?: any };
    return { status: res.status, code: json.code, data: json.data };
  }

  const token = (who: Actor, id: string) => call(who, 'POST', `${id}/access-tokens`);
  const accepts = async (jwt: string) =>
    (await fetch(`${LIVEKIT_HTTP}/rtc/validate?access_token=${jwt}`)).status;
  const stored = (id: string) => prisma.chatCall.findUniqueOrThrow({ where: { id } });
  const roomExists = async (id: string) =>
    (await rooms.listRooms([(await stored(id)).providerRoomName])).length === 1;
  const consent = (granted: boolean) =>
    prisma.consent.upsert({
      where: { patientId_type: { patientId, type: 'telemedicine' } },
      create: { patientId, type: 'telemedicine', granted, policyVersion: 'telemedicine-v2' },
      update: { granted, withdrawnAt: granted ? null : new Date() },
    });
  const callPatient = async () => {
    const res = await call(doctor, 'POST', `conversations/${conversationId}`);
    expect(res.status).toBe(200);
    return res.data.callId as string;
  };

  async function group(size: number) {
    const members: Actor[] = [];
    for (let i = 0; i < size; i += 1) members.push(await actor(i % 2 ? 'nurse' : 'doctor'));
    const created = await prisma.staffGroup.create({
      data: {
        organizationId,
        name: 'Hội chẩn',
        createdBy: members[0].id,
        members: {
          create: members.map((m) => ({
            userId: m.id,
            invitedBy: members[0].id,
            acceptedAt: new Date(),
          })),
        },
      },
    });
    return { groupId: created.id, members };
  }
  const callGroup = async (who: Actor, groupId: string) =>
    (await call(who, 'POST', `groups/${groupId}`)).data.callId as string;

  beforeAll(async () => {
    Object.assign(process.env, testEnv());
    await jest.isolateModulesAsync(async () => {
      const { NestFactory } = require('@nestjs/core');
      const { JwtService } = require('@nestjs/jwt');
      const { AppModule } = require('../../app.module');
      const { configureApp } = require('../../bootstrap');
      const { CallsService } = require('./calls.service');
      app = await NestFactory.create(AppModule, {
        logger: false,
        bodyParser: false,
        abortOnError: false,
      });
      configureApp(app);
      await app.listen(0, '127.0.0.1');
      url = `${await app.getUrl()}/api/v1`;
      const jwt = new JwtService();
      sign = (who) =>
        jwt.sign(
          {
            sub: who.id,
            email: 'test@call.test',
            displayName: 'Test',
            portal: who.portal,
            memberships: who.memberships,
          },
          { privateKey: keys.privateKey, algorithm: 'RS256', expiresIn: 600 },
        );
      const service = app.get(CallsService);
      reconcile = () => service.reconcile();
      const limits = app.get(require('@nestjs/throttler').ThrottlerStorage);
      clearRateLimits = () => limits.storage.clear();
      provider = app.get(require('../meetings/video-provider').VIDEO_PROVIDER, { strict: false });
    });
    const code = `CALL-${randomUUID().slice(0, 8)}`;
    organizationId = (await prisma.organization.create({ data: { code, name: code } })).id;
  });

  beforeEach(async () => {
    clearRateLimits();
    patient = await actor('patient', 'user');
    patientId = (
      await prisma.patient.create({
        data: {
          organizationId,
          userId: patient.id,
          code: `P-${randomUUID().slice(0, 8)}`,
          name: 'Synthetic Patient',
          dob: new Date('1990-01-01'),
          phone: '0000000000',
        },
      })
    ).id;
    doctor = await actor('doctor');
    conversationId = (
      await prisma.chatConversation.create({
        data: { patientId, organizationId, assignedStaffId: doctor.id },
      })
    ).id;
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  it('rings the patient, needs consent, connects both, and hanging up ends it', async () => {
    const id = await callPatient();
    expect((await call(patient, 'GET', 'incoming')).data.calls).toEqual([
      expect.objectContaining({ callId: id, callerName: 'Test doctor' }),
    ]);
    expect((await token(patient, id)).code).toBe('MEETING_CONSENT_REQUIRED');
    expect((await call(patient, 'GET', id)).data).toMatchObject({
      role: 'patient',
      consentRequired: true,
      maxParticipants: 2,
    });
    await consent(true);

    const mine = await token(doctor, id);
    const theirs = await token(patient, id);

    expect([mine.status, theirs.status]).toEqual([200, 200]);
    expect(mine.data.identity).not.toBe(theirs.data.identity);
    expect(await accepts(theirs.data.token)).toBe(200);
    expect((await call(patient, 'GET', 'incoming')).data.calls).toEqual([]);

    await call(patient, 'POST', `${id}/leave`);

    expect(await stored(id)).toMatchObject({ endReason: 'hung_up' });
    expect(await roomExists(id)).toBe(false);
    expect(await accepts(theirs.data.token)).not.toBe(200);
    expect((await token(doctor, id)).code).toBe('MEETING_ENDED');
  });

  it('lets only the staff member in charge call, and hides the call from everyone else', async () => {
    const colleague = await actor('doctor');
    await prisma.patientCareTeamMember.create({
      data: { patientId, userId: colleague.id, relationship: 'assigned_doctor' },
    });
    const stranger = await actor('patient', 'user');
    expect((await call(colleague, 'GET', `conversations/${conversationId}`)).data).toMatchObject({
      canStart: false,
    });
    expect((await call(colleague, 'POST', `conversations/${conversationId}`)).status).toBe(403);
    expect((await call(patient, 'POST', `conversations/${conversationId}`)).status).toBe(404);

    const id = await callPatient();

    for (const who of [colleague, stranger, await actor('medical_administrator')]) {
      expect((await call(who, 'GET', id)).status).toBe(404);
      expect((await token(who, id)).status).toBe(404);
    }
    expect((await call(stranger, 'GET', 'incoming')).data.calls).toEqual([]);
  });

  it('refuses the platform administrator on a patient conversation, whatever else they are', async () => {
    await prisma.userMembership.create({
      data: { userId: doctor.id, organizationId, role: 'super_administrator' },
    });
    doctor.memberships.push({ ...doctor.memberships[0], role: 'super_administrator' });
    expect((await call(doctor, 'POST', `conversations/${conversationId}`)).status).toBe(403);
    expect((await call(doctor, 'GET', `conversations/${conversationId}`)).status).toBe(403);
  });

  it('does not ring a patient who is in an appointment call, and points to that call', async () => {
    const location = await prisma.clinicLocation.create({
      data: { organizationId, name: 'Loc', code: `L-${randomUUID().slice(0, 6)}` } as never,
    });
    const startAt = new Date();
    const appointment = await prisma.appointment.create({
      data: {
        organizationId,
        clinicLocationId: location.id,
        patientId,
        doctorId: doctor.id,
        department: 'derma',
        mode: 'video',
        status: 'upcoming',
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60_000),
      },
    });
    const meeting = await prisma.meeting.create({
      data: {
        organizationId,
        clinicLocationId: location.id,
        appointmentId: appointment.id,
        hostUserId: doctor.id,
        providerRoomName: `mtg-${randomUUID()}`,
        startedAt: startAt,
        expiresAt: new Date(startAt.getTime() + 2 * 60 * 60_000),
      },
    });

    const state = await call(doctor, 'GET', `conversations/${conversationId}`);
    expect(state.data).toMatchObject({ canStart: false, visitAppointmentId: appointment.id });
    const refused = await call(doctor, 'POST', `conversations/${conversationId}`);
    expect(refused.status).toBe(409);
    expect(refused.code).toBe('MEETING_NOT_AVAILABLE');
    expect((await call(patient, 'GET', 'incoming')).data.calls).toEqual([]);
    expect(await prisma.chatCall.count({ where: { conversationId } })).toBe(0);

    // Once the appointment call is over, the chat can ring again.
    await prisma.meeting.update({
      where: { id: meeting.id },
      data: { status: 'completed', endedAt: new Date() },
    });
    expect((await call(doctor, 'POST', `conversations/${conversationId}`)).status).toBe(200);
  });

  it('keeps one running call per conversation under repeated starts', async () => {
    const ids = await Promise.all([callPatient(), callPatient(), callPatient()]);
    expect(new Set(ids).size).toBe(1);
  });

  it('ends on decline, on no answer, on consent withdrawal and on losing the conversation', async () => {
    let id = await callPatient();
    await call(patient, 'POST', `${id}/decline`);
    expect((await stored(id)).endReason).toBe('declined');

    id = await callPatient();
    await prisma.chatCall.update({
      where: { id },
      data: { startedAt: new Date(Date.now() - 61_000) },
    });
    await reconcile();
    expect((await stored(id)).endReason).toBe('no_answer');

    await consent(true);
    id = await callPatient();
    const jwt = (await token(patient, id)).data.token;
    await consent(false);
    await reconcile();
    expect((await stored(id)).endReason).toBe('consent_withdrawn');
    expect(await accepts(jwt)).not.toBe(200);

    await consent(true);
    id = await callPatient();
    await token(patient, id);
    await prisma.chatConversation.update({
      where: { id: conversationId },
      data: { assignedStaffId: null },
    });
    await reconcile();
    expect((await stored(id)).endReason).toBe('access_revoked');
    expect(await roomExists(id)).toBe(false);
  });

  it('admits five of a larger group, even when they join at once', async () => {
    const { groupId, members } = await group(8);
    const id = await callGroup(members[0], groupId);
    expect((await call(members[3], 'GET', 'incoming')).data.calls).toEqual([
      expect.objectContaining({ callId: id, groupName: 'Hội chẩn' }),
    ]);

    const results = await Promise.all(members.map((m) => token(m, id)));

    expect(results.filter((r) => r.status === 200)).toHaveLength(5);
    expect(results.filter((r) => r.code === 'MEETING_FULL')).toHaveLength(3);
    expect(await prisma.chatCallParticipant.count({ where: { callId: id, leftAt: null } })).toBe(5);

    // A seat freed by leaving can be taken.
    const inside = members.filter((_, i) => results[i].status === 200);
    const outside = members.find((_, i) => results[i].status !== 200)!;
    await call(inside[0], 'POST', `${id}/leave`);
    expect((await token(outside, id)).status).toBe(200);
    expect((await stored(id)).endedAt).toBeNull();
  });

  it('keeps a group call to its members and ends it when one is removed', async () => {
    const { groupId, members } = await group(3);
    const outsider = await actor('doctor');
    const id = await callGroup(members[0], groupId);
    expect((await call(outsider, 'POST', `groups/${groupId}`)).status).toBe(404);
    expect((await token(outsider, id)).status).toBe(404);
    expect((await call(patient, 'GET', id)).status).toBe(404);
    await token(members[0], id);
    const jwt = (await token(members[1], id)).data.token;
    expect((await call(members[1], 'POST', `${id}/end`)).status).toBe(403);

    await prisma.staffGroupMember.delete({
      where: { groupId_userId: { groupId, userId: members[1].id } },
    });
    expect((await token(members[1], id)).status).toBe(404);
    await reconcile();

    expect((await stored(id)).endReason).toBe('access_revoked');
    expect(await accepts(jwt)).not.toBe(200);
  });

  it('ends a group call when the last person leaves', async () => {
    const { groupId, members } = await group(2);
    const id = await callGroup(members[0], groupId);
    await token(members[0], id);
    await token(members[1], id);
    await call(members[0], 'POST', `${id}/leave`);
    expect((await stored(id)).endedAt).toBeNull();
    await call(members[1], 'POST', `${id}/leave`);
    expect((await stored(id)).endReason).toBe('empty');
  });

  it('tells the group who started, joined, left and ended its call, like a chat app', async () => {
    const { groupId, members } = await group(3);
    const notes = async () =>
      (await prisma.staffGroupMessage.findMany({ where: { groupId, system: true }, orderBy: { seq: 'asc' } })).map(
        (m) => [m.senderId, m.body] as const,
      );
    const id = await callGroup(members[0], groupId);
    await token(members[0], id);
    await token(members[1], id);
    // A renewed token is not a second arrival.
    await token(members[1], id);
    await call(members[2], 'POST', `${id}/decline`);
    await call(members[1], 'POST', `${id}/leave`);
    await call(members[0], 'POST', `${id}/end`);

    const lines = await notes();
    expect(lines.map(([who, text]) => [who, text.replace(/\d+ (giây|phút)( \d+ giây)?/, '<time>')])).toEqual([
      [members[0].id, 'đã bắt đầu cuộc gọi nhóm'],
      [members[1].id, 'đã tham gia cuộc gọi'],
      [members[1].id, 'đã rời cuộc gọi'],
      [members[0].id, 'đã kết thúc cuộc gọi nhóm · <time>'],
    ]);
  });

  it('records a group call nobody answered as a missed call, not as a long call', async () => {
    const { groupId, members } = await group(2);
    const id = await callGroup(members[0], groupId);
    await token(members[0], id);
    await call(members[0], 'POST', `${id}/end`);
    const lines = await prisma.staffGroupMessage.findMany({ where: { groupId, system: true }, orderBy: { seq: 'asc' } });
    expect(lines.map((m) => m.body)).toEqual(['đã bắt đầu cuộc gọi nhóm', 'đã gọi nhóm nhưng chưa có ai tham gia']);
  });

  it('closes running calls and offers none when the feature is off', async () => {
    await consent(true);
    const id = await callPatient();
    await token(patient, id);
    provider.config.enabled = false;
    try {
      await reconcile();
      expect((await stored(id)).endReason).toBe('feature_disabled');
      expect(await roomExists(id)).toBe(false);
      expect((await call(patient, 'GET', 'incoming')).data).toEqual({ enabled: false, calls: [] });
      expect((await call(doctor, 'POST', `conversations/${conversationId}`)).code).toBe(
        'MEETING_NOT_CONFIGURED',
      );
    } finally {
      provider.config.enabled = true;
    }
  });
});
