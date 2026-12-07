import { Injectable } from '@nestjs/common';
import { FEATURE_FLAGS } from '../../../common/authorization/feature-flags.catalog';
import { FeatureFlagsService } from '../../../common/authorization/feature-flags.service';
import { AppError, ValidationAppError } from '../../../core/errors/app-error';
import { Lesion3dAiClient, Lesion3dAiError, PhotoPart } from './lesion-3d-ai.client';

type Upload = { buffer: Buffer; mimetype: string };
export type SelfSkin3dFiles = { photo?: Upload[]; mask?: Upload[] };

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// The browser is waiting, so answer before the reverse proxy gives up (60 s).
const BUILD_TIMEOUT_MS = 55_000;

const invalid = (field: string, message: string) =>
  new ValidationAppError([{ field, code: 'VALIDATION_ERROR', message }]);

/** Stateless: no patient, no record, no stored image. */
@Injectable()
export class SelfSkin3dService {
  constructor(
    private readonly ai: Lesion3dAiClient,
    private readonly featureFlags: FeatureFlagsService,
  ) {}

  async segment(files: SelfSkin3dFiles, rawPoints?: string, rawBox?: string) {
    await this.assertEnabled();
    const photo = this.photo(files);
    const points = this.parseList('points', rawPoints);
    const box = rawBox ? this.parseList('box', rawBox) : null;
    return {
      data: await this.call(() =>
        this.ai.segment(photo, points.length || box ? { points, box } : null),
      ),
    };
  }

  async build(files: SelfSkin3dFiles) {
    await this.assertEnabled();
    const photo = this.photo(files);
    const mask = files.mask?.[0];
    if (!mask || mask.mimetype !== 'image/png') {
      throw invalid('mask', 'Cần mask định dạng PNG.');
    }
    return {
      data: await this.call(() => this.ai.reconstruct(photo, mask.buffer, BUILD_TIMEOUT_MS)),
    };
  }

  private assertEnabled() {
    return this.featureFlags.assertEnabled(
      FEATURE_FLAGS.DERMA_TIMELINE_3D_RECONSTRUCTION,
      null,
      'Tính năng xem 3D đang bị tắt.',
    );
  }

  private photo(files: SelfSkin3dFiles): PhotoPart {
    const file = files.photo?.[0];
    if (!file || !PHOTO_TYPES.includes(file.mimetype)) {
      throw invalid('photo', 'Cần một ảnh JPG, PNG hoặc WEBP.');
    }
    return { bytes: file.buffer, mimeType: file.mimetype };
  }

  /** The AI service validates the values; this only guarantees it receives a list. */
  private parseList(field: string, raw?: string): unknown[] {
    if (!raw) return [];
    let list: unknown;
    try {
      list = JSON.parse(raw);
    } catch {
      list = null;
    }
    if (!Array.isArray(list)) throw invalid(field, `${field} phải là mảng JSON.`);
    return list;
  }

  private async call<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof Lesion3dAiError)) throw error;
      throw new AppError(
        error.rejected ? 'LESION_IMAGE_REJECTED' : 'LESION_AI_UNAVAILABLE',
        error.message,
        error.rejected ? 422 : 503,
      );
    }
  }
}
