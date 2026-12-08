/**
 * Danh mục mã lỗi — NGUỒN SỰ THẬT DUY NHẤT cho mọi lỗi API.
 *
 * Mỗi mã có: HTTP status chuẩn, thông điệp tiếng Việt mặc định và gợi ý cách
 * frontend xử lý. Mã lỗi luôn là UPPER_SNAKE_CASE tiếng Anh, ổn định; frontend
 * KHÔNG được phân tích câu chữ tiếng Việt để suy ra loại lỗi.
 *
 * File này được kiểm tra bởi error-catalog.spec.ts: mọi mã được ném ra trong
 * mã nguồn phải có ở đây và đúng HTTP status.
 */

/** Gợi ý hành động cho frontend. */
export type FrontendAction =
  /** Gắn errors[tênField] vào từng ô nhập của form. */
  | 'FIELD_ERRORS'
  /** Thử làm mới phiên (session-refresh) một lần; nếu vẫn 401 thì chuyển về trang đăng nhập. */
  | 'REFRESH_OR_LOGIN'
  /** Xóa phiên và chuyển về trang đăng nhập. */
  | 'LOGIN_AGAIN'
  /** Hiện thông báo không đủ quyền; KHÔNG tự thử lại. */
  | 'FORBIDDEN_NOTICE'
  /** Hiện trạng thái "không tìm thấy"; không thử lại. */
  | 'NOT_FOUND_STATE'
  /** Tải lại dữ liệu mới nhất rồi cho người dùng thao tác lại. */
  | 'RELOAD_RETRY'
  /** Hiện thông báo; làm mới trạng thái màn hình vì nghiệp vụ không cho phép thao tác. */
  | 'STATE_NOTICE'
  /** Chỉ hiển thị thông điệp cho người dùng. */
  | 'SHOW_MESSAGE'
  /** Chờ rồi thử lại (có backoff). */
  | 'RETRY_LATER'
  /** Hiện thông báo kèm requestId để người dùng gửi hỗ trợ. */
  | 'CONTACT_SUPPORT'
  /** Yêu cầu nhập mã xác thực hai bước. */
  | 'MFA_PROMPT'
  /** Lỗi do client gọi sai; sửa code gọi API (không hiển thị cho người dùng cuối). */
  | 'FIX_REQUEST';

export interface ErrorCodeMeta {
  status: number;
  /** Thông điệp tiếng Việt mặc định. */
  message: string;
  frontend: FrontendAction;
}

export const ERROR_CODES = {
  CHAT_CARE_RELATIONSHIP_REQUIRED: 'CHAT_CARE_RELATIONSHIP_REQUIRED',
  CHAT_CONVERSATION_CLOSED: 'CHAT_CONVERSATION_CLOSED',
  CHAT_NOT_ASSIGNED: 'CHAT_NOT_ASSIGNED',
  CHAT_ALREADY_CLAIMED: 'CHAT_ALREADY_CLAIMED',
  CHAT_ATTACHMENT_UNAVAILABLE: 'CHAT_ATTACHMENT_UNAVAILABLE',
  CHAT_TOO_MANY_PENDING_IMAGES: 'CHAT_TOO_MANY_PENDING_IMAGES',
  CHAT_IMAGE_INVALID: 'CHAT_IMAGE_INVALID',
  CHAT_IMAGE_HEIC_UNSUPPORTED: 'CHAT_IMAGE_HEIC_UNSUPPORTED',
  MEETING_NOT_CONFIGURED: 'MEETING_NOT_CONFIGURED',
  MEETING_NOT_AVAILABLE: 'MEETING_NOT_AVAILABLE',
  MEETING_ENDED: 'MEETING_ENDED',
  MEETING_CONSENT_REQUIRED: 'MEETING_CONSENT_REQUIRED',
  MEETING_PROVIDER_UNAVAILABLE: 'MEETING_PROVIDER_UNAVAILABLE',
  MEETING_FULL: 'MEETING_FULL',
  MEETING_GROUP_CONSENT_REQUIRED: 'MEETING_GROUP_CONSENT_REQUIRED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_REQUEST_BODY: 'INVALID_REQUEST_BODY',
  INVALID_REQUEST_PARAMETER: 'INVALID_REQUEST_PARAMETER',
  INVALID_FILTER: 'INVALID_FILTER',
  IDEMPOTENCY_KEY_REQUIRED: 'IDEMPOTENCY_KEY_REQUIRED',
  IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
  IDEMPOTENCY_PAYLOAD_MISMATCH: 'IDEMPOTENCY_PAYLOAD_MISMATCH',
  IDEMPOTENCY_IN_PROGRESS: 'IDEMPOTENCY_IN_PROGRESS',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  ROUTE_NOT_FOUND: 'ROUTE_NOT_FOUND',
  METHOD_NOT_ALLOWED: 'METHOD_NOT_ALLOWED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  CONFLICT: 'CONFLICT',
  DUPLICATE_RESOURCE: 'DUPLICATE_RESOURCE',
  OPTIMISTIC_LOCK_FAILED: 'OPTIMISTIC_LOCK_FAILED',
  CONCURRENCY_CONFLICT: 'CONCURRENCY_CONFLICT',
  INVALID_STATE_TRANSITION: 'INVALID_STATE_TRANSITION',
  PRODUCT_OUT_OF_STOCK: 'PRODUCT_OUT_OF_STOCK',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
  DEPENDENCY_UNAVAILABLE: 'DEPENDENCY_UNAVAILABLE',
  HTTP_ERROR: 'HTTP_ERROR',
  AUTH_UNAUTHORIZED: 'AUTH_UNAUTHORIZED',
  AUTH_TOKEN_EXPIRED: 'AUTH_TOKEN_EXPIRED',
  AUTH_TOKEN_INVALID: 'AUTH_TOKEN_INVALID',
  AUTH_SESSION_EXPIRED: 'AUTH_SESSION_EXPIRED',
  AUTH_REFRESH_REUSED: 'AUTH_REFRESH_REUSED',
  AUTH_INVALID_CREDENTIALS: 'AUTH_INVALID_CREDENTIALS',
  AUTH_ACCOUNT_LOCKED: 'AUTH_ACCOUNT_LOCKED',
  AUTH_EMAIL_UNVERIFIED: 'AUTH_EMAIL_UNVERIFIED',
  AUTH_MFA_REQUIRED: 'AUTH_MFA_REQUIRED',
  AUTH_RESET_TOKEN_INVALID: 'AUTH_RESET_TOKEN_INVALID',
  INVITATION_TOKEN_INVALID: 'INVITATION_TOKEN_INVALID',
  AUTH_FORBIDDEN: 'AUTH_FORBIDDEN',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  PORTAL_MISMATCH: 'PORTAL_MISMATCH',
  PATIENT_SCOPE_DENIED: 'PATIENT_SCOPE_DENIED',
  CLINIC_SCOPE_DENIED: 'CLINIC_SCOPE_DENIED',
  RELATIONSHIP_REQUIRED: 'RELATIONSHIP_REQUIRED',
  RECORD_ACCESS_DENIED: 'RECORD_ACCESS_DENIED',
  LESION_ACCESS_DENIED: 'LESION_ACCESS_DENIED',
  RECONSTRUCTION_NOT_FOUND: 'RECONSTRUCTION_NOT_FOUND',
  RECONSTRUCTION_FILE_NOT_FOUND: 'RECONSTRUCTION_FILE_NOT_FOUND',
  RECONSTRUCTION_NOT_READY: 'RECONSTRUCTION_NOT_READY',
  RECONSTRUCTION_NOT_FAILED: 'RECONSTRUCTION_NOT_FAILED',
  LESION_IMAGE_REJECTED: 'LESION_IMAGE_REJECTED',
  LESION_AI_UNAVAILABLE: 'LESION_AI_UNAVAILABLE',
  MEASUREMENT_NOT_FOUND: 'MEASUREMENT_NOT_FOUND',
  MEASUREMENT_ALREADY_CONFIRMED: 'MEASUREMENT_ALREADY_CONFIRMED',
  MEASUREMENT_REVISION_CONFLICT: 'MEASUREMENT_REVISION_CONFLICT',
  MEASUREMENT_OBSERVATION_REJECTED: 'MEASUREMENT_OBSERVATION_REJECTED',
  LESION_HAS_CLINICAL_RECORDS: 'LESION_HAS_CLINICAL_RECORDS',
  CLINICIAN_REQUIRED: 'CLINICIAN_REQUIRED',
  CLINICAL_AUTHORSHIP_REQUIRED: 'CLINICAL_AUTHORSHIP_REQUIRED',
  KIOSK_DEVICE_UNAUTHORIZED: 'KIOSK_DEVICE_UNAUTHORIZED',
  FEATURE_DISABLED: 'FEATURE_DISABLED',
  BREAK_GLASS_REASON_REQUIRED: 'BREAK_GLASS_REASON_REQUIRED',
  BREAK_GLASS_GRANT_REQUIRED: 'BREAK_GLASS_GRANT_REQUIRED',
  MFA_NOT_ENABLED: 'MFA_NOT_ENABLED',
  MFA_INVALID_CODE: 'MFA_INVALID_CODE',
  MFA_ALREADY_ENABLED: 'MFA_ALREADY_ENABLED',
  MFA_ENROLLMENT_NOT_STARTED: 'MFA_ENROLLMENT_NOT_STARTED',
  UPLOAD_URL_INVALID: 'UPLOAD_URL_INVALID',
  UPLOAD_URL_EXPIRED: 'UPLOAD_URL_EXPIRED',
  PATIENT_NOT_FOUND: 'PATIENT_NOT_FOUND',
  ENCOUNTER_NOT_FOUND: 'ENCOUNTER_NOT_FOUND',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  APPOINTMENT_NOT_FOUND: 'APPOINTMENT_NOT_FOUND',
  MEDICAL_RECORD_NOT_FOUND: 'MEDICAL_RECORD_NOT_FOUND',
  CLINIC_LOCATION_NOT_FOUND: 'CLINIC_LOCATION_NOT_FOUND',
  ORGANIZATION_NOT_FOUND: 'ORGANIZATION_NOT_FOUND',
  WORKFLOW_TEMPLATE_NOT_FOUND: 'WORKFLOW_TEMPLATE_NOT_FOUND',
  WORKFLOW_INSTANCE_NOT_FOUND: 'WORKFLOW_INSTANCE_NOT_FOUND',
  WORKFLOW_TASK_NOT_FOUND: 'WORKFLOW_TASK_NOT_FOUND',
  CARE_PLAN_NOT_FOUND: 'CARE_PLAN_NOT_FOUND',
  CLINICAL_ORDER_NOT_FOUND: 'CLINICAL_ORDER_NOT_FOUND',
  LESION_NOT_FOUND: 'LESION_NOT_FOUND',
  QUEUE_TICKET_NOT_FOUND: 'QUEUE_TICKET_NOT_FOUND',
  UPLOAD_NOT_FOUND: 'UPLOAD_NOT_FOUND',
  ALLERGY_NOT_FOUND: 'ALLERGY_NOT_FOUND',
  UPLOAD_OBJECT_MISSING: 'UPLOAD_OBJECT_MISSING',
  LOCAL_STORAGE_DISABLED: 'LOCAL_STORAGE_DISABLED',
  APPOINTMENT_SLOT_UNAVAILABLE: 'APPOINTMENT_SLOT_UNAVAILABLE',
  APPOINTMENT_PATIENT_TIME_CONFLICT: 'APPOINTMENT_PATIENT_TIME_CONFLICT',
  APPOINTMENT_NOT_CANCELLABLE: 'APPOINTMENT_NOT_CANCELLABLE',
  QR_INVALID: 'QR_INVALID',
  QR_EXPIRED: 'QR_EXPIRED',
  QR_REVOKED: 'QR_REVOKED',
  QUEUE_TICKET_NOT_WAITING: 'QUEUE_TICKET_NOT_WAITING',
  QUEUE_EMPTY: 'QUEUE_EMPTY',
  INVALID_ACTIVITY_TRANSITION: 'INVALID_ACTIVITY_TRANSITION',
  ENCOUNTER_CLOSE_REQUIRES_SIGNED_RECORD: 'ENCOUNTER_CLOSE_REQUIRES_SIGNED_RECORD',
  ENCOUNTER_CLOSE_BLOCKED_BY_CRITICAL_RESULT: 'ENCOUNTER_CLOSE_BLOCKED_BY_CRITICAL_RESULT',
  DIAGNOSIS_RATIONALE_REQUIRED: 'DIAGNOSIS_RATIONALE_REQUIRED',
  CLINICAL_ORDER_INVALID_TRANSITION: 'CLINICAL_ORDER_INVALID_TRANSITION',
  RESULT_NOT_CRITICAL: 'RESULT_NOT_CRITICAL',
  MEDICAL_RECORD_ALREADY_SIGNED: 'MEDICAL_RECORD_ALREADY_SIGNED',
  MEDICAL_RECORD_COMPLETION_REQUIRED: 'MEDICAL_RECORD_COMPLETION_REQUIRED',
  MEDICAL_RECORD_REOPEN_REASON_REQUIRED: 'MEDICAL_RECORD_REOPEN_REASON_REQUIRED',
  CLINICAL_PLAN_REQUIRED_FOR_ACTIVATION: 'CLINICAL_PLAN_REQUIRED_FOR_ACTIVATION',
  ALLERGY_ALREADY_RESOLVED: 'ALLERGY_ALREADY_RESOLVED',
  ALLERGY_IMMUTABLE: 'ALLERGY_IMMUTABLE',
  NKA_CONFLICT: 'NKA_CONFLICT',
  ALREADY_REVIEWED: 'ALREADY_REVIEWED',
  COMPARISON_NOT_READY_FOR_REVIEW: 'COMPARISON_NOT_READY_FOR_REVIEW',
  COMPARISON_CONCURRENTLY_REVIEWED: 'COMPARISON_CONCURRENTLY_REVIEWED',
  OBSERVATION_CONCURRENTLY_MODIFIED: 'OBSERVATION_CONCURRENTLY_MODIFIED',
  OBSERVATION_IMAGE_REQUIRED: 'OBSERVATION_IMAGE_REQUIRED',
  OBSERVATION_IMAGE_UNUSABLE: 'OBSERVATION_IMAGE_UNUSABLE',
  OBSERVATION_NOT_READY: 'OBSERVATION_NOT_READY',
  INVALID_OBSERVATION_STATE: 'INVALID_OBSERVATION_STATE',
  LESION_IMAGE_ALREADY_ATTACHED: 'LESION_IMAGE_ALREADY_ATTACHED',
  OTHER_SIDE_MASK_MISSING: 'OTHER_SIDE_MASK_MISSING',
  INVALID_AVATAR_UPLOAD: 'INVALID_AVATAR_UPLOAD',
  WORKFLOW_CYCLE_DETECTED: 'WORKFLOW_CYCLE_DETECTED',
  WORKFLOW_TASK_ALREADY_CLAIMED: 'WORKFLOW_TASK_ALREADY_CLAIMED',
  WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY: 'WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY',
  WORKFLOW_TASK_NOT_AD_HOC: 'WORKFLOW_TASK_NOT_AD_HOC',
  WORKFLOW_INSTANCE_INCOMPLETE_MANDATORY_TASKS: 'WORKFLOW_INSTANCE_INCOMPLETE_MANDATORY_TASKS',
  DANGEROUS_ACTION_ALREADY_DECIDED: 'DANGEROUS_ACTION_ALREADY_DECIDED',
  DANGEROUS_ACTION_EXPIRED: 'DANGEROUS_ACTION_EXPIRED',
  DANGEROUS_ACTION_DUPLICATE_APPROVAL: 'DANGEROUS_ACTION_DUPLICATE_APPROVAL',
  AI_REQUEST_ALREADY_DECIDED: 'AI_REQUEST_ALREADY_DECIDED',
  AI_PLAN_ALREADY_ACTIVE: 'AI_PLAN_ALREADY_ACTIVE',
  AI_PLAN_CHANGE_PENDING: 'AI_PLAN_CHANGE_PENDING',
  AI_PLAN_UNLIMITED: 'AI_PLAN_UNLIMITED',
  AI_USAGE_RESERVATION_INVALID: 'AI_USAGE_RESERVATION_INVALID',
  AI_QUOTA_EXHAUSTED: 'AI_QUOTA_EXHAUSTED',
  AI_IMAGE_REJECTED: 'AI_IMAGE_REJECTED',
  AI_SERVICE_UNAVAILABLE: 'AI_SERVICE_UNAVAILABLE',
  AI_SERVICE_TIMEOUT: 'AI_SERVICE_TIMEOUT',
  AI_USAGE_BUSY: 'AI_USAGE_BUSY',
  AI_RESULT_SAVE_FAILED: 'AI_RESULT_SAVE_FAILED',
  AI_INVALID_RESPONSE: 'AI_INVALID_RESPONSE',
  AI_RESPONSE_TOO_LARGE: 'AI_RESPONSE_TOO_LARGE',
  UPLOAD_NOT_CONFIRMED: 'UPLOAD_NOT_CONFIRMED',
  UPLOAD_EXPIRED: 'UPLOAD_EXPIRED',
  UPLOAD_TOO_LARGE: 'UPLOAD_TOO_LARGE',
  UPLOAD_CONTENT_TYPE_MISMATCH: 'UPLOAD_CONTENT_TYPE_MISMATCH',
  UPLOAD_HASH_MISMATCH: 'UPLOAD_HASH_MISMATCH',
  UPLOAD_SIGNATURE_MISMATCH: 'UPLOAD_SIGNATURE_MISMATCH',
  INVALID_STORAGE_KEY: 'INVALID_STORAGE_KEY',
  LOCAL_STORAGE_FILE_ID_REQUIRED: 'LOCAL_STORAGE_FILE_ID_REQUIRED',
  STORAGE_NOT_CONFIGURED: 'STORAGE_NOT_CONFIGURED',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const ERROR_CATALOG: Record<ErrorCode, ErrorCodeMeta> = {
  VALIDATION_ERROR: {
    status: 400,
    message: 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi.',
    frontend: 'FIELD_ERRORS',
  },
  INVALID_REQUEST_BODY: {
    status: 400,
    message: 'Nội dung yêu cầu không đúng định dạng JSON hoặc bị thiếu.',
    frontend: 'FIELD_ERRORS',
  },
  INVALID_REQUEST_PARAMETER: {
    status: 400,
    message: 'Tham số trên đường dẫn không hợp lệ.',
    frontend: 'NOT_FOUND_STATE',
  },
  INVALID_FILTER: {
    status: 400,
    message: 'Bộ lọc hoặc khoảng thời gian không hợp lệ.',
    frontend: 'FIELD_ERRORS',
  },
  IDEMPOTENCY_KEY_REQUIRED: {
    status: 400,
    message: 'Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này.',
    frontend: 'FIX_REQUEST',
  },
  IDEMPOTENCY_IN_PROGRESS: {
    status: 409,
    message: 'Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại.',
    frontend: 'RETRY_LATER',
  },
  IDEMPOTENCY_PAYLOAD_MISMATCH: {
    status: 422,
    message: 'Idempotency-Key này đã được dùng cho ảnh hoặc nội dung khác. Vui lòng tạo khóa mới.',
    frontend: 'FIX_REQUEST',
  },
  IDEMPOTENCY_KEY_REUSED: {
    status: 409,
    message: 'Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới.',
    frontend: 'FIX_REQUEST',
  },
  RESOURCE_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy dữ liệu được yêu cầu.',
    frontend: 'NOT_FOUND_STATE',
  },
  ROUTE_NOT_FOUND: {
    status: 404,
    message: 'Đường dẫn API không tồn tại.',
    frontend: 'FIX_REQUEST',
  },
  METHOD_NOT_ALLOWED: {
    status: 405,
    message: 'Phương thức HTTP không được hỗ trợ cho đường dẫn này.',
    frontend: 'FIX_REQUEST',
  },
  PAYLOAD_TOO_LARGE: {
    status: 413,
    message: 'Dữ liệu gửi lên vượt quá dung lượng cho phép.',
    frontend: 'FIELD_ERRORS',
  },
  UNSUPPORTED_MEDIA_TYPE: {
    status: 415,
    message: 'Định dạng nội dung (Content-Type) không được hỗ trợ.',
    frontend: 'FIX_REQUEST',
  },
  CONFLICT: {
    status: 409,
    message: 'Thao tác xung đột với trạng thái hiện tại của dữ liệu.',
    frontend: 'RELOAD_RETRY',
  },
  MEETING_NOT_CONFIGURED: {
    status: 503,
    message: 'Tính năng gọi video chưa được bật trên hệ thống này.',
    frontend: 'SHOW_MESSAGE',
  },
  MEETING_NOT_AVAILABLE: {
    status: 409,
    message: 'Lịch hẹn này hiện không thể gọi video.',
    frontend: 'STATE_NOTICE',
  },
  MEETING_ENDED: {
    status: 409,
    message: 'Cuộc gọi đã kết thúc.',
    frontend: 'STATE_NOTICE',
  },
  MEETING_CONSENT_REQUIRED: {
    status: 403,
    message: 'Bạn cần đồng ý khám từ xa trước khi vào cuộc gọi.',
    frontend: 'SHOW_MESSAGE',
  },
  MEETING_PROVIDER_UNAVAILABLE: {
    status: 503,
    message: 'Máy chủ gọi video đang không phản hồi. Vui lòng thử lại sau ít phút.',
    frontend: 'RELOAD_RETRY',
  },
  MEETING_FULL: {
    status: 409,
    message: 'Phòng gọi đã đủ 5 người.',
    frontend: 'STATE_NOTICE',
  },
  MEETING_GROUP_CONSENT_REQUIRED: {
    status: 409,
    message: 'Người bệnh chưa đồng ý cho thêm người vào cuộc gọi.',
    frontend: 'STATE_NOTICE',
  },
  CHAT_CARE_RELATIONSHIP_REQUIRED: {
    status: 403,
    message: 'Bạn cần có lịch hẹn hoặc lượt khám tại phòng khám trước khi nhắn tin.',
    frontend: 'SHOW_MESSAGE',
  },
  CHAT_CONVERSATION_CLOSED: {
    status: 409,
    message: 'Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin.',
    frontend: 'STATE_NOTICE',
  },
  CHAT_NOT_ASSIGNED: {
    status: 409,
    message: 'Bạn cần nhận hội thoại này trước khi trả lời.',
    frontend: 'STATE_NOTICE',
  },
  CHAT_ALREADY_CLAIMED: {
    status: 409,
    message: 'Hội thoại đã có người khác tiếp nhận.',
    frontend: 'RELOAD_RETRY',
  },
  CHAT_ATTACHMENT_UNAVAILABLE: {
    status: 409,
    message: 'Ảnh đính kèm không còn dùng được. Vui lòng chọn và tải lên lại.',
    frontend: 'SHOW_MESSAGE',
  },
  CHAT_TOO_MANY_PENDING_IMAGES: {
    status: 409,
    message: 'Bạn có quá nhiều ảnh đã tải lên nhưng chưa gửi.',
    frontend: 'SHOW_MESSAGE',
  },
  CHAT_IMAGE_INVALID: {
    status: 400,
    message: 'Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ.',
    frontend: 'SHOW_MESSAGE',
  },
  CHAT_IMAGE_HEIC_UNSUPPORTED: {
    status: 415,
    message: 'Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP.',
    frontend: 'SHOW_MESSAGE',
  },
  DUPLICATE_RESOURCE: {
    status: 409,
    message: 'Dữ liệu đã tồn tại, không thể tạo trùng.',
    frontend: 'FIELD_ERRORS',
  },
  OPTIMISTIC_LOCK_FAILED: {
    status: 409,
    message: 'Dữ liệu đã được người khác cập nhật. Vui lòng tải lại và thử lại.',
    frontend: 'RELOAD_RETRY',
  },
  CONCURRENCY_CONFLICT: {
    status: 409,
    message: 'Dữ liệu đang được xử lý đồng thời bởi yêu cầu khác. Vui lòng tải lại và thử lại.',
    frontend: 'RELOAD_RETRY',
  },
  INVALID_STATE_TRANSITION: {
    status: 409,
    message: 'Trạng thái hiện tại không cho phép thực hiện thao tác này.',
    frontend: 'STATE_NOTICE',
  },
  PRODUCT_OUT_OF_STOCK: {
    status: 409,
    message: 'Sản phẩm không đủ hàng hoặc đã ngừng bán.',
    frontend: 'STATE_NOTICE',
  },
  RATE_LIMITED: {
    status: 429,
    message: 'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
    frontend: 'RETRY_LATER',
  },
  INTERNAL_ERROR: {
    status: 500,
    message: 'Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId.',
    frontend: 'CONTACT_SUPPORT',
  },
  DATABASE_ERROR: {
    status: 500,
    message: 'Hệ thống gặp lỗi khi xử lý dữ liệu. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId.',
    frontend: 'CONTACT_SUPPORT',
  },
  DEPENDENCY_UNAVAILABLE: {
    status: 503,
    message: 'Một dịch vụ phụ trợ tạm thời không khả dụng. Vui lòng thử lại sau.',
    frontend: 'RETRY_LATER',
  },
  HTTP_ERROR: {
    status: 400,
    message: 'Yêu cầu không hợp lệ.',
    frontend: 'FIX_REQUEST',
  },
  AUTH_UNAUTHORIZED: {
    status: 401,
    message: 'Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục.',
    frontend: 'REFRESH_OR_LOGIN',
  },
  AUTH_TOKEN_EXPIRED: {
    status: 401,
    message: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
    frontend: 'REFRESH_OR_LOGIN',
  },
  AUTH_TOKEN_INVALID: {
    status: 401,
    message: 'Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
    frontend: 'REFRESH_OR_LOGIN',
  },
  AUTH_SESSION_EXPIRED: {
    status: 401,
    message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    frontend: 'REFRESH_OR_LOGIN',
  },
  AUTH_REFRESH_REUSED: {
    status: 401,
    message: 'Phiên đăng nhập không còn an toàn và đã bị hủy. Vui lòng đăng nhập lại.',
    frontend: 'LOGIN_AGAIN',
  },
  AUTH_INVALID_CREDENTIALS: {
    status: 401,
    message: 'Email hoặc mật khẩu không đúng.',
    frontend: 'SHOW_MESSAGE',
  },
  AUTH_ACCOUNT_LOCKED: {
    status: 401,
    message: 'Tài khoản tạm thời bị khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau.',
    frontend: 'RETRY_LATER',
  },
  AUTH_EMAIL_UNVERIFIED: {
    status: 401,
    message: 'Email chưa được xác minh. Vui lòng xác minh email trước khi đăng nhập.',
    frontend: 'SHOW_MESSAGE',
  },
  AUTH_MFA_REQUIRED: {
    status: 401,
    message: 'Cần nhập mã xác thực hai bước để tiếp tục.',
    frontend: 'MFA_PROMPT',
  },
  AUTH_RESET_TOKEN_INVALID: {
    status: 409,
    message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
    frontend: 'SHOW_MESSAGE',
  },
  INVITATION_TOKEN_INVALID: {
    status: 409,
    message: 'Lời mời không hợp lệ hoặc đã hết hạn.',
    frontend: 'SHOW_MESSAGE',
  },
  AUTH_FORBIDDEN: {
    status: 403,
    message: 'Bạn không có quyền thực hiện thao tác này.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  PERMISSION_DENIED: {
    status: 403,
    message: 'Bạn không còn quyền thực hiện thao tác này.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  PORTAL_MISMATCH: {
    status: 403,
    message: 'Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  PATIENT_SCOPE_DENIED: {
    status: 403,
    message: 'Bạn không có quyền truy cập dữ liệu của bệnh nhân này.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  CLINIC_SCOPE_DENIED: {
    status: 403,
    message: 'Bạn không thuộc cơ sở hoặc tổ chức được yêu cầu.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  RELATIONSHIP_REQUIRED: {
    status: 403,
    message: 'Bạn chưa có quan hệ điều trị với bệnh nhân này.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  RECORD_ACCESS_DENIED: {
    status: 403,
    message: 'Bạn không có quyền xem hồ sơ bệnh án này.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  LESION_ACCESS_DENIED: {
    status: 403,
    message: 'Bạn không có quyền truy cập dữ liệu tổn thương này.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  CLINICIAN_REQUIRED: {
    status: 403,
    message: 'Chỉ nhân viên y tế mới được thực hiện thao tác này.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  CLINICAL_AUTHORSHIP_REQUIRED: {
    status: 403,
    message: 'Chỉ bác sĩ phụ trách mới được ghi nhận nội dung chuyên môn này.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  KIOSK_DEVICE_UNAUTHORIZED: {
    status: 403,
    message: 'Thiết bị này chưa được cấp quyền check-in cho bệnh nhân.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  FEATURE_DISABLED: {
    status: 403,
    message: 'Tính năng này hiện chưa được bật cho tổ chức của bạn.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  BREAK_GLASS_REASON_REQUIRED: {
    status: 403,
    message: 'Cần nhập lý do truy cập khẩn cấp.',
    frontend: 'FIELD_ERRORS',
  },
  BREAK_GLASS_GRANT_REQUIRED: {
    status: 403,
    message: 'Cần được cấp quyền truy cập khẩn cấp còn hiệu lực.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  MFA_NOT_ENABLED: {
    status: 403,
    message: 'Tài khoản chưa bật xác thực hai bước.',
    frontend: 'MFA_PROMPT',
  },
  MFA_INVALID_CODE: {
    status: 403,
    message: 'Mã xác thực hai bước không đúng hoặc đã hết hạn.',
    frontend: 'MFA_PROMPT',
  },
  MFA_ALREADY_ENABLED: {
    status: 409,
    message: 'Tài khoản đã bật xác thực hai bước.',
    frontend: 'SHOW_MESSAGE',
  },
  MFA_ENROLLMENT_NOT_STARTED: {
    status: 409,
    message: 'Chưa bắt đầu đăng ký xác thực hai bước. Vui lòng bắt đầu lại từ đầu.',
    frontend: 'STATE_NOTICE',
  },
  UPLOAD_URL_INVALID: {
    status: 403,
    message: 'Chữ ký liên kết tệp không hợp lệ.',
    frontend: 'FORBIDDEN_NOTICE',
  },
  UPLOAD_URL_EXPIRED: {
    status: 403,
    message: 'Liên kết tệp đã hết hạn. Vui lòng tải lại trang để lấy liên kết mới.',
    frontend: 'RELOAD_RETRY',
  },
  PATIENT_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy bệnh nhân.',
    frontend: 'NOT_FOUND_STATE',
  },
  ENCOUNTER_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy lượt khám.',
    frontend: 'NOT_FOUND_STATE',
  },
  USER_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy người dùng.',
    frontend: 'NOT_FOUND_STATE',
  },
  APPOINTMENT_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy lịch hẹn.',
    frontend: 'NOT_FOUND_STATE',
  },
  MEDICAL_RECORD_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy bệnh án.',
    frontend: 'NOT_FOUND_STATE',
  },
  CLINIC_LOCATION_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy cơ sở khám.',
    frontend: 'NOT_FOUND_STATE',
  },
  ORGANIZATION_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy tổ chức.',
    frontend: 'NOT_FOUND_STATE',
  },
  WORKFLOW_TEMPLATE_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy mẫu quy trình.',
    frontend: 'NOT_FOUND_STATE',
  },
  WORKFLOW_INSTANCE_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy quy trình đang chạy của lượt khám.',
    frontend: 'NOT_FOUND_STATE',
  },
  WORKFLOW_TASK_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy công việc trong quy trình.',
    frontend: 'NOT_FOUND_STATE',
  },
  CARE_PLAN_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy kế hoạch chăm sóc.',
    frontend: 'NOT_FOUND_STATE',
  },
  CLINICAL_ORDER_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy chỉ định cận lâm sàng.',
    frontend: 'NOT_FOUND_STATE',
  },
  RECONSTRUCTION_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy mô hình 3D.',
    frontend: 'NOT_FOUND_STATE',
  },
  RECONSTRUCTION_FILE_NOT_FOUND: {
    status: 404,
    message: 'Tệp của mô hình 3D chưa sẵn sàng.',
    frontend: 'NOT_FOUND_STATE',
  },
  RECONSTRUCTION_NOT_READY: {
    status: 409,
    message: 'Mô hình 3D chưa xử lý xong.',
    frontend: 'STATE_NOTICE',
  },
  RECONSTRUCTION_NOT_FAILED: {
    status: 409,
    message: 'Chỉ chạy lại được mô hình bị lỗi.',
    frontend: 'STATE_NOTICE',
  },
  LESION_IMAGE_REJECTED: {
    status: 422,
    message: 'Ảnh hoặc gợi ý phân đoạn không dùng được.',
    frontend: 'STATE_NOTICE',
  },
  LESION_AI_UNAVAILABLE: {
    status: 503,
    message: 'Dịch vụ phân tích ảnh tạm thời không khả dụng.',
    frontend: 'CONTACT_SUPPORT',
  },
  MEASUREMENT_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy số đo tổn thương.',
    frontend: 'NOT_FOUND_STATE',
  },
  MEASUREMENT_ALREADY_CONFIRMED: {
    status: 409,
    message: 'Số đo này đã được bác sĩ xác nhận.',
    frontend: 'STATE_NOTICE',
  },
  MEASUREMENT_REVISION_CONFLICT: {
    status: 409,
    message: 'Lần khám này vừa có số đo mới, hãy tải lại.',
    frontend: 'STATE_NOTICE',
  },
  MEASUREMENT_OBSERVATION_REJECTED: {
    status: 409,
    message: 'Lần khám đã bị từ chối nên không đo được.',
    frontend: 'STATE_NOTICE',
  },
  LESION_HAS_CLINICAL_RECORDS: {
    status: 409,
    message: 'Tổn thương đã có ảnh hoặc lịch sử trong hồ sơ bệnh án nên không thể xoá.',
    frontend: 'STATE_NOTICE',
  },
  LESION_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy tổn thương.',
    frontend: 'NOT_FOUND_STATE',
  },
  QUEUE_TICKET_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy số thứ tự trong hàng đợi.',
    frontend: 'NOT_FOUND_STATE',
  },
  UPLOAD_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy tệp tải lên.',
    frontend: 'NOT_FOUND_STATE',
  },
  ALLERGY_NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy bản ghi dị ứng.',
    frontend: 'NOT_FOUND_STATE',
  },
  UPLOAD_OBJECT_MISSING: {
    status: 409,
    message: 'Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại.',
    frontend: 'SHOW_MESSAGE',
  },
  LOCAL_STORAGE_DISABLED: {
    status: 404,
    message: 'Dịch vụ phục vụ tệp cục bộ đang tắt.',
    frontend: 'CONTACT_SUPPORT',
  },
  APPOINTMENT_SLOT_UNAVAILABLE: {
    status: 409,
    message: 'Khung giờ này không còn trống. Vui lòng chọn khung giờ khác.',
    frontend: 'STATE_NOTICE',
  },
  APPOINTMENT_PATIENT_TIME_CONFLICT: {
    status: 409,
    message: 'Bạn đã có lịch hẹn khác trùng thời gian này.',
    frontend: 'STATE_NOTICE',
  },
  APPOINTMENT_NOT_CANCELLABLE: {
    status: 409,
    message: 'Lịch hẹn ở trạng thái hiện tại không thể thực hiện thao tác này.',
    frontend: 'STATE_NOTICE',
  },
  QR_INVALID: {
    status: 422,
    message: 'Mã check-in không hợp lệ hoặc đã được sử dụng.',
    frontend: 'SHOW_MESSAGE',
  },
  QR_EXPIRED: {
    status: 422,
    message: 'Mã check-in đã hết hạn.',
    frontend: 'SHOW_MESSAGE',
  },
  QR_REVOKED: {
    status: 422,
    message: 'Mã check-in đã bị thu hồi.',
    frontend: 'SHOW_MESSAGE',
  },
  QUEUE_TICKET_NOT_WAITING: {
    status: 409,
    message: 'Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này.',
    frontend: 'RELOAD_RETRY',
  },
  QUEUE_EMPTY: {
    status: 404,
    message: 'Hiện không có bệnh nhân nào đang chờ.',
    frontend: 'SHOW_MESSAGE',
  },
  INVALID_ACTIVITY_TRANSITION: {
    status: 422,
    message: 'Hoạt động không thể chuyển sang trạng thái được yêu cầu.',
    frontend: 'STATE_NOTICE',
  },
  ENCOUNTER_CLOSE_REQUIRES_SIGNED_RECORD: {
    status: 409,
    message: 'Chỉ đóng được lượt khám sau khi bệnh án đã được ký.',
    frontend: 'STATE_NOTICE',
  },
  ENCOUNTER_CLOSE_BLOCKED_BY_CRITICAL_RESULT: {
    status: 409,
    message: 'Chưa thể đóng lượt khám khi còn kết quả nguy hiểm chưa được xác nhận.',
    frontend: 'STATE_NOTICE',
  },
  DIAGNOSIS_RATIONALE_REQUIRED: {
    status: 400,
    message: 'Cần nhập lý do chuyên môn khi thay đổi chẩn đoán của AI.',
    frontend: 'FIELD_ERRORS',
  },
  CLINICAL_ORDER_INVALID_TRANSITION: {
    status: 409,
    message: 'Chỉ định ở trạng thái hiện tại không thể thực hiện thao tác này.',
    frontend: 'STATE_NOTICE',
  },
  RESULT_NOT_CRITICAL: {
    status: 409,
    message: 'Kết quả này không được đánh dấu là nguy hiểm.',
    frontend: 'STATE_NOTICE',
  },
  MEDICAL_RECORD_ALREADY_SIGNED: {
    status: 409,
    message: 'Bệnh án đã được ký nên không thể thay đổi.',
    frontend: 'STATE_NOTICE',
  },
  MEDICAL_RECORD_COMPLETION_REQUIRED: {
    status: 409,
    message: 'Bệnh án còn thiếu nội dung bắt buộc trước khi ký.',
    frontend: 'STATE_NOTICE',
  },
  MEDICAL_RECORD_REOPEN_REASON_REQUIRED: {
    status: 400,
    message: 'Cần nhập lý do khi mở lại bệnh án.',
    frontend: 'FIELD_ERRORS',
  },
  CLINICAL_PLAN_REQUIRED_FOR_ACTIVATION: {
    status: 409,
    message: 'Cần có kế hoạch điều trị đã duyệt trước khi kích hoạt quy trình.',
    frontend: 'STATE_NOTICE',
  },
  ALLERGY_ALREADY_RESOLVED: {
    status: 409,
    message: 'Bản ghi dị ứng này đã được thay thế hoặc đánh dấu nhập sai.',
    frontend: 'RELOAD_RETRY',
  },
  ALLERGY_IMMUTABLE: {
    status: 409,
    message: 'Bản ghi dị ứng này đã bị thay thế hoặc đánh dấu nhập sai nên không thể thay đổi.',
    frontend: 'RELOAD_RETRY',
  },
  NKA_CONFLICT: {
    status: 409,
    message: 'Không thể ghi nhận không dị ứng khi bệnh nhân còn dị ứng đã được xác minh.',
    frontend: 'STATE_NOTICE',
  },
  ALREADY_REVIEWED: {
    status: 409,
    message: 'Ca phân tích này đã được bác sĩ đánh giá trước đó.',
    frontend: 'RELOAD_RETRY',
  },
  COMPARISON_NOT_READY_FOR_REVIEW: {
    status: 409,
    message: 'Cần hoàn tất phân tích trước khi bác sĩ đánh giá.',
    frontend: 'STATE_NOTICE',
  },
  COMPARISON_CONCURRENTLY_REVIEWED: {
    status: 409,
    message: 'Phép so sánh vừa được thay đổi bởi người khác. Vui lòng tải lại.',
    frontend: 'RELOAD_RETRY',
  },
  OBSERVATION_CONCURRENTLY_MODIFIED: {
    status: 409,
    message: 'Lần theo dõi vừa được thay đổi bởi người khác. Vui lòng tải lại.',
    frontend: 'RELOAD_RETRY',
  },
  OBSERVATION_IMAGE_REQUIRED: {
    status: 409,
    message: 'Cần ít nhất một ảnh gốc trước khi gửi lần theo dõi.',
    frontend: 'STATE_NOTICE',
  },
  OBSERVATION_IMAGE_UNUSABLE: {
    status: 409,
    message: 'Lần theo dõi có ảnh không dùng được nên không thể so sánh.',
    frontend: 'STATE_NOTICE',
  },
  OBSERVATION_NOT_READY: {
    status: 409,
    message: 'Cả hai lần theo dõi phải sẵn sàng để đánh giá trước khi so sánh.',
    frontend: 'STATE_NOTICE',
  },
  INVALID_OBSERVATION_STATE: {
    status: 409,
    message: 'Lần theo dõi ở trạng thái hiện tại không thể thực hiện thao tác này.',
    frontend: 'STATE_NOTICE',
  },
  LESION_IMAGE_ALREADY_ATTACHED: {
    status: 409,
    message: 'Ảnh đã được gắn vào một lần theo dõi khác.',
    frontend: 'STATE_NOTICE',
  },
  OTHER_SIDE_MASK_MISSING: {
    status: 409,
    message: 'Không thể tính lại diện tích vì mốc còn lại chưa có mặt nạ phân đoạn.',
    frontend: 'STATE_NOTICE',
  },
  INVALID_AVATAR_UPLOAD: {
    status: 409,
    message: 'Ảnh đại diện phải là ảnh đã xác nhận do chính bạn tải lên.',
    frontend: 'SHOW_MESSAGE',
  },
  WORKFLOW_CYCLE_DETECTED: {
    status: 422,
    message: 'Các bước phụ thuộc tạo thành vòng lặp.',
    frontend: 'FIELD_ERRORS',
  },
  WORKFLOW_TASK_ALREADY_CLAIMED: {
    status: 409,
    message: 'Công việc đã được nhân viên khác nhận.',
    frontend: 'RELOAD_RETRY',
  },
  WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY: {
    status: 409,
    message: 'Bước bắt buộc không thể bị sửa, bỏ qua hoặc xóa.',
    frontend: 'STATE_NOTICE',
  },
  WORKFLOW_TASK_NOT_AD_HOC: {
    status: 409,
    message: 'Chỉ công việc phát sinh thêm mới được chỉnh sửa hoặc xóa trực tiếp.',
    frontend: 'STATE_NOTICE',
  },
  WORKFLOW_INSTANCE_INCOMPLETE_MANDATORY_TASKS: {
    status: 409,
    message: 'Còn công việc bắt buộc chưa hoàn thành hoặc bỏ qua.',
    frontend: 'STATE_NOTICE',
  },
  DANGEROUS_ACTION_ALREADY_DECIDED: {
    status: 409,
    message: 'Yêu cầu này đã được quyết định.',
    frontend: 'RELOAD_RETRY',
  },
  DANGEROUS_ACTION_EXPIRED: {
    status: 409,
    message: 'Yêu cầu này đã hết hạn.',
    frontend: 'RELOAD_RETRY',
  },
  DANGEROUS_ACTION_DUPLICATE_APPROVAL: {
    status: 409,
    message: 'Bạn đã biểu quyết cho yêu cầu này rồi.',
    frontend: 'SHOW_MESSAGE',
  },
  AI_REQUEST_ALREADY_DECIDED: {
    status: 409,
    message: 'Yêu cầu này đã được xử lý trước đó.',
    frontend: 'RELOAD_RETRY',
  },
  AI_PLAN_ALREADY_ACTIVE: {
    status: 409,
    message: 'Gói AI này đang được áp dụng.',
    frontend: 'SHOW_MESSAGE',
  },
  AI_PLAN_CHANGE_PENDING: {
    status: 409,
    message: 'Đã có yêu cầu đổi gói AI đang chờ xử lý.',
    frontend: 'SHOW_MESSAGE',
  },
  AI_PLAN_UNLIMITED: {
    status: 409,
    message: 'Gói hiện tại đã không giới hạn lượt phân tích AI.',
    frontend: 'SHOW_MESSAGE',
  },
  AI_USAGE_RESERVATION_INVALID: {
    status: 409,
    message: 'Lượt dùng AI đã giữ chỗ không còn hiệu lực.',
    frontend: 'RELOAD_RETRY',
  },
  AI_QUOTA_EXHAUSTED: {
    status: 402,
    message: 'Đã hết lượt phân tích AI. Vui lòng mua thêm lượt hoặc nâng cấp gói.',
    frontend: 'SHOW_MESSAGE',
  },
  AI_IMAGE_REJECTED: {
    status: 400,
    message: 'Ảnh không đạt yêu cầu để AI phân tích. Vui lòng chụp lại ảnh rõ hơn.',
    frontend: 'SHOW_MESSAGE',
  },
  AI_SERVICE_UNAVAILABLE: {
    status: 503,
    message: 'Dịch vụ phân tích AI tạm thời không khả dụng. Vui lòng thử lại sau.',
    frontend: 'RETRY_LATER',
  },
  AI_USAGE_BUSY: {
    status: 503,
    message: 'Hệ thống đang bận ghi nhận lượt phân tích. Vui lòng thử lại sau ít phút.',
    frontend: 'RETRY_LATER',
  },
  AI_RESULT_SAVE_FAILED: {
    status: 503,
    message: 'Đã phân tích nhưng chưa lưu được kết quả. Lượt dùng không bị tính. Vui lòng thử lại.',
    frontend: 'RETRY_LATER',
  },
  AI_SERVICE_TIMEOUT: {
    status: 503,
    message: 'Dịch vụ phân tích AI phản hồi quá chậm. Vui lòng thử lại sau.',
    frontend: 'RETRY_LATER',
  },
  AI_INVALID_RESPONSE: {
    status: 502,
    message: 'Dịch vụ AI trả về kết quả không hợp lệ. Vui lòng thử lại sau.',
    frontend: 'RETRY_LATER',
  },
  AI_RESPONSE_TOO_LARGE: {
    status: 502,
    message: 'Kết quả từ dịch vụ AI vượt quá giới hạn cho phép.',
    frontend: 'RETRY_LATER',
  },
  UPLOAD_NOT_CONFIRMED: {
    status: 409,
    message: 'Tệp tải lên cần được xác nhận trước.',
    frontend: 'STATE_NOTICE',
  },
  UPLOAD_EXPIRED: {
    status: 409,
    message: 'Liên kết tải lên đã hết hạn. Vui lòng tạo lại.',
    frontend: 'RELOAD_RETRY',
  },
  UPLOAD_TOO_LARGE: {
    status: 409,
    message: 'Tệp tải lên vượt quá dung lượng cho phép.',
    frontend: 'SHOW_MESSAGE',
  },
  UPLOAD_CONTENT_TYPE_MISMATCH: {
    status: 409,
    message: 'Loại tệp thực tế không khớp với khai báo khi tải lên.',
    frontend: 'SHOW_MESSAGE',
  },
  UPLOAD_HASH_MISMATCH: {
    status: 409,
    message: 'Mã băm của tệp không khớp với xác nhận.',
    frontend: 'SHOW_MESSAGE',
  },
  UPLOAD_SIGNATURE_MISMATCH: {
    status: 409,
    message: 'Nội dung ảnh không khớp với định dạng đã khai báo.',
    frontend: 'SHOW_MESSAGE',
  },
  INVALID_STORAGE_KEY: {
    status: 400,
    message: 'Khóa lưu trữ tệp không hợp lệ.',
    frontend: 'FIX_REQUEST',
  },
  LOCAL_STORAGE_FILE_ID_REQUIRED: {
    status: 500,
    message: 'Thiếu mã tệp để tạo liên kết tải xuống cục bộ.',
    frontend: 'CONTACT_SUPPORT',
  },
  STORAGE_NOT_CONFIGURED: {
    status: 503,
    message: 'Kho lưu trữ tệp chưa được cấu hình trên hệ thống này.',
    frontend: 'CONTACT_SUPPORT',
  },
};

export function isRegisteredErrorCode(code: string): code is ErrorCode {
  return Object.prototype.hasOwnProperty.call(ERROR_CATALOG, code);
}

/** Thông điệp mặc định cho mã lỗi; dùng khi nơi  không cung cấp thông điệp riêng. */
export function defaultMessageFor(code: string): string | undefined {
  return isRegisteredErrorCode(code) ? ERROR_CATALOG[code].message : undefined;
}
