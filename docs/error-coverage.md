# Lỗi theo từng endpoint

> TỰ SINH bởi `npm run docs:errors` bằng cách lần theo đường gọi controller → service → policy trong mã nguồn.
> Mỗi dòng là một câu lệnh ném lỗi (hoặc guard/pipe/DTO) có thật trên đường gọi của endpoint; không phải danh sách chung.
> "Nguồn": service = nghiệp vụ, guard = xác thực/phân quyền/idempotency, pipe = tham số đường dẫn, dto = validation body/query, global = áp dụng mọi endpoint.

Tổng: 412 endpoint, 27 module.

## Module `ai-assessment`

### `GET /ai-assessments/:assessmentId` _(AiAssessmentDetailController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `assessmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kết quả đánh giá. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/ai-assessments` _(EncounterAiAssessmentController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/ai-assessments/reassessments` _(EncounterAiAssessmentController_reassess)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: severity — Giá trị phải lớn hơn hoặc bằng 1. — `severity`: Giá trị phải lớn hơn hoặc bằng 1.; `durationDays`: Giá trị phải lớn hơn hoặc bằng 0.; `symptoms`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ chính bệnh nhân mới được gửi phiếu khai triệu chứng. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/ai-assessments/reassess` _(EncounterAiAssessmentController_reassessAlias)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: severity — Giá trị phải lớn hơn hoặc bằng 1. — `severity`: Giá trị phải lớn hơn hoặc bằng 1.; `durationDays`: Giá trị phải lớn hơn hoặc bằng 0.; `symptoms`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ chính bệnh nhân mới được gửi phiếu khai triệu chứng. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/intake` _(EncounterAiAssessmentController_submitIntake)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: severity — Giá trị phải lớn hơn hoặc bằng 1. — `severity`: Giá trị phải lớn hơn hoặc bằng 1.; `durationDays`: Giá trị phải lớn hơn hoặc bằng 0.; `symptoms`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ chính bệnh nhân mới được gửi phiếu khai triệu chứng. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /ai/self-skin-analyses` _(SelfSkinAnalysisController_analyze)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `AI_IMAGE_REJECTED` | Ảnh không đạt yêu cầu để AI phân tích. Vui lòng chụp lại ảnh rõ hơn. | service |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `closeup`: Cần có ảnh chụp cận cảnh.; `symptoms`: Triệu chứng chỉ được có tối đa 30 mục không rỗng. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 402 | `AI_QUOTA_EXHAUSTED` | Đã hết lượt phân tích AI. Vui lòng mua thêm lượt hoặc nâng cấp gói. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `AI_USAGE_RESERVATION_INVALID` | Lượt dùng AI đã giữ chỗ không còn hiệu lực. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 422 | `IDEMPOTENCY_PAYLOAD_MISMATCH` | Idempotency-Key này đã được dùng cho ảnh hoặc nội dung khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 502 | `AI_INVALID_RESPONSE` | Dịch vụ AI trả về kết quả không hợp lệ. Vui lòng thử lại sau. | service |
| 502 | `AI_RESPONSE_TOO_LARGE` | Kết quả từ dịch vụ AI vượt quá giới hạn cho phép. | service |
| 503 | `AI_RESULT_SAVE_FAILED` | Đã phân tích nhưng chưa lưu được kết quả. Lượt dùng không bị tính. Vui lòng thử lại. | service |
| 503 | `AI_SERVICE_TIMEOUT` | Dịch vụ phân tích AI phản hồi quá chậm. Vui lòng thử lại sau. | service |
| 503 | `AI_SERVICE_UNAVAILABLE` | Dịch vụ phân tích AI tạm thời không khả dụng. Vui lòng thử lại sau. | service |

### `GET /ai/self-skin-analyses/:caseId` _(SelfSkinAnalysisController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `caseId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /ai/self-skin-analyses` _(SelfSkinAnalysisController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /ai/skin-analysis-cases` _(SkinAnalysisCaseController_analyze)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `AI_IMAGE_REJECTED` | Ảnh không đạt yêu cầu để AI phân tích. Vui lòng chụp lại ảnh rõ hơn. | service |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: patientId — Phải là mã định danh (UUID) hợp lệ. — `closeup`: Cần có ảnh chụp cận cảnh.; `encounterId`: Lượt khám phải thuộc bệnh nhân đã chọn.; `symptoms`: Triệu chứng chỉ được có tối đa 30 mục không rỗng.; `patientId`: Phải là mã định danh (UUID) hợp lệ.; `bodyRegion`: Độ dài tối đa là 100 ký tự.; `durationDays`: Giá trị phải lớn hơn hoặc bằng 0. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 402 | `AI_QUOTA_EXHAUSTED` | Đã hết lượt phân tích AI. Vui lòng mua thêm lượt hoặc nâng cấp gói. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `AI_USAGE_RESERVATION_INVALID` | Lượt dùng AI đã giữ chỗ không còn hiệu lực. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 422 | `IDEMPOTENCY_PAYLOAD_MISMATCH` | Idempotency-Key này đã được dùng cho ảnh hoặc nội dung khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 502 | `AI_INVALID_RESPONSE` | Dịch vụ AI trả về kết quả không hợp lệ. Vui lòng thử lại sau. | service |
| 502 | `AI_RESPONSE_TOO_LARGE` | Kết quả từ dịch vụ AI vượt quá giới hạn cho phép. | service |
| 503 | `AI_RESULT_SAVE_FAILED` | Đã phân tích nhưng chưa lưu được kết quả. Lượt dùng không bị tính. Vui lòng thử lại. | service |
| 503 | `AI_SERVICE_TIMEOUT` | Dịch vụ phân tích AI phản hồi quá chậm. Vui lòng thử lại sau. | service |
| 503 | `AI_SERVICE_UNAVAILABLE` | Dịch vụ phân tích AI tạm thời không khả dụng. Vui lòng thử lại sau. | service |

### `GET /ai/skin-analysis-cases/:caseId` _(SkinAnalysisCaseController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `caseId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này yêu cầu một trong các vai trò: doctor. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy ca phân tích da. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /ai/skin-analysis-cases` _(SkinAnalysisCaseController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: patientId — Phải là mã định danh (UUID) hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ.; `encounterId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này yêu cầu một trong các vai trò: doctor. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /ai/skin-analysis-cases/:caseId/review` _(SkinAnalysisCaseController_review)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `caseId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: decision — Giá trị phải là một trong: accepted, rejected, different_diagnosis, image_unsuitable. — `diagnosis`: Độ dài tối đa là 300 ký tự.; `note`: Độ dài tối đa là 2 ký tự.; `decision`: Giá trị phải là một trong: accepted, rejected, different_diagnosis, image_unsuitable. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ mới được đánh giá ca phân tích da. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy ca phân tích da. | service |
| 409 | `ALREADY_REVIEWED` | Ca phân tích da này đã được đánh giá trước đó. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /ai/skin-analysis` _(SkinAnalysisController_analyze)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `ai-entitlements`

### `POST /ai-commercial-requests/credit-purchases/:requestId/decision` _(AiCommercialRequestsController_decideCreditPurchase)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `requestId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: decision — Giá trị phải là một trong: approved, rejected. — `decision`: Giá trị phải là một trong: approved, rejected. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Không thể tự duyệt yêu cầu của chính mình. Cần một người quản trị khác duyệt. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy yêu cầu mua thêm lượt AI. | service |
| 409 | `AI_REQUEST_ALREADY_DECIDED` | Yêu cầu này đã được xử lý trước đó. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /ai-commercial-requests/plan-changes/:requestId/decision` _(AiCommercialRequestsController_decidePlanChange)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `requestId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: decision — Giá trị phải là một trong: approved, rejected. — `decision`: Giá trị phải là một trong: approved, rejected. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Không thể tự duyệt yêu cầu của chính mình. Cần một người quản trị khác duyệt. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy yêu cầu đổi gói AI. | service |
| 409 | `AI_REQUEST_ALREADY_DECIDED` | Yêu cầu này đã được xử lý trước đó. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /ai-commercial-requests` _(AiCommercialRequestsController_pending)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này yêu cầu một trong các vai trò: super_administrator, system_administrator, medical_administrator. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /ai-credit-grants` _(AiCreditGrantsController_account)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: email — Email không đúng định dạng. — `email`: Email không đúng định dạng. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này yêu cầu một trong các vai trò: super_administrator. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tài khoản với email này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /ai-credit-grants` _(AiCreditGrantsController_grant)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: credits — Giá trị phải lớn hơn hoặc bằng 1. — `credits`: Giá trị phải lớn hơn hoặc bằng 1.; `email`: Email không đúng định dạng. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này yêu cầu một trong các vai trò: super_administrator. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tài khoản với email này. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/me/ai-entitlement/credit-purchase-requests` _(SelfAiEntitlementsController_createCreditPurchase)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: credits — Giá trị phải lớn hơn hoặc bằng 1. — `credits`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `AI_PLAN_UNLIMITED` | Gói hiện tại đã không giới hạn lượt phân tích AI. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/me/ai-entitlement/plan-change-requests` _(SelfAiEntitlementsController_createPlanChange)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: planCode — Phải là chuỗi ký tự. — `planCode`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy gói AI. | service |
| 409 | `AI_PLAN_ALREADY_ACTIVE` | Gói AI này đang được áp dụng. | service |
| 409 | `AI_PLAN_CHANGE_PENDING` | Đã có yêu cầu đổi gói đang chờ xử lý. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/me/ai-entitlement` _(SelfAiEntitlementsController_summary)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy gói AI. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `appointments`

### `POST /appointments` _(AppointmentsController_book)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Cần chọn bệnh nhân (onBehalfOfPatientId) khi đặt lịch thay mặt bệnh nhân. — `onBehalfOfPatientId`: Phải là mã định danh (UUID) hợp lệ.; `slotId`: Độ dài tối thiểu là 40 ký tự.; `mode`: Giá trị phải là một trong: …. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò hiện tại không được đặt lịch hẹn. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy khung giờ hẹn. | service |
| 409 | `APPOINTMENT_PATIENT_TIME_CONFLICT` | Bạn đã có một lịch hẹn khác trùng thời gian này. | service |
| 409 | `APPOINTMENT_SLOT_UNAVAILABLE` | Khung giờ này không còn trống. Vui lòng chọn khung giờ khác. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /appointments/:appointmentId/cancellations` _(AppointmentsController_cancel)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thay đổi lịch hẹn này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn với mã định danh đã cung cấp. | service |
| 409 | `APPOINTMENT_NOT_CANCELLABLE` | Chỉ có thể thực hiện thao tác này với lịch hẹn sắp diễn ra. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lịch hẹn vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /appointments/:appointmentId` _(AppointmentsController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn với mã định danh đã cung cấp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /appointments/:appointmentId/check-in-tokens` _(AppointmentsController_issueCheckInToken)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thay đổi lịch hẹn này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn với mã định danh đã cung cấp. | service |
| 409 | `APPOINTMENT_NOT_CANCELLABLE` | Chỉ cấp mã check-in cho lịch hẹn sắp diễn ra. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /appointments/:appointmentId/check-in-token` _(AppointmentsController_issueCheckInTokenAlias)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thay đổi lịch hẹn này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn với mã định danh đã cung cấp. | service |
| 409 | `APPOINTMENT_NOT_CANCELLABLE` | Chỉ cấp mã check-in cho lịch hẹn sắp diễn ra. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /appointments` _(AppointmentsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `status`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò hiện tại không được xem danh sách lịch hẹn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /appointments/:appointmentId/missed-markings` _(AppointmentsController_markMissed)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ lễ tân mới được đánh dấu lịch hẹn là vắng mặt. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn với mã định danh đã cung cấp. | service |
| 409 | `APPOINTMENT_NOT_CANCELLABLE` | Chỉ có thể thực hiện thao tác này với lịch hẹn sắp diễn ra. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lịch hẹn vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /appointments/:appointmentId/reschedules` _(AppointmentsController_reschedule)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Mã khung giờ không hợp lệ. — `slotId`: Độ dài tối thiểu là 40 ký tự.; `version`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thay đổi lịch hẹn này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn với mã định danh đã cung cấp. | service |
| 409 | `APPOINTMENT_NOT_CANCELLABLE` | Chỉ có thể thực hiện thao tác này với lịch hẹn sắp diễn ra. | service |
| 409 | `APPOINTMENT_PATIENT_TIME_CONFLICT` | Bạn đã có một lịch hẹn khác trùng thời gian này. | service |
| 409 | `APPOINTMENT_SLOT_UNAVAILABLE` | Đổi lịch không được thay đổi bác sĩ hoặc cơ sở khám của lịch hẹn. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lịch hẹn vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /appointments/:appointmentId/check-in-tokens/revocations` _(AppointmentsController_revokeCheckInToken)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: reason — Phải là chuỗi ký tự. — `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ lễ tân mới được thu hồi mã check-in. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn với mã định danh đã cung cấp. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không có mã check-in nào đang hiệu lực để thu hồi. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /appointments/:appointmentId/check-in-token/revoke` _(AppointmentsController_revokeCheckInTokenAlias)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: reason — Phải là chuỗi ký tự. — `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ lễ tân mới được thu hồi mã check-in. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn với mã định danh đã cung cấp. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không có mã check-in nào đang hiệu lực để thu hồi. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /appointments/:appointmentId/status` _(AppointmentsController_setStatus)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `status`: Giá trị phải là một trong: missed, cancelled.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ lễ tân mới được đánh dấu lịch hẹn là vắng mặt. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn với mã định danh đã cung cấp. | service |
| 409 | `APPOINTMENT_NOT_CANCELLABLE` | Chỉ có thể thực hiện thao tác này với lịch hẹn sắp diễn ra. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lịch hẹn vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `calls`

### `POST /calls/my/:callId/access-tokens` _(PatientCallsController_accessToken)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 409 | `MEETING_CONSENT_REQUIRED` | Bạn cần đồng ý khám từ xa trước khi vào cuộc gọi. | service |
| 409 | `MEETING_ENDED` | Cuộc gọi đã kết thúc. | service |
| 409 | `MEETING_FULL` | Phòng gọi đã đủ 5 người. | service |
| 409 | `MEETING_NOT_CONFIGURED` | Tính năng gọi video chưa được bật trên hệ thống này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/my/:callId/answer` _(PatientCallsController_answer)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /calls/my/:callId` _(PatientCallsController_context)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /calls/my/conversations/:conversationId` _(PatientCallsController_conversation)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/my/:callId/decline` _(PatientCallsController_decline)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /calls/my/incoming` _(PatientCallsController_incoming)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/my/:callId/leave` _(PatientCallsController_leave)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/staff/:callId/access-tokens` _(StaffCallsController_accessToken)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 409 | `MEETING_CONSENT_REQUIRED` | Bạn cần đồng ý khám từ xa trước khi vào cuộc gọi. | service |
| 409 | `MEETING_ENDED` | Cuộc gọi đã kết thúc. | service |
| 409 | `MEETING_FULL` | Phòng gọi đã đủ 5 người. | service |
| 409 | `MEETING_NOT_CONFIGURED` | Tính năng gọi video chưa được bật trên hệ thống này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/staff/:callId/answer` _(StaffCallsController_answer)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/staff/groups/:groupId` _(StaffCallsController_callGroup)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 409 | `MEETING_NOT_CONFIGURED` | Tính năng gọi video chưa được bật trên hệ thống này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/staff/conversations/:conversationId` _(StaffCallsController_callPatient)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ người đang phụ trách một hội thoại đang mở mới gọi được. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `MEETING_NOT_AVAILABLE` | Người bệnh chưa có tài khoản để gọi. | service |
| 409 | `MEETING_NOT_CONFIGURED` | Tính năng gọi video chưa được bật trên hệ thống này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /calls/staff/:callId` _(StaffCallsController_context)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /calls/staff/conversations/:conversationId` _(StaffCallsController_conversation)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/staff/:callId/decline` _(StaffCallsController_decline)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/staff/:callId/end` _(StaffCallsController_end)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ người bắt đầu cuộc gọi mới kết thúc được. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /calls/staff/groups/:groupId` _(StaffCallsController_group)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /calls/staff/incoming` _(StaffCallsController_incoming)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /calls/staff/:callId/leave` _(StaffCallsController_leave)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `callId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `care-plans`

### `POST /activities/:activityId/advance` _(ActivitiesController_advance)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `activityId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: toStatus — Phải là chuỗi ký tự. — `toStatus`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `CARE_PLAN_NOT_FOUND` | Không tìm thấy kế hoạch chăm sóc. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy hoạt động chăm sóc. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /care-plans/:carePlanId/activities` _(CarePlansController_activities)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `carePlanId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `CARE_PLAN_NOT_FOUND` | Không tìm thấy kế hoạch chăm sóc. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /care-plans/:carePlanId/activities` _(CarePlansController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `carePlanId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `priority`: Giá trị phải là một trong: ….; `dueDate`: Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01).; `type`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `CARE_PLAN_NOT_FOUND` | Không tìm thấy kế hoạch chăm sóc. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /follow-up-activities/:activityId/confirmations` _(FollowUpActivityConfirmationsController_confirm)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `activityId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `CARE_PLAN_NOT_FOUND` | Không tìm thấy kế hoạch chăm sóc. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy hoạt động chăm sóc. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ xác nhận được hoạt động đã lên lịch hoặc đến hạn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /follow-up-activities/:activityId/transitions` _(FollowUpActivityTransitionsController_transition)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `activityId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `toStatus`: Giá trị phải là một trong: ….; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `CARE_PLAN_NOT_FOUND` | Không tìm thấy kế hoạch chăm sóc. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy hoạt động chăm sóc. | service |
| 409 | `CONCURRENCY_CONFLICT` | Hoạt động vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 422 | `INVALID_ACTIVITY_TRANSITION` | Hoạt động không thể chuyển sang trạng thái được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/care-automation-runs` _(PatientCarePlanController_automation)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `CARE_PLAN_NOT_FOUND` | Không tìm thấy kế hoạch chăm sóc. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/care-plan` _(PatientCarePlanController_carePlan)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không có lượt khám nào để tạo kế hoạch chăm sóc. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `chat`

### `GET /chat/attachments/:attachmentId/content` _(ChatController_content)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `attachmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /chat/conversations/:conversationId` _(ChatController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy hội thoại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /chat/attachments/:attachmentId` _(ChatController_discard)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `attachmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `CHAT_ATTACHMENT_UNAVAILABLE` | Chỉ xóa được ảnh do chính bạn tải lên và chưa gửi. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /chat/conversations/:conversationId/events` _(ChatController_events)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /chat/conversations/:conversationId/messages` _(ChatController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: afterSeq — Giá trị phải lớn hơn hoặc bằng 0. — `afterSeq`: Giá trị phải lớn hơn hoặc bằng 0.; `beforeSeq`: Giá trị phải lớn hơn hoặc bằng 1.; `reactionsFromSeq`: Giá trị phải lớn hơn hoặc bằng 0. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/messages/:messageId/pin` _(ChatController_pin)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ.; `messageId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: pinned — Phải là true hoặc false. — `pinned`: Phải là true hoặc false. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tin nhắn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/messages/:messageId/reaction` _(ChatController_react)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ.; `messageId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `emoji`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tin nhắn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/read` _(ChatController_read)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: lastReadSeq — Giá trị phải lớn hơn hoặc bằng 0. — `lastReadSeq`: Giá trị phải lớn hơn hoặc bằng 0. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /chat/conversations/:conversationId` _(ChatController_removeConversation)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /chat/conversations/:conversationId/messages/:messageId` _(ChatController_removeMessage)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ.; `messageId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn chỉ xoá được tin nhắn của chính mình. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tin nhắn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/messages` _(ChatController_send)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clientMessageId — Phải là mã định danh (UUID) hợp lệ. — `body`: Tin nhắn cần có nội dung hoặc ảnh.; `clientMessageId`: Phải là mã định danh (UUID) hợp lệ.; `attachmentIds`: Danh sách có quá nhiều phần tử.; `replyToId`: Phải là mã định danh (UUID) hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tin nhắn được trả lời. | service |
| 409 | `CHAT_ATTACHMENT_UNAVAILABLE` | Ảnh đính kèm không còn dùng được. Vui lòng chọn và tải lên lại. | service |
| 409 | `CHAT_CONVERSATION_CLOSED` | Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin. | service |
| 409 | `CONCURRENCY_CONFLICT` | Hệ thống đang bận. Vui lòng gửi lại. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | service |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng với nội dung yêu cầu khác. Vui lòng tạo khóa mới. | service |
| 422 | `IDEMPOTENCY_PAYLOAD_MISMATCH` | Mã tin nhắn này đã được dùng cho nội dung khác. Vui lòng tạo mã mới. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/typing` _(ChatController_typing)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `CHAT_CONVERSATION_CLOSED` | Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /chat/unread` _(ChatController_unread)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/attachments` _(ChatController_upload)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `CHAT_IMAGE_INVALID` | Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ. | service |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `file`: Cần chọn một tệp. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ người đang phụ trách hội thoại được trả lời. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `CHAT_CONVERSATION_CLOSED` | Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin. | service |
| 409 | `CHAT_TOO_MANY_PENDING_IMAGES` | Bạn có quá nhiều ảnh đã tải lên nhưng chưa gửi. | service |
| 415 | `CHAT_IMAGE_HEIC_UNSUPPORTED` | Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /chat/my/clinics` _(PatientChatController_clinics)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /chat/my/hidden-appointments` _(PatientChatController_hiddenAppointments)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /chat/my/conversations` _(PatientChatController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/my/conversations` _(PatientChatController_start)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: organizationId — Phải là mã định danh (UUID) hợp lệ. — `organizationId`: Phải là mã định danh (UUID) hợp lệ.; `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `CHAT_CARE_RELATIONSHIP_REQUIRED` | Bạn cần có lịch hẹn hoặc lượt khám tại phòng khám trước khi nhắn tin. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lịch hẹn. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy hội thoại. | service |
| 409 | `CHAT_CONVERSATION_CLOSED` | Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/claim` _(StaffChatController_claim)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy hội thoại. | service |
| 409 | `CHAT_ALREADY_CLAIMED` | Hội thoại đã có người khác tiếp nhận. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/close` _(StaffChatController_close)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy hội thoại. | service |
| 409 | `CHAT_CONVERSATION_CLOSED` | Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /chat/inbox` _(StaffChatController_inbox)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: limit — Giá trị phải lớn hơn hoặc bằng 1. — `cursor`: Con trỏ phân trang không hợp lệ.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `status`: Giá trị không nằm trong danh sách cho phép.; `unread`: Phải là true hoặc false. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/reopen` _(StaffChatController_reopen)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy hội thoại. | service |
| 409 | `CHAT_CONVERSATION_CLOSED` | Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /chat/conversations/:conversationId/transfer-targets` _(StaffChatController_targets)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /chat/conversations/:conversationId/transfer` _(StaffChatController_transfer)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `conversationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: staffUserId — Phải là mã định danh (UUID) hợp lệ. — `staffUserId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhân viên nhận hội thoại tại phòng khám này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `clinical-orders`

### `POST /clinical-orders/:orderId/result/acknowledgements` _(ClinicalOrdersController_acknowledgeCriticalResult)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `orderId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `note`: Độ dài tối thiểu là 3 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ hoặc quản trị y tế của tổ chức này mới được xác nhận kết quả nguy hiểm. | service |
| 404 | `CLINICAL_ORDER_NOT_FOUND` | Không tìm thấy chỉ định cận lâm sàng. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kết quả cận lâm sàng. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Kết quả nguy hiểm vừa được người khác thay đổi hoặc đã được xác nhận. Vui lòng tải lại. | service |
| 409 | `RESULT_NOT_CRITICAL` | Kết quả này không được đánh dấu là nguy hiểm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /clinical-orders/:orderId/result` _(ClinicalOrdersController_getResult)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `orderId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `CLINICAL_ORDER_NOT_FOUND` | Không tìm thấy chỉ định cận lâm sàng. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kết quả cận lâm sàng. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /clinical-orders` _(ClinicalOrdersController_listAssigned)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /clinical-orders/:orderId/invalid-sample` _(ClinicalOrdersController_markInvalidSample)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `orderId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `CLINICAL_ORDER_NOT_FOUND` | Không tìm thấy chỉ định cận lâm sàng. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `CLINICAL_ORDER_INVALID_TRANSITION` | Chỉ định ở trạng thái hiện tại không thể đánh dấu là không hợp lệ. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Chỉ định vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /clinical-orders/:orderId/result` _(ClinicalOrdersController_submitResult)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `orderId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Kết quả nguy hiểm cũng phải được đánh dấu là bất thường. — `critical`: Kết quả nguy hiểm cũng phải được đánh dấu là bất thường.; `criticalReason`: Cần nhập lý do nguy hiểm.; `version`: Giá trị phải lớn hơn hoặc bằng 1.; `abnormal`: Phải là true hoặc false.; `summary`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `CLINICAL_ORDER_NOT_FOUND` | Không tìm thấy chỉ định cận lâm sàng. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `CLINICAL_ORDER_INVALID_TRANSITION` | Chỉ định ở trạng thái hiện tại chưa thể nhận kết quả. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Chỉ định vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/clinical-orders` _(EncounterClinicalOrdersController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `type`: Giá trị phải là một trong: ….; `assignedRole`: Giá trị phải là một trong: ….; `justification`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ mới được tạo chỉ định cận lâm sàng. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/clinical-orders` _(EncounterClinicalOrdersController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `doctor-decision`

### `POST /diagnoses/:diagnosisId/revisions` _(DiagnosesController_reviseDiagnosis)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `diagnosisId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: conditionName — Phải là chuỗi ký tự. — `conditionName`: Phải là chuỗi ký tự.; `rationale`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ mới được thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy chẩn đoán. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Chẩn đoán này đã được điều chỉnh trước đó. Vui lòng tải lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /diagnoses/:diagnosisId/revise` _(DiagnosesController_reviseDiagnosisAlias)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `diagnosisId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: conditionName — Phải là chuỗi ký tự. — `conditionName`: Phải là chuỗi ký tự.; `rationale`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ mới được thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy chẩn đoán. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Chẩn đoán này đã được điều chỉnh trước đó. Vui lòng tải lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/clinical-plan` _(EncounterDoctorDecisionController_approveClinicalPlan)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Kế hoạch chăm sóc phải dùng phiên bản đã xuất bản của phác đồ được chọn. — `protocolRef`: ; `diagnosisId`: Phải là mã định danh (UUID) hợp lệ.; `summary`: Phải là chuỗi ký tự.; `currentStage`: Giá trị phải là một trong: …. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ mới được thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy chẩn đoán. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Cần có chẩn đoán đã xác nhận trước khi lập kế hoạch điều trị. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/clinical-plan` _(EncounterDoctorDecisionController_getClinicalPlan)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kế hoạch điều trị của lượt khám này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/clinical-plan/revisions` _(EncounterDoctorDecisionController_listClinicalPlanRevisions)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kế hoạch điều trị của lượt khám này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/diagnoses` _(EncounterDoctorDecisionController_listDiagnoses)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/reviews` _(EncounterDoctorDecisionController_listReviews)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/diagnoses` _(EncounterDoctorDecisionController_recordDiagnosis)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `status`: Giá trị phải là một trong: ….; `isAdditionalToAI`: Phải là true hoặc false.; `conditionName`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ mới được thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/ai-assessments/:aiAssessmentId/reviews` _(EncounterDoctorDecisionController_reviewAssessment)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ.; `aiAssessmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Cần nhập lý do chuyên môn khi chọn chẩn đoán khác với kết quả xếp hạng đầu của AI. — `rationale`: Phải là chuỗi ký tự.; `action`: Giá trị phải là một trong: ….; `acceptedConditionCode`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ mới được thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy đánh giá sơ bộ của AI. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/ai-assessments/:aiAssessmentId/review` _(EncounterDoctorDecisionController_reviewAssessmentAlias)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ.; `aiAssessmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Cần nhập lý do chuyên môn khi chọn chẩn đoán khác với kết quả xếp hạng đầu của AI. — `rationale`: Phải là chuỗi ký tự.; `action`: Giá trị phải là một trong: ….; `acceptedConditionCode`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ mới được thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy đánh giá sơ bộ của AI. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /encounters/:encounterId/clinical-plan` _(EncounterDoctorDecisionController_reviseClinicalPlan)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Cần thay đổi ít nhất một trường của kế hoạch chăm sóc. — `body`: ; `protocolRef`: ; `version`: Giá trị phải lớn hơn hoặc bằng 1.; `reason`: Phải là chuỗi ký tự.; `currentStage`: Giá trị phải là một trong: …. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ mới được thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kế hoạch điều trị của lượt khám này. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Kế hoạch điều trị vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `doctors`

### `GET /doctors/me/appointments` _(DoctorsController_appointments)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `status`: Giá trị phải là một trong: upcoming, done, cancelled, missed. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chức năng này chỉ dành cho bác sĩ. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /doctors/me/dashboard` _(DoctorsController_dashboard)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `date`: Giá trị không đúng định dạng yêu cầu. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chức năng này chỉ dành cho bác sĩ. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /doctors/me/patients` _(DoctorsController_patients)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `scope`: Giá trị phải là một trong: mine, organization. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/clinical-summary` _(PatientClinicalSummaryController_clinicalSummary)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chức năng này chỉ dành cho bác sĩ. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `encounters`

### `GET /encounters/active` _(EncountersController_active)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bệnh nhân mới được tra cứu lượt khám đang diễn ra của chính mình. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không có lượt khám nào đang diễn ra. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/closures` _(EncountersController_close)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ hoặc quản trị y tế mới được đóng lượt khám. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `ENCOUNTER_CLOSE_BLOCKED_BY_CRITICAL_RESULT` | Chưa thể đóng lượt khám khi còn kết quả nguy hiểm chưa được xác nhận. | service |
| 409 | `ENCOUNTER_CLOSE_REQUIRES_SIGNED_RECORD` | Chưa thể đóng lượt khám vì bệnh án chưa được ký. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/close` _(EncountersController_closeAlias)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ hoặc quản trị y tế mới được đóng lượt khám. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `ENCOUNTER_CLOSE_BLOCKED_BY_CRITICAL_RESULT` | Chưa thể đóng lượt khám khi còn kết quả nguy hiểm chưa được xác nhận. | service |
| 409 | `ENCOUNTER_CLOSE_REQUIRES_SIGNED_RECORD` | Chưa thể đóng lượt khám vì bệnh án chưa được ký. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters` _(EncountersController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `type`: Giá trị phải là một trong: ….; `origin`: Giá trị phải là một trong: ….; `patientId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò hiện tại không được tạo lượt khám. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId` _(EncountersController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/events` _(EncountersController_events)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Con trỏ phân trang (cursor) không hợp lệ. — `cursor`: Phải là chuỗi ký tự.; `limit`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters` _(EncountersController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `status`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò hiện tại không được xem danh sách lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/transitions` _(EncountersController_transition)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `toStatus`: Giá trị phải là một trong: ….; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/transition` _(EncountersController_transitionAlias)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `toStatus`: Giá trị phải là một trong: ….; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `health`

### `GET /health/live` _(HealthController_live)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /health/ready` _(HealthController_ready)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `DEPENDENCY_UNAVAILABLE` | Không kết nối được cơ sở dữ liệu. Vui lòng thử lại sau. | service |

### `GET /owner/system-load` _(SystemLoadController_current)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này yêu cầu một trong các vai trò: super_administrator. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /owner/system-load/test` _(SystemLoadController_startTest)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: secondsPerStep — Giá trị phải là một trong: 5, 10, 20. — `secondsPerStep`: Giá trị phải là một trong: 5, 10, 20. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Không được đo chịu tải trên production. | service |
| 409 | `CONFLICT` | Đang có một lượt đo chạy. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /owner/system-load/test/stop` _(SystemLoadController_stopTest)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này yêu cầu một trong các vai trò: super_administrator. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `identity`

### `POST /auth/invitations/activation` _(AuthController_activateInvitation)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Mật khẩu phải có ít nhất 12 ký tự. — `password`: Độ dài tối thiểu là 12 ký tự.; `token`: Phải là chuỗi ký tự. | service |
| 409 | `CONFLICT` | Email này đã được dùng cho một tài khoản khác. | service |
| 409 | `INVITATION_TOKEN_INVALID` | Lời mời không hợp lệ hoặc đã hết hạn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /auth/sessions` _(AuthController_createSession)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: email — Email không đúng định dạng. — `email`: Email không đúng định dạng.; `password`: Độ dài tối thiểu là 1 ký tự.; `rememberMe`: Phải là true hoặc false. | dto |
| 401 | `AUTH_INVALID_CREDENTIALS` | Email hoặc mật khẩu không đúng. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /auth/session-refreshes` _(AuthController_createSessionRefresh)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_REFRESH_REUSED` | Phiên đăng nhập không còn an toàn và đã bị hủy. Vui lòng đăng nhập lại. | service |
| 401 | `AUTH_SESSION_EXPIRED` | Không có phiên đăng nhập nào đang hoạt động. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /auth/sessions` _(AuthController_endAllSessions)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: password — Phải là chuỗi ký tự. — `password`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_INVALID_CREDENTIALS` | Mật khẩu không đúng. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /auth/sessions/current` _(AuthController_endCurrentSession)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /auth/forgot-password` _(AuthController_forgotPassword)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: email — Email không đúng định dạng. — `email`: Email không đúng định dạng. | dto |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /auth/registrations` _(AuthController_register)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Cần chọn vai trò khi tạo tài khoản nhân viên. — `role`: ; `organizationId`: ; `dob`: ; `password`: Mật khẩu này quá phổ biến và dễ đoán. Vui lòng chọn mật khẩu khác.; `organizationCode`: ; `email`: Email không đúng định dạng.; `displayName`: Độ dài tối thiểu là 2 ký tự.; `name`: Độ dài tối thiểu là 2 ký tự. | service |
| 403 | `AUTH_FORBIDDEN` | Chỉ người đã đăng nhập và có quyền mới được chọn vai trò. Tự đăng ký luôn là tài khoản bệnh nhân. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `ORGANIZATION_NOT_FOUND` | Không tìm thấy tổ chức. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `CONFLICT` | Email này đã được dùng cho một tài khoản khác. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /auth/reset-password` _(AuthController_resetPassword)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Mật khẩu phải có ít nhất 12 ký tự. — `password`: Mật khẩu này quá phổ biến và dễ đoán. Vui lòng chọn mật khẩu khác.; `newPassword`: Độ dài tối thiểu là 12 ký tự.; `token`: Phải là chuỗi ký tự. | service |
| 409 | `AUTH_RESET_TOKEN_INVALID` | Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /me/mfa` _(MeController_beginMfaEnrollment)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `MFA_ALREADY_ENABLED` | Tài khoản đã bật xác thực hai bước. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /me/mfa/confirmations` _(MeController_confirmMfaEnrollment)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: code — Phải là chuỗi ký tự. — `code`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `MFA_INVALID_CODE` | Mã xác thực không đúng. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `MFA_ALREADY_ENABLED` | Tài khoản đã bật xác thực hai bước. | service |
| 409 | `MFA_ENROLLMENT_NOT_STARTED` | Vui lòng bắt đầu đăng ký xác thực hai bước trước. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /me/mfa` _(MeController_disableMfa)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: code — Phải là chuỗi ký tự. — `code`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `MFA_INVALID_CODE` | Mã xác thực không đúng. | service |
| 403 | `MFA_NOT_ENABLED` | Tài khoản chưa bật xác thực hai bước. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /me/permissions` _(MeController_getPermissions)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /me/preferences` _(MeController_getPreferences)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /me` _(MeController_getProfile)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /me/preferences` _(MeController_putPreferences)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: notificationChannels — Phải là một đối tượng. — `notificationChannels`: Phải là một đối tượng.; `deviceSettings`: Phải là một đối tượng.; `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Tùy chọn vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /me` _(MeController_updateProfile)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `avatarFileId`: Phải là mã định danh (UUID) hợp lệ.; `displayName`: Độ dài tối đa là 120 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `INVALID_AVATAR_UPLOAD` | Ảnh đại diện phải là ảnh đã xác nhận do chính bạn tải lên. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Tài khoản vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /users/:userId/memberships` _(UsersController_assignRole)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `userId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Cơ sở khám không thuộc tổ chức đã chọn. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `departmentId`: ; `role`: Giá trị phải là một trong: ….; `organizationId`: Phải là mã định danh (UUID) hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `ORGANIZATION_NOT_FOUND` | Không tìm thấy tổ chức. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `CONFLICT` | Vai trò này đã được cấp và đang hoạt động. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /users/:userId` _(UsersController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `userId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được chỉnh sửa tài khoản có vai trò cao hơn vai trò của bạn. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /users/:userId/preferences` _(UsersController_getPreferences)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `userId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được chỉnh sửa tài khoản có vai trò cao hơn vai trò của bạn. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /users` _(UsersController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `role`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền truy cập người dùng này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /users/invitations` _(UsersController_listPendingInvitations)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /users/:userId/preferences` _(UsersController_putPreferences)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `userId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: notificationChannels — Phải là một đối tượng. — `notificationChannels`: Phải là một đối tượng.; `deviceSettings`: Phải là một đối tượng.; `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được chỉnh sửa tài khoản có vai trò cao hơn vai trò của bạn. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Tùy chọn vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /users/invitations/:invitationId` _(UsersController_revokeInvitation)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `invitationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 409 | `CONFLICT` | Lời mời này không còn ở trạng thái chờ xác nhận. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /users/:userId` _(UsersController_update)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `userId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `avatarFileId`: Phải là mã định danh (UUID) hợp lệ.; `displayName`: Độ dài tối đa là 120 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được chỉnh sửa tài khoản có vai trò cao hơn vai trò của bạn. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `INVALID_AVATAR_UPLOAD` | Ảnh đại diện phải là ảnh đã xác nhận do chính bạn tải lên. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Tài khoản vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `lab`

### `POST /lab/orders/:id/actions` _(LabController_act)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `action`: Giá trị phải là một trong: ….; `results`: Danh sách chỉ được có tối đa 100 phần tử. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được thay đổi dữ liệu xét nghiệm. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy phiếu xét nghiệm. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Phiếu xét nghiệm không còn ở trạng thái cho phép thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Phiếu xét nghiệm vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /lab/orders/:id/attachments/:attachmentId` _(LabController_download)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ.; `attachmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ kỹ thuật viên xét nghiệm hoặc quản trị được dùng phòng xét nghiệm. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tệp. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /lab/orders` _(LabController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: date — Giá trị không đúng định dạng yêu cầu. — `date`: Giá trị không đúng định dạng yêu cầu. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ kỹ thuật viên xét nghiệm hoặc quản trị được dùng phòng xét nghiệm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /lab/order-scans` _(LabController_scan)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: code — Độ dài tối đa là 200 ký tự. — `code`: Độ dài tối đa là 200 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ kỹ thuật viên xét nghiệm hoặc quản trị được dùng phòng xét nghiệm. | service |
| 404 | `RESOURCE_NOT_FOUND` | Mã QR không đúng. | service |
| 409 | `INVALID_STATE_TRANSITION` | Lượt khám này chưa có chỉ định xét nghiệm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /lab/orders/:id/attachments` _(LabController_upload)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `CHAT_IMAGE_INVALID` | Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ. | service |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được tải tệp lên. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy phiếu xét nghiệm. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ tải tệp lên khi phiếu đang xử lý. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Phiếu xét nghiệm vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 415 | `CHAT_IMAGE_HEIC_UNSUPPORTED` | Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

## Module `lesion-tracking`

### `POST /comparisons/:comparisonId/masks/:assetId/corrections` _(LesionComparisonsController_correctMask)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `comparisonId`: Phải là mã định danh (UUID) hợp lệ.; `assetId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: action — Giá trị không nằm trong danh sách cho phép. — `uploadObjectId`: Phải là mã định danh (UUID) hợp lệ.; `clinicalMetrics.code`: Mã chỉ số lâm sàng không được hỗ trợ: ….; `action`: Giá trị không nằm trong danh sách cho phép.; `reason`: Độ dài tối thiểu là 2 ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này yêu cầu một trong các vai trò: doctor. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kết quả so sánh tổn thương. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OTHER_SIDE_MASK_MISSING` | Không thể tính lại diện tích vì mốc còn lại chưa có mặt nạ phân đoạn để đối chiếu. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 500 | `LOCAL_STORAGE_FILE_ID_REQUIRED` | Thiếu mã tệp để tạo liên kết tải xuống cục bộ. | service |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /comparisons/:comparisonId` _(LesionComparisonsController_get)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `comparisonId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kết quả so sánh tổn thương. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /comparisons/:comparisonId/reviews` _(LesionComparisonsController_review)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `comparisonId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: decision — Giá trị không nằm trong danh sách cho phép. — `requestRecapture`: Yêu cầu chụp lại chỉ hợp lệ khi kết luận là REJECTED và INDETERMINATE.; `correctedMetrics.…`: ; `correctedMetrics`: ; `decision`: Giá trị không nằm trong danh sách cho phép.; `clinicalAssessment`: Giá trị không nằm trong danh sách cho phép.; `reason`: Độ dài tối thiểu là 2 ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này yêu cầu một trong các vai trò: doctor. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kết quả so sánh tổn thương. | service |
| 409 | `COMPARISON_CONCURRENTLY_REVIEWED` | Phép so sánh vừa bị thay đổi trước khi ghi nhận đánh giá. Vui lòng tải lại. | service |
| 409 | `COMPARISON_NOT_READY_FOR_REVIEW` | Cần hoàn tất phân tích trước khi bác sĩ đánh giá. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 500 | `LOCAL_STORAGE_FILE_ID_REQUIRED` | Thiếu mã tệp để tạo liên kết tải xuống cục bộ. | service |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /measurements/:measurementId/confirm` _(LesionMeasurementController_confirm)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `measurementId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `MEASUREMENT_NOT_FOUND` | Không tìm thấy số đo tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `MEASUREMENT_ALREADY_CONFIRMED` | Số đo này đã được bác sĩ xác nhận. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /observations/:observationId/measurements` _(LesionMeasurementController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `observationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `mask`: Cần mask định dạng PNG, tối đa 5 MB.; `sourceAssetId`: Phải là mã định danh (UUID) hợp lệ.; `segmentationMethod`: Giá trị phải là một trong: ….; `maskEdited`: Phải là true hoặc false. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy lần theo dõi tổn thương. | service |
| 409 | `MEASUREMENT_OBSERVATION_REJECTED` | Lần khám đã bị từ chối nên không đo được. | service |
| 409 | `MEASUREMENT_REVISION_CONFLICT` | Lần khám này vừa có số đo mới, hãy tải lại. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 422 | `LESION_IMAGE_REJECTED` | Ảnh hoặc gợi ý phân đoạn không dùng được. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `LESION_AI_UNAVAILABLE` | Dịch vụ phân tích ảnh tạm thời không khả dụng. | service |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /measurements/:measurementId/mask` _(LesionMeasurementController_mask)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `measurementId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `MEASUREMENT_NOT_FOUND` | Không tìm thấy số đo tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /observations/:observationId/measurement-previews` _(LesionMeasurementController_preview)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `observationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: sourceAssetId — Phải là mã định danh (UUID) hợp lệ. — `mask`: Cần mask định dạng PNG, tối đa 5 MB.; `sourceAssetId`: Phải là mã định danh (UUID) hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy lần theo dõi tổn thương. | service |
| 409 | `MEASUREMENT_OBSERVATION_REJECTED` | Lần khám đã bị từ chối nên không đo được. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 422 | `LESION_IMAGE_REJECTED` | Ảnh hoặc gợi ý phân đoạn không dùng được. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `LESION_AI_UNAVAILABLE` | Dịch vụ phân tích ảnh tạm thời không khả dụng. | service |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /observations/:observationId/measurement-segmentations` _(LesionMeasurementController_segment)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `observationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: sourceAssetId — Phải là mã định danh (UUID) hợp lệ. — `sourceAssetId`: Phải là mã định danh (UUID) hợp lệ.; `points`: Danh sách chỉ được có tối đa 32 phần tử.; `box`: Danh sách phải có ít nhất 4 phần tử. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy lần theo dõi tổn thương. | service |
| 409 | `MEASUREMENT_OBSERVATION_REJECTED` | Lần khám đã bị từ chối nên không đo được. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 422 | `LESION_IMAGE_REJECTED` | Ảnh hoặc gợi ý phân đoạn không dùng được. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `LESION_AI_UNAVAILABLE` | Dịch vụ phân tích ảnh tạm thời không khả dụng. | service |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /lesions/:lesionId/measurements` _(LesionMeasurementController_series)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `lesionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: baselineObservationId — Phải là mã định danh (UUID) hợp lệ. — `baselineObservationId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /observations/:observationId/submit` _(LesionObservationsController_submit)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `observationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy lần theo dõi tổn thương. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_OBSERVATION_STATE` | Chỉ gửi được lần theo dõi ở trạng thái nháp. | service |
| 409 | `OBSERVATION_CONCURRENTLY_MODIFIED` | Lần theo dõi vừa bị thay đổi trước khi gửi được. Vui lòng tải lại. | service |
| 409 | `OBSERVATION_IMAGE_REQUIRED` | Cần có ít nhất một ảnh gốc trước khi gửi lần theo dõi. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /lesions/:lesionId/reconstruction-comparison` _(LesionReconstructionController_compare)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `lesionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: previousId — Phải là mã định danh (UUID) hợp lệ. — `currentId`: Phải là mã định danh (UUID) hợp lệ.; `previousId`: Phải là mã định danh (UUID) hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RECONSTRUCTION_NOT_FOUND` | Không tìm thấy mô hình 3D. | service |
| 409 | `RECONSTRUCTION_NOT_READY` | Cả hai mô hình phải xử lý xong trước khi so sánh. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /observations/:observationId/reconstructions` _(LesionReconstructionController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `observationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `mask`: Cần mask định dạng PNG, tối đa 5 MB.; `sourceAssetId`: Phải là mã định danh (UUID) hợp lệ.; `segmentationMethod`: Giá trị phải là một trong: ….; `maskEdited`: Phải là true hoặc false. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RECONSTRUCTION_NOT_FOUND` | Không tìm thấy mô hình 3D. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy lần theo dõi tổn thương. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /reconstructions/:reconstructionId/files/:kind` _(LesionReconstructionController_file)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `reconstructionId`: Phải là mã định danh (UUID) hợp lệ.; `kind`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RECONSTRUCTION_FILE_NOT_FOUND` | Tệp chưa sẵn sàng. | service |
| 404 | `RECONSTRUCTION_NOT_FOUND` | Không tìm thấy mô hình 3D. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /reconstructions/:reconstructionId` _(LesionReconstructionController_get)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `reconstructionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RECONSTRUCTION_NOT_FOUND` | Không tìm thấy mô hình 3D. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /lesions/:lesionId/reconstructions` _(LesionReconstructionController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `lesionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /reconstructions/:reconstructionId/retry` _(LesionReconstructionController_retry)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `reconstructionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `sourceAssetId`: Ảnh nguồn phải là ảnh gốc của chính lần khám này. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RECONSTRUCTION_NOT_FOUND` | Không tìm thấy mô hình 3D. | service |
| 409 | `RECONSTRUCTION_NOT_FAILED` | Chỉ chạy lại được mô hình bị lỗi. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `PUT /reconstructions/:reconstructionId/view-state` _(LesionReconstructionController_saveViewState)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `reconstructionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: zoom — Giá trị phải lớn hơn hoặc bằng 0.01. — `zoom`: Giá trị phải lớn hơn hoặc bằng 0.01.; `reliefWeight`: Giá trị phải lớn hơn hoặc bằng 0.; `showMask`: Phải là true hoặc false. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RECONSTRUCTION_NOT_FOUND` | Không tìm thấy mô hình 3D. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /observations/:observationId/segmentations` _(LesionReconstructionController_segment)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `observationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: sourceAssetId — Phải là mã định danh (UUID) hợp lệ. — `sourceAssetId`: Phải là mã định danh (UUID) hợp lệ.; `points`: Danh sách chỉ được có tối đa 32 phần tử.; `box`: Danh sách phải có ít nhất 4 phần tử. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy lần theo dõi tổn thương. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 422 | `LESION_IMAGE_REJECTED` | Ảnh hoặc gợi ý phân đoạn không dùng được. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `LESION_AI_UNAVAILABLE` | Dịch vụ phân tích ảnh tạm thời không khả dụng. | service |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /lesions/:lesionId/comparisons` _(LesionsController_createComparison)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `lesionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: baselineObservationId — Phải là mã định danh (UUID) hợp lệ. — `Idempotency-Key`: Idempotency-Key phải gồm từ 8 đến 200 ký tự, không chứa khoảng trắng.; `targetObservationId`: Phải là mã định danh (UUID) hợp lệ.; `baselineObservationId`: Phải là mã định danh (UUID) hợp lệ.; `clinicalMetrics.code`: Mã chỉ số lâm sàng không được hỗ trợ: …. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy kết quả so sánh vừa xử lý. Vui lòng thử lại. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu so sánh khác. Vui lòng tạo khóa mới. | service |
| 409 | `OBSERVATION_IMAGE_UNUSABLE` | Không thể so sánh lần theo dõi đã bị đánh dấu là không dùng được. | service |
| 409 | `OBSERVATION_NOT_READY` | Cả hai lần theo dõi phải sẵn sàng để đánh giá hoặc đã được xác minh. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /lesions/:lesionId/observations` _(LesionsController_createObservation)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `lesionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: imageAssetIds — Danh sách phải có ít nhất 1 phần tử. — `encounterId`: Lượt khám phải cùng bệnh nhân và cùng tổ chức.; `imageAssetIds`: Danh sách phải có ít nhất 1 phần tử.; `clinicalMetrics.….code`: ; `clinicalMetrics.….source`: ; `clinicalMetrics.….value`: Giá trị phải nằm trong khoảng từ … đến … ….; `clinicalMetrics.….measurementMethod`: ; `clinicalMetrics.code`: Mã chỉ số lâm sàng không được hỗ trợ: ….; `patientReportedSymptoms`: Danh sách chỉ được có tối đa 30 phần tử.; `clinicalMetrics`: Danh sách chỉ được có tối đa 40 phần tử. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINICAL_AUTHORSHIP_REQUIRED` | Bệnh nhân không thể ghi nội dung chuyên môn của bác sĩ. | service |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy lần theo dõi tổn thương. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `LESION_IMAGE_ALREADY_ATTACHED` | Có ít nhất một ảnh gốc đã được gắn vào lần theo dõi khác. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `DELETE /lesions/:lesionId` _(LesionsController_delete)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `lesionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `LESION_HAS_CLINICAL_RECORDS` | Tổn thương đã có ảnh hoặc lịch sử trong hồ sơ bệnh án nên không thể xoá. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /lesions/:lesionId` _(LesionsController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `lesionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 500 | `LOCAL_STORAGE_FILE_ID_REQUIRED` | Thiếu mã tệp để tạo liên kết tải xuống cục bộ. | service |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /lesions/:lesionId/timeline` _(LesionsController_timeline)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `lesionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: limit — Giá trị phải lớn hơn hoặc bằng 1. — `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `cursor`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `LESION_NOT_FOUND` | Không tìm thấy tổn thương. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/lesions` _(PatientLesionsController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: laterality — Giá trị không nằm trong danh sách cho phép. — `clinicianId`: Bác sĩ phụ trách phải là bác sĩ đang được phân công.; `laterality`: Giá trị không nằm trong danh sách cho phép.; `title`: Độ dài tối thiểu là 2 ký tự.; `bodyRegion`: Độ dài tối thiểu là 2 ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINICAL_AUTHORSHIP_REQUIRED` | Chỉ bác sĩ đang được phân công mới được ghi chẩn đoán, bác sĩ phụ trách hoặc phác đồ điều trị. | service |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy bác sĩ phụ trách. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/adverse-events` _(PatientLesionsController_createAdverseEvent)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: suspectedMedicationIds — Danh sách chỉ được có tối đa 20 phần tử. — `lesionId`: ; `suspectedMedicationIds`: Danh sách chỉ được có tối đa 20 phần tử.; `symptoms`: Danh sách phải có ít nhất 1 phần tử.; `severity`: Giá trị không nằm trong danh sách cho phép. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/lesions` _(PatientLesionsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: limit — Giá trị phải lớn hơn hoặc bằng 1. — `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `cursor`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `LESION_ACCESS_DENIED` | Bạn không có quyền truy cập dữ liệu tổn thương này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /ai/self-skin-3d/models` _(SelfSkin3dController_build)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 422 | `LESION_IMAGE_REJECTED` | Ảnh hoặc gợi ý phân đoạn không dùng được. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `LESION_AI_UNAVAILABLE` | Dịch vụ phân tích ảnh tạm thời không khả dụng. | service |

### `POST /ai/self-skin-3d/segmentations` _(SelfSkin3dController_segment)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: points — Độ dài tối đa là 4000 ký tự. — `points`: Độ dài tối đa là 4000 ký tự.; `box`: Độ dài tối đa là 200 ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 422 | `LESION_IMAGE_REJECTED` | Ảnh hoặc gợi ý phân đoạn không dùng được. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `LESION_AI_UNAVAILABLE` | Dịch vụ phân tích ảnh tạm thời không khả dụng. | service |

## Module `medical-records`

### `POST /documents/:documentId/flag-incorrect-link` _(DocumentsController_flag)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `documentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: reason — Phải là chuỗi ký tự. — `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này chỉ dành cho nhân viên. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tài liệu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /documents/:documentId/review` _(DocumentsController_review)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `documentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này chỉ dành cho nhân viên. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tài liệu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /medical-record/break-glass-grants/:grantId/end` _(MedicalRecordBreakGlassController_end)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `grantId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy quyền truy cập khẩn cấp. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /encounters/:encounterId/medical-record/diagnosis` _(MedicalRecordsController_diagnosis)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `diagnosisId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy chẩn đoán đã xác nhận. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bệnh án vừa được người khác thay đổi. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /encounters/:encounterId/medical-record/discharge-followup` _(MedicalRecordsController_discharge)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `discharge`: Phải là một đối tượng.; `followUp`: Phải là một đối tượng. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bệnh án vừa được người khác thay đổi. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/documents` _(MedicalRecordsController_document)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: fileId — Phải là mã định danh (UUID) hợp lệ. — `fileId`: Phải là mã định danh (UUID) hợp lệ.; `type`: Phải là chuỗi ký tự.; `workflowTaskId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Tệp này do người dùng khác tải lên. | service |
| 404 | `CLINICAL_ORDER_NOT_FOUND` | Không tìm thấy chỉ định thuộc lượt khám này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `UPLOAD_NOT_FOUND` | Không tìm thấy tệp tải lên. | service |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc quy trình thuộc lượt khám này. | service |
| 409 | `CONFLICT` | Tệp này đã được gắn vào một tài liệu khác. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `UPLOAD_NOT_CONFIRMED` | Cần xác nhận tệp tải lên trước. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/documents` _(MedicalRecordsController_documents)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/medical-record` _(MedicalRecordsController_get)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/prescriptions` _(MedicalRecordsController_prescribe)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: medications — Danh sách phải có ít nhất 1 phần tử. — `medications`: Danh sách phải có ít nhất 1 phần tử. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `MEDICAL_RECORD_ALREADY_SIGNED` | Bệnh án đã ký không thể thay đổi. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/prescriptions` _(MedicalRecordsController_prescriptions)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounters/:encounterId/medical-record/break-glass-grants` _(MedicalRecordsController_requestBreakGlass)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: reason — Phải là chuỗi ký tự. — `reason`: Phải là chuỗi ký tự.; `mfaCode`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không phải nhân viên của tổ chức này. | service |
| 403 | `MFA_INVALID_CODE` | Mã xác thực hai bước không đúng hoặc bị thiếu. | service |
| 403 | `MFA_NOT_ENABLED` | Cần bật xác thực hai bước trước khi thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /medication-orders/:orderId/adherence-notes` _(MedicationOrdersController_addAdherenceNote)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `orderId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: notes — Phải là chuỗi ký tự. — `notes`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy y lệnh thuốc. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /medication-orders/:orderId/administer` _(MedicationOrdersController_administer)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `orderId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: notes — Phải là chuỗi ký tự. — `notes`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy y lệnh thuốc. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /medication-orders/:orderId/adherence-confirmations` _(MedicationOrdersController_confirmAdherence)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `orderId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: notes — Phải là chuỗi ký tự. — `notes`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy y lệnh thuốc. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /medication-orders/:orderId/dispense` _(MedicationOrdersController_dispense)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `orderId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: notes — Phải là chuỗi ký tự. — `notes`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy y lệnh thuốc. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /medical-records/:recordId/addendum` _(RecordActionsController_addendum)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `recordId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: text — Phải là chuỗi ký tự. — `text`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `MEDICAL_RECORD_NOT_FOUND` | Không tìm thấy bệnh án. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ bổ sung được vào bệnh án đã ký. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /medical-records/:recordId/completion-check` _(RecordActionsController_check)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `recordId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `MEDICAL_RECORD_NOT_FOUND` | Không tìm thấy bệnh án. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /medical-records/:recordId/flag-late-result` _(RecordActionsController_late)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `recordId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: description — Phải là chuỗi ký tự. — `description`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này chỉ dành cho nhân viên. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `MEDICAL_RECORD_NOT_FOUND` | Không tìm thấy bệnh án. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /medical-records/:recordId/reopen` _(RecordActionsController_reopen)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `recordId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: reason — Phải là chuỗi ký tự. — `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `MEDICAL_RECORD_NOT_FOUND` | Không tìm thấy bệnh án. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /medical-records/:recordId/sign` _(RecordActionsController_sign)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `recordId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `MEDICAL_RECORD_NOT_FOUND` | Không tìm thấy bệnh án. | service |
| 409 | `MEDICAL_RECORD_ALREADY_SIGNED` | Bệnh án đã được ký trước đó. | service |
| 409 | `MEDICAL_RECORD_COMPLETION_REQUIRED` | Bệnh án còn thiếu nội dung bắt buộc trước khi ký. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `meetings`

### `POST /meeting-provider/webhooks` _(MeetingProviderController_receive)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 403 | `AUTH_FORBIDDEN` | Chữ ký webhook không hợp lệ. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Định dạng nội dung (Content-Type) không được hỗ trợ. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /meetings/my/:meetingId/access-tokens` _(PatientMeetingController_accessToken)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `meetingId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `MEETING_CONSENT_REQUIRED` | Bạn cần đồng ý khám từ xa trước khi vào cuộc gọi. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `MEETING_ENDED` | Cuộc gọi đã kết thúc. | service |
| 409 | `MEETING_GROUP_CONSENT_REQUIRED` | Người bệnh chưa đồng ý cho thêm người vào cuộc gọi. | service |
| 409 | `MEETING_NOT_AVAILABLE` | Phòng gọi vừa được đổi. Vui lòng thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `MEETING_NOT_CONFIGURED` | Tính năng gọi video chưa được bật trên hệ thống này. | service |

### `GET /meetings/my/appointments/:appointmentId` _(PatientMeetingController_describe)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /meetings/my/:meetingId/leave` _(PatientMeetingController_leave)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `meetingId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /meetings/staff/:meetingId/access-tokens` _(StaffMeetingController_accessToken)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `meetingId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `MEETING_CONSENT_REQUIRED` | Bạn cần đồng ý khám từ xa trước khi vào cuộc gọi. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `MEETING_ENDED` | Cuộc gọi đã kết thúc. | service |
| 409 | `MEETING_GROUP_CONSENT_REQUIRED` | Người bệnh chưa đồng ý cho thêm người vào cuộc gọi. | service |
| 409 | `MEETING_NOT_AVAILABLE` | Phòng gọi vừa được đổi. Vui lòng thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `MEETING_NOT_CONFIGURED` | Tính năng gọi video chưa được bật trên hệ thống này. | service |

### `GET /meetings/staff/:meetingId/candidates` _(StaffMeetingController_candidates)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `meetingId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /meetings/staff/appointments/:appointmentId` _(StaffMeetingController_describe)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /meetings/staff/:meetingId/end` _(StaffMeetingController_end)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `meetingId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /meetings/staff/invitations` _(StaffMeetingController_invitations)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /meetings/staff/:meetingId/participants` _(StaffMeetingController_invite)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `meetingId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: userId — Phải là mã định danh (UUID) hợp lệ. — `userId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `MEETING_CONSENT_REQUIRED` | Bạn cần đồng ý khám từ xa trước khi vào cuộc gọi. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `MEETING_ENDED` | Cuộc gọi đã kết thúc. | service |
| 409 | `MEETING_FULL` | Phòng gọi đã đủ 5 người. | service |
| 409 | `MEETING_GROUP_CONSENT_REQUIRED` | Người bệnh chưa đồng ý cho thêm người vào cuộc gọi. | service |
| 409 | `MEETING_NOT_AVAILABLE` | Lịch hẹn này hiện không thể gọi video. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `MEETING_NOT_CONFIGURED` | Tính năng gọi video chưa được bật trên hệ thống này. | service |

### `POST /meetings/staff/:meetingId/leave` _(StaffMeetingController_leave)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `meetingId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /meetings/staff/:meetingId/participants/:participantId` _(StaffMeetingController_remove)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `meetingId`: Phải là mã định danh (UUID) hợp lệ.; `participantId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /meetings/staff/appointments/:appointmentId` _(StaffMeetingController_start)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 409 | `MEETING_NOT_AVAILABLE` | Lịch hẹn này hiện không thể gọi video. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `MEETING_NOT_CONFIGURED` | Tính năng gọi video chưa được bật trên hệ thống này. | service |

## Module `notifications`

### `GET /notifications` _(NotificationsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy thông báo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /notifications/:notificationId/read` _(NotificationsController_read)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `notificationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy thông báo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /notifications/:notificationId/retry` _(NotificationsController_retry)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `notificationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy thông báo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /notifications/unread-count` _(NotificationsController_unread)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy thông báo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `operations`

### `POST /alerts/:alertId/close` _(AlertsController_close)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `alertId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy cảnh báo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /alerts` _(AlertsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /audit/client-events` _(AuditController_client)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Tên hành động của sự kiện từ máy khách không hợp lệ. — `action`: Phải là chuỗi ký tự.; `severity`: Giá trị phải là một trong: info, warning, critical.; `reason`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /audit/encounters/:id` _(AuditController_encounter)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /audit` _(AuditController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /audit/patients/:id` _(AuditController_patient)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /dashboard/operational-kpis` _(DashboardController_kpis)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /encounter-requests/:requestId/decide` _(EncounterRequestsController_decide)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `requestId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Cần có vai trò gắn với một cơ sở khám. — `clinicLocationId`: Cần có vai trò gắn với một cơ sở khám.; `decision`: Giá trị phải là một trong: approve, reject.; `department`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy yêu cầu lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Yêu cầu này đã được xử lý trước đó. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounter-requests` _(EncounterRequestsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /integrations/connections` _(IntegrationsController_connections)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /integrations/connections/:id/messages` _(IntegrationsController_messages)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /integrations/connections/:id/reconcile` _(IntegrationsController_reconcile)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /integrations/connections/:id/retry` _(IntegrationsController_retry)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /medication-reminders/:id/taken` _(MedicationRemindersController_taken)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy lời nhắc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/medication-reminders` _(PatientOperationsController_addReminder)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: medicationName — Phải là chuỗi ký tự. — `medicationName`: Phải là chuỗi ký tự.; `prescriptionId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/reports/ai-summary` _(PatientOperationsController_ai)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy loại báo cáo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/alerts` _(PatientOperationsController_alerts)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/alerts` _(PatientOperationsController_createAlert)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Loại kích hoạt cảnh báo leo thang không được hỗ trợ. — `trigger`: Giá trị phải là một trong: new_red_flag_symptom, worsening_symptoms, treatment_failure, urgent_contact_request, abnormal_home_monitoring, medication_side_effect, missed_follow_up, no_response, medication_non_adherence.; `note`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/encounter-requests` _(PatientOperationsController_encounterRequest)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: reason — Phải là chuỗi ký tự. — `reason`: Phải là chuỗi ký tự.; `requestedByRole`: Phải là chuỗi ký tự.; `sourceAlertId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/reports/export` _(PatientOperationsController_export)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy loại báo cáo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/health-score-history` _(PatientOperationsController_healthHistory)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/health-summary` _(PatientOperationsController_healthSummary)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/reports/medicine-history` _(PatientOperationsController_medicine)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy loại báo cáo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/reports/overview` _(PatientOperationsController_overview)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy loại báo cáo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/progress-photos` _(PatientOperationsController_progressPhoto)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Cần có ảnh theo dõi tiến triển đã được xác nhận. — `fileId`: Phải là mã định danh (UUID) hợp lệ.; `takenAt`: Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01).; `note`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/medication-reminders` _(PatientOperationsController_reminders)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/reports/treatment-history` _(PatientOperationsController_treatment)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy loại báo cáo. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /prescriptions/:id/refill-request` _(PrescriptionOperationsController_refill)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: reason — Phải là chuỗi ký tự. — `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy đơn thuốc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /support/tickets` _(SupportController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: message — Độ dài tối đa là 4000 ký tự. — `message`: Độ dài tối đa là 4000 ký tự.; `topic`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /uploads/:fileId/confirm` _(UploadsController_confirm)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `fileId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Mã băm tệp (fileHash) phải là chuỗi SHA-256 dạng hex. — `fileHash`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `UPLOAD_NOT_FOUND` | Không tìm thấy tệp tải lên. | service |
| 409 | `UPLOAD_CONTENT_TYPE_MISMATCH` | Loại tệp đã lưu không khớp với yêu cầu tải lên. | service |
| 409 | `UPLOAD_EXPIRED` | Liên kết tải lên đã hết hạn. Vui lòng tạo lại. | service |
| 409 | `UPLOAD_HASH_MISMATCH` | Mã băm của tệp đã tải lên không khớp với xác nhận. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 409 | `UPLOAD_SIGNATURE_MISMATCH` | Nội dung ảnh không khớp với định dạng đã khai báo. | service |
| 409 | `UPLOAD_TOO_LARGE` | Tệp tải lên vượt quá dung lượng cho phép. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /uploads/:fileId/content` _(UploadsController_content)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `fileId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 403 | `UPLOAD_URL_EXPIRED` | Liên kết tệp đã hết hạn. Vui lòng tải lại trang để lấy liên kết mới. | service |
| 403 | `UPLOAD_URL_INVALID` | Chữ ký của liên kết tệp không hợp lệ. | service |
| 404 | `LOCAL_STORAGE_DISABLED` | Dịch vụ phục vụ tệp cục bộ đang bị tắt. | service |
| 404 | `UPLOAD_NOT_FOUND` | Không tìm thấy tệp tải lên. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /uploads/presign` _(UploadsController_presign)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Mục đích tải lên không được hỗ trợ. — `uploadContext`: Mục đích tải lên không được hỗ trợ.; `file`: Ảnh lâm sàng phải ở định dạng JPEG, PNG hoặc WebP.; `context`: Giá trị phải là một trong: clinical-document, progress-photo, avatar, intake-image, lesion-image.; `fileName`: Phải là chuỗi ký tự.; `contentType`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /uploads` _(UploadsController_upload)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Mục đích tải lên không được hỗ trợ. — `uploadContext`: Mục đích tải lên không được hỗ trợ.; `file`: Ảnh lâm sàng phải ở định dạng JPEG, PNG hoặc WebP.; `context`: Giá trị phải là một trong: clinical-document, progress-photo, avatar, intake-image, lesion-image. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `UPLOAD_SIGNATURE_MISMATCH` | Nội dung ảnh không khớp với định dạng đã khai báo. | service |
| 409 | `UPLOAD_TOO_LARGE` | Tệp tải lên vượt quá dung lượng cho phép. | service |
| 422 | `IDEMPOTENCY_PAYLOAD_MISMATCH` | Idempotency-Key này đã được dùng cho ảnh hoặc nội dung khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /users/:id/deletion-request` _(UserOperationsController_deletion)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: reason — Phải là chuỗi ký tự. — `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `organizations`

### `GET /clinic-locations` _(ClinicLocationsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: status — Giá trị phải là một trong: active, inactive. — `status`: Giá trị phải là một trong: active, inactive.; `organizationId`: Phải là mã định danh (UUID) hợp lệ.; `search`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /departments` _(DepartmentsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: status — Giá trị phải là một trong: active, inactive. — `status`: Giá trị phải là một trong: active, inactive.; `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `search`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /organizations` _(OrganizationsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `search`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `owner-governance`

### `POST /owner/break-glass/:grantId/end` _(BreakGlassController_end)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `grantId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy quyền truy cập khẩn cấp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /owner/break-glass` _(BreakGlassController_listAll)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /owner/break-glass/mine` _(BreakGlassController_listMine)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /owner/break-glass` _(BreakGlassController_request)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: patientId — Phải là mã định danh (UUID) hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ.; `reason`: Độ dài tối thiểu là 10 ký tự.; `mfaCode`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `FEATURE_DISABLED` | Tính năng này hiện chưa được bật cho tổ chức của bạn. | service |
| 403 | `MFA_INVALID_CODE` | Mã xác thực hai bước không đúng hoặc bị thiếu. | service |
| 403 | `MFA_NOT_ENABLED` | Cần bật xác thực hai bước trước khi thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /owner/dangerous-actions/:requestId/approvals` _(DangerousActionsController_decide)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `requestId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: decision — Giá trị phải là một trong: approved, rejected. — `decision`: Giá trị phải là một trong: approved, rejected.; `mfaCode`: Phải là chuỗi ký tự.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `MFA_INVALID_CODE` | Mã xác thực hai bước không đúng hoặc bị thiếu. | service |
| 403 | `MFA_NOT_ENABLED` | Cần bật xác thực hai bước trước khi thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy yêu cầu thao tác nguy hiểm. | service |
| 409 | `CONFLICT` | Email này đã được dùng cho một tài khoản khác. | service |
| 409 | `DANGEROUS_ACTION_ALREADY_DECIDED` | Yêu cầu này đã được quyết định. | service |
| 409 | `DANGEROUS_ACTION_DUPLICATE_APPROVAL` | Bạn đã biểu quyết cho yêu cầu này rồi. | service |
| 409 | `DANGEROUS_ACTION_EXPIRED` | Yêu cầu này đã hết hạn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /owner/dangerous-actions` _(DangerousActionsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /owner/dangerous-actions` _(DangerousActionsController_propose)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `payload`: Phải là một đối tượng.; `type`: Giá trị phải là một trong: ….; `reason`: Độ dài tối thiểu là 10 ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `MFA_INVALID_CODE` | Mã xác thực hai bước không đúng hoặc bị thiếu. | service |
| 403 | `MFA_NOT_ENABLED` | Cần bật xác thực hai bước trước khi thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /owner/feature-flags/:key/organizations/:organizationId` _(FeatureFlagsController_clearOverride)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `organizationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /owner/feature-flags` _(FeatureFlagsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /owner/feature-flags/:key/organizations/:organizationId` _(FeatureFlagsController_setOverride)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `organizationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: enabled — Phải là true hoặc false. — `enabled`: Phải là true hoặc false. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /owner/role-permissions` _(RolePermissionsController_grant)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: role — Giá trị không nằm trong danh sách cho phép. — `role`: Giá trị không nằm trong danh sách cho phép.; `permissionCode`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy dữ liệu được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /owner/role-permissions` _(RolePermissionsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /owner/role-permissions/catalog` _(RolePermissionsController_listCatalog)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /owner/role-permissions/:role/:permissionCode` _(RolePermissionsController_revoke)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `role`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /owner/staff-roles` _(StaffRolesController_board)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ quản trị cấp cao được đổi vai trò. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /owner/staff-roles` _(StaffRolesController_grant)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `role`: Giá trị phải là một trong: ….; `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `userId`: Phải là mã định danh (UUID) hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ quản trị cấp cao được đổi vai trò. | service |
| 403 | `MFA_INVALID_CODE` | Mã này đã được dùng. Vui lòng chờ mã mới. | service |
| 403 | `MFA_NOT_ENABLED` | Cần bật xác thực hai bước trước khi thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `CONFLICT` | Tài khoản chưa kích hoạt hoặc đang bị khóa. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /owner/staff-roles/revocations` _(StaffRolesController_revoke)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `role`: Giá trị phải là một trong: ….; `organizationId`: Phải là mã định danh (UUID) hợp lệ.; `userId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ quản trị cấp cao được đổi vai trò. | service |
| 403 | `MFA_INVALID_CODE` | Mã này đã được dùng. Vui lòng chờ mã mới. | service |
| 403 | `MFA_NOT_ENABLED` | Cần bật xác thực hai bước trước khi thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Người này không có vai trò đó. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `CONFLICT` | Bác sĩ còn lịch hẹn sắp tới. Hãy chuyển hoặc hủy lịch trước. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `patients`

### `POST /patients/:patientId/allergies/:allergyId/corrections` _(AllergiesController_correct)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ.; `allergyId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu tham chiếu không thuộc bệnh nhân này. — `reason`: Phải là chuỗi ký tự.; `category`: Giá trị không nằm trong danh sách cho phép.; `severity`: Giá trị không nằm trong danh sách cho phép. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINICIAN_REQUIRED` | Chỉ nhân viên y tế mới được chỉnh sửa bản ghi dị ứng. | service |
| 404 | `ALLERGY_NOT_FOUND` | Không tìm thấy bản ghi dị ứng. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `ALLERGY_IMMUTABLE` | Bản ghi này đã bị thay thế hoặc đã được đánh dấu nhập sai. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/allergies` _(AllergiesController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu tham chiếu không thuộc bệnh nhân này. — `category`: Giá trị không nằm trong danh sách cho phép.; `substance`: Phải là chuỗi ký tự.; `severity`: Giá trị không nằm trong danh sách cho phép. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ chính bệnh nhân hoặc nhân viên y tế mới được ghi nhận thông tin dị ứng. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/allergies/:allergyId/entered-in-error` _(AllergiesController_enterInError)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ.; `allergyId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: reason — Phải là chuỗi ký tự. — `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINICIAN_REQUIRED` | Chỉ nhân viên y tế mới được đánh dấu bản ghi là nhập sai. | service |
| 404 | `ALLERGY_NOT_FOUND` | Không tìm thấy bản ghi dị ứng. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `ALLERGY_ALREADY_RESOLVED` | Bản ghi này đã bị thay thế hoặc đã được đánh dấu nhập sai. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/allergies` _(AllergiesController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/allergies/:allergyId/verifications` _(AllergiesController_verify)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ.; `allergyId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINICIAN_REQUIRED` | Chỉ nhân viên y tế mới được xác minh bản ghi dị ứng. | service |
| 404 | `ALLERGY_NOT_FOUND` | Không tìm thấy bản ghi dị ứng. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `ALLERGY_IMMUTABLE` | Bản ghi này đã bị thay thế hoặc đánh dấu nhập sai nên không thể xác minh. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/allergy-knowledge-assessments` _(AllergyKnowledgeAssessmentController_assess)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu tham chiếu không thuộc bệnh nhân này. — `knowledgeState`: Giá trị không nằm trong danh sách cho phép.; `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `encounterId`: Phải là mã định danh (UUID) hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ chính bệnh nhân hoặc nhân viên y tế mới được ghi nhận thông tin dị ứng. | service |
| 403 | `CLINICIAN_REQUIRED` | Chỉ nhân viên y tế mới được đánh giá tình trạng hiểu biết về dị ứng. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `NKA_CONFLICT` | Không thể ghi nhận "không có dị ứng" vì bệnh nhân còn dị ứng đã được nhân viên y tế xác minh. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/consent-grants` _(ConsentsController_grant)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `type`: Giá trị phải là một trong: ….; `policyVersion`: Phải là chuỗi ký tự.; `grantedAt`: Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01). | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ chính bệnh nhân mới được cấp hoặc rút lại sự đồng ý của mình. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/consents` _(ConsentsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `type`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /patients/:patientId/consents/:type` _(ConsentsController_setConsent)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: granted — Phải là true hoặc false. — `granted`: Phải là true hoặc false.; `policyVersion`: Phải là chuỗi ký tự.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ chính bệnh nhân mới được cấp hoặc rút lại sự đồng ý của mình. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy bản đồng ý của bệnh nhân. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bản đồng ý vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/consent-withdrawals` _(ConsentsController_withdraw)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `type`: Giá trị phải là một trong: ….; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ chính bệnh nhân mới được cấp hoặc rút lại sự đồng ý của mình. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy bản đồng ý của bệnh nhân. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bản đồng ý vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/current-medications` _(LifetimeMedicalRecordController_addCurrentMedication)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: medicationName — Độ dài tối đa là 200 ký tự. — `medicationName`: Độ dài tối đa là 200 ký tự.; `dosage`: Độ dài tối đa là 100 ký tự.; `frequency`: Độ dài tối đa là 100 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `RECORD_ACCESS_DENIED` | Bạn không có quyền xem bệnh án trọn đời của bệnh nhân này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/:patientId/problem-list` _(LifetimeMedicalRecordController_addProblemEntry)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: conditionName — Độ dài tối đa là 200 ký tự. — `conditionName`: Độ dài tối đa là 200 ký tự.; `status`: Giá trị phải là một trong: active, inactive, resolved.; `conditionCode`: Độ dài tối đa là 20 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `RECORD_ACCESS_DENIED` | Bạn không có quyền xem bệnh án trọn đời của bệnh nhân này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId/lifetime-medical-record` _(LifetimeMedicalRecordController_get)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_FILTER` | Ngày bắt đầu (from) không được sau ngày kết thúc (to). | service |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `type`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `RECORD_ACCESS_DENIED` | Bạn không có quyền xem bệnh án trọn đời của bệnh nhân này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /patients/:patientId/current-medications/:medicationId` _(LifetimeMedicalRecordController_updateCurrentMedication)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ.; `medicationId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: medicationName — Độ dài tối đa là 200 ký tự. — `medicationName`: Độ dài tối đa là 200 ký tự.; `dosage`: Độ dài tối đa là 100 ký tự.; `frequency`: Độ dài tối đa là 100 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `RECORD_ACCESS_DENIED` | Bạn không có quyền xem bệnh án trọn đời của bệnh nhân này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy thuốc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /patients/:patientId/problem-list/:entryId` _(LifetimeMedicalRecordController_updateProblemEntry)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ.; `entryId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: status — Giá trị phải là một trong: active, inactive, resolved. — `status`: Giá trị phải là một trong: active, inactive, resolved.; `conditionName`: Độ dài tối đa là 200 ký tự.; `conditionCode`: Độ dài tối đa là 20 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `RECORD_ACCESS_DENIED` | Bạn không có quyền xem bệnh án trọn đời của bệnh nhân này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy mục trong danh sách vấn đề sức khỏe. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /patients/:patientId/narrative` _(LifetimeMedicalRecordController_upsertNarrative)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: occupation — Độ dài tối đa là 200 ký tự. — `occupation`: Độ dài tối đa là 200 ký tự.; `chiefComplaint`: Độ dài tối đa là 1000 ký tự.; `medicalHistory`: Độ dài tối đa là 5000 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `RECORD_ACCESS_DENIED` | Bạn không có quyền xem bệnh án trọn đời của bệnh nhân này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /patients/me` _(PatientsController_createSelf)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `gender`: Giá trị phải là một trong: ….; `dob`: Giá trị không đúng định dạng yêu cầu.; `phone`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Tài khoản này chưa thuộc tổ chức nào. | service |
| 404 | `USER_NOT_FOUND` | Không tìm thấy người dùng. | service |
| 409 | `CONFLICT` | Tài khoản này đã được liên kết với một hồ sơ bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/:patientId` _(PatientsController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients` _(PatientsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `clinicId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò hiện tại không được xem danh sách bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /patients/me` _(PatientsController_self)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /patients/:patientId` _(PatientsController_update)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Bác sĩ phụ trách phải đang làm việc tại tổ chức của bệnh nhân. — `primaryDoctorId`: Bác sĩ phải đang làm việc tại tổ chức của bệnh nhân.; `version`: Giá trị phải lớn hơn hoặc bằng 1.; `heightCm`: Giá trị phải lớn hơn hoặc bằng 50.; `weightKg`: Giá trị phải lớn hơn hoặc bằng 2. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền cập nhật hồ sơ bệnh nhân này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | service |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Hồ sơ bệnh nhân vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /patients/me` _(PatientsController_updateSelf)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Bác sĩ phụ trách phải đang làm việc tại tổ chức của bệnh nhân. — `primaryDoctorId`: Bác sĩ phải đang làm việc tại tổ chức của bệnh nhân.; `version`: Giá trị phải lớn hơn hoặc bằng 1.; `heightCm`: Giá trị phải lớn hơn hoặc bằng 50.; `weightKg`: Giá trị phải lớn hơn hoặc bằng 2. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền cập nhật hồ sơ bệnh nhân này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Hồ sơ bệnh nhân vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `pharmacy`

### `GET /pharmacy/counter` _(PharmacyController_counter)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /pharmacy/counter` _(PharmacyController_saveCounter)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: floor — Độ dài tối đa là 50 ký tự. — `floor`: Độ dài tối đa là 50 ký tự.; `room`: Độ dài tối đa là 100 ký tự.; `note`: Độ dài tối đa là 200 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /pharmacy/visit-scans` _(PharmacyController_scan)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: code — Độ dài tối đa là 200 ký tự. — `code`: Độ dài tối đa là 200 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Mã QR không đúng. | service |
| 409 | `INVALID_STATE_TRANSITION` | Phiếu chưa được bác sĩ ký. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /pharmacy/visits/:appointmentId/sales` _(PharmacyController_sell)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: items — Danh sách phải có ít nhất 1 phần tử. — `items`: Danh sách phải có ít nhất 1 phần tử.; `version`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy phiếu khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Phiếu chưa được bác sĩ ký. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `PRODUCT_OUT_OF_STOCK` | Sản phẩm không đủ hàng hoặc đã ngừng bán. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /pharmacy/visits/:appointmentId/suggestions` _(PharmacyController_suggest)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: items — Danh sách có quá nhiều phần tử. — `items`: Danh sách có quá nhiều phần tử.; `version`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy phiếu khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Phiếu chưa được bác sĩ ký. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /pharmacy/visits` _(PharmacyController_visits)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /public/product-images/:fileName` _(ProductImagesController_read)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy ảnh. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /product-orders/:id/actions` _(ProductOrdersController_act)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `action`: Giá trị phải là một trong: ….; `reason`: Độ dài tối đa là 500 ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được thực hiện thao tác này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy đơn hàng. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Đơn hàng không còn ở trạng thái cho phép thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `PRODUCT_OUT_OF_STOCK` | Sản phẩm không đủ hàng hoặc đã ngừng bán. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /product-orders` _(ProductOrdersController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /products` _(ProductsController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: price — Giá trị phải lớn hơn hoặc bằng 0. — `price`: Giá trị phải lớn hơn hoặc bằng 0.; `stock`: Giá trị phải lớn hơn hoặc bằng 0.; `name`: Độ dài tối đa là 200 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /products/:id/image` _(ProductsController_image)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `CHAT_IMAGE_INVALID` | Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ. | service |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `file`:  | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy sản phẩm. | service |
| 415 | `CHAT_IMAGE_HEIC_UNSUPPORTED` | Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /products` _(ProductsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /products/:id` _(ProductsController_update)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `price`: Giá trị phải lớn hơn hoặc bằng 0.; `stock`: Giá trị phải lớn hơn hoặc bằng 0. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được dùng chức năng nhà thuốc. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy sản phẩm. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /visits/:appointmentId/product-orders` _(VisitProductOrdersController_order)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: items — Danh sách phải có ít nhất 1 phần tử. — `items`: Danh sách phải có ít nhất 1 phần tử.; `fulfillment`: Giá trị phải là một trong: ….; `phone`: Giá trị không đúng định dạng yêu cầu. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Phiếu chưa được bác sĩ ký. | service |
| 409 | `PRODUCT_OUT_OF_STOCK` | Sản phẩm không đủ hàng hoặc đã ngừng bán. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `practitioners`

### `GET /doctors/:doctorId/availability` _(DoctorsController_availability)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `doctorId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Cần chọn cơ sở khám vì tài khoản của bạn không gắn với một cơ sở cụ thể. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `date`: Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01).; `includeUnavailable`: Phải là true hoặc false. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc cơ sở hoặc tổ chức được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /doctors` _(DoctorsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /practitioners/:practitionerId/availability` _(PractitionersController_availability)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `practitionerId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Cần chọn cơ sở khám vì tài khoản của bạn không gắn với một cơ sở cụ thể. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `date`: Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01).; `includeUnavailable`: Phải là true hoặc false. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc cơ sở hoặc tổ chức được yêu cầu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /practitioners/:practitionerId/schedule-exceptions` _(PractitionersController_createScheduleException)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `practitionerId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Thời điểm kết thúc phải sau thời điểm bắt đầu. — `endsAt`: Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01).; `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `kind`: Giá trị phải là một trong: ….; `startsAt`: Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01). | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền quản lý lịch làm việc của bác sĩ này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy phân công cơ sở của bác sĩ. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /practitioners/:practitionerId/schedule-exceptions/:exceptionId` _(PractitionersController_deleteScheduleException)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `practitionerId`: Phải là mã định danh (UUID) hợp lệ.; `exceptionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền quản lý lịch làm việc của bác sĩ này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy ngoại lệ lịch làm việc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /practitioners/:practitionerId/schedule` _(PractitionersController_getSchedule)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `practitionerId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy phân công cơ sở của bác sĩ. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /practitioners` _(PractitionersController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: page — Giá trị phải lớn hơn hoặc bằng 1. — `page`: Giá trị phải lớn hơn hoặc bằng 1.; `limit`: Giá trị phải lớn hơn hoặc bằng 1.; `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /practitioners/:practitionerId/schedule-exceptions` _(PractitionersController_listScheduleExceptions)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `practitionerId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy phân công cơ sở của bác sĩ. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /practitioners/:practitionerId/schedule` _(PractitionersController_replaceSchedule)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `practitionerId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Giờ bắt đầu phải trước giờ kết thúc. — `windows[…]`: ; `windows[…].effectiveTo`: ; `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `windows`: Danh sách chỉ được có tối đa 50 phần tử. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền quản lý lịch làm việc của bác sĩ này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy phân công cơ sở của bác sĩ. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `queue`

### `POST /check-in` _(CheckInAliasController_checkIn)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `deviceId`: Phải là mã định danh (UUID) hợp lệ.; `token`: Phải là chuỗi ký tự. | dto |
| 403 | `KIOSK_DEVICE_UNAUTHORIZED` | Thiết bị này chưa được cấp quyền check-in cho bệnh nhân. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Lịch hẹn này chưa có lượt khám liên kết. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 422 | `QR_EXPIRED` | Mã check-in đã hết hạn. | service |
| 422 | `QR_INVALID` | Mã check-in không hợp lệ. | service |
| 422 | `QR_REVOKED` | Mã check-in đã bị thu hồi. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /check-ins` _(CheckInController_checkIn)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `deviceId`: Phải là mã định danh (UUID) hợp lệ.; `token`: Phải là chuỗi ký tự. | dto |
| 403 | `KIOSK_DEVICE_UNAUTHORIZED` | Thiết bị này chưa được cấp quyền check-in cho bệnh nhân. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Lịch hẹn này chưa có lượt khám liên kết. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 422 | `QR_EXPIRED` | Mã check-in đã hết hạn. | service |
| 422 | `QR_INVALID` | Mã check-in không hợp lệ. | service |
| 422 | `QR_REVOKED` | Mã check-in đã bị thu hồi. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /kiosk-devices/:deviceId/deactivations` _(KioskDevicesController_deactivate)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `deviceId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy thiết bị kiosk. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /kiosk-devices` _(KioskDevicesController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò hiện tại không được truy cập hàng đợi. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /kiosk-devices` _(KioskDevicesController_register)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `label`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /kiosk-devices/:deviceId/credential-rotations` _(KioskDevicesController_rotateSecret)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `deviceId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy thiết bị kiosk đang hoạt động. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue/:id/acknowledge` _(QueueContractController_acknowledge)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue/call-next` _(QueueContractController_call)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `department`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 404 | `QUEUE_EMPTY` | Hiện không có bệnh nhân nào đang chờ ở khoa này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue/:id/cancel` _(QueueContractController_cancel)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue/:id/complete` _(QueueContractController_complete)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `nextStation`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự này hiện không ở trạng thái đang phục vụ. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /queue` _(QueueContractController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `status`: Giá trị phải là một trong: ….; `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `clinicDate`: Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01). | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue/:id/no-show` _(QueueContractController_noShow)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue/:id/return-to-queue` _(QueueContractController_returnToQueue)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue/:id/skip` _(QueueContractController_skip)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue/:id/start-service` _(QueueContractController_start)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /queue/stations` _(QueueContractController_stations)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /queue-stations` _(QueueStationsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue-tickets/:ticketId/acknowledgements` _(QueueTicketsController_acknowledge)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `ticketId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue-tickets/calls` _(QueueTicketsController_callNext)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `department`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 404 | `QUEUE_EMPTY` | Hiện không có bệnh nhân nào đang chờ ở khoa này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue-tickets/:ticketId/cancellations` _(QueueTicketsController_cancel)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `ticketId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue-tickets/:ticketId/completions` _(QueueTicketsController_complete)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `ticketId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `nextStation`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự này hiện không ở trạng thái đang phục vụ. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue-tickets/walk-ins` _(QueueTicketsController_createWalkIn)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `phone`: Giá trị không đúng định dạng yêu cầu.; `serviceCode`: Phải là chuỗi ký tự. | dto |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /queue-tickets` _(QueueTicketsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `status`: Giá trị phải là một trong: ….; `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `clinicDate`: Ngày giờ không hợp lệ. Vui lòng dùng định dạng ISO 8601 (ví dụ 2026-12-01). | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue-tickets/:ticketId/no-shows` _(QueueTicketsController_noShow)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `ticketId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue-tickets/:ticketId/return-to-queue` _(QueueTicketsController_returnToQueue)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `ticketId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue-tickets/:ticketId/skips` _(QueueTicketsController_skip)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `ticketId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /queue-tickets/:ticketId/service-starts` _(QueueTicketsController_startService)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `ticketId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `QUEUE_TICKET_NOT_FOUND` | Không tìm thấy số thứ tự trong hàng đợi. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Số thứ tự vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `QUEUE_TICKET_NOT_WAITING` | Số thứ tự không ở trạng thái phù hợp để thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /reception/summary` _(ReceptionController_summary)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `CLINIC_SCOPE_DENIED` | Bạn không thuộc tổ chức này. | service |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `staff-chat`

### `POST /staff-groups/:groupId/accept` _(StaffGroupsController_accept)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /staff-groups/:groupId/candidates` _(StaffGroupsController_candidates)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /staff-groups` _(StaffGroupsController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: organizationId — Phải là mã định danh (UUID) hợp lệ. — `name`: Độ dài tối đa là 80 ký tự.; `organizationId`: Phải là mã định danh (UUID) hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không thuộc phòng khám này. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /staff-groups/:groupId` _(StaffGroupsController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /staff-groups/:groupId/members/:userId/direct` _(StaffGroupsController_direct)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ.; `userId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không thể nhắn tin riêng cho người này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /staff-groups/:groupId/events` _(StaffGroupsController_events)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /staff-groups/:groupId/messages/:messageId/file` _(StaffGroupsController_file)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ.; `messageId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tệp. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /staff-groups/:groupId/invitations` _(StaffGroupsController_invite)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: email — Email không đúng định dạng. — `email`: Email không đúng định dạng. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không có bác sĩ hoặc nhân viên nào của phòng khám dùng email này. | service |
| 409 | `CONFLICT` | Người này đang bị chặn khỏi nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /staff-groups/:groupId/leave` _(StaffGroupsController_leave)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /staff-groups/:groupId/messages` _(StaffGroupsController_messages)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: afterSeq — Giá trị phải lớn hơn hoặc bằng 0. — `afterSeq`: Giá trị phải lớn hơn hoặc bằng 0.; `beforeSeq`: Giá trị phải lớn hơn hoặc bằng 1.; `delta`: Giá trị phải là một trong: true. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /staff-groups` _(StaffGroupsController_overview)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /staff-groups/:groupId/messages/:messageId/pin` _(StaffGroupsController_pin)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ.; `messageId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: pinned — Phải là true hoặc false. — `pinned`: Phải là true hoặc false. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tin nhắn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /staff-groups/:groupId/read` _(StaffGroupsController_read)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: lastReadSeq — Giá trị phải lớn hơn hoặc bằng 0. — `lastReadSeq`: Giá trị phải lớn hơn hoặc bằng 0. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /staff-groups/:groupId/members/:userId/remove` _(StaffGroupsController_remove)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ.; `userId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: ban — Phải là true hoặc false. — `ban`: Phải là true hoặc false. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Người này không ở trong nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /staff-groups/:groupId` _(StaffGroupsController_removeGroup)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ trưởng nhóm xoá được nhóm. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /staff-groups/:groupId/messages/:messageId` _(StaffGroupsController_removeMessage)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ.; `messageId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn chỉ xoá được tin nhắn của chính mình. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tin nhắn. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /staff-groups/:groupId` _(StaffGroupsController_rename)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: name — Phải là chuỗi ký tự. — `groupId`: ; `name`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ trưởng nhóm hoặc phó nhóm được đổi tên nhóm. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /staff-groups/:groupId/messages` _(StaffGroupsController_send)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clientMessageId — Phải là mã định danh (UUID) hợp lệ. — `body`: Độ dài tối đa là 4000 ký tự.; `clientMessageId`: Phải là mã định danh (UUID) hợp lệ.; `mentionIds`: Danh sách chỉ được có tối đa 20 phần tử. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tin nhắn được trả lời. | service |
| 409 | `CONFLICT` | Mã tin nhắn này đã được dùng. Vui lòng gửi lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /staff-groups/:groupId/files` _(StaffGroupsController_sendFile)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `CHAT_IMAGE_INVALID` | Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ. | service |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `file`: Cần chọn một tệp. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 409 | `CONFLICT` | Mã tin nhắn này đã được dùng. Vui lòng gửi lại. | service |
| 415 | `CHAT_IMAGE_HEIC_UNSUPPORTED` | Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /staff-groups/:groupId/avatar` _(StaffGroupsController_setAvatar)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `CHAT_IMAGE_INVALID` | Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ. | service |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `file`: Cần chọn một ảnh. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 415 | `CHAT_IMAGE_HEIC_UNSUPPORTED` | Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `POST /staff-groups/:groupId/members/:userId/role` _(StaffGroupsController_setRole)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ.; `userId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: role — Giá trị phải là một trong: owner, deputy, member. — `role`: Giá trị phải là một trong: owner, deputy, member. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Người này chưa tham gia nhóm. | service |
| 409 | `CONFLICT` | Thao tác xung đột với trạng thái hiện tại của dữ liệu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /staff-groups/:groupId/members/:userId/unban` _(StaffGroupsController_unban)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `groupId`: Phải là mã định danh (UUID) hợp lệ.; `userId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được dùng chat nội bộ. | service |
| 403 | `PORTAL_MISMATCH` | Tài khoản đang đăng nhập không được dùng chức năng này ở cổng hiện tại. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy nhóm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

## Module `visits`

### `POST /clinic-rooms` _(ClinicRoomsController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: clinicLocationId — Phải là mã định danh (UUID) hợp lệ. — `clinicLocationId`: Phải là mã định danh (UUID) hợp lệ.; `name`: Độ dài tối đa là 80 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ quản trị y tế hoặc quản trị cấp cao được quản lý phòng và ca trực. | service |
| 404 | `CLINIC_LOCATION_NOT_FOUND` | Không tìm thấy cơ sở khám. | service |
| 409 | `CONFLICT` | Thao tác xung đột với trạng thái hiện tại của dữ liệu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /clinic-rooms` _(ClinicRoomsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ quản trị y tế hoặc quản trị cấp cao được quản lý phòng và ca trực. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /clinic-rooms/:id` _(ClinicRoomsController_update)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: name — Độ dài tối đa là 80 ký tự. — `name`: Độ dài tối đa là 80 ký tự.; `active`: Phải là true hoặc false. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ quản trị y tế hoặc quản trị cấp cao được quản lý phòng và ca trực. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy phòng. | service |
| 409 | `CONFLICT` | Thao tác xung đột với trạng thái hiện tại của dữ liệu. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /room-shifts` _(RoomShiftsController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `shift`: Giá trị phải là một trong: ….; `roomId`: Phải là mã định danh (UUID) hợp lệ.; `practitionerId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ quản trị y tế hoặc quản trị cấp cao được quản lý phòng và ca trực. | service |
| 404 | `RESOURCE_NOT_FOUND` | Bác sĩ này không làm việc tại cơ sở của phòng. | service |
| 409 | `CONFLICT` | Phòng này đang ngừng sử dụng. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /room-shifts` _(RoomShiftsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: date — Giá trị không đúng định dạng yêu cầu. — `date`: Giá trị không đúng định dạng yêu cầu. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ quản trị y tế hoặc quản trị cấp cao được quản lý phòng và ca trực. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /room-shifts/:id` _(RoomShiftsController_remove)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `id`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ quản trị y tế hoặc quản trị cấp cao được quản lý phòng và ca trực. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy ca trực. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /visit-scans` _(VisitScansController_scan)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: code — Độ dài tối đa là 200 ký tự. — `code`: Độ dài tối đa là 200 ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `APPOINTMENT_NOT_FOUND` | Mã QR không đúng. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /visits/:appointmentId/actions` _(VisitsController_act)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `items`: ; `version`: Giá trị phải lớn hơn hoặc bằng 1.; `action`: Giá trị phải là một trong: ….; `tests`: Danh sách chỉ được có tối đa 30 phần tử. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không được thực hiện thao tác này. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Lượt khám không còn ở trạng thái cho phép thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Lượt khám vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /visits/:appointmentId` _(VisitsController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /visits/:appointmentId/attachments/:attachmentId` _(VisitsController_download)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ.; `attachmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy tệp. | service |
| 409 | `UPLOAD_OBJECT_MISSING` | Không tìm thấy tệp đã tải lên trong kho lưu trữ. Vui lòng tải lên lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

### `GET /visits/:appointmentId/events` _(VisitsController_events)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /visits` _(VisitsController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: date — Giá trị không đúng định dạng yêu cầu. — `date`: Giá trị không đúng định dạng yêu cầu.; `status`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò của bạn không được xem lượt khám. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /visits/:appointmentId/attachments` _(VisitsController_upload)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `CHAT_IMAGE_INVALID` | Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ. | service |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `appointmentId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `INVALID_STORAGE_KEY` | Khóa lưu trữ tệp không hợp lệ. | service |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: kind — Giá trị phải là một trong: photo, signed_scan. — `kind`: Giá trị phải là một trong: photo, signed_scan. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Chỉ bác sĩ của lượt khám hoặc điều dưỡng được tải tệp lên. | service |
| 404 | `APPOINTMENT_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 409 | `INVALID_STATE_TRANSITION` | Lượt khám này chưa nhận tệp. | service |
| 415 | `CHAT_IMAGE_HEIC_UNSUPPORTED` | Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |
| 503 | `STORAGE_NOT_CONFIGURED` | Kho lưu trữ tệp chưa được cấu hình trên hệ thống này. | service |

## Module `workflow`

### `POST /encounters/:encounterId/workflow/activate` _(EncounterWorkflowController_activate)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: encounterVersion — Giá trị phải lớn hơn hoặc bằng 1. — `encounterVersion`: Giá trị phải lớn hơn hoặc bằng 1.; `templateId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Chưa có mẫu quy trình nào được xuất bản. | service |
| 409 | `CLINICAL_PLAN_REQUIRED_FOR_ACTIVATION` | Lượt khám cần có kế hoạch điều trị đã duyệt trước khi kích hoạt quy trình. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /encounters/:encounterId/workflow` _(EncounterWorkflowController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `encounterId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `ENCOUNTER_NOT_FOUND` | Không tìm thấy lượt khám. | service |
| 404 | `WORKFLOW_INSTANCE_NOT_FOUND` | Lượt khám này chưa có quy trình đang chạy. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-instances/:instanceId/tasks` _(WorkflowInstancesController_addAdHocTask)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `instanceId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: slaMinutes — Giá trị phải lớn hơn hoặc bằng 0. — `slaMinutes`: Giá trị phải lớn hơn hoặc bằng 0.; `responsibleRole`: Giá trị phải là một trong: ….; `name`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `WORKFLOW_INSTANCE_NOT_FOUND` | Không tìm thấy quy trình đang chạy. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ thêm được công việc vào quy trình đang hoạt động. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-instances/:instanceId/cancel` _(WorkflowInstancesController_cancel)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `instanceId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `WORKFLOW_INSTANCE_NOT_FOUND` | Không tìm thấy quy trình đang chạy. | service |
| 409 | `INVALID_STATE_TRANSITION` | Quy trình này đã kết thúc. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Quy trình vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-instances/:instanceId/complete` _(WorkflowInstancesController_complete)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `instanceId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `WORKFLOW_INSTANCE_NOT_FOUND` | Không tìm thấy quy trình đang chạy. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Quy trình vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_INSTANCE_INCOMPLETE_MANDATORY_TASKS` | Còn công việc bắt buộc chưa hoàn thành hoặc bỏ qua. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /workflow-instances/:instanceId` _(WorkflowInstancesController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `instanceId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `WORKFLOW_INSTANCE_NOT_FOUND` | Không tìm thấy quy trình đang chạy. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /workflow-instances` _(WorkflowInstancesController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: patientId — Phải là mã định danh (UUID) hợp lệ. — `patientId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `PATIENT_NOT_FOUND` | Không tìm thấy bệnh nhân. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-instances/:instanceId/resume` _(WorkflowInstancesController_resume)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `instanceId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `WORKFLOW_INSTANCE_NOT_FOUND` | Không tìm thấy quy trình đang chạy. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ tiếp tục được quy trình đang tạm dừng. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Quy trình vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-instances/:instanceId/suspend` _(WorkflowInstancesController_suspend)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `instanceId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `WORKFLOW_INSTANCE_NOT_FOUND` | Không tìm thấy quy trình đang chạy. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ tạm dừng được quy trình đang hoạt động. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Quy trình vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /workflow-instances/:instanceId/identity-verify` _(WorkflowInstancesController_verify)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `instanceId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `WORKFLOW_INSTANCE_NOT_FOUND` | Không tìm thấy quy trình đang chạy. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-tasks/:taskId/accept` _(WorkflowTasksController_accept)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này cần đúng vai trò hoặc người được giao công việc. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `WORKFLOW_TASK_ALREADY_CLAIMED` | Công việc này đã được nhân viên khác nhận. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-tasks/:taskId/cancel` _(WorkflowTasksController_cancelAdHocTask)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Công việc này đã kết thúc. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Công việc vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_TASK_NOT_AD_HOC` | Chỉ xóa trực tiếp được công việc phát sinh thêm. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-tasks/:taskId/complete` _(WorkflowTasksController_complete)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này cần đúng vai trò hoặc người được giao công việc. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Công việc vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Không thể bỏ qua công việc bắt buộc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-tasks/:taskId/escalate` _(WorkflowTasksController_escalate)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này cần đúng vai trò hoặc người được giao công việc. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Công việc vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Không thể bỏ qua công việc bắt buộc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /workflow-tasks` _(WorkflowTasksController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: status — Giá trị phải là một trong: pending, blocked, ready, assigned, accepted, in_progress, waiting_for_patient, waiting_for_result, waiting_for_approval, completed, failed, rejected, redo_required, skipped, cancelled, expired, escalated. — `status`: Giá trị phải là một trong: pending, blocked, ready, assigned, accepted, in_progress, waiting_for_patient, waiting_for_result, waiting_for_approval, completed, failed, rejected, redo_required, skipped, cancelled, expired, escalated.; `encounterId`: Phải là mã định danh (UUID) hợp lệ.; `assigneeId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò hiện tại không được xem hàng đợi công việc quy trình. | service |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-tasks/:taskId/reassign` _(WorkflowTasksController_reassign)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `assigneeId`: Phải là mã định danh (UUID) hợp lệ. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Công việc vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-tasks/:taskId/redo` _(WorkflowTasksController_redo)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này cần đúng vai trò hoặc người được giao công việc. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Công việc vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Không thể bỏ qua công việc bắt buộc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-tasks/:taskId/reject` _(WorkflowTasksController_reject)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này cần đúng vai trò hoặc người được giao công việc. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Công việc vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Không thể bỏ qua công việc bắt buộc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-tasks/:taskId/skip` _(WorkflowTasksController_skip)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `reason`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này cần đúng vai trò hoặc người được giao công việc. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Công việc vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Không thể bỏ qua công việc bắt buộc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-tasks/:taskId/start` _(WorkflowTasksController_start)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Thao tác này cần đúng vai trò hoặc người được giao công việc. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Trạng thái hiện tại không cho phép thực hiện thao tác này. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Công việc vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Không thể bỏ qua công việc bắt buộc. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /workflow-tasks/:taskId` _(WorkflowTasksController_updateAdHocTask)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `taskId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `slaMinutes`: Giá trị phải lớn hơn hoặc bằng 0.; `responsibleRole`: Giá trị phải là một trong: …. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 404 | `WORKFLOW_TASK_NOT_FOUND` | Không tìm thấy công việc trong quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Công việc đã bắt đầu nên không thể chỉnh sửa. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Công việc vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_TASK_NOT_AD_HOC` | Chỉ sửa trực tiếp được công việc phát sinh thêm. Bước thuộc mẫu quy trình cần tạo phiên bản mẫu mới. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-template-versions/:versionId/edges` _(WorkflowTemplateVersionsController_addEdge)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `steps`: Mã bước tiên quyết "…" không tồn tại.; `rowVersion`: Giá trị phải lớn hơn hoặc bằng 1.; `sourceCode`: Phải là chuỗi ký tự.; `targetCode`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy bước trong quy trình. | service |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ chỉnh sửa được phiên bản nháp. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bản nháp vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Bước bắt buộc không thể bị sửa, bỏ qua hoặc xóa. | service |
| 422 | `WORKFLOW_CYCLE_DETECTED` | Các bước phụ thuộc tạo thành vòng lặp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-template-versions/:versionId/steps` _(WorkflowTemplateVersionsController_addStep)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `steps`: Mã bước tiên quyết "…" không tồn tại.; `rowVersion`: Giá trị phải lớn hơn hoặc bằng 1.; `estimatedDurationMinutes`: Giá trị phải lớn hơn hoặc bằng 0.; `maxWaitingMinutes`: Giá trị phải lớn hơn hoặc bằng 0. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ chỉnh sửa được phiên bản nháp. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bản nháp vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Bước bắt buộc không thể bị sửa, bỏ qua hoặc xóa. | service |
| 422 | `WORKFLOW_CYCLE_DETECTED` | Các bước phụ thuộc tạo thành vòng lặp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-template-versions/:versionId/archive` _(WorkflowTemplateVersionsController_archive)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Phiên bản vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /workflow-template-versions/:versionId/edges` _(WorkflowTemplateVersionsController_deleteEdge)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `steps`: Mã bước tiên quyết "…" không tồn tại.; `rowVersion`: Giá trị phải lớn hơn hoặc bằng 1.; `sourceCode`: Phải là chuỗi ký tự.; `targetCode`: Phải là chuỗi ký tự. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy bước trong quy trình. | service |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ chỉnh sửa được phiên bản nháp. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bản nháp vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Bước bắt buộc không thể bị sửa, bỏ qua hoặc xóa. | service |
| 422 | `WORKFLOW_CYCLE_DETECTED` | Các bước phụ thuộc tạo thành vòng lặp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `DELETE /workflow-template-versions/:versionId/steps/:code` _(WorkflowTemplateVersionsController_deleteStep)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `steps`: Mã bước tiên quyết "…" không tồn tại.; `rowVersion`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy bước trong quy trình. | service |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ chỉnh sửa được phiên bản nháp. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bản nháp vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Bước bắt buộc không thể bị sửa, bỏ qua hoặc xóa. | service |
| 422 | `WORKFLOW_CYCLE_DETECTED` | Các bước phụ thuộc tạo thành vòng lặp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /workflow-template-versions/:versionId` _(WorkflowTemplateVersionsController_detail)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /workflow-template-versions/:versionId/graph-layout` _(WorkflowTemplateVersionsController_graphLayout)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `terminalEdges`: Phải là một danh sách.; `positions`: Phải là một đối tượng.; `rowVersion`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ chỉnh sửa được phiên bản nháp. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Sơ đồ quy trình vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /workflow-template-versions/:versionId/node-positions` _(WorkflowTemplateVersionsController_positions)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: positions — Phải là một đối tượng. — `positions`: Phải là một đối tượng. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ chỉnh sửa được phiên bản nháp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-template-versions/:versionId/publish` _(WorkflowTemplateVersionsController_publish)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Phiên bản cần có ít nhất một bước trước khi xuất bản. — `steps`: Mã bước tiên quyết "…" không tồn tại.; `nodePositions`: Cần có nút Bắt đầu và Kết thúc.; `terminalEdges`: Cạnh đầu/cuối "…" không hợp lệ.; `version`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ xuất bản được phiên bản nháp. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Phiên bản vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 422 | `WORKFLOW_CYCLE_DETECTED` | Các bước phụ thuộc tạo thành vòng lặp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-template-versions/:versionId/steps/reorder` _(WorkflowTemplateVersionsController_reorder)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `orderedCodes`: Phải là một danh sách.; `steps`: Mã bước tiên quyết "…" không tồn tại.; `rowVersion`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ chỉnh sửa được phiên bản nháp. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bản nháp vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Bước bắt buộc không thể bị sửa, bỏ qua hoặc xóa. | service |
| 422 | `WORKFLOW_CYCLE_DETECTED` | Các bước phụ thuộc tạo thành vòng lặp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PUT /workflow-template-versions/:versionId/steps` _(WorkflowTemplateVersionsController_replaceSteps)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `steps`: Phải là một danh sách.; `rowVersion`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ chỉnh sửa được phiên bản nháp. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bản nháp vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Bước bắt buộc không thể bị sửa, bỏ qua hoặc xóa. | service |
| 422 | `WORKFLOW_CYCLE_DETECTED` | Các bước phụ thuộc tạo thành vòng lặp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /workflow-template-versions/:versionId/steps/:code` _(WorkflowTemplateVersionsController_updateStep)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `versionId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường được báo lỗi. — `steps`: Mã bước tiên quyết "…" không tồn tại.; `patch`: Phải là một đối tượng.; `rowVersion`: Giá trị phải lớn hơn hoặc bằng 1. | service |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy bước trong quy trình. | service |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy phiên bản của mẫu quy trình. | service |
| 409 | `INVALID_STATE_TRANSITION` | Chỉ chỉnh sửa được phiên bản nháp. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Bản nháp vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 409 | `WORKFLOW_STEP_MANDATORY_CANNOT_MODIFY` | Bước bắt buộc không thể bị sửa, bỏ qua hoặc xóa. | service |
| 422 | `WORKFLOW_CYCLE_DETECTED` | Các bước phụ thuộc tạo thành vòng lặp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-templates` _(WorkflowTemplatesController_create)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: name — Phải là chuỗi ký tự. — `name`: Phải là chuỗi ký tự.; `specialty`: Phải là chuỗi ký tự.; `description`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Vai trò hiện tại không được soạn mẫu quy trình. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `POST /workflow-templates/:templateId/versions` _(WorkflowTemplatesController_createVersion)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này. | guard |
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `templateId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy mẫu quy trình. | service |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại. | guard |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Idempotency-Key này đã được dùng cho một yêu cầu khác. Vui lòng tạo khóa mới. | guard |
| 409 | `INVALID_STATE_TRANSITION` | Mẫu quy trình chưa có phiên bản đã xuất bản để tạo nhánh. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /workflow-templates` _(WorkflowTemplatesController_list)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: specialty — Phải là chuỗi ký tự. — `specialty`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Tài khoản chưa thuộc tổ chức nào. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /workflow-templates/recommend` _(WorkflowTemplatesController_recommend)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: specialty — Phải là chuỗi ký tự. — `specialty`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Tài khoản chưa thuộc tổ chức nào. | service |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không có mẫu quy trình đã xuất bản nào phù hợp. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `PATCH /workflow-templates/:templateId` _(WorkflowTemplatesController_update)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `templateId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ: version — Giá trị phải lớn hơn hoặc bằng 1. — `version`: Giá trị phải lớn hơn hoặc bằng 1.; `name`: Phải là chuỗi ký tự.; `specialty`: Phải là chuỗi ký tự. | dto |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 403 | `AUTH_FORBIDDEN` | Bạn không có quyền thực hiện thao tác này. | service |
| 403 | `PERMISSION_DENIED` | Bạn không còn quyền thực hiện thao tác này. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy mẫu quy trình. | service |
| 409 | `OPTIMISTIC_LOCK_FAILED` | Mẫu quy trình vừa được người khác cập nhật. Vui lòng tải lại và thử lại. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

### `GET /workflow-templates/:templateId/versions` _(WorkflowTemplatesController_versions)_

| HTTP | Mã lỗi | Thông điệp / field | Nguồn |
|---|---|---|---|
| 400 | `INVALID_REQUEST_PARAMETER` | Tham số trên đường dẫn không hợp lệ. — `templateId`: Phải là mã định danh (UUID) hợp lệ. | pipe |
| 401 | `AUTH_TOKEN_EXPIRED` | Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_TOKEN_INVALID` | Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại. | guard |
| 401 | `AUTH_UNAUTHORIZED` | Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục. | guard |
| 404 | `WORKFLOW_TEMPLATE_NOT_FOUND` | Không tìm thấy mẫu quy trình. | service |
| 429 | `RATE_LIMITED` | Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại. | global |
| 500 | `INTERNAL_ERROR` | Hệ thống gặp lỗi không mong muốn. Vui lòng thử lại sau hoặc liên hệ hỗ trợ kèm mã requestId. | global |

