import { HttpStatus } from '@nestjs/common';
import sharp from 'sharp';
import { AppError } from '../../core/errors/app-error';

export const MAX_CHAT_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_EDGE = 2048;
export const THUMB_EDGE = 320;
/** Refuses images that would expand to an unreasonable size in memory. */
const MAX_PIXELS = 50_000_000;
/** Every stored image is re-encoded to this type. */
export const STORED_MIME = 'image/webp';

const invalid = () =>
  new AppError(
    'CHAT_IMAGE_INVALID',
    'Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ.',
    HttpStatus.BAD_REQUEST,
  );

const HEIF_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1', 'avif'];

/** The type is read from the content; the client's Content-Type and file name are ignored. */
export function detectImageMime(bytes: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' {
  if (bytes.length >= 12) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (
      bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ) {
      return 'image/png';
    }
    if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
      return 'image/webp';
    }
    if (
      bytes.toString('ascii', 4, 8) === 'ftyp' &&
      HEIF_BRANDS.includes(bytes.toString('ascii', 8, 12))
    ) {
      throw new AppError(
        'CHAT_IMAGE_HEIC_UNSUPPORTED',
        'Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP.',
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      );
    }
  }
  throw invalid();
}

/** Decodes to pixels and encodes again, which drops EXIF (including GPS), XMP and any
 * bytes appended to the file. Orientation is applied to the pixels first. */
export async function processChatImage(bytes: Buffer) {
  const originalMime = detectImageMime(bytes);
  try {
    const image = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    const thumbnail = await sharp(image.data)
      .resize({ width: THUMB_EDGE, height: THUMB_EDGE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 70 })
      .toBuffer();
    return {
      originalMime,
      data: image.data,
      thumbnail,
      width: image.info.width,
      height: image.info.height,
    };
  } catch {
    // Truncated, corrupt or oversized: the right header is not enough.
    throw invalid();
  }
}
