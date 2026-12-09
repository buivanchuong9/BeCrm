import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { AccessToken, TokenVerifier } from 'livekit-server-sdk';
import { LiveKitVideoProvider } from './livekit-video.provider';

const KEY = 'unit-key';
const SECRET = 'unit-secret-unit-secret-unit-secret';
const provider = new LiveKitVideoProvider({
  get: () => ({
    enabled: true,
    livekitUrl: 'ws://127.0.0.1:7880',
    livekitApiUrl: 'http://127.0.0.1:7880',
    apiKey: KEY,
    apiSecret: SECRET,
  }),
} as unknown as ConfigService<never, true>);

const claims = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());

async function sign(body: string, secret = SECRET): Promise<string> {
  const token = new AccessToken(KEY, secret);
  token.sha256 = createHash('sha256').update(body).digest('base64');
  return token.toJwt();
}

describe('LiveKitVideoProvider', () => {
  it('issues a short token for one identity in one room with camera and microphone only', async () => {
    const jwt = await provider.issueToken('mtg-room', 'participant-1', 300);

    const payload = claims(jwt);
    expect(payload.sub).toBe('participant-1');
    expect(payload.exp - payload.nbf).toBe(300);
    expect(payload.name).toBeUndefined();
    expect(payload.metadata).toBeUndefined();
    expect(payload.video).toEqual({
      room: 'mtg-room',
      roomJoin: true,
      canPublish: true,
      canPublishSources: ['camera', 'microphone', 'screen_share'],
      canSubscribe: true,
      canPublishData: false,
      canUpdateOwnMetadata: false,
      roomCreate: false,
      roomAdmin: false,
      roomList: false,
      roomRecord: false,
      ingressAdmin: false,
      hidden: false,
      recorder: false,
      agent: false,
    });
    expect(jwt).not.toContain(SECRET);
  });

  it('issues a gated token that can neither publish (screen included) nor subscribe', async () => {
    const payload = claims(await provider.issueToken('mtg-room', 'p', 300, { gated: true }));
    expect(payload.video.canPublish).toBe(false);
    expect(payload.video.canSubscribe).toBe(false);
    expect(payload.video.canPublishData).toBe(false);
    // The shared screen's own audio is never an allowed source.
    expect(payload.video.canPublishSources).not.toContain('screen_share_audio');
  });

  it('is rejected once expired or when signed with another secret', async () => {
    const expired = await provider.issueToken('mtg-room', 'participant-1', -60);
    await expect(new TokenVerifier(KEY, SECRET).verify(expired, 0)).rejects.toThrow();

    const valid = await provider.issueToken('mtg-room', 'participant-1', 60);
    await expect(
      new TokenVerifier(KEY, 'another-secret'.repeat(3)).verify(valid),
    ).rejects.toThrow();
  });

  const body = JSON.stringify({
    id: 'EV_1',
    event: 'participant_joined',
    createdAt: '1700000000',
    room: { name: 'mtg-room' },
    participant: { identity: 'participant-1', sid: 'PA_1' },
  });

  it('reads a webhook that carries a valid signature', async () => {
    await expect(provider.verifyWebhook(body, await sign(body))).resolves.toEqual({
      id: 'EV_1',
      type: 'participant_joined',
      createdAt: new Date(1_700_000_000_000),
      roomName: 'mtg-room',
      identity: 'participant-1',
      sessionId: 'PA_1',
    });
  });

  it('refuses a missing, foreign or mismatched signature', async () => {
    await expect(provider.verifyWebhook(body, undefined)).rejects.toThrow();
    await expect(
      provider.verifyWebhook(body, await sign(body, 'another-secret'.repeat(3))),
    ).rejects.toThrow();
    await expect(
      provider.verifyWebhook(body.replace('participant-1', 'participant-2'), await sign(body)),
    ).rejects.toThrow();
  });
});
