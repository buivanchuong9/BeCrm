import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';

export const REQUIRE_IDEMPOTENCY_KEY = 'requireIdempotencyKey';

/** Marks a command endpoint as requiring the `Idempotency-Key` header (spec
 * section 32's high-risk command list). Pass `{ clinical: true }` to extend the
 * stored record's TTL to 7 days instead of 24 hours.
 *
 * `{ multipart: true }` means the global interceptor skips the route, because it runs
 * before the upload is read: the route MUST then add its own interceptor after the file
 * interceptor. */
export const RequireIdempotencyKey = (options: { clinical?: boolean; multipart?: boolean } = {}) =>
  applyDecorators(
    SetMetadata(REQUIRE_IDEMPOTENCY_KEY, {
      clinical: options.clinical ?? false,
      multipart: options.multipart ?? false,
    }),
    ApiHeader({
      name: 'Idempotency-Key',
      required: true,
      description: 'Khóa duy nhất (UUID) cho mỗi lần gửi; chỉ dùng lại khi gửi lại đúng nội dung đó.',
    }),
  );
