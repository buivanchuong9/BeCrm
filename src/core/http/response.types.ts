export interface SuccessEnvelope<T> {
  success: true;
  data: T;
  meta: Record<string, unknown>;
  requestId: string;
}

/**
 * Hợp đồng lỗi thống nhất cho mọi API.
 *
 * Các trường `success`, `code`, `message`, `errors`, `requestId` có từ trước và
 * giữ nguyên; `statusCode`, `timestamp`, `path` là trường bổ sung (tương thích ngược).
 */
export interface ErrorEnvelope {
  success: false;
  /** HTTP status thực tế của phản hồi. */
  statusCode: number;
  /** Mã lỗi ổn định, UPPER_SNAKE_CASE — dùng để rẽ nhánh xử lý, không dùng `message`. */
  code: string;
  /** Giải thích tiếng Việt, có thể hiển thị trực tiếp cho người dùng. */
  message: string;
  /** Lỗi theo từng field: { tênField: lýDo }. Là {} khi lỗi không gắn với field. */
  errors: Record<string, string>;
  requestId: string;
  /** Thời điểm xảy ra lỗi (ISO-8601 UTC). */
  timestamp: string;
  /** Đường dẫn yêu cầu (không gồm query string). */
  path: string;
}
