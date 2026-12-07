import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfiguration } from '../../../core/configuration/configuration';

/** The model is a textured mesh in base64, far above the classifier's response limit. */
const MAX_RESPONSE_BYTES = 80 * 1024 * 1024;

export interface PhotoPart {
  bytes: Buffer;
  mimeType: string;
}

export interface SegmentationResult {
  maskPngBase64: string;
  maskWidth: number;
  maskHeight: number;
  lesionFraction: number;
  method: string;
  model: string | null;
  score: number | null;
  warnings: string[];
  quality: Record<string, unknown>;
  calibration: Record<string, unknown>;
  algorithmVersion: string;
}

export interface ReconstructionResult {
  glbBase64: string;
  metadata: Record<string, unknown>;
  quality: Record<string, unknown>;
  calibration: Record<string, unknown>;
  measurements: Record<string, unknown>;
}

export interface MeasurementResult {
  maskPngBase64: string;
  maskWidth: number;
  maskHeight: number;
  quality: Record<string, unknown>;
  calibration: Record<string, unknown>;
  measurements: {
    version: string;
    pixel: Record<string, number>;
    physical: Record<string, number> | null;
    uncertainty: Record<string, unknown> | null;
    reliability: string;
    warnings: string[];
    [key: string]: unknown;
  };
}

/** `rejected` means the input itself is unusable, so retrying cannot help. */
export class Lesion3dAiError extends Error {
  constructor(
    message: string,
    readonly rejected: boolean,
  ) {
    super(message);
  }
}

@Injectable()
export class Lesion3dAiClient {
  constructor(private readonly config: ConfigService<AppConfiguration, true>) {}

  segment(photo: PhotoPart, prompts: unknown): Promise<SegmentationResult> {
    const form = this.photoForm(photo);
    if (prompts) form.append('prompts', JSON.stringify(prompts));
    // Interactive: must answer before the reverse proxy gives up (60 s).
    return this.post('/v1/lesion3d/segment', form, 55_000);
  }

  reconstruct(photo: PhotoPart, mask: Buffer, timeoutMs?: number): Promise<ReconstructionResult> {
    const form = this.photoForm(photo);
    form.append('mask', new Blob([new Uint8Array(mask)], { type: 'image/png' }), 'mask.png');
    return this.post(
      '/v1/lesion3d/reconstruct',
      form,
      timeoutMs ?? this.config.get('ai', { infer: true }).lesion3dTimeoutMs,
    );
  }

  /** Pure geometry on the AI service, so it answers within an interactive request. */
  measure(photo: PhotoPart, mask: Buffer): Promise<MeasurementResult> {
    const form = this.photoForm(photo);
    form.append('mask', new Blob([new Uint8Array(mask)], { type: 'image/png' }), 'mask.png');
    return this.post('/v1/lesion3d/measure', form, 55_000);
  }

  private photoForm(photo: PhotoPart): FormData {
    const form = new FormData();
    // The stored filename is user-supplied and irrelevant to the service.
    form.append('file', new Blob([new Uint8Array(photo.bytes)], { type: photo.mimeType }), 'photo');
    return form;
  }

  private async post<T>(path: string, form: FormData, timeoutMs: number): Promise<T> {
    const ai = this.config.get('ai', { infer: true });
    let response: Response;
    let text: string;
    try {
      response = await fetch(`${ai.serviceUrl}${path}`, {
        method: 'POST',
        headers: ai.apiKey ? { 'X-AI-API-Key': ai.apiKey } : {},
        body: form,
        signal: AbortSignal.timeout(timeoutMs),
      });
      text = await response.text();
    } catch {
      throw new Lesion3dAiError('Không kết nối được dịch vụ AI hoặc quá thời gian chờ.', false);
    }
    if (Buffer.byteLength(text) > MAX_RESPONSE_BYTES) {
      throw new Lesion3dAiError('Kết quả của dịch vụ AI vượt quá dung lượng cho phép.', true);
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Lesion3dAiError('Dịch vụ AI trả về dữ liệu không hợp lệ.', false);
    }
    if (!response.ok) {
      const rejected = [400, 413, 415].includes(response.status);
      const detail = (body as { detail?: unknown }).detail;
      throw new Lesion3dAiError(
        // Only input errors carry user-facing text; server errors stay internal.
        rejected && typeof detail === 'string' ? detail : 'Dịch vụ AI đang gặp lỗi.',
        rejected,
      );
    }
    return body as T;
  }
}
