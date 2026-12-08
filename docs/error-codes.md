# Danh mục mã lỗi API

> TỰ SINH bởi `npm run docs:errors` từ `src/core/errors/error-codes.ts` — không sửa tay.

## Hợp đồng phản hồi lỗi

```json
{
  "success": false,
  "statusCode": 409,
  "code": "OPTIMISTIC_LOCK_FAILED",
  "message": "Lịch hẹn vừa được người khác cập nhật. Vui lòng tải lại và thử lại.",
  "errors": {},
  "requestId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "timestamp": "2026-12-01T15:00:00.000Z",
  "path": "/api/v1/appointments/3fa85f64-5717-4562-b3fc-2c963f66afa6/cancellations"
}
```

- `statusCode`, `timestamp`, `path` là trường **bổ sung** (v2.9.0); `success`, `code`, `message`, `errors`, `requestId` giữ nguyên như trước.
- `code`: mã ổn định UPPER_SNAKE_CASE — **dùng để rẽ nhánh xử lý**. Không phân tích `message`.
- `message`: tiếng Việt, hiển thị trực tiếp được cho người dùng.
- `errors`: `{ tênField: lýDo }` cho lỗi theo field (field lồng nhau dùng dấu chấm); `{}` nếu lỗi không gắn field.
- `path` không gồm query string.

## 400 — Dữ liệu không hợp lệ

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `AI_IMAGE_REJECTED` | Ảnh không đạt yêu cầu để AI phân tích. Vui lòng chụp lại ảnh rõ hơn. | `SHOW_MESSAGE` |
| `CHAT_IMAGE_INVALID` | Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ. | `SHOW_MESSAGE` |
| `DIAGNOSIS_RATIONALE_REQUIRED` | Cần nhập lý do chuyên môn khi thay đổi chẩn đoán của AI. | `FIELD_ERRORS` |
| `HTTP_ERROR` | Yêu cầu không hợp lệ. | `FIX_REQUEST` |
| `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | `FIX_REQUEST` |
| `INVALID_FILTER` | Bộ lọc hoặc khoảng thời gian không hợp lệ. | `FIELD_ERRORS` |
| `INVALID_REQUEST_BODY` | Nội dung yêu cầu không đúng định dạng JSON hoặc bị thiếu. | `FIELD_ERRORS` |
| `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. | `NOT_FOUND_STATE` |
| `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | `FIX_REQUEST` |
| `MEDICAL_RECORD_REOPEN_REASON_REQUIRED` | Cần nhập lý do khi mở lại bệnh án. | `FIELD_ERRORS` |
| `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. | `FIELD_ERRORS` |

## 401 — Chưa xác thực

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `AUTH_ACCOUNT_LOCKED` | Tài khoản tạm thời bị khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau. | `RETRY_LATER` |
| `AUTH_EMAIL_UNVERIFIED` | Email chưa được xác minh. Vui lòng xác minh email trước khi đăng nhập. | `SHOW_MESSAGE` |
| `AUTH_INVALID_CREDENTIALS` | Email hoặc mật khẩu không đúng. | `SHOW_MESSAGE` |
| `AUTH_MFA_REQUIRED` | Cần nhập mã xác thực hai bước để tiếp tục. | `MFA_PROMPT` |
| `AUTH_REFRESH_REUSED` | Phiên đăng nhập không còn an toàn và đã bị hủy. Vui lòng đăng nhập lại. | `LOGIN_AGAIN` |
| `AUTH_SESSION_EXPIRED` | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. | `REFRESH_OR_LOGIN` |
| `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | `REFRESH_OR_LOGIN` |
| `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | `REFRESH_OR_LOGIN` |
| `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | `REFRESH_OR_LOGIN` |

## 402 — Hết hạn mức

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `AI_QUOTA_EXHAUSTED` | Đã hết lượt phân tích AI. Vui lòng mua thêm lượt hoặc nâng cấp gói. | `SHOW_MESSAGE` |

## 403 — Không đủ quyền

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | `FORBIDDEN_NOTICE` |
| `BREAK_GLASS_GRANT_REQUIRED` | Cần được cấp quyền truy cập khẩn cấp còn hiệu lực. | `FORBIDDEN_NOTICE` |
| `BREAK_GLASS_REASON_REQUIRED` | Cần nhập lý do truy cập khẩn cấp. | `FIELD_ERRORS` |
| `CHAT_CARE_RELATIONSHIP_REQUIRED` | Bạn cần có lịch hẹn hoặc lượt khám tại phòng khám trước khi nhắn tin. | `SHOW_MESSAGE` |
| `CLINICAL_AUTHORSHIP_REQUIRED` | Chỉ bác sĩ phụ trách mới được ghi nhận nội dung chuyên môn này. | `FORBIDDEN_NOTICE` |
| `CLINICIAN_REQUIRED` | Chỉ nhân viên y tế mới được thực hiện thao tác này. | `FORBIDDEN_NOTICE` |
| `CLINIC_SCOPE_DENIED` | Bạn không thuộc cơ sở hoặc tổ chức được yêu cầu. | `FORBIDDEN_NOTICE` |
| `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | `FORBIDDEN_NOTICE` |
| `KIOSK_DEVICE_UNAUTHORIZED` | Thiết bị này chưa được cấp quyền check-in cho bệnh nhân. | `FORBIDDEN_NOTICE` |
| `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | `FORBIDDEN_NOTICE` |
| `MEETING_CONSENT_REQUIRED` | Bạn cần đồng ý khám từ xa trước khi vào cuộc gọi. | `SHOW_MESSAGE` |
| `MFA_INVALID_CODE` | Mã xác thực hai bước không đúng hoặc đã hết hạn. | `MFA_PROMPT` |
| `MFA_NOT_ENABLED` | Tài khoản chưa bật xác thực hai bước. | `MFA_PROMPT` |
| `PATIENT_SCOPE_DENIED` | Bạn không có quyền truy cập dữ liệu của bệnh nhân này. | `FORBIDDEN_NOTICE` |
| `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | `FORBIDDEN_NOTICE` |
| `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | `FORBIDDEN_NOTICE` |
| `RECORD_ACCESS_DENIED` | Bạn không có quyền xem hồ sơ bệnh án này. | `FORBIDDEN_NOTICE` |
| `RELATIONSHIP_REQUIRED` | Bạn chưa có quan hệ điều trị với bệnh nhân này. | `FORBIDDEN_NOTICE` |
| `UPLOAD_URL_EXPIRED` | Liên kết tệp đã hết hạn. Vui lòng tải lại trang để lấy liên kết mới. | `RELOAD_RETRY` |
| `UPLOAD_URL_INVALID` | Chữ ký liên kết tệp không hợp lệ. | `FORBIDDEN_NOTICE` |

## 404 — Không tìm thấy

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `ALLERGY_NOT_FOUND` | Không tìm thấy bản ghi dị ứng. | `NOT_FOUND_STATE` |
| `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn. | `NOT_FOUND_STATE` |
| `CARE_PLAN_NOT_FOUND` | Không tìm thấy kế hoạch chăm sóc. | `NOT_FOUND_STATE` |
| `CLINICAL_ORDER_NOT_FOUND` | Không tìm thấy chỉ định cận lâm sàng. | `NOT_FOUND_STATE` |
| `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | `NOT_FOUND_STATE` |
| `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | `NOT_FOUND_STATE` |
| `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | `NOT_FOUND_STATE` |
| `LOCAL_STORAGE_DISABLED` | Dịch vụ phục vụ tệp cục bộ đang tắt. | `CONTACT_SUPPORT` |
| `MEASUREMENT_NOT_FOUND` | Không tìm thấy số đo tổn thương. | `NOT_FOUND_STATE` |
| `MEDICAL_RECORD_NOT_FOUND` | Không tìm thấy bệnh án. | `NOT_FOUND_STATE` |
| `ORGANIZATION_NOT_FOUND` | Không tìm thấy tổ chức. | `NOT_FOUND_STATE` |
| `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | `NOT_FOUND_STATE` |
| `QUEUE_EMPTY` | Hiện không có bệnh nhân nào đang chờ. | `SHOW_MESSAGE` |
| `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | `NOT_FOUND_STATE` |
| `RECONSTRUCTION_FILE_NOT_FOUND` | Tệp của mô hình 3D chưa sẵn sàng. | `NOT_FOUND_STATE` |
| `RECONSTRUCTION_NOT_FOUND` | Không tìm thấy mô hình 3D. | `NOT_FOUND_STATE` |
| `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | `NOT_FOUND_STATE` |
| `ROUTE_NOT_FOUND` | Đường dẫn API không tồn tại. | `FIX_REQUEST` |
| `UPLOAD_NOT_FOUND` | Không tìm thấy tệp tải lên. | `NOT_FOUND_STATE` |
| `USER_NOT_FOUND` | Không tìm thấy người dùng. | `NOT_FOUND_STATE` |
| `WORKFLOW_INSTANCE_NOT_FOUND` | Không tìm thấy quy trình đang chạy của lượt khám. | `NOT_FOUND_STATE` |
| `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | `NOT_FOUND_STATE` |
| `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy mẫu quy trình. | `NOT_FOUND_STATE` |

## 405 — 

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `METHOD_NOT_ALLOWED` | Phương thức HTTP không được hỗ trợ cho đường dẫn này. | `FIX_REQUEST` |

## 409 — Xung đột trạng thái

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `AI_PLAN_ALREADY_ACTIVE` | Gói AI này đang được áp dụng. | `SHOW_MESSAGE` |
| `AI_PLAN_CHANGE_PENDING` | Đã có yêu cầu đổi gói AI đang chờ xử lý. | `SHOW_MESSAGE` |
| `AI_PLAN_UNLIMITED` | Gói hiện tại đã không giới hạn lượt phân tích AI. | `SHOW_MESSAGE` |
| `AI_REQUEST_ALREADY_DECIDED` | Yêu cầu này đã được xử lý trước đó. | `RELOAD_RETRY` |
| `AI_USAGE_RESERVATION_INVALID` | Lượt dùng AI đã giữ chỗ không còn hiệu lực. | `RELOAD_RETRY` |
| `ALLERGY_ALREADY_RESOLVED` | Bản ghi dị ứng này đã được thay thế hoặc đánh dấu nhập sai. | `RELOAD_RETRY` |
| `ALLERGY_IMMUTABLE` | Bản ghi dị ứng này đã bị thay thế hoặc đánh dấu nhập sai nên không thể thay đổi. | `RELOAD_RETRY` |
| `ALREADY_REVIEWED` | Ca phân tích này đã được bác sĩ đánh giá trước đó. | `RELOAD_RETRY` |
| `APPOINTMENT_NOT_CANCELLABLE` | Lịch hẹn ở trạng thái hiện tại không thể thực hiện thao tác này. | `STATE_NOTICE` |
| `APPOINTMENT_PATIENT_TIME_CONFLICT` | Bạn đã có lịch hẹn khác trùng thời gian này. | `STATE_NOTICE` |
| `APPOINTMENT_SLOT_UNAVAILABLE` | Khung giờ này không còn trống. Vui lòng chọn khung giờ khác. | `STATE_NOTICE` |
| `AUTH_RESET_TOKEN_INVALID` | Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. | `SHOW_MESSAGE` |
| `CHAT_ALREADY_CLAIMED` | Hội thoại đã có người khác tiếp nhận. | `RELOAD_RETRY` |
| `CHAT_ATTACHMENT_UNAVAILABLE` | Ảnh đính kèm không còn dùng được. Vui lòng chọn và tải lên lại. | `SHOW_MESSAGE` |
| `CHAT_CONVERSATION_CLOSED` | Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin. | `STATE_NOTICE` |
| `CHAT_NOT_ASSIGNED` | Bạn cần nhận hội thoại này trước khi trả lời. | `STATE_NOTICE` |
| `CHAT_TOO_MANY_PENDING_IMAGES` | Bạn có quá nhiều ảnh đã tải lên nhưng chưa gửi. | `SHOW_MESSAGE` |
| `CLINICAL_ORDER_INVALID_TRANSITION` | Chỉ định ở trạng thái hiện tại không thể thực hiện thao tác này. | `STATE_NOTICE` |
| `CLINICAL_PLAN_REQUIRED_FOR_ACTIVATION` | Cần có kế hoạch điều trị đã duyệt trước khi kích hoạt quy trình. | `STATE_NOTICE` |
| `COMPARISON_CONCURRENTLY_REVIEWED` | Phép so sánh vừa được thay đổi bởi người khác. Vui lòng tải lại. | `RELOAD_RETRY` |
| `COMPARISON_NOT_READY_FOR_REVIEW` | Cần hoàn tất phân tích trước khi bác sĩ đánh giá. | `STATE_NOTICE` |
| `CONCURRENCY_CONFLICT` | Dữ liệu đang được xử lý đồng thời bởi yêu cầu khác. Vui lòng tải lại và thử lại. | `RELOAD_RETRY` |
| `CONFLICT` | Thao tác xung đột với trạng thái hiện tại của dữ liệu. | `RELOAD_RETRY` |
| `DANGEROUS_ACTION_ALREADY_DECIDED` | Yêu cầu này đã được quyết định. | `RELOAD_RETRY` |
| `DANGEROUS_ACTION_DUPLICATE_APPROVAL` | Bạn đã biểu quyết cho yêu cầu này rồi. | `SHOW_MESSAGE` |
| `DANGEROUS_ACTION_EXPIRED` | Yêu cầu này đã hết hạn. | `RELOAD_RETRY` |
| `DUPLICATE_RESOURCE` | Dữ liệu đã tồn tại, không thể tạo trùng. | `FIELD_ERRORS` |
| `ENCOUNTER_CLOSE_BLOCKED_BY_CRITICAL_RESULT` | Chưa thể đóng lượt khám khi còn kết quả nguy hiểm chưa được xác nhận. | `STATE_NOTICE` |
| `ENCOUNTER_CLOSE_REQUIRES_SIGNED_RECORD` | Chỉ đóng được lượt khám sau khi bệnh án đã được ký. | `STATE_NOTICE` |
| `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | `RETRY_LATER` |
| `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | `FIX_REQUEST` |
| `INVALID_AVATAR_UPLOAD` | Ảnh đại diện phải là ảnh đã xác nhận do chính bạn tải lên. | `SHOW_MESSAGE` |
| `INVALID_OBSERVATION_STATE` | Lần theo dõi ở trạng thái hiện tại không thể thực hiện thao tác này. | `STATE_NOTICE` |
| `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | `STATE_NOTICE` |
| `INVITATION_TOKEN_INVALID` | Lời mời không hợp lệ hoặc đã hết hạn. | `SHOW_MESSAGE` |
| `LESION_HAS_CLINICAL_RECORDS` | Tổn thương đã có ảnh hoặc lịch sử trong hồ sơ bệnh án nên không thể xoá. | `STATE_NOTICE` |
| `LESION_IMAGE_ALREADY_ATTACHED` | Ảnh đã được gắn vào một lần theo dõi khác. | `STATE_NOTICE` |
| `MEASUREMENT_ALREADY_CONFIRMED` | Số đo này đã được bác sĩ xác nhận. | `STATE_NOTICE` |
| `MEASUREMENT_OBSERVATION_REJECTED` | Lần khám đã bị từ chối nên không đo được. | `STATE_NOTICE` |
| `MEASUREMENT_REVISION_CONFLICT` | Lần khám này vừa có số đo mới, hãy tải lại. | `STATE_NOTICE` |
| `MEDICAL_RECORD_ALREADY_SIGNED` | Bệnh án đã được ký nên không thể thay đổi. | `STATE_NOTICE` |
| `MEDICAL_RECORD_COMPLETION_REQUIRED` | Bệnh án còn thiếu nội dung bắt buộc trước khi ký. | `STATE_NOTICE` |
| `MEETING_ENDED` | Cuộc gọi đã kết thúc. | `STATE_NOTICE` |
| `MEETING_FULL` | Phòng gọi đã đủ 5 người. | `STATE_NOTICE` |
| `MEETING_GROUP_CONSENT_REQUIRED` | Người bệnh chưa đồng ý cho thêm người vào cuộc gọi. | `STATE_NOTICE` |
| `MEETING_NOT_AVAILABLE` | Lịch hẹn này hiện không thể gọi video. | `STATE_NOTICE` |
| `MFA_ALREADY_ENABLED` | Tài khoản đã bật xác thực hai bước. | `SHOW_MESSAGE` |
| `MFA_ENROLLMENT_NOT_STARTED` | Chưa bắt đầu đăng ký xác thực hai bước. Vui lòng bắt đầu lại từ đầu. | `STATE_NOTICE` |
| `NKA_CONFLICT` | Không thể ghi nhận không dị ứng khi bệnh nhân còn dị ứng đã được xác minh. | `STATE_NOTICE` |
| `OBSERVATION_CONCURRENTLY_MODIFIED` | Lần theo dõi vừa được thay đổi bởi người khác. Vui lòng tải lại. | `RELOAD_RETRY` |
| `OBSERVATION_IMAGE_REQUIRED` | Cần ít nhất một ảnh gốc trước khi gửi lần theo dõi. | `STATE_NOTICE` |
| `OBSERVATION_IMAGE_UNUSABLE` | Lần theo dõi có ảnh không dùng được nên không thể so sánh. | `STATE_NOTICE` |
| `OBSERVATION_NOT_READY` | Cả hai lần theo dõi phải sẵn sàng để đánh giá trước khi so sánh. | `STATE_NOTICE` |
| `OPTIMISTIC_LOCK_FAILED` | Dữ liệu đã được người khác cập nhật. Vui lòng tải lại và thử lại. | `RELOAD_RETRY` |
| `OTHER_SIDE_MASK_MISSING` | Không thể tính lại diện tích vì mốc còn lại chưa có mặt nạ phân đoạn. | `STATE_NOTICE` |
| `PRODUCT_OUT_OF_STOCK` | Sản phẩm không đủ hàng hoặc đã ngừng bán. | `STATE_NOTICE` |
| `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | `RELOAD_RETRY` |
| `RECONSTRUCTION_NOT_FAILED` | Chỉ chạy lại được mô hình bị lỗi. | `STATE_NOTICE` |
| `RECONSTRUCTION_NOT_READY` | Mô hình 3D chưa xử lý xong. | `STATE_NOTICE` |
| `RESULT_NOT_CRITICAL` | Kết quả này không được đánh dấu là nguy hiểm. | `STATE_NOTICE` |
| `UPLOAD_CONTENT_TYPE_MISMATCH` | Loại tệp thực tế không khớp với khai báo khi tải lên. | `SHOW_MESSAGE` |
| `UPLOAD_EXPIRED` | Liên kết tải lên đã hết hạn. Vui lòng tạo lại. | `RELOAD_RETRY` |
| `UPLOAD_HASH_MISMATCH` | Mã băm của tệp không khớp với xác nhận. | `SHOW_MESSAGE` |
| `UPLOAD_NOT_CONFIRMED` | Tệp tải lên cần được xác nhận trước. | `STATE_NOTICE` |
| `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | `SHOW_MESSAGE` |
| `UPLOAD_SIGNATURE_MISMATCH` | Nội dung ảnh không khớp với định dạng đã khai báo. | `SHOW_MESSAGE` |
| `UPLOAD_TOO_LARGE` | Tệp tải lên vượt quá dung lượng cho phép. | `SHOW_MESSAGE` |
| `WORKFLOW_INSTANCE_INCOMPLETE_MANDATORY_TASKS` | Còn công việc bắt buộc chưa hoàn thành hoặc bỏ qua. | `STATE_NOTICE` |
| `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Bước bắt buộc không thể bị sửa, bỏ qua hoặc xóa. | `STATE_NOTICE` |
| `WORKFLOW_TASK_ALREADY_CLAIMED` | Công việc đã được nhân viên khác nhận. | `RELOAD_RETRY` |
| `WORKFLOW_TASK_NOT_AD_HOC` | Chỉ công việc phát sinh thêm mới được chỉnh sửa hoặc xóa trực tiếp. | `STATE_NOTICE` |

## 413 — 

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `PAYLOAD_TOO_LARGE` | Dữ liệu gửi lên vượt quá dung lượng cho phép. | `FIELD_ERRORS` |

## 415 — 

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `CHAT_IMAGE_HEIC_UNSUPPORTED` | Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP. | `SHOW_MESSAGE` |
| `UNSUPPORTED_MEDIA_TYPE` | Định dạng nội dung (Content-Type) không được hỗ trợ. | `FIX_REQUEST` |

## 422 — Vi phạm quy tắc nghiệp vụ

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `IDEMPOTENCY_PAYLOAD_MISMATCH` | Idempotency-Key này đã được dùng cho ảnh hoặc nội dung khác. Vui lòng tạo khóa mới. | `FIX_REQUEST` |
| `INVALID_ACTIVITY_TRANSITION` | Hoạt động không thể chuyển sang trạng thái được yêu cầu. | `STATE_NOTICE` |
| `LESION_IMAGE_REJECTED` | Ảnh hoặc gợi ý phân đoạn không dùng được. | `STATE_NOTICE` |
| `QR_EXPIRED` | Mã check-in đã hết hạn. | `SHOW_MESSAGE` |
| `QR_INVALID` | Mã check-in không hợp lệ hoặc đã được sử dụng. | `SHOW_MESSAGE` |
| `QR_REVOKED` | Mã check-in đã bị thu hồi. | `SHOW_MESSAGE` |
| `WORKFLOW_CYCLE_DETECTED` | Các bước phụ thuộc tạo thành vòng lặp. | `FIELD_ERRORS` |

## 429 — Gọi quá nhanh

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | `RETRY_LATER` |

## 500 — Lỗi hệ thống

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `DATABASE_ERROR` | Hệ thống gặp lỗi khi xử lý dữ liệu. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | `CONTACT_SUPPORT` |
| `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | `CONTACT_SUPPORT` |
| `LOCAL_STORAGE_FILE_ID_REQUIRED` | Thiếu mã tệp để tạo liên kết tải xuống cục bộ. | `CONTACT_SUPPORT` |

## 502 — Dịch vụ AI lỗi

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `AI_INVALID_RESPONSE` | Dịch vụ AI trả về kết quả không hợp lệ. Vui lòng thử lại sau. | `RETRY_LATER` |
| `AI_RESPONSE_TOO_LARGE` | Kết quả từ dịch vụ AI vượt quá giới hạn cho phép. | `RETRY_LATER` |

## 503 — Dịch vụ phụ trợ không khả dụng

| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |
|---|---|---|
| `AI_RESULT_SAVE_FAILED` | Đã phân tích nhưng chưa lưu được kết quả. Lượt dùng không bị tính. Vui lòng thử lại. | `RETRY_LATER` |
| `AI_SERVICE_TIMEOUT` | Dịch vụ phân tích AI phản hồi quá chậm. Vui lòng thử lại sau. | `RETRY_LATER` |
| `AI_SERVICE_UNAVAILABLE` | Dịch vụ phân tích AI tạm thời không khả dụng. Vui lòng thử lại sau. | `RETRY_LATER` |
| `AI_USAGE_BUSY` | Hệ thống đang bận ghi nhận lượt phân tích. Vui lòng thử lại sau ít phút. | `RETRY_LATER` |
| `DEPENDENCY_UNAVAILABLE` | Một dịch vụ phụ trợ tạm thời không khả dụng. Vui lòng thử lại sau. | `RETRY_LATER` |
| `LESION_AI_UNAVAILABLE` | Dịch vụ phân tích ảnh tạm thời không khả dụng. | `CONTACT_SUPPORT` |
| `MEETING_NOT_CONFIGURED` | Tính năng gọi video chưa được bật trên hệ thống này. | `SHOW_MESSAGE` |
| `MEETING_PROVIDER_UNAVAILABLE` | Máy chủ gọi video đang không phản hồi. Vui lòng thử lại sau ít phút. | `RELOAD_RETRY` |
| `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | `CONTACT_SUPPORT` |

