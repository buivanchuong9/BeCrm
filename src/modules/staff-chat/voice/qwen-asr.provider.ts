import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfiguration } from '../../../core/configuration/configuration';
import { AsrError, AsrProvider, AsrResult } from './asr-provider';

/** Under the proxy's 60 second read timeout. */
export const ASR_TIMEOUT_MS = 45_000;

interface Answer {
  text?: unknown;
  model?: unknown;
  error?: unknown;
  audio_duration_ms?: unknown;
  processing_time_ms?: unknown;
}

/** Client of the service in be/ai/qwen-asr (see its README for the contract). */
@Injectable()
export class QwenAsrProvider implements AsrProvider {
  readonly name = 'qwen';
  private readonly url: string;
  private readonly token: string;
  private revision: string | null = null;

  constructor(config: ConfigService<AppConfiguration, true>) {
    const { asrUrl, asrToken } = config.get('dictation', { infer: true });
    this.url = asrUrl;
    this.token = asrToken;
  }

  get configured(): boolean {
    return !!(this.url && this.token);
  }

  async transcribe(wav: Buffer, signal: AbortSignal): Promise<AsrResult> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'voice.wav');
    const timeout = AbortSignal.timeout(ASR_TIMEOUT_MS);
    let status: number;
    let body: Answer;
    try {
      const response = await fetch(`${this.url}/v1/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}` },
        body: form,
        signal: AbortSignal.any([signal, timeout]),
      });
      status = response.status;
      body = (await response.json()) as Answer;
    } catch (error) {
      if (timeout.aborted) throw new AsrError('timeout');
      throw new AsrError('unavailable', error instanceof Error ? error.name : 'unknown');
    }

    if (status === 200 && typeof body.text === 'string') {
      return {
        text: body.text,
        model: typeof body.model === 'string' ? body.model : 'unknown',
        modelRevision: await this.modelRevision(),
        audioDurationMs: Number(body.audio_duration_ms) || 0,
        processingTimeMs: Number(body.processing_time_ms) || 0,
      };
    }
    const code = typeof body.error === 'string' ? body.error : `http_${status}`;
    if (code === 'empty_audio') throw new AsrError('no_speech', code);
    if (status === 413) throw new AsrError('too_long', code);
    if (status === 400 || status === 415) throw new AsrError('invalid_audio', code);
    if (code === 'inference_timeout') throw new AsrError('timeout', code);
    if (code === 'busy') throw new AsrError('busy', code);
    throw new AsrError('unavailable', code);
  }

  /** Asked of the running service, not assumed from the repository. Cached once known. */
  private async modelRevision(): Promise<string | null> {
    if (this.revision) return this.revision;
    try {
      const response = await fetch(`${this.url}/health/model`, {
        headers: { Authorization: `Bearer ${this.token}` },
        signal: AbortSignal.timeout(2_000),
      });
      const body = (await response.json()) as { revision?: unknown };
      if (typeof body.revision === 'string') this.revision = body.revision;
    } catch {
      // The transcript is still good without it.
    }
    return this.revision;
  }
}
