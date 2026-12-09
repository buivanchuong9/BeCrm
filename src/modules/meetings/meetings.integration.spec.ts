/**
 * HTTP-level tests of video meetings against a real PostgreSQL, Redis and LiveKit server.
 *
 * Opt in with MEETING_TEST_DATABASE_URL (a throwaway database with migrations
 * applied, on this machine only), MEETING_TEST_REDIS_URL, MEETING_TEST_LIVEKIT_URL
 * (ws://, on this machine), MEETING_TEST_LIVEKIT_API_KEY and
 * MEETING_TEST_LIVEKIT_API_SECRET. DATABASE_URL is deliberately not read, so this
 * suite cannot land on a configured database by accident.
 *
 * MEETING_TESTS_REQUIRED=1 (set by CI) turns a missing variable into a failure,
 * so these authorization and lifecycle tests cannot be skipped unnoticed.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- the app is imported per boot */
import { createHash, generateKeyPairSync, randomUUID } from 'crypto';
import type { INestApplication } from '@nestjs/common';
import { AppointmentMode, AppointmentStatus, PrismaClient, UserRole } from '@prisma/client';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';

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

describeLive('video meetings', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: DATABASE_URL || 'postgresql://x@localhost:1/x' } },
  });
  const rooms = new RoomServiceClient(LIVEKIT_HTTP || 'http://127.0.0.1:1', API_KEY, API_SECRET);
  let app: INestApplication;
  let url: string;
  let sign: (actor: Actor) => string;
  let reconcile: () => Promise<void>;
  let clearRateLimits: () => void;
  // The adapter the application itself uses, so a test can interleave with its calls.
  let provider: {
    ensureRoom: (name: string) => Promise<void>;
    closeRoom: (name: string) => Promise<void>;
    removeParticipant: (room: string, identity: string) => Promise<void>;
    setMediaAccess: (room: string, identity: string, allowed: boolean) => Promise<void>;
    listIdentities: (room: string) => Promise<string[]>;
    issueToken: (room: string, identity: string, ttl: number) => Promise<string>;
    config: { enabled: boolean };
  };
  let org: { id: string; locationId: string };
  let otherOrg: { id: string; locationId: string };
  const people = {} as Record<
    | 'patient'
    | 'otherPatient'
    | 'doctor'
    | 'otherDoctor'
    | 'nurse'
    | 'medicalAdmin'
    | 'reception'
    | 'foreignDoctor'
    | 'superAdmin'
    | 'superDoctor',
    Actor
  >;
  let patientId: string;
  let otherPatientId: string;

  async function organization() {
    const code = `MEET-${randomUUID().slice(0, 8)}`;
    const created = await prisma.organization.create({ data: { code, name: code } });
    const location = await prisma.clinicLocation.create({
      data: { organizationId: created.id, code, name: code },
    });
    return { id: created.id, locationId: location.id };
  }

  async function actor(
    role: UserRole,
    organizationId: string,
    portal: 'user' | 'admin',
  ): Promise<Actor> {
    const user = await prisma.user.create({
      data: {
        email: `${role}-${randomUUID()}@meet.test`,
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

  async function patientRecord(user: Actor, organizationId: string): Promise<string> {
    const patient = await prisma.patient.create({
      data: {
        organizationId,
        userId: user.id,
        code: `P-${randomUUID().slice(0, 8)}`,
        name: 'Synthetic Patient',
        dob: new Date('1990-01-01'),
        phone: '0000000000',
      },
    });
    return patient.id;
  }

  async function appointment(
    options: {
      mode?: AppointmentMode;
      status?: AppointmentStatus;
      inMinutes?: number;
      patient?: string;
      doctor?: Actor;
    } = {},
  ): Promise<string> {
    const startAt = new Date(Date.now() + (options.inMinutes ?? 0) * 60_000);
    const created = await prisma.appointment.create({
      data: {
        organizationId: org.id,
        clinicLocationId: org.locationId,
        patientId: options.patient ?? patientId,
        doctorId: (options.doctor ?? people.doctor).id,
        department: 'derma',
        mode: options.mode ?? 'video',
        status: options.status ?? 'upcoming',
        startAt,
        endAt: new Date(startAt.getTime() + 30 * 60_000),
      },
    });
    return created.id;
  }

  async function call(who: Actor, method: string, path: string, origin?: string, body?: unknown) {
    const res = await fetch(`${url}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        Authorization: `Bearer ${sign(who)}`,
        Origin: origin ?? (who.portal === 'user' ? USER_ORIGIN : ADMIN_ORIGIN),
      },
    });
    const json = (await res.json()) as { code?: string; data?: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
    return { status: res.status, code: json.code, data: json.data };
  }

  const status = (who: Actor, id: string) =>
    call(who, 'GET', `/meetings/${who.portal === 'user' ? 'my' : 'staff'}/appointments/${id}`);
  const start = (who: Actor, id: string) => call(who, 'POST', `/meetings/staff/appointments/${id}`);
  const join = (who: Actor, id: string) =>
    call(who, 'POST', `/meetings/${who.portal === 'user' ? 'my' : 'staff'}/${id}/access-tokens`);

  async function consent(patient: string, granted: boolean) {
    await prisma.consent.upsert({
      where: { patientId_type: { patientId: patient, type: 'telemedicine' } },
      create: { patientId: patient, type: 'telemedicine', granted, policyVersion: 'test' },
      update: { granted, withdrawnAt: granted ? null : new Date() },
    });
  }

  /** What the LiveKit server itself says about a credential. */
  const livekitAccepts = async (token: string) =>
    (await fetch(`${LIVEKIT_HTTP}/rtc/validate?access_token=${token}`)).status;

  async function webhook(event: Record<string, unknown>, secret = API_SECRET) {
    const body = JSON.stringify(event);
    const token = new AccessToken(API_KEY, secret);
    token.sha256 = createHash('sha256').update(body).digest('base64');
    const res = await fetch(`${url}/meeting-provider/webhooks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/webhook+json',
        Authorization: await token.toJwt(),
      },
      body,
    });
    return res.status;
  }

  const audits = (resourceId: string) =>
    prisma.auditEvent.findMany({ where: { resourceId }, orderBy: { occurredAt: 'asc' } });

  beforeAll(async () => {
    Object.assign(process.env, testEnv());
    await jest.isolateModulesAsync(async () => {
      const { NestFactory } = require('@nestjs/core');
      const { JwtService } = require('@nestjs/jwt');
      const { AppModule } = require('../../app.module');
      const { configureApp } = require('../../bootstrap');
      const { MeetingService } = require('./meeting.service');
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
            email: 'test@meet.test',
            displayName: 'Test',
            portal: who.portal,
            memberships: who.memberships,
          },
          { privateKey: keys.privateKey, algorithm: 'RS256', expiresIn: 600 },
        );
      const service = app.get(MeetingService);
      reconcile = () => service.reconcile();
      const limits = app.get(require('@nestjs/throttler').ThrottlerStorage);
      clearRateLimits = () => limits.storage.clear();
      provider = app.get(require('./video-provider').VIDEO_PROVIDER);
    });

    // The one permission the consent test needs; a seeded database already has it.
    await prisma.permission.upsert({
      where: { code: 'consent.manage.self' },
      create: { code: 'consent.manage.self', description: 'consent.manage.self' },
      update: {},
    });
    await prisma.rolePermission.upsert({
      where: { role_permissionCode: { role: 'patient', permissionCode: 'consent.manage.self' } },
      create: { role: 'patient', permissionCode: 'consent.manage.self' },
      update: {},
    });

    org = await organization();
    otherOrg = await organization();
    people.nurse = await actor('nurse', org.id, 'admin');
    people.medicalAdmin = await actor('medical_administrator', org.id, 'admin');
    people.reception = await actor('receptionist', org.id, 'admin');
    people.foreignDoctor = await actor('doctor', otherOrg.id, 'admin');
    people.superAdmin = await actor('super_administrator', org.id, 'admin');
    // The appointment's own doctor who also administers the platform.
    people.superDoctor = await actor('doctor', org.id, 'admin');
    await prisma.userMembership.create({
      data: {
        userId: people.superDoctor.id,
        organizationId: org.id,
        role: 'super_administrator',
      },
    });
    people.superDoctor.memberships.push({
      ...people.superDoctor.memberships[0],
      role: 'super_administrator',
    });
  });

  // Fresh per test: the database forbids overlapping bookings and each account is rate limited.
  beforeEach(async () => {
    // Every request here comes from one address, which the per-address limits would count.
    clearRateLimits();
    people.patient = await actor('patient', org.id, 'user');
    people.otherPatient = await actor('patient', org.id, 'user');
    people.doctor = await actor('doctor', org.id, 'admin');
    people.otherDoctor = await actor('doctor', org.id, 'admin');
    patientId = await patientRecord(people.patient, org.id);
    otherPatientId = await patientRecord(people.otherPatient, org.id);
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  it('runs a call from start to end, with the consent gate and an audit trail', async () => {
    const id = await appointment();
    const before = await status(people.patient, id);
    expect(before.data).toMatchObject({ role: 'patient', meeting: null, consentRequired: true });

    const started = await start(people.doctor, id);
    expect(started.status).toBe(200);
    expect(started.data.status).toBe('in_progress');
    const meetingId = started.data.id;
    expect((await start(people.doctor, id)).data.id).toBe(meetingId);
    const notified = await prisma.notification.findMany({
      where: { recipientId: people.patient.id, event: 'meeting.started' },
    });
    expect(notified).toHaveLength(1);

    const noConsent = await join(people.patient, meetingId);
    expect(noConsent).toMatchObject({ status: 403, code: 'MEETING_CONSENT_REQUIRED' });
    await consent(patientId, true);

    const doctor = await join(people.doctor, meetingId);
    const patient = await join(people.patient, meetingId);
    expect([doctor.status, patient.status]).toEqual([200, 200]);
    expect(patient.data.url).toBe(LIVEKIT_URL);
    expect(patient.data.identity).not.toBe(doctor.data.identity);
    expect(patient.data.identity).not.toContain(people.patient.id);
    expect(await livekitAccepts(doctor.data.token)).toBe(200);
    expect(await livekitAccepts(patient.data.token)).toBe(200);
    expect(JSON.stringify(patient.data)).not.toContain(API_SECRET);

    const stored = await prisma.meeting.findUniqueOrThrow({ where: { id: meetingId } });
    const [room] = await rooms.listRooms([stored.providerRoomName]);
    expect(room.maxParticipants).toBe(5);
    expect(stored.providerRoomName).not.toContain(id);

    // Only the doctor ends it, and the patient route for that does not exist.
    expect((await call(people.patient, 'POST', `/meetings/my/${meetingId}/end`)).status).toBe(404);
    const crossPortal = await call(
      people.patient,
      'POST',
      `/meetings/staff/${meetingId}/end`,
      USER_ORIGIN,
    );
    expect(crossPortal.status).toBe(403);

    await call(people.patient, 'POST', `/meetings/my/${meetingId}/leave`);
    expect((await status(people.patient, id)).data.meeting.status).toBe('in_progress');

    const ended = await call(people.doctor, 'POST', `/meetings/staff/${meetingId}/end`);
    expect(ended.data).toMatchObject({ status: 'completed', endReason: 'host_ended' });
    expect(await rooms.listRooms([stored.providerRoomName])).toHaveLength(0);
    expect(await join(people.patient, meetingId)).toMatchObject({
      status: 409,
      code: 'MEETING_ENDED',
    });
    expect((await join(people.doctor, meetingId)).code).toBe('MEETING_ENDED');

    const actions = (await audits(meetingId)).map((row) => row.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'meeting.start',
        'meeting.join_refused',
        'meeting.join_token',
        'meeting.leave',
        'meeting.end',
      ]),
    );
    expect(JSON.stringify(await audits(meetingId))).not.toContain(patient.data.token);
    expect(
      await prisma.idempotencyRecord.count({ where: { route: { contains: 'meetings' } } }),
    ).toBe(0);
  });

  it.each(['otherDoctor', 'nurse', 'medicalAdmin', 'reception', 'foreignDoctor'] as const)(
    'refuses %s',
    async (who) => {
      const id = await appointment();
      const meetingId = (await start(people.doctor, id)).data.id;

      for (const response of [
        await status(people[who], id),
        await start(people[who], id),
        await join(people[who], meetingId),
        await call(people[who], 'POST', `/meetings/staff/${meetingId}/end`),
      ]) {
        expect(response.status).toBe(404);
      }
      const denied = (await audits(id)).filter((row) => row.action === 'meeting.access_denied');
      expect(denied.length).toBeGreaterThan(0);
    },
  );

  it('refuses a platform administrator, even as the appointment doctor', async () => {
    const own = await appointment({ doctor: people.superDoctor });
    expect((await start(people.superDoctor, own)).status).toBe(403);
    expect((await status(people.superDoctor, own)).status).toBe(403);
    expect((await status(people.superAdmin, own)).status).toBe(403);
  });

  it('keeps a patient to their own appointment whatever id is sent', async () => {
    const mine = await appointment();
    const theirs = await appointment({ patient: otherPatientId, doctor: people.otherDoctor });
    await consent(patientId, true);
    await consent(otherPatientId, true);
    const theirMeeting = (await start(people.otherDoctor, theirs)).data.id;

    expect((await status(people.patient, mine)).status).toBe(200);
    expect((await status(people.patient, theirs)).status).toBe(404);
    expect((await join(people.patient, theirMeeting)).status).toBe(404);
    expect((await call(people.patient, 'POST', `/meetings/my/${theirMeeting}/leave`)).status).toBe(
      404,
    );
    expect((await join(people.patient, randomUUID())).status).toBe(404);
    expect((await join(people.patient, 'not-a-uuid')).status).toBe(400);
    // Starting is not a patient action, on either path.
    expect((await call(people.patient, 'POST', `/meetings/my/appointments/${mine}`)).status).toBe(
      404,
    );
    expect(
      (await call(people.patient, 'POST', `/meetings/staff/appointments/${mine}`, USER_ORIGIN))
        .status,
    ).toBe(403);
  });

  it.each([
    ['an in-person visit', { mode: 'in_person' as const }],
    ['a cancelled appointment', { status: 'cancelled' as const }],
    ['a finished appointment', { status: 'done' as const }],
    ['a pending request', { status: 'pending' as const }],
    ['an appointment tomorrow', { inMinutes: 24 * 60 }],
    ['an appointment hours ago', { inMinutes: -180 }],
  ])('does not open a call for %s', async (_name, options) => {
    const id = await appointment(options);
    expect(await start(people.doctor, id)).toMatchObject({
      status: 409,
      code: 'MEETING_NOT_AVAILABLE',
    });
  });

  it('opens a single call when started twice at once', async () => {
    const id = await appointment();
    const results = await Promise.all([1, 2, 3].map(() => start(people.doctor, id)));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(new Set(results.map((r) => r.data.id)).size).toBe(1);
    expect(await prisma.meeting.count({ where: { appointmentId: id } })).toBe(1);
  });

  it('stops issuing tokens and ends the call when the appointment is cancelled', async () => {
    const id = await appointment();
    await consent(patientId, true);
    const meetingId = (await start(people.doctor, id)).data.id;
    await prisma.appointment.update({ where: { id }, data: { status: 'cancelled' } });

    expect((await join(people.patient, meetingId)).code).toBe('MEETING_NOT_AVAILABLE');
    await reconcile();

    const meeting = await prisma.meeting.findUniqueOrThrow({ where: { id: meetingId } });
    expect(meeting).toMatchObject({ status: 'cancelled', endReason: 'appointment_changed' });
    expect(meeting.roomClosedAt).not.toBeNull();
    expect(await rooms.listRooms([meeting.providerRoomName])).toHaveLength(0);
  });

  it('cuts off a doctor whose membership ends, without waiting for the session to expire', async () => {
    const leaving = await actor('doctor', org.id, 'admin');
    const id = await appointment({ doctor: leaving });
    const meetingId = (await start(leaving, id)).data.id;
    await prisma.userMembership.updateMany({
      where: { userId: leaving.id },
      data: { status: 'revoked' },
    });

    expect((await join(leaving, meetingId)).status).toBe(404);
    await reconcile();
    const meeting = await prisma.meeting.findUniqueOrThrow({ where: { id: meetingId } });
    expect(meeting.endReason).toBe('access_revoked');
  });

  it('withdrawing consent blocks the next join', async () => {
    const id = await appointment();
    await consent(patientId, true);
    const meetingId = (await start(people.doctor, id)).data.id;
    await consent(patientId, false);
    expect((await join(people.patient, meetingId)).code).toBe('MEETING_CONSENT_REQUIRED');
  });

  it('lets a patient give the same consent again after withdrawing it', async () => {
    const send = (path: string, body: unknown) =>
      fetch(`${url}/patients/${patientId}/${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sign(people.patient)}`,
          Origin: USER_ORIGIN,
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
        },
        body: JSON.stringify(body),
      });
    const grant = () => send('consent-grants', { type: 'telemedicine', policyVersion: 'v1' });
    const withdraw = async () => {
      const { version } = await prisma.consent.findUniqueOrThrow({
        where: { patientId_type: { patientId, type: 'telemedicine' } },
      });
      return send('consent-withdrawals', { type: 'telemedicine', reason: 'test', version });
    };

    for (const step of [grant, withdraw, grant, withdraw, grant]) {
      expect((await step()).status).toBeLessThan(300);
    }
  });

  it('has LiveKit reject an expired or tampered token', async () => {
    const expired = new AccessToken(API_KEY, API_SECRET, { identity: 'x', ttl: -120 });
    expired.addGrant({ roomJoin: true, room: 'mtg-any' });
    expect(await livekitAccepts(await expired.toJwt())).toBe(401);

    const id = await appointment();
    const meetingId = (await start(people.doctor, id)).data.id;
    const { token } = (await join(people.doctor, meetingId)).data;
    expect(await livekitAccepts(`${token.slice(0, -4)}AAAA`)).toBe(401);
  });

  it('records presence from signed webhooks only, once, and in order', async () => {
    const id = await appointment();
    const meetingId = (await start(people.doctor, id)).data.id;
    const meeting = await prisma.meeting.findUniqueOrThrow({
      where: { id: meetingId },
      include: { participants: true },
    });
    const seat = meeting.participants.find((p) => p.role === 'patient')!;
    const read = () => prisma.meetingParticipant.findUniqueOrThrow({ where: { id: seat.id } });
    const now = Math.floor(Date.now() / 1000);
    const event = (type: string, sid: string, at: number, eventId = `EV_${randomUUID()}`) => ({
      id: eventId,
      event: type,
      createdAt: String(at),
      room: { name: meeting.providerRoomName },
      participant: { identity: seat.id, sid },
    });

    expect(await webhook(event('participant_joined', 'PA_1', now), 'x'.repeat(48))).toBe(403);
    expect((await read()).state).toBe('authorized');

    const first = event('participant_joined', 'PA_1', now);
    expect(await webhook(first)).toBe(200);
    expect(await webhook(first)).toBe(200);
    expect((await read()).state).toBe('joined');

    // A second connection replaces the first; the first one's late goodbye is ignored.
    await webhook(event('participant_joined', 'PA_2', now + 5));
    await webhook(event('participant_left', 'PA_1', now + 6));
    expect((await read()).state).toBe('joined');
    await webhook(event('participant_left', 'PA_2', now + 7));
    await webhook(event('participant_joined', 'PA_1', now));
    expect((await read()).state).toBe('left');

    const presence = (await audits(meetingId)).filter((r) =>
      r.action.startsWith('meeting.participant_'),
    );
    expect(presence.map((r) => r.action)).toEqual([
      'meeting.participant_joined',
      'meeting.participant_joined',
      'meeting.participant_left',
    ]);
  });

  it('refuses an unsigned or wrongly typed webhook', async () => {
    const unsigned = await fetch(`${url}/meeting-provider/webhooks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/webhook+json' },
      body: '{}',
    });
    expect(unsigned.status).toBe(403);
    const json = await fetch(`${url}/meeting-provider/webhooks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(json.status).toBe(415);
  });

  /** A running call that the patient has consented to. */
  async function openCall() {
    const appointmentId = await appointment();
    await consent(patientId, true);
    const started = await start(people.doctor, appointmentId);
    expect(started).toMatchObject({ status: 200 });
    const meetingId: string = started.data.id;
    return { appointmentId, meetingId };
  }
  const stored = (id: string) => prisma.meeting.findUniqueOrThrow({ where: { id } });
  const roomsOf = async (id: string) =>
    (await rooms.listRooms([(await stored(id)).providerRoomName])).length;
  const end = (id: string) => call(people.doctor, 'POST', `/meetings/staff/${id}/end`);
  const endAudits = async (id: string) =>
    (await audits(id)).filter((row) => row.action === 'meeting.end');

  /** The call is over on all sides, once, and the old credential opens nothing. */
  async function expectShut(id: string, reason: string, ...tokens: string[]) {
    expect(await stored(id)).toMatchObject({ endReason: reason });
    expect((await stored(id)).roomClosedAt).not.toBeNull();
    expect(await roomsOf(id)).toBe(0);
    for (const token of tokens) expect(await livekitAccepts(token)).not.toBe(200);
    await reconcile();
    const ended = await endAudits(id);
    expect(ended).toHaveLength(1);
    expect(ended[0]).toMatchObject({ reason, patientId });
  }

  it('ends a running call when the patient withdraws consent', async () => {
    const { meetingId } = await openCall();
    const doctor = (await join(people.doctor, meetingId)).data.token;
    const patient = (await join(people.patient, meetingId)).data.token;

    await consent(patientId, false);
    await reconcile();

    await expectShut(meetingId, 'consent_withdrawn', doctor, patient);
    expect((await join(people.patient, meetingId)).code).toBe('MEETING_ENDED');
    expect((await join(people.doctor, meetingId)).code).toBe('MEETING_ENDED');
  });

  it('keeps a call open for a patient who has not agreed yet', async () => {
    const id = await appointment();
    await consent(patientId, false);
    // Withdrawn long ago, not during this call.
    await prisma.consent.update({
      where: { patientId_type: { patientId, type: 'telemedicine' } },
      data: { withdrawnAt: new Date(Date.now() - 60_000) },
    });
    const meetingId = (await start(people.doctor, id)).data.id;

    await reconcile();

    expect((await stored(meetingId)).status).toBe('in_progress');
  });

  it('ends a running call when the appointment is marked done', async () => {
    const { appointmentId, meetingId } = await openCall();
    const token = (await join(people.patient, meetingId)).data.token;

    await prisma.appointment.update({ where: { id: appointmentId }, data: { status: 'done' } });
    await reconcile();

    expect((await stored(meetingId)).status).toBe('completed');
    await expectShut(meetingId, 'appointment_completed', token);
    expect((await join(people.patient, meetingId)).code).toBe('MEETING_ENDED');
  });

  it.each(['ensureRoom', 'issueToken'] as const)(
    'gives no token when the call ends during %s',
    async (step) => {
      const { meetingId } = await openCall();
      const target = provider as unknown as Record<
        string,
        (...args: unknown[]) => Promise<unknown>
      >;
      const original = target[step];
      target[step] = async (...args) => {
        target[step] = original;
        // The doctor hangs up while this credential is being made.
        if (step === 'ensureRoom') expect((await end(meetingId)).status).toBe(200);
        const result = await original.apply(provider, args);
        if (step === 'issueToken') expect((await end(meetingId)).status).toBe(200);
        return result;
      };

      const response = await join(people.patient, meetingId);

      expect(response).toMatchObject({ status: 409, code: 'MEETING_ENDED' });
      expect(response.data?.token).toBeUndefined();
      expect(await roomsOf(meetingId)).toBe(0);
      expect(await stored(meetingId)).toMatchObject({
        status: 'completed',
        endReason: 'host_ended',
      });
      const actions = (await audits(meetingId)).map((row) => row.action);
      expect(actions).not.toContain('meeting.join_token');
    },
  );

  it('closes again a room that comes back after the call ended', async () => {
    const { meetingId } = await openCall();
    await end(meetingId);
    await rooms.createRoom({ name: (await stored(meetingId)).providerRoomName });

    await reconcile();

    expect(await roomsOf(meetingId)).toBe(0);
  });

  it('retries a room the media server failed to close', async () => {
    const { meetingId } = await openCall();
    await join(people.doctor, meetingId);
    const original = provider.closeRoom;
    provider.closeRoom = async () => {
      throw new Error('LiveKit is down');
    };
    try {
      expect((await end(meetingId)).data.status).toBe('completed');
      await reconcile();
      expect((await stored(meetingId)).roomClosedAt).toBeNull();
    } finally {
      provider.closeRoom = original;
    }

    await reconcile();

    expect((await stored(meetingId)).roomClosedAt).not.toBeNull();
    expect(await roomsOf(meetingId)).toBe(0);
  });

  it('shuts running calls when the feature is switched off', async () => {
    const { appointmentId, meetingId } = await openCall();
    const token = (await join(people.patient, meetingId)).data.token;
    // Another day, so the two bookings do not overlap.
    const fresh = await appointment({ inMinutes: 24 * 60 });
    provider.config.enabled = false;
    try {
      expect(await join(people.patient, meetingId)).toMatchObject({
        status: 503,
        code: 'MEETING_NOT_CONFIGURED',
      });
      expect((await start(people.doctor, fresh)).code).toBe('MEETING_NOT_CONFIGURED');
      expect((await status(people.patient, appointmentId)).data.unavailableReason).toBe('disabled');
      expect(await webhook({ id: `EV_${randomUUID()}`, event: 'room_started' })).toBe(200);

      await reconcile();

      await expectShut(meetingId, 'feature_disabled', token);
    } finally {
      provider.config.enabled = true;
    }
  });

  it('records who was refused, and for which patient', async () => {
    const { appointmentId, meetingId } = await openCall();
    const unknown = randomUUID();
    const denials = (actorId: string) =>
      prisma.auditEvent.findMany({
        where: { actorId, action: 'meeting.access_denied' },
        orderBy: { occurredAt: 'asc' },
      });

    expect((await status(people.superAdmin, appointmentId)).status).toBe(403);
    // A platform-only account is stopped by the platform guard, before the module.
    expect((await join(people.superAdmin, meetingId)).status).toBe(403);
    expect(
      (await call(people.patient, 'POST', `/meetings/staff/${meetingId}/end`, USER_ORIGIN)).code,
    ).toBe('PORTAL_MISMATCH');
    expect((await join(people.otherDoctor, meetingId)).status).toBe(404);
    expect((await join(people.patient, unknown)).status).toBe(404);

    const bySuper = (await denials(people.superAdmin.id)).slice(-2);
    expect(bySuper).toEqual([
      expect.objectContaining({
        resourceType: 'appointment',
        resourceId: appointmentId,
        patientId,
        reason: 'AUTH_FORBIDDEN',
        result: 'denied',
      }),
      expect.objectContaining({ patientId, afterRedacted: { meetingId } }),
    ]);
    expect(await denials(people.otherDoctor.id)).toEqual([
      expect.objectContaining({
        resourceId: appointmentId,
        patientId,
        reason: 'not_a_participant',
        afterRedacted: { meetingId },
      }),
    ]);
    expect(await denials(people.patient.id)).toEqual([
      expect.objectContaining({ patientId, reason: 'PORTAL_MISMATCH' }),
      expect.objectContaining({
        resourceType: 'meeting',
        resourceId: unknown,
        patientId: null,
        reason: 'not_found',
      }),
    ]);
    const rows = JSON.stringify(await denials(people.superAdmin.id));
    expect(rows).not.toContain('Synthetic Patient');
    expect(rows).not.toContain('eyJ');
  });

  it('puts the patient and appointment on presence events, and records a late join', async () => {
    const { appointmentId, meetingId } = await openCall();
    const meeting = await prisma.meeting.findUniqueOrThrow({
      where: { id: meetingId },
      include: { participants: true },
    });
    const seat = meeting.participants.find((p) => p.role === 'patient')!;
    const joined = (sid: string, at: number) => ({
      id: `EV_${randomUUID()}`,
      event: 'participant_joined',
      createdAt: String(at),
      room: { name: meeting.providerRoomName },
      participant: { identity: seat.id, sid },
    });
    const now = Math.floor(Date.now() / 1000);

    await webhook(joined('PA_1', now));
    await end(meetingId);
    await webhook(joined('PA_2', now + 5));

    const rows = (await audits(meetingId)).filter((row) => row.actorId === people.patient.id);
    expect(rows.map((row) => row.action)).toEqual([
      'meeting.participant_joined',
      'meeting.join_refused',
      'meeting.participant_joined',
    ]);
    for (const row of rows) {
      expect(row).toMatchObject({ patientId, afterRedacted: { appointmentId } });
    }
  });

  describe('group calls', () => {
    /** A doctor or nurse of the clinic, by default one who already looks after the patient. */
    async function staff(
      role: UserRole = 'doctor',
      options: { related?: boolean; organizationId?: string } = {},
    ): Promise<Actor> {
      const who = await actor(role, options.organizationId ?? org.id, 'admin');
      if (options.related !== false) {
        await prisma.patientCareTeamMember.create({
          data: { patientId, userId: who.id, relationship: 'assigned_doctor' },
        });
      }
      return who;
    }

    const groupConsent = (policyVersion = 'telemedicine-v2') =>
      prisma.consent.upsert({
        where: { patientId_type: { patientId, type: 'telemedicine' } },
        create: { patientId, type: 'telemedicine', granted: true, policyVersion },
        update: { granted: true, withdrawnAt: null, policyVersion },
      });

    const invite = (host: Actor, meetingId: string, userId: string) =>
      call(host, 'POST', `/meetings/staff/${meetingId}/participants`, undefined, { userId });
    const remove = (host: Actor, meetingId: string, participantId: string) =>
      call(host, 'DELETE', `/meetings/staff/${meetingId}/participants/${participantId}`);
    const seats = (meetingId: string) =>
      prisma.meetingParticipant.count({ where: { meetingId, removedAt: null } });

    /** A running call with the patient's group consent and `guests` colleagues seated. */
    async function groupCall(guests = 0) {
      const appointmentId = await appointment();
      await groupConsent();
      const started = await start(people.doctor, appointmentId);
      expect(started).toMatchObject({ status: 200 });
      const meetingId: string = started.data.id;
      const invited: Array<Actor & { seat: string }> = [];
      for (let i = 0; i < guests; i += 1) {
        const who = await staff(i % 2 ? 'nurse' : 'doctor');
        const res = await invite(people.doctor, meetingId, who.id);
        expect(res.status).toBe(200);
        invited.push({ ...who, seat: res.data.identity });
      }
      return { appointmentId, meetingId, guests: invited };
    }

    it.each([2, 3, 4, 5])('admits a call of %i, each with an own identity', async (size) => {
      const { appointmentId, meetingId, guests } = await groupCall(size - 2);

      const everyone = [people.doctor, people.patient, ...guests];
      const tokens = await Promise.all(everyone.map((who) => join(who, meetingId)));

      expect(tokens.map((t) => t.status)).toEqual(everyone.map(() => 200));
      expect(new Set(tokens.map((t) => t.data.identity)).size).toBe(size);
      for (const t of tokens) expect(await livekitAccepts(t.data.token)).toBe(200);
      const { providerRoomName } = await stored(meetingId);
      for (const t of tokens) {
        const claims = JSON.parse(Buffer.from(t.data.token.split('.')[1], 'base64url').toString());
        expect(claims.video.room).toBe(providerRoomName);
        expect(claims.sub).toBe(t.data.identity);
      }
      // The patient sees who is in the call with them, by name.
      const view = (await status(people.patient, appointmentId)).data;
      expect(view.participants).toHaveLength(size);
      expect(view.participants.map((p: { role: string }) => p.role).sort()).toEqual(
        ['host', 'patient', ...Array(size - 2).fill('clinician')].sort(),
      );
      expect(JSON.stringify(view.participants)).not.toContain(people.doctor.id);
    });

    it('refuses a sixth person', async () => {
      const { meetingId } = await groupCall(3);
      const sixth = await staff();

      expect(await invite(people.doctor, meetingId, sixth.id)).toMatchObject({
        status: 409,
        code: 'MEETING_FULL',
      });
      expect((await join(sixth, meetingId)).status).toBe(404);
      expect(await seats(meetingId)).toBe(5);
      const refused = (await audits(meetingId)).filter(
        (r) => r.action === 'meeting.invite_refused',
      );
      expect(refused).toEqual([
        expect.objectContaining({ reason: 'meeting_full', patientId, result: 'denied' }),
      ]);
    });

    it('seats only one of two people invited at once into the last place', async () => {
      const { meetingId } = await groupCall(2);
      const pair = [await staff(), await staff()];

      const results = await Promise.all(pair.map((w) => invite(people.doctor, meetingId, w.id)));

      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await seats(meetingId)).toBe(5);
      const joins = await Promise.all(pair.map((w) => join(w, meetingId)));
      expect(joins.map((r) => r.status).sort()).toEqual([200, 404]);
    });

    it('never exceeds five under many invitations at once', async () => {
      const { meetingId } = await groupCall(0);
      const crowd = [];
      for (let i = 0; i < 8; i += 1) crowd.push(await staff());

      const results = await Promise.all(crowd.map((w) => invite(people.doctor, meetingId, w.id)));

      expect(results.filter((r) => r.status === 200)).toHaveLength(3);
      expect(results.filter((r) => r.code === 'MEETING_FULL')).toHaveLength(5);
      expect(await seats(meetingId)).toBe(5);
    });

    it('gives one seat however often someone is invited', async () => {
      const { meetingId } = await groupCall(0);
      const who = await staff();

      const results = await Promise.all(
        [1, 2, 3].map(() => invite(people.doctor, meetingId, who.id)),
      );

      expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
      expect(new Set(results.map((r) => r.data.identity)).size).toBe(1);
      expect(await seats(meetingId)).toBe(3);
    });

    it('invites only a doctor or nurse who looks after this patient', async () => {
      const { meetingId } = await groupCall(0);
      const fine = await staff('nurse');
      const refused: Record<string, string> = {
        unrelatedDoctor: (await staff('doctor', { related: false })).id,
        receptionist: (await staff('receptionist')).id,
        medicalAdministrator: (await staff('medical_administrator')).id,
        otherClinic: (await staff('doctor', { organizationId: otherOrg.id })).id,
        anotherPatient: people.otherPatient.id,
        thePatient: people.patient.id,
        theHost: people.doctor.id,
        nobody: randomUUID(),
      };
      const platform = await staff();
      await prisma.userMembership.create({
        data: { userId: platform.id, organizationId: org.id, role: 'super_administrator' },
      });
      refused.platformAdmin = platform.id;

      const candidates = await call(
        people.doctor,
        'GET',
        `/meetings/staff/${meetingId}/candidates`,
      );
      expect(candidates.data.map((c: { userId: string }) => c.userId)).toEqual([fine.id]);

      for (const [who, userId] of Object.entries(refused)) {
        const res = await invite(people.doctor, meetingId, userId);
        expect([who, res.status]).toEqual([who, 404]);
      }
      expect((await invite(people.doctor, meetingId, 'not-a-uuid')).status).toBe(400);
      expect(await seats(meetingId)).toBe(2);
    });

    it('needs the patient to have agreed that others may be present', async () => {
      const appointmentId = await appointment();
      await groupConsent('telemedicine-v1');
      const meetingId = (await start(people.doctor, appointmentId)).data.id;
      const who = await staff();

      expect(await invite(people.doctor, meetingId, who.id)).toMatchObject({
        status: 409,
        code: 'MEETING_GROUP_CONSENT_REQUIRED',
      });
      // One-to-one still works on the earlier wording.
      expect((await join(people.patient, meetingId)).status).toBe(200);
      expect((await status(people.patient, appointmentId)).data).toMatchObject({
        consentRequired: false,
        groupConsentMissing: true,
      });
      expect((await status(people.doctor, appointmentId)).data.guestsAllowed).toBe(false);

      await groupConsent();

      expect((await invite(people.doctor, meetingId, who.id)).status).toBe(200);
      expect((await join(who, meetingId)).status).toBe(200);
    });

    it('keeps host actions to the host, whoever else is seated', async () => {
      const { appointmentId, meetingId, guests } = await groupCall(2);
      const [guest, other] = guests;
      const extra = await staff();

      const view = await status(guest, appointmentId);
      expect(view.data).toMatchObject({ role: 'clinician', patientId: null, guestsAllowed: false });
      for (const res of [
        await start(guest, appointmentId),
        await call(guest, 'POST', `/meetings/staff/${meetingId}/end`),
        await invite(guest, meetingId, extra.id),
        await remove(guest, meetingId, other.seat),
        await call(guest, 'GET', `/meetings/staff/${meetingId}/candidates`),
      ]) {
        expect(res).toMatchObject({ status: 403, code: 'AUTH_FORBIDDEN' });
      }
      expect(await seats(meetingId)).toBe(4);
      expect((await stored(meetingId)).status).toBe('in_progress');

      // The patient has no way to the staff routes, and none of their own.
      expect(
        (
          await call(
            people.patient,
            'POST',
            `/meetings/staff/${meetingId}/participants`,
            USER_ORIGIN,
            { userId: extra.id },
          )
        ).code,
      ).toBe('PORTAL_MISMATCH');
      expect(
        (await call(people.patient, 'POST', `/meetings/my/${meetingId}/participants`)).status,
      ).toBe(404);
      // A seat in one call opens no other.
      const elsewhere = await appointment({ inMinutes: 24 * 60 });
      expect((await status(guest, elsewhere)).status).toBe(404);
    });

    it('lists a running call for the people invited into it', async () => {
      const { appointmentId, meetingId, guests } = await groupCall(1);
      const list = (who: Actor) => call(who, 'GET', '/meetings/staff/invitations');

      expect((await list(guests[0])).data).toEqual([
        expect.objectContaining({ meetingId, appointmentId }),
      ]);
      expect((await list(people.otherDoctor)).data).toEqual([]);
      const bell = await prisma.notification.findMany({
        where: { recipientId: guests[0].id, event: 'meeting.invited' },
      });
      expect(bell).toHaveLength(1);
      expect(bell[0].message).not.toContain('Synthetic Patient');

      provider.config.enabled = false;
      try {
        expect((await list(guests[0])).data).toEqual([]);
      } finally {
        provider.config.enabled = true;
      }

      await end(meetingId);
      expect((await list(guests[0])).data).toEqual([]);
    });

    it('removes only the guest and keeps the room, so nobody else is interrupted', async () => {
      const { appointmentId, meetingId, guests } = await groupCall(2);
      const [gone, stays] = guests;
      const tokens = {
        host: (await join(people.doctor, meetingId)).data.token,
        patient: (await join(people.patient, meetingId)).data.token,
        stays: (await join(stays, meetingId)).data.token,
      };
      await join(gone, meetingId);
      const room = (await stored(meetingId)).providerRoomName;
      const kicked: Array<[string, string]> = [];
      const original = provider.removeParticipant;
      provider.removeParticipant = async (r, identity) => void kicked.push([r, identity]);
      let res;
      try {
        res = await remove(people.doctor, meetingId, gone.seat);
      } finally {
        provider.removeParticipant = original;
      }

      expect(res.status).toBe(200);
      expect(res.data.map((p: { identity: string }) => p.identity)).not.toContain(gone.seat);
      // Only that one identity is disconnected, from the room everyone is in.
      expect(kicked).toEqual([[room, gone.seat]]);
      const meeting = await stored(meetingId);
      expect(meeting.status).toBe('in_progress');
      expect(meeting.providerRoomName).toBe(room);
      expect(meeting.retiredRoomNames).toEqual([]);
      expect(await rooms.listRooms([room])).toHaveLength(1);
      // Everyone else's credential still opens the same room.
      for (const token of Object.values(tokens)) expect(await livekitAccepts(token)).toBe(200);
      // The removed guest gets nothing new, and no longer sees the call.
      expect((await join(gone, meetingId)).status).toBe(404);
      expect((await status(gone, appointmentId)).status).toBe(404);
      for (const who of [people.doctor, people.patient, stays]) {
        const again = await join(who, meetingId);
        expect(again.status).toBe(200);
        expect(
          JSON.parse(Buffer.from(again.data.token.split('.')[1], 'base64url').toString()).video
            .room,
        ).toBe(room);
      }
      expect((await audits(meetingId)).map((r) => r.action)).toContain(
        'meeting.participant_removed',
      );

      // Invited back: the same seat, in the same room.
      expect((await invite(people.doctor, meetingId, gone.id)).data.identity).toBe(gone.seat);
      expect((await join(gone, meetingId)).status).toBe(200);
      expect((await stored(meetingId)).providerRoomName).toBe(room);
    });

    it('disconnects a removed guest again when they get in with a credential they held', async () => {
      const { meetingId, guests } = await groupCall(2);
      const [gone] = guests;
      await join(gone, meetingId);
      await remove(people.doctor, meetingId, gone.seat);
      const room = (await stored(meetingId)).providerRoomName;
      const kicked: Array<[string, string]> = [];
      const original = provider.removeParticipant;
      provider.removeParticipant = async (r, identity) => void kicked.push([r, identity]);
      try {
        const event = {
          id: `EV_${randomUUID()}`,
          event: 'participant_joined',
          createdAt: String(Math.floor(Date.now() / 1000)),
          room: { name: room },
          participant: { identity: gone.seat, sid: 'PA_replay' },
        };
        expect(await webhook(event)).toBe(200);
        // The same delivery again is ignored; a new connection is a new event.
        expect(await webhook(event)).toBe(200);
        expect(
          await webhook({
            ...event,
            id: `EV_${randomUUID()}`,
            participant: { ...event.participant, sid: 'PA_replay2' },
          }),
        ).toBe(200);
      } finally {
        provider.removeParticipant = original;
      }

      expect(kicked).toEqual([
        [room, gone.seat],
        [room, gone.seat],
      ]);
      const seat = await prisma.meetingParticipant.findUniqueOrThrow({ where: { id: gone.seat } });
      expect(seat.state).not.toBe('joined');
      expect((await stored(meetingId)).providerRoomName).toBe(room);
      const refused = (await audits(meetingId)).filter((r) => r.reason === 'SEAT_REMOVED');
      expect(refused.length).toBeGreaterThan(0);
    });

    it('sweeps a removed guest that could not be disconnected at once', async () => {
      const { meetingId, guests } = await groupCall(1);
      await join(guests[0], meetingId);
      const room = (await stored(meetingId)).providerRoomName;
      const originals = {
        remove: provider.removeParticipant,
        list: provider.listIdentities,
      };
      provider.removeParticipant = async () => {
        throw new Error('LiveKit is down');
      };
      try {
        expect((await remove(people.doctor, meetingId, guests[0].seat)).status).toBe(200);
        // The seat is gone even though the disconnect failed.
        expect((await join(guests[0], meetingId)).status).toBe(404);
        const kicked: string[] = [];
        provider.listIdentities = async () => [guests[0].seat];
        provider.removeParticipant = async (r, identity) => {
          expect(r).toBe(room);
          kicked.push(identity);
        };
        await reconcile();
        expect(kicked).toEqual([guests[0].seat]);
      } finally {
        provider.removeParticipant = originals.remove;
        provider.listIdentities = originals.list;
      }
      expect((await stored(meetingId)).providerRoomName).toBe(room);
    });

    it('keeps the room when the removed guest never got a token', async () => {
      const { meetingId, guests } = await groupCall(1);
      const room = (await stored(meetingId)).providerRoomName;

      await remove(people.doctor, meetingId, guests[0].seat);

      expect((await stored(meetingId)).providerRoomName).toBe(room);
      expect(await seats(meetingId)).toBe(2);
    });

    describe('media rights are server-controlled', () => {
      /** Records every grant and withdrawal, and every disconnect, in order. */
      function spy(present: string[] = []) {
        const calls: string[] = [];
        const saved = {
          set: provider.setMediaAccess,
          remove: provider.removeParticipant,
          list: provider.listIdentities,
        };
        provider.setMediaAccess = async (_r, id, allowed) =>
          void calls.push(`${allowed ? 'grant' : 'withdraw'}:${id}`);
        provider.removeParticipant = async (_r, id) => void calls.push(`kick:${id}`);
        provider.listIdentities = async () => present;
        return {
          calls,
          restore: () => {
            provider.setMediaAccess = saved.set;
            provider.removeParticipant = saved.remove;
            provider.listIdentities = saved.list;
          },
        };
      }
      const claimsOf = (token: string) =>
        JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).video;
      const joinedEvent = (room: string, identity: string) => ({
        id: `EV_${randomUUID()}`,
        event: 'participant_joined',
        createdAt: String(Math.floor(Date.now() / 1000)),
        room: { name: room },
        participant: { identity, sid: `PA_${randomUUID().slice(0, 8)}` },
      });

      it('issues credentials that can neither publish nor subscribe', async () => {
        const { meetingId, guests } = await groupCall(1);
        for (const who of [people.doctor, people.patient, guests[0]]) {
          const video = claimsOf((await join(who, meetingId)).data.token);
          expect(video.canSubscribe).toBe(false);
          expect(video.canPublish).toBe(false);
          expect(video.canPublishData).toBe(false);
          expect(video.roomAdmin).toBeFalsy();
        }
      });

      it('admits a connected seat, after checking it', async () => {
        const { meetingId, guests } = await groupCall(1);
        const seat = guests[0].seat;
        const room = (await stored(meetingId)).providerRoomName;
        const probe = spy([seat]);
        try {
          const res = await call(guests[0], 'POST', `/meetings/staff/${meetingId}/admit`);
          expect(res.status).toBe(200);
          expect(probe.calls).toEqual([`grant:${seat}`]);
          // Someone else's seat, or a stranger, gets nothing.
          expect(
            (await call(people.otherDoctor, 'POST', `/meetings/staff/${meetingId}/admit`)).status,
          ).toBe(404);
          expect(
            (await call(people.foreignDoctor, 'POST', `/meetings/staff/${meetingId}/admit`)).status,
          ).toBe(404);
          expect(probe.calls).toEqual([`grant:${seat}`]);
        } finally {
          probe.restore();
        }
        expect((await stored(meetingId)).providerRoomName).toBe(room);
      });

      it('does not admit a seat that is not connected, or a removed one', async () => {
        const { meetingId, guests } = await groupCall(1);
        const seat = guests[0].seat;
        const probe = spy([]);
        try {
          const absent = await call(guests[0], 'POST', `/meetings/staff/${meetingId}/admit`);
          expect(absent.status).toBe(409);
          probe.calls.length = 0;
          await remove(people.doctor, meetingId, seat);
          probe.calls.length = 0;
          provider.listIdentities = async () => [seat];
          const gone = await call(guests[0], 'POST', `/meetings/staff/${meetingId}/admit`);
          expect(gone.status).toBe(404);
          expect(probe.calls.filter((c) => c.startsWith('grant'))).toEqual([]);
        } finally {
          probe.restore();
        }
      });

      it('withdraws media rights before disconnecting a removed guest', async () => {
        const { meetingId, guests } = await groupCall(1);
        const probe = spy([guests[0].seat]);
        try {
          await remove(people.doctor, meetingId, guests[0].seat);
          expect(probe.calls).toEqual([`withdraw:${guests[0].seat}`, `kick:${guests[0].seat}`]);
        } finally {
          probe.restore();
        }
      });

      it('admits an active seat that connects, and never a removed one, however often it returns', async () => {
        const { meetingId, guests } = await groupCall(2);
        const [gone, stays] = guests;
        await remove(people.doctor, meetingId, gone.seat);
        const room = (await stored(meetingId)).providerRoomName;
        const probe = spy();
        try {
          expect(await webhook(joinedEvent(room, stays.seat))).toBe(200);
          for (let attempt = 0; attempt < 4; attempt += 1) {
            expect(await webhook(joinedEvent(room, gone.seat))).toBe(200);
          }
          expect(probe.calls.filter((c) => c === `grant:${stays.seat}`)).toHaveLength(1);
          expect(probe.calls.filter((c) => c === `grant:${gone.seat}`)).toEqual([]);
          expect(probe.calls.filter((c) => c === `kick:${gone.seat}`)).toHaveLength(4);
        } finally {
          probe.restore();
        }
        expect((await stored(meetingId)).providerRoomName).toBe(room);
      });

      it('takes media back from a seat removed while it was being admitted', async () => {
        const { meetingId, guests } = await groupCall(1);
        const seat = guests[0].seat;
        const room = (await stored(meetingId)).providerRoomName;
        const probe = spy([seat]);
        const original = provider.setMediaAccess;
        provider.setMediaAccess = async (r, id, allowed) => {
          await original(r, id, allowed);
          // The removal commits while the grant is on its way.
          if (allowed) {
            await prisma.meetingParticipant.update({
              where: { id: seat },
              data: { removedAt: new Date() },
            });
          }
        };
        try {
          const res = await call(guests[0], 'POST', `/meetings/staff/${meetingId}/admit`);
          expect(res.status).toBe(404);
          expect(probe.calls).toEqual([`grant:${seat}`, `withdraw:${seat}`, `kick:${seat}`]);
        } finally {
          provider.setMediaAccess = original;
          probe.restore();
        }
        expect((await stored(meetingId)).providerRoomName).toBe(room);
      });

      it('does not admit anyone into a call that has ended', async () => {
        const { meetingId, guests } = await groupCall(1);
        const room = (await stored(meetingId)).providerRoomName;
        await end(meetingId);
        const probe = spy();
        try {
          expect(await webhook(joinedEvent(room, guests[0].seat))).toBe(200);
          expect(probe.calls.filter((c) => c.startsWith('grant'))).toEqual([]);
        } finally {
          probe.restore();
        }
      });
    });

    it('cannot remove the host or the patient', async () => {
      const { meetingId } = await groupCall(1);
      const fixed = await prisma.meetingParticipant.findMany({
        where: { meetingId, role: { in: ['host', 'patient'] } },
      });
      for (const seat of fixed) {
        expect((await remove(people.doctor, meetingId, seat.id)).status).toBe(404);
      }
      expect(await seats(meetingId)).toBe(3);
    });

    it('gives no token to a guest removed while it was being made', async () => {
      const { meetingId, guests } = await groupCall(1);
      const target = provider as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
      const original = target.issueToken;
      target.issueToken = async (...args) => {
        target.issueToken = original;
        const token = await original.apply(provider, args);
        expect((await remove(people.doctor, meetingId, guests[0].seat)).status).toBe(200);
        return token;
      };

      const res = await join(guests[0], meetingId);

      expect(res.status).toBe(404);
      expect(res.data?.token).toBeUndefined();
    });

    it('still hands out a working token when a guest is removed while it is being made', async () => {
      const { meetingId, guests } = await groupCall(1);
      await join(guests[0], meetingId);
      const target = provider as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
      const original = target.issueToken;
      target.issueToken = async (...args) => {
        target.issueToken = original;
        const token = await original.apply(provider, args);
        await remove(people.doctor, meetingId, guests[0].seat);
        return token;
      };

      const res = await join(people.patient, meetingId);

      expect(res.status).toBe(200);
      expect(await livekitAccepts(res.data.token)).toBe(200);
    });

    it('removes a guest who stops looking after the patient, and carries on', async () => {
      const { meetingId, guests } = await groupCall(2);
      const token = (await join(guests[0], meetingId)).data.token;
      await prisma.patientCareTeamMember.updateMany({
        where: { userId: guests[0].id },
        data: {
          startsAt: new Date(Date.now() - 60_000),
          endsAt: new Date(Date.now() - 1000),
        },
      });
      expect((await join(guests[0], meetingId)).status).toBe(404);

      await reconcile();
      await reconcile();

      expect((await stored(meetingId)).status).toBe('in_progress');
      expect(await seats(meetingId)).toBe(3);
      // LiveKit still accepts the credential already held; the seat is what is gone.
      expect((await join(guests[0], meetingId)).status).toBe(404);
      expect(token).toBeTruthy();
      const removals = (await audits(meetingId)).filter(
        (r) => r.action === 'meeting.participant_removed',
      );
      expect(removals).toEqual([expect.objectContaining({ reason: 'access_revoked' })]);
    });

    it('removes the guests when the consent no longer covers others, and keeps the call', async () => {
      const { meetingId, guests } = await groupCall(2);
      const token = (await join(guests[0], meetingId)).data.token;
      await groupConsent('telemedicine-v1');

      await reconcile();

      expect((await stored(meetingId)).status).toBe('in_progress');
      expect(await seats(meetingId)).toBe(2);
      expect((await join(guests[0], meetingId)).status).toBe(404);
      expect(token).toBeTruthy();
      expect((await join(people.patient, meetingId)).status).toBe(200);
    });

    it('goes on when the host leaves', async () => {
      const { meetingId, guests } = await groupCall(1);
      await join(people.doctor, meetingId);

      await call(people.doctor, 'POST', `/meetings/staff/${meetingId}/leave`);
      await reconcile();

      expect((await stored(meetingId)).status).toBe('in_progress');
      expect((await join(guests[0], meetingId)).status).toBe(200);
      expect((await join(people.patient, meetingId)).status).toBe(200);
    });

    it.each(['host_ended', 'consent_withdrawn', 'appointment_completed', 'feature_disabled'])(
      'shuts a full call for all five: %s',
      async (reason) => {
        const { appointmentId, meetingId, guests } = await groupCall(3);
        const everyone = [people.doctor, people.patient, ...guests];
        const tokens = (await Promise.all(everyone.map((w) => join(w, meetingId)))).map(
          (r) => r.data.token as string,
        );
        try {
          if (reason === 'host_ended') await end(meetingId);
          if (reason === 'consent_withdrawn') await consent(patientId, false);
          if (reason === 'appointment_completed') {
            await prisma.appointment.update({
              where: { id: appointmentId },
              data: { status: 'done' },
            });
          }
          if (reason === 'feature_disabled') provider.config.enabled = false;
          await reconcile();

          await expectShut(meetingId, reason, ...tokens);
          for (const who of everyone) {
            const res = await join(who, meetingId);
            expect(res.status).toBeGreaterThanOrEqual(400);
            expect(res.data?.token).toBeUndefined();
          }
        } finally {
          provider.config.enabled = true;
        }
      },
    );
  });

  it('requires a session', async () => {
    const res = await fetch(`${url}/meetings/my/appointments/${randomUUID()}`);
    expect(res.status).toBe(401);
  });
});
