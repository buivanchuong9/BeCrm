// The only audio accepted is what the web app produces: 16 kHz mono 16-bit PCM WAV.
// The bytes are checked; the file name and Content-Type are not trusted.

export const WAV_SAMPLE_RATE = 16_000;
const BYTES_PER_SECOND = WAV_SAMPLE_RATE * 2;
export const MIN_AUDIO_MS = 300;
export const MAX_AUDIO_MS = 60_000;
/** Resampling in the browser can round a full minute up by a few samples. */
const SLACK_MS = 500;

export type WavCheck =
  { ok: true; durationMs: number } | { ok: false; reason: 'format' | 'too_short' | 'too_long' };

export function checkWav(data: Buffer): WavCheck {
  const bad: WavCheck = { ok: false, reason: 'format' };
  if (data.length < 44) return bad;
  const tag = (at: number) => data.toString('latin1', at, at + 4);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ' || tag(36) !== 'data') {
    return bad;
  }
  const pcm = data.readUInt16LE(20) === 1;
  const mono = data.readUInt16LE(22) === 1;
  const rate = data.readUInt32LE(24) === WAV_SAMPLE_RATE;
  const bits = data.readUInt16LE(34) === 16;
  const size = data.readUInt32LE(40);
  // A header that claims more or less than was sent is not believed.
  if (data.readUInt32LE(16) !== 16 || !pcm || !mono || !rate || !bits) return bad;
  if (size !== data.length - 44 || size % 2 !== 0) return bad;
  const durationMs = Math.round((size / BYTES_PER_SECOND) * 1000);
  if (durationMs < MIN_AUDIO_MS) return { ok: false, reason: 'too_short' };
  if (durationMs > MAX_AUDIO_MS + SLACK_MS) return { ok: false, reason: 'too_long' };
  return { ok: true, durationMs };
}
