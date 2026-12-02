import { ERROR_CATALOG, FrontendAction, isRegisteredErrorCode } from '../errors/error-codes';
import { ENDPOINT_ERRORS } from './endpoint-errors.generated';
import type { EndpointErrorEntry } from './endpoint-errors.types';

const EXAMPLE_REQUEST_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const EXAMPLE_UUID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

const STATUS_TITLE: Record<number, string> = {
  400: 'Dữ liệu yêu cầu không hợp lệ',
  401: 'Chưa xác thực hoặc phiên đã hết hạn',
  402: 'Cần thanh toán / hết hạn mức',
  403: 'Không đủ quyền thực hiện',
  404: 'Không tìm thấy dữ liệu',
  409: 'Xung đột trạng thái dữ liệu',
  422: 'Không thể xử lý theo quy tắc nghiệp vụ',
  429: 'Gọi quá nhanh (giới hạn tần suất)',
  500: 'Lỗi hệ thống',
  502: 'Dịch vụ AI trả về kết quả không hợp lệ',
  503: 'Dịch vụ phụ trợ tạm thời không khả dụng',
};

const FRONTEND_HINT: Record<FrontendAction, string> = {
  FIELD_ERRORS: 'Gắn `errors[tênField]` vào từng ô nhập của form.',
  REFRESH_OR_LOGIN:
    'Gọi session-refresh một lần; nếu vẫn 401 thì xóa phiên và chuyển về trang đăng nhập.',
  LOGIN_AGAIN: 'Xóa phiên và chuyển về trang đăng nhập.',
  FORBIDDEN_NOTICE: 'Hiện thông báo không đủ quyền; không tự thử lại.',
  NOT_FOUND_STATE: 'Hiện trạng thái "không tìm thấy"; không thử lại.',
  RELOAD_RETRY: 'Tải lại dữ liệu mới nhất rồi cho người dùng thao tác lại.',
  STATE_NOTICE: 'Hiện thông báo và làm mới trạng thái màn hình.',
  SHOW_MESSAGE: 'Hiển thị `message` cho người dùng.',
  RETRY_LATER: 'Chờ rồi thử lại (có backoff).',
  CONTACT_SUPPORT: 'Hiện thông báo kèm `requestId` để người dùng gửi hỗ trợ.',
  MFA_PROMPT: 'Yêu cầu nhập mã xác thực hai bước.',
  FIX_REQUEST: 'Lỗi do cách gọi API; sửa code gọi (không hiển thị cho người dùng cuối).',
};

export function samplePath(docPath: string): string {
  return docPath.replace(/\{[^}]+\}/g, EXAMPLE_UUID);
}

/** Khóa tra cứu trong ENDPOINT_ERRORS từ operationId, vd. "UsersController_list_v1" → "UsersController_list". */
export function endpointKey(operationId: string | undefined): string | undefined {
  return operationId?.replace(/_v\d+$/, '');
}

function entryMessage(e: EndpointErrorEntry): string {
  const catalog = isRegisteredErrorCode(e.code) ? ERROR_CATALOG[e.code].message : undefined;
  return e.message && !e.message.includes('…') ? e.message : (catalog ?? 'Yêu cầu không thể thực hiện.');
}

/**
 * Dựng các response lỗi cho một endpoint. Chỉ liệt kê những status/mã lỗi mà
 * endpoint THỰC SỰ có thể trả (sinh từ scripts/generate-error-docs.ts); endpoint
 * chưa có dữ liệu sinh thì chỉ nhận các lỗi áp dụng cho mọi endpoint.
 */
export function buildErrorResponses(
  operationId: string | undefined,
  docPath: string,
  isPublic = false,
): Record<string, unknown> {
  const doc = ENDPOINT_ERRORS[endpointKey(operationId) ?? ''];
  const entries: EndpointErrorEntry[] = doc
    ? doc.errors
    : [
        ...(isPublic
          ? []
          : (['AUTH_UNAUTHORIZED', 'AUTH_TOKEN_EXPIRED', 'AUTH_TOKEN_INVALID'] as const).map(
              (code) => ({ status: 401, code, source: 'guard' as const }),
            )),
        { status: 429, code: 'RATE_LIMITED', source: 'global' as const },
        { status: 500, code: 'INTERNAL_ERROR', source: 'global' as const },
      ];

  const byStatus = new Map<number, EndpointErrorEntry[]>();
  for (const e of entries) byStatus.set(e.status, [...(byStatus.get(e.status) ?? []), e]);

  const path = samplePath(docPath);
  const responses: Record<string, unknown> = {};
  for (const [status, list] of [...byStatus.entries()].sort((a, b) => a[0] - b[0])) {
    const examples: Record<string, unknown> = {};
    const lines: string[] = [];
    for (const e of list) {
      const meta = isRegisteredErrorCode(e.code) ? ERROR_CATALOG[e.code] : undefined;
      const message = entryMessage(e);
      examples[e.code] = {
        summary: `${e.code} — ${message}`,
        value: {
          success: false,
          statusCode: status,
          code: e.code,
          message,
          errors: e.fields ?? {},
          requestId: EXAMPLE_REQUEST_ID,
          timestamp: '2026-12-01T15:00:00.000Z',
          path,
        },
      };
      lines.push(
        `- \`${e.code}\` — ${message}${meta ? ` *(FE: ${FRONTEND_HINT[meta.frontend]})*` : ''}`,
      );
    }
    responses[String(status)] = {
      description: `**${STATUS_TITLE[status] ?? `Lỗi ${status}`}.** Các mã lỗi endpoint này có thể trả:\n\n${lines.join('\n')}`,
      content: {
        'application/json': {
          schema: {
            allOf: [
              { $ref: '#/components/schemas/ApiErrorResponse' },
              {
                type: 'object',
                properties: {
                  statusCode: { type: 'integer', enum: [status] },
                  code: { type: 'string', enum: list.map((e) => e.code) },
                },
              },
            ],
          },
          examples,
        },
      },
    };
  }
  return responses;
}
