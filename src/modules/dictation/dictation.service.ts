import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfiguration } from '../../core/configuration/configuration';
import { AppError } from '../../core/errors/app-error';
import {
  ConclusionSuggestion,
  parseSuggestion,
  RESPONSE_SCHEMA,
  SYSTEM_PROMPT,
} from './suggestion';

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
// Together under the proxy's 60 second read timeout.
const ASR_TIMEOUT_MS = 45_000;
const GEMINI_TIMEOUT_MS = 12_000;

export interface Dictation {
  transcript: string;
  /** Null when only the transcript could be produced. */
  suggestion: ConclusionSuggestion | null;
}

/** Speech to text on this server, then text to form fields at Gemini. Nothing is stored. */
@Injectable()
export class DictationService {
  private readonly logger = new Logger(DictationService.name);
  private readonly config: AppConfiguration['dictation'];

  constructor(config: ConfigService<AppConfiguration, true>) {
    this.config = config.get('dictation', { infer: true });
  }

  get enabled(): boolean {
    const { asrUrl, asrToken, geminiApiKey } = this.config;
    return !!(asrUrl && asrToken && geminiApiKey);
  }

  async dictate(wav: Buffer): Promise<Dictation> {
    if (!this.enabled) throw unavailable('Tính năng đọc để điền phiếu chưa được bật.');
    const transcript = await this.transcribe(wav);
    if (!transcript)
      throw new AppError('VALIDATION_ERROR', 'Không nghe được lời nói trong bản ghi.');
    try {
      return { transcript, suggestion: await this.structure(transcript) };
    } catch (error) {
      // The words are still worth having when Gemini is down.
      this.logger.warn(`Gemini failed: ${reason(error)}`);
      return { transcript, suggestion: null };
    }
  }

  private async transcribe(wav: Buffer): Promise<string> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'dictation.wav');
    let status = 0;
    let body: { text?: unknown; error?: unknown } = {};
    try {
      const response = await fetch(`${this.config.asrUrl}/v1/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.config.asrToken}` },
        body: form,
        signal: AbortSignal.timeout(ASR_TIMEOUT_MS),
      });
      status = response.status;
      body = (await response.json()) as typeof body;
    } catch (error) {
      this.logger.error(`ASR unreachable: ${reason(error)}`);
      throw unavailable('Không kết nối được dịch vụ nhận dạng giọng nói.');
    }
    if (status === 200 && typeof body.text === 'string') return body.text.trim();
    if (body.error === 'empty_audio') return '';
    this.logger.error(`ASR answered ${status} ${String(body.error)}`);
    if (status === 413) throw new AppError('PAYLOAD_TOO_LARGE', 'Bản ghi quá dài.');
    throw unavailable('Dịch vụ nhận dạng giọng nói đang bận, vui lòng thử lại.');
  }

  private async structure(transcript: string): Promise<ConclusionSuggestion> {
    const response = await fetch(
      `${GEMINI_URL}/${encodeURIComponent(this.config.geminiModel)}:generateContent`,
      {
        method: 'POST',
        // In a header, so the key never appears in a URL that gets logged.
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.config.geminiApiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: transcript }] }],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    return parseSuggestion(body.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
  }
}

const unavailable = (message: string) => new AppError('DEPENDENCY_UNAVAILABLE', message);
/** The kind of failure only: a message could quote what was said. */
const reason = (error: unknown) =>
  error instanceof Error
    ? error.message.startsWith('HTTP ')
      ? error.message
      : error.name
    : 'unknown';
