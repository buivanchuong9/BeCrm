/**
 * Việt hóa thông điệp validation của class-validator và các mã chi tiết theo
 * field. Mã (constraint / detail code) là khóa ổn định; thông điệp tiếng Việt
 * chỉ để hiển thị.
 */

function lastNumber(english: string, pattern: RegExp): string | undefined {
  return pattern.exec(english)?.[1];
}

function listAfterColon(english: string): string | undefined {
  const idx = english.indexOf(':');
  return idx >= 0 ? english.slice(idx + 1).trim() : undefined;
}

/** Thông điệp tiếng Việt cho một ràng buộc class-validator. */
export function viMessageForConstraint(constraint: string, english: string): string {
  switch (constraint) {
    case 'whitelistValidation':
      return 'Trường này không được phép gửi lên.';
    case 'isDefined':
    case 'isNotEmpty':
      return 'Trường này là bắt buộc và không được để trống.';
    case 'isEmail':
      return 'Email không đúng định dạng.';
    case 'isUuid':
      return 'Phải là mã định danh (UUID) hợp lệ.';
    case 'isInt':
      return 'Phải là số nguyên.';
    case 'isNumber':
    case 'isNumberString':
      return 'Phải là số.';
    case 'isPositive':
      return 'Phải là số dương.';
    case 'isString':
      return 'Phải là chuỗi ký tự.';
    case 'isBoolean':
      return 'Phải là true hoặc false.';
    case 'isArray':
      return 'Phải là một danh sách.';
    case 'isObject':
      return 'Phải là một đối tượng.';
    case 'isDateString':
    case 'isISO8601':
      return 'Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01).';
    case 'isDate':
      return 'Ngày không hợp lệ.';
    case 'isUrl':
      return 'Đường dẫn (URL) không hợp lệ.';
    case 'isPhoneNumber':
      return 'Số điện thoại không hợp lệ.';
    case 'matches':
      return 'Giá trị không đúng định dạng yêu cầu.';
    case 'min': {
      const n = lastNumber(english, /not be less than (-?[\d.]+)/);
      return n ? `Giá trị phải lớn hơn hoặc bằng ${n}.` : 'Giá trị quá nhỏ.';
    }
    case 'max': {
      const n = lastNumber(english, /not be greater than (-?[\d.]+)/);
      return n ? `Giá trị phải nhỏ hơn hoặc bằng ${n}.` : 'Giá trị quá lớn.';
    }
    case 'minLength': {
      const n = lastNumber(english, /longer than or equal to (\d+)/);
      return n ? `Độ dài tối thiểu là ${n} ký tự.` : 'Giá trị quá ngắn.';
    }
    case 'maxLength': {
      const n = lastNumber(english, /shorter than or equal to (\d+)/);
      return n ? `Độ dài tối đa là ${n} ký tự.` : 'Giá trị quá dài.';
    }
    case 'length':
      return 'Độ dài giá trị không hợp lệ.';
    case 'arrayNotEmpty':
      return 'Danh sách không được để trống.';
    case 'arrayMinSize': {
      const n = lastNumber(english, /at least (\d+)/);
      return n ? `Danh sách phải có ít nhất ${n} phần tử.` : 'Danh sách có quá ít phần tử.';
    }
    case 'arrayMaxSize': {
      const n = lastNumber(english, /more than (\d+)/);
      return n ? `Danh sách chỉ được có tối đa ${n} phần tử.` : 'Danh sách có quá nhiều phần tử.';
    }
    case 'arrayUnique':
      return 'Danh sách không được có phần tử trùng nhau.';
    case 'isIn':
    case 'isEnum': {
      const list = listAfterColon(english);
      return list ? `Giá trị phải là một trong: ${list}.` : 'Giá trị không nằm trong danh sách cho phép.';
    }
    case 'nestedValidation':
      return 'Dữ liệu lồng nhau không hợp lệ.';
    default:
      return 'Giá trị không hợp lệ.';
  }
}

/** Thông điệp mặc định cho mã chi tiết (details[].code) khi nơi ném lỗi không kèm message. */
const DETAIL_MESSAGES: Record<string, string> = {
  REQUIRED: 'Trường này là bắt buộc.',
  VALIDATION_FAILED: 'Giá trị không hợp lệ.',
  VALIDATION_ERROR: 'Giá trị không hợp lệ.',
  UNSUPPORTED_VALUE: 'Giá trị không được hỗ trợ.',
  INVALID_FORMAT: 'Giá trị không đúng định dạng.',
  INVALID_FILE_FORMAT: 'Định dạng tệp không được hỗ trợ.',
  INVALID_RANGE: 'Khoảng thời gian không hợp lệ.',
  INVALID_WINDOW_RANGE: 'Giờ bắt đầu phải trước giờ kết thúc.',
  INVALID_EFFECTIVE_RANGE: 'Ngày hết hiệu lực không được trước ngày bắt đầu hiệu lực.',
  INVALID_SLOT_REFERENCE: 'Mã khung giờ không hợp lệ.',
  INVALID_PUBLISHED_VERSION: 'Phải dùng phiên bản đã xuất bản của phác đồ.',
  NO_MATERIAL_CHANGE: 'Cần thay đổi ít nhất một trường.',
  DUPLICATE_IMAGE_ASSET: 'Danh sách ảnh có ảnh bị trùng.',
  OBSERVATIONS_MUST_DIFFER: 'Hai lần theo dõi để so sánh phải khác nhau.',
  LESION_PATIENT_MISMATCH: 'Tổn thương không thuộc bệnh nhân này.',
  DUPLICATE_PRESCRIPTION_ID: 'Danh sách thuốc nghi ngờ có mã bị trùng.',
  DUPLICATE_CLINICAL_METRIC: 'Chỉ số lâm sàng bị khai báo trùng.',
  METRIC_SOURCE_NOT_ALLOWED: 'Nguồn của chỉ số lâm sàng không được phép.',
  MEASUREMENT_METHOD_REQUIRED: 'Cần nhập phương pháp đo.',
  UNKNOWN_COMPARISON_METRIC: 'Chỉ số so sánh không tồn tại.',
  INVALID_METRIC_VALUE: 'Giá trị chỉ số không hợp lệ.',
  METRIC_OUT_OF_RANGE: 'Giá trị chỉ số nằm ngoài khoảng cho phép.',
  CORRECTION_REQUIRES_MODIFIED_DECISION: 'Chỉnh sửa chỉ số chỉ hợp lệ khi quyết định là "đã chỉnh sửa".',
  WORKFLOW_CYCLE_DETECTED: 'Các bước phụ thuộc tạo thành vòng lặp.',
  WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY: 'Bước bắt buộc không thể bị xóa hoặc sửa.',
  CONCURRENCY_CONFLICT: 'Phiên bản đã thay đổi.',
  WEAK_PASSWORD: 'Mật khẩu quá yếu.',
};

export function viMessageForDetailCode(code: string): string {
  return DETAIL_MESSAGES[code] ?? 'Giá trị không hợp lệ.';
}
