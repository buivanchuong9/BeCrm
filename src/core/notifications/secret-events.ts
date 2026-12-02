/** Notification events whose stored message is a bearer secret (a one-time link).
 * The row is read by the out-of-process mail dispatcher, never through the API,
 * so API responses must not repeat it to anyone — administrators included. */
export const PASSWORD_RESET_REQUESTED_EVENT = 'password_reset_requested';

export const SECRET_BEARING_NOTIFICATION_EVENTS: readonly string[] = [PASSWORD_RESET_REQUESTED_EVENT];

export const REDACTED_NOTIFICATION_MESSAGE = '[Nội dung đã được ẩn vì chứa thông tin bảo mật]';
