import { ConfigService } from '@nestjs/config';
import { DictationController } from './dictation.controller';
import { DictationService } from './dictation.service';
import { parseSuggestion } from './suggestion';

const settings = {
  asrUrl: 'http://127.0.0.1:8010',
  asrToken: 'asr-token',
  geminiApiKey: 'gemini-key',
  geminiModel: 'gemini-test',
};
const service = (overrides: Partial<typeof settings> = {}) =>
  new DictationService({ get: () => ({ ...settings, ...overrides }) } as unknown as ConfigService<
    never,
    true
  >);

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const gemini = (answer: unknown) =>
  reply({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] });
const wav = Buffer.from('RIFF....WAVE');

afterEach(() => jest.restoreAllMocks());

describe('parseSuggestion', () => {
  it('keeps what fits the form and drops the rest', () => {
    const result = parseSuggestion(
      JSON.stringify({
        diagnosis: '  Vảy nến  ',
        extra: 'ignored',
        medications: [
          { name: 'Clobetasol', dose: '1 lớp mỏng', frequency: '2 lần/ngày', durationDays: 14 },
          { name: 'Cetirizine', durationDays: -3 },
          { name: '  ', dose: '10mg' },
          'nonsense',
        ],
      }),
    );
    expect(result.diagnosis).toBe('Vảy nến');
    expect(result.advice).toBe('');
    expect(result.medications.map((m) => [m.name, m.durationDays])).toEqual([
      ['Clobetasol', 14],
      ['Cetirizine', null],
    ]);
  });

  it('refuses an answer that is not an object', () => {
    expect(() => parseSuggestion('[]')).toThrow();
    expect(() => parseSuggestion('Xin chào')).toThrow();
  });
});

describe('DictationService', () => {
  it('stays off until every setting is present', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    expect(service({ geminiApiKey: '' }).enabled).toBe(false);
    await expect(service({ geminiApiKey: '' }).dictate(wav)).rejects.toMatchObject({
      code: 'DEPENDENCY_UNAVAILABLE',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends Gemini the transcript only, with the key in a header', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({ text: 'chẩn đoán vảy nến' }))
      .mockResolvedValueOnce(gemini({ diagnosis: 'Vảy nến', advice: '', medications: [] }));
    const result = await service().dictate(wav);
    expect(result.suggestion?.diagnosis).toBe('Vảy nến');
    const [url, init] = fetch.mock.calls[1] as [string, RequestInit];
    expect(url).not.toContain('gemini-key');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('gemini-key');
    expect(String(init.body)).toContain('chẩn đoán vảy nến');
    expect(String(init.body)).not.toContain('RIFF');
  });

  it('still returns the words when Gemini fails', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({ text: 'dặn tái khám' }))
      .mockResolvedValueOnce(reply({}, 429));
    await expect(service().dictate(wav)).resolves.toEqual({
      transcript: 'dặn tái khám',
      suggestion: null,
    });
  });

  it('reports a speech service that is down or silent audio', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('refused'));
    await expect(service().dictate(wav)).rejects.toMatchObject({ code: 'DEPENDENCY_UNAVAILABLE' });
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(reply({ error: 'empty_audio' }, 422));
    await expect(service().dictate(wav)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});

describe('DictationController', () => {
  const controller = (allowedActions: string[], dictate = jest.fn()) => ({
    dictate,
    run: () =>
      new DictationController(
        { dictate } as never,
        { detail: async () => ({ data: { allowedActions } }) } as never,
      ).dictate({} as never, 'id', { buffer: wav }),
  });

  it('refuses anyone who may not write the conclusion, before sending audio anywhere', async () => {
    const { run, dictate } = controller(['cancel']);
    await expect(run()).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
    expect(dictate).not.toHaveBeenCalled();
  });

  it('accepts the doctor who may', async () => {
    const { run, dictate } = controller(['submit_conclusion']);
    await run();
    expect(dictate).toHaveBeenCalledWith(wav);
  });
});
