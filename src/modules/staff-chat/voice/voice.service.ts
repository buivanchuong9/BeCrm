import { randomUUID } from 'crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../../../core/audit/audit.service';
import type { AppConfiguration } from '../../../core/configuration/configuration';
import { AppError, ConflictAppError, ValidationAppError } from '../../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../../core/security/auth.types';
import { StaffChatService } from '../staff-chat.service';
import { ASR_PROVIDER, AsrError, AsrProvider, AsrResult } from './asr-provider';
import { cleanTranscript } from './transcript-cleanup';
import { checkWav } from './wav';

/** The engine runs one request at a time; a longer line only makes everyone wait. */
export const MAX_IN_FLIGHT = 2;

/** Voice typing: speech in, text back to its author. Nothing said is stored or logged. */
@Injectable()
export class VoiceService {
  private readonly logger = new Logger(VoiceService.name);
  private readonly allowed: boolean;
  /** Per process: behind several instances each one applies its own limit. */
  private readonly inFlight = new Set<string>();

  constructor(
    @Inject(ASR_PROVIDER) private readonly asr: AsrProvider,
    private readonly groups: StaffChatService,
    private readonly audit: AuditService,
    config: ConfigService<AppConfiguration, true>,
  ) {
    this.allowed = config.get('chatVoice', { infer: true }).enabled;
  }

  get enabled(): boolean {
    return this.allowed && this.asr.configured;
  }

  async transcribe(
    principal: AuthenticatedPrincipal,
    groupId: string,
    wav: Buffer | undefined,
    signal: AbortSignal,
  ) {
    // Membership first: a stranger learns nothing, not even whether voice is on.
    const group = await this.groups.requireMember(principal, groupId);
    if (!this.enabled) throw unavailable('Tính năng nhập bằng giọng nói chưa được bật.');
    checkAudio(wav);
    const result = await this.recognise(principal.userId, wav!, signal);

    const started = process.hrtime.bigint();
    const cleanup = cleanTranscript(result.text);
    const cleanupTimeMs = Number(process.hrtime.bigint() - started) / 1e6;
    if (!cleanup.cleanedTranscript) throw noSpeech();

    const transcriptionId = randomUUID();
    // That it happened, never what was said.
    await this.audit.write({
      actorId: principal.userId,
      action: 'chat.voice_transcribed',
      resourceType: 'staff_group',
      resourceId: group.id,
      organizationId: group.organizationId,
      result: 'success',
      sourceModule: 'staff-chat',
    });
    this.logger.log(
      `voice id=${transcriptionId} audio_ms=${result.audioDurationMs} asr_ms=${result.processingTimeMs}`,
    );
    return {
      data: {
        transcriptionId,
        provider: this.asr.name,
        model: result.model,
        modelRevision: result.modelRevision,
        rawTranscript: cleanup.rawTranscript,
        cleanedTranscript: cleanup.cleanedTranscript,
        cleanupApplied: cleanup.edits.length > 0,
        edits: cleanup.edits,
        warnings: cleanup.warnings,
        audioDurationMs: result.audioDurationMs,
        processingTimeMs: result.processingTimeMs,
        cleanupTimeMs: Math.round(cleanupTimeMs * 100) / 100,
      },
    };
  }

  private async recognise(userId: string, wav: Buffer, signal: AbortSignal): Promise<AsrResult> {
    if (this.inFlight.has(userId)) {
      throw new ConflictAppError('CONFLICT', 'Bản ghi trước của bạn đang được nhận dạng.');
    }
    if (this.inFlight.size >= MAX_IN_FLIGHT) {
      throw unavailable('Dịch vụ nhận dạng giọng nói đang bận, vui lòng thử lại.');
    }
    this.inFlight.add(userId);
    try {
      return await this.asr.transcribe(wav, signal);
    } catch (error) {
      throw this.translate(error);
    } finally {
      this.inFlight.delete(userId);
    }
  }

  private translate(error: unknown): Error {
    const failure = error instanceof AsrError ? error : new AsrError('unavailable');
    if (failure.kind === 'no_speech') return noSpeech();
    this.logger.warn(`voice failed kind=${failure.kind} detail=${failure.detail}`);
    switch (failure.kind) {
      case 'too_long':
        return new AppError('PAYLOAD_TOO_LARGE', 'Bản ghi quá dài.');
      case 'invalid_audio':
        return new AppError('UNSUPPORTED_MEDIA_TYPE', 'Dịch vụ không đọc được bản ghi âm.');
      case 'timeout':
        return unavailable('Nhận dạng quá lâu. Hãy thử lại với đoạn ngắn hơn.');
      case 'busy':
        return unavailable('Dịch vụ nhận dạng giọng nói đang bận, vui lòng thử lại.');
      default:
        return unavailable('Không kết nối được dịch vụ nhận dạng giọng nói.');
    }
  }
}

function checkAudio(wav: Buffer | undefined): void {
  const check = wav ? checkWav(wav) : undefined;
  if (check?.ok) return;
  if (check?.reason === 'too_long') {
    throw new AppError('PAYLOAD_TOO_LARGE', 'Bản ghi dài hơn 60 giây.');
  }
  if (check?.reason === 'too_short') throw invalid('Bản ghi quá ngắn.');
  throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'Cần gửi một bản ghi âm WAV 16 kHz một kênh.');
}

const unavailable = (message: string) => new AppError('DEPENDENCY_UNAVAILABLE', message);
const invalid = (message: string) =>
  new ValidationAppError([{ field: 'file', code: 'VALIDATION_ERROR', message }], message);
const noSpeech = () => invalid('Không nghe được lời nói trong bản ghi.');
