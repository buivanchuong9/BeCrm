import { ConfigService } from '@nestjs/config';
import { AsrError, AsrProvider } from './asr-provider';
import { MockAsrProvider } from './mock-asr.provider';
import { QwenAsrProvider } from './qwen-asr.provider';
import { MAX_IN_FLIGHT, VoiceService } from './voice.service';
import { checkWav } from './wav';

function wav(seconds: number, change: (header: Buffer) => void = () => undefined): Buffer {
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
  change(out);
  return out;
}

const principal = (userId = 'u1') => ({ userId }) as never;
const signal = new AbortController().signal;

function service(asr: AsrProvider = new MockAsrProvider(), enabled = true) {
  const requireMember = jest.fn(async () => ({ id: 'g1', organizationId: 'o1' }));
  const write = jest.fn(async () => undefined);
  const voice = new VoiceService(
    asr,
    { requireMember } as never,
    { write } as never,
    { get: () => ({ enabled }) } as unknown as ConfigService<never, true>,
  );
  return { voice, requireMember, write };
}

afterEach(() => jest.restoreAllMocks());

describe('checkWav', () => {
  it('accepts only what the web app records', () => {
    expect(checkWav(wav(1))).toEqual({ ok: true, durationMs: 1000 });
    expect(checkWav(wav(60.2)).ok).toBe(true);
    expect(checkWav(wav(0.1))).toEqual({ ok: false, reason: 'too_short' });
    expect(checkWav(wav(61))).toEqual({ ok: false, reason: 'too_long' });
    for (const bad of [
      Buffer.from('RIFF....WAVE'),
      Buffer.alloc(100),
      wav(1, (h) => h.writeUInt16LE(2, 22)), // stereo
      wav(1, (h) => h.writeUInt32LE(44_100, 24)),
      wav(1, (h) => h.writeUInt32LE(10, 40)), // header that lies about the size
    ]) {
      expect(checkWav(bad)).toEqual({ ok: false, reason: 'format' });
    }
  });
});

describe('VoiceService', () => {
  it('returns both transcripts and audits without the words', async () => {
    const { voice, write } = service();
    const { data } = await voice.transcribe(principal(), 'g1', wav(1), signal);
    expect(data.rawTranscript).toBe('Ờm, bệnh nhân bị ngứa khoảng ba ngày.');
    expect(data.cleanedTranscript).toBe('Bệnh nhân bị ngứa khoảng ba ngày.');
    expect(data.cleanupApplied).toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(write.mock.calls)).not.toMatch(/ngứa|ngày/);
  });

  it('sends no audio anywhere for a non-member, when switched off, or for a bad file', async () => {
    const asr = new MockAsrProvider();
    const stranger = service(asr);
    stranger.requireMember.mockRejectedValueOnce(new Error('not found'));
    await expect(stranger.voice.transcribe(principal(), 'g1', wav(1), signal)).rejects.toThrow(
      'not found',
    );
    await expect(
      service(asr, false).voice.transcribe(principal(), 'g1', wav(1), signal),
    ).rejects.toMatchObject({ code: 'DEPENDENCY_UNAVAILABLE' });
    await expect(
      service(asr).voice.transcribe(principal(), 'g1', undefined, signal),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    await expect(
      service(asr).voice.transcribe(principal(), 'g1', wav(61), signal),
    ).rejects.toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
    expect(asr.calls).toBe(0);
  });

  it.each([
    ['unavailable', 'DEPENDENCY_UNAVAILABLE'],
    ['timeout', 'DEPENDENCY_UNAVAILABLE'],
    ['busy', 'DEPENDENCY_UNAVAILABLE'],
    ['no_speech', 'VALIDATION_ERROR'],
    ['too_long', 'PAYLOAD_TOO_LARGE'],
    ['invalid_audio', 'UNSUPPORTED_MEDIA_TYPE'],
  ] as const)('maps an engine %s to %s, never to a success', async (kind, code) => {
    const { voice, write } = service(new MockAsrProvider(new AsrError(kind)));
    await expect(voice.transcribe(principal(), 'g1', wav(1), signal)).rejects.toMatchObject({
      code,
    });
    expect(write).not.toHaveBeenCalled();
  });

  it('allows one at a time per person and a bounded number in all, then frees the place', async () => {
    const asr = new MockAsrProvider();
    const release = asr.hold();
    const { voice } = service(asr);
    const running = Array.from({ length: MAX_IN_FLIGHT }, (_, i) =>
      voice.transcribe(principal(`u${i}`), 'g1', wav(1), signal),
    );
    await new Promise((resolve) => setImmediate(resolve));
    await expect(voice.transcribe(principal('u0'), 'g1', wav(1), signal)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    await expect(voice.transcribe(principal('u9'), 'g1', wav(1), signal)).rejects.toMatchObject({
      code: 'DEPENDENCY_UNAVAILABLE',
    });
    release();
    await Promise.all(running);
    await expect(voice.transcribe(principal('u0'), 'g1', wav(1), signal)).resolves.toBeDefined();
  });
});

describe('QwenAsrProvider', () => {
  const provider = () =>
    new QwenAsrProvider({
      get: () => ({ asrUrl: 'http://asr', asrToken: 'service-token' }),
    } as unknown as ConfigService<never, true>);
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it('sends the token to the service and reads the revision from it, once', async () => {
    const answer = () =>
      reply({ text: 'xin chào', model: 'm', audio_duration_ms: 1000, processing_time_ms: 5 });
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(answer())
      .mockResolvedValueOnce(reply({ revision: 'abc' }))
      .mockResolvedValueOnce(answer());
    const asr = provider();
    await expect(asr.transcribe(wav(1), signal)).resolves.toMatchObject({ modelRevision: 'abc' });
    await asr.transcribe(wav(1), signal);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls[0][0]).toBe('http://asr/v1/audio/transcriptions');
    expect(fetch.mock.calls[0][1]?.headers).toEqual({ Authorization: 'Bearer service-token' });
  });

  it.each([
    [422, 'empty_audio', 'no_speech'],
    [413, 'audio_too_long', 'too_long'],
    [415, 'unsupported_format', 'invalid_audio'],
    [503, 'busy', 'busy'],
    [503, 'gpu_out_of_memory', 'unavailable'],
    [504, 'inference_timeout', 'timeout'],
    [401, 'unauthorized', 'unavailable'],
  ])('reads %i %s as %s', async (status, error, kind) => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(reply({ error }, status));
    await expect(provider().transcribe(wav(1), signal)).rejects.toMatchObject({ kind });
  });

  it('stops waiting when the caller leaves, and reports a service that is down', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementationOnce(
      (_url, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        }),
    );
    const gone = new AbortController();
    const waiting = provider().transcribe(wav(1), gone.signal);
    gone.abort();
    await expect(waiting).rejects.toMatchObject({ kind: 'unavailable' });
  });
});
