# Hướng dẫn tích hợp API DermaHealth (dành cho team FE) — v2.9.1

Tài liệu này hướng dẫn gắn API backend vào frontend và cách xử lý lỗi theo hợp đồng lỗi mới.
Tài liệu tham chiếu chi tiết (tự sinh, luôn đúng với code):

| Cần gì | Xem ở đâu |
|---|---|
| Swagger UI (bản mới nhất) | `/api/docs` (đường dẫn cố định), hoặc `/api/docs/2.9.1` |
| File OpenAPI | `/api/docs/openapi.json` · bản lưu trong repo: [openapi.json](openapi.json) |
| Mọi mã lỗi + cách FE xử lý | [error-codes.md](error-codes.md) |
| Lỗi có thể xảy ra của từng endpoint | [error-coverage.md](error-coverage.md) |
| Hợp đồng API bác sĩ (phía FE đề xuất) | `dermahealth/docs/doctor-backend-api.md` |

> Swagger trên server chỉ hiện 2.9.1 sau khi BE build và deploy bản mới.
> Trong Swagger, endpoint mới có tiền tố `[v2.9.1 NEW]` ở phần summary.

---

## Quyền của chính mình (v2.9.1)

`GET /api/v1/me/permissions` — mọi vai trò đã đăng nhập đều gọi được.

```json
{ "success": true, "data": { "permissions": [{ "role": "patient", "permissionCode": "appointment.book" }] }, "meta": {}, "requestId": "..." }
```

- Trả `Cache-Control: no-store`. Không còn quyền nào thì `permissions` là `[]`.
- Cấp hoặc thu hồi quyền có hiệu lực ngay ở lần gọi kế tiếp.
- Thiếu quyền ở API nghiệp vụ: `403` với `code: "PERMISSION_DENIED"` (trước đây là `AUTH_FORBIDDEN`). `AUTH_FORBIDDEN` vẫn dùng cho từ chối theo vai trò hoặc phạm vi dữ liệu.

---

## 1. Quy ước chung

- **Base URL:** `VITE_API_BASE_URL` (FE đã có sẵn trong [http.ts](../../dermahealth/src/api/http.ts)). Mọi đường dẫn có tiền tố `/api/v1`.
- **Xác thực:**
  - Đăng nhập `POST /api/v1/auth/sessions` trả `accessToken` (trong `data`) và đặt cookie `refresh_token` (HttpOnly).
  - Mọi request cần đăng nhập gửi `Authorization: Bearer <accessToken>`.
  - Fetch phải có `credentials: "include"` để cookie refresh được gửi đi.
- **Làm mới phiên:** `POST /api/v1/auth/session-refreshes` (không body, dùng cookie). Khi gặp 401 → gọi refresh **một lần** rồi thử lại; vẫn 401 thì đăng xuất. FE hiện đã làm đúng như vậy, **không cần đổi**.
- **Idempotency-Key:** request ghi dữ liệu (POST/PATCH/PUT/DELETE) gửi header `Idempotency-Key` (FE đã tự thêm UUID). Gửi lại cùng key với body khác sẽ bị 409 `IDEMPOTENCY_KEY_REUSED`.
- **Giới hạn tần suất:** quá giới hạn trả 429 `RATE_LIMITED`.
- **CORS:** origin của FE phải nằm trong `FRONTEND_ORIGINS` của BE (dev: `http://localhost:5173`). Thao tác dùng cookie refresh từ origin lạ bị 403.

### Phản hồi thành công

```json
{ "success": true, "data": { }, "meta": { }, "requestId": "..." }
```

FE chỉ cần đọc `data`. Phản hồi 204 không có body.

---

## 2. Phản hồi lỗi (đã chuẩn hóa)

Mọi lỗi (kể cả 404 sai đường dẫn, JSON sai cú pháp, body quá lớn, lỗi DB) đều có dạng:

```json
{
  "success": false,
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "Dữ liệu gửi lên không hợp lệ: limit — Giá trị phải nhỏ hơn hoặc bằng 100.",
  "errors": { "limit": "Giá trị phải nhỏ hơn hoặc bằng 100." },
  "requestId": "…",
  "timestamp": "2026-12-02T03:00:00.000Z",
  "path": "/api/v1/doctors/me/patients"
}
```

| Trường | Cách dùng |
|---|---|
| `statusCode` | HTTP status thực tế |
| `code` | **Mã ổn định** — dùng để rẽ nhánh xử lý. Không so sánh với `message` |
| `message` | Tiếng Việt, hiển thị thẳng cho người dùng (FE hiện đã lấy `json.message`) |
| `errors` | `{ tênField: lýDo }`, dùng gắn vào từng ô nhập. Là `{}` nếu lỗi không thuộc field nào |
| `requestId` | Hiển thị kèm khi lỗi 500 để gửi cho BE tra log |
| `timestamp`, `path` | Phục vụ debug (không có query string) |

Tên field trong `errors` là tên thuộc tính JSON gửi lên (tiếng Anh), nên ghép trực tiếp với form được.

### Cách xử lý theo HTTP status

| Status | Việc FE làm |
|---|---|
| 400 | Gắn `errors[field]` vào từng ô; không có field thì hiện `message` |
| 401 | Refresh một lần rồi thử lại; vẫn 401 → về trang đăng nhập. Các mã: `AUTH_UNAUTHORIZED`, `AUTH_TOKEN_EXPIRED`, `AUTH_TOKEN_INVALID`, `AUTH_SESSION_EXPIRED`… |
| 403 | Hiện "không đủ quyền", không tự thử lại |
| 404 | `ROUTE_NOT_FOUND` = gọi sai đường dẫn (lỗi lập trình). Mã `*_NOT_FOUND` khác = không có dữ liệu (vd. `PATIENT_NOT_FOUND`) |
| 409 | `OPTIMISTIC_LOCK_FAILED`: tải lại dữ liệu rồi cho thao tác lại. `INVALID_STATE_TRANSITION`: hiện thông báo, làm mới màn hình. `IDEMPOTENCY_KEY_REUSED`: tạo key mới |
| 429 / 503 | Chờ vài giây rồi thử lại |
| 500 | Hiện `message` + `requestId` |

Danh sách đầy đủ từng mã và cách xử lý: [error-codes.md](error-codes.md). Lỗi của riêng từng endpoint: [error-coverage.md](error-coverage.md).

### Code gợi ý cho FE

`ApiError` hiện chỉ giữ `message`, `status`, `requestId`. Nên bổ sung `code` và `errors`:

```ts
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public requestId?: string,
    public code?: string,
    public errors: Record<string, string> = {},
  ) { super(message); this.name = "ApiError"; }
}

// trong request():
throw new ApiError(json?.message ?? `Lỗi ${res.status}`, res.status,
  json?.requestId, json?.code, json?.errors ?? {});
```

Ví dụ rẽ nhánh: `if (e.code === "OPTIMISTIC_LOCK_FAILED") refetch();`

---

## 3. API bác sĩ mới (v2.9.0)

Tất cả là **GET, chỉ đọc**. Ba endpoint đầu có tiền tố `/api/v1/doctors/me`, endpoint tóm tắt lâm sàng nằm ở `/api/v1/patients/{patientId}/clinical-summary`. Dữ liệu luôn giới hạn theo bác sĩ trong token — không truyền `doctorId`. Ngày giờ tính theo múi giờ **Asia/Ho_Chi_Minh (UTC+7)**.

| Endpoint | Quyền | Mô tả |
|---|---|---|
| `GET /doctors/me/dashboard` | `module.dashboard.view` | Tổng quan trong ngày |
| `GET /doctors/me/patients` | vai trò bác sĩ | Danh sách bệnh nhân của tôi (phân trang) |
| `GET /doctors/me/appointments` | vai trò bác sĩ | Lịch hẹn của tôi (phân trang) |
| `GET /patients/{patientId}/clinical-summary` | `patient.read.assigned` | Tóm tắt lâm sàng trước khi khám |

Lưu ý: `patientId` là UUID; sai định dạng trả 400 `INVALID_REQUEST_PARAMETER`.

### 3.1 Dashboard

Query (tùy chọn): `date=YYYY-MM-DD` (mặc định hôm nay), `clinicLocationId` (UUID).

`data`:

```
date, counts{ awaitingReview, awaitingResults, awaitingSignature, appointmentsToday },
awaitingReview[], awaitingResults[], awaitingSignature[], appointmentsToday[]
```

Mỗi phần tử nhóm chờ: `id, patientId, patientName, patientCode, status, type, department, room, queueNumber, hasAiAssessment, aiReviewPending, waitingMinutes, updatedAt`. Ca cấp cứu (`type = emergency`) luôn xếp đầu.
Mỗi lịch hẹn: `id, patientId, patientName, time ("HH:mm"), startAt, endAt, mode, department, encounterId, status`.

Server hỗ trợ ETag: FE gọi làm mới 15–30 giây sẽ nhận 304 khi chưa có thay đổi.

### 3.2 Bệnh nhân của tôi

Query: `search` (≤100 ký tự), `scope=mine|organization` (mặc định `mine`), `page` (≥1), `limit` (1–100, mặc định 20), `sort=lastEncounterAt:desc|name:asc`.

`data`: `{ items[], page, limit, total }`. Mỗi item: `id, code, name, avatarUrl, gender, dob (YYYY-MM-DD), phone, lastEncounterAt, lastEncounterId, lastEncounterStatus, activeEncounterId, primaryDoctorId, openAlerts`.
Mỗi lần gọi được ghi audit log phía BE.

### 3.3 Lịch hẹn của tôi

Query: `date` hoặc `from`/`to` (YYYY-MM-DD), `status=upcoming|done|cancelled|missed`, `page`, `limit` (1–100, mặc định 50).

`data`: `{ items[], page, limit, total }`. Mỗi item như lịch hẹn ở dashboard, thêm `patient{ id, name, code }` và `checkedIn` (boolean).

### 3.4 Tóm tắt lâm sàng

`data`: `patientId, allergies[{substance, severity (high|moderate|low|unknown), recordedAt}], activeMedications[{name, dose, startedAt}], lastDiagnosis{id,name,code,confirmedAt}|null, lastEncounters[{id,createdAt,status,department}] (tối đa 5), activeLesions (số), pendingAiReviews (số)`.

Bệnh nhân không thuộc phạm vi của bác sĩ sẽ trả **404 `PATIENT_NOT_FOUND`** (không phải 403), để không lộ sự tồn tại của bệnh nhân.

### Lỗi thường gặp của nhóm này

| Status | Mã | Khi nào |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Sai định dạng ngày, `limit` ngoài 1–100, `sort`/`status`/`scope` ngoài danh sách; `errors` chỉ rõ field |
| 400 | `INVALID_REQUEST_PARAMETER` | `patientId` không phải UUID |
| 401 | `AUTH_UNAUTHORIZED` / `AUTH_TOKEN_EXPIRED` | Thiếu hoặc hết hạn token |
| 403 | `AUTH_FORBIDDEN` | Tài khoản không có vai trò/quyền bác sĩ |
| 404 | `PATIENT_NOT_FOUND` | Bệnh nhân không tồn tại hoặc ngoài phạm vi |

Chính xác từng endpoint xem [error-coverage.md](error-coverage.md) (module `doctors`, riêng clinical-summary nằm ngay dưới).

---

## 4. Quy trình gắn API (checklist cho FE)

1. Mở Swagger `/api/docs`, tìm endpoint theo tag; endpoint mới nhất có tiền tố `[v2.9.1 NEW]`.
2. Bấm **Authorize**, dán `accessToken` lấy từ `POST /auth/sessions` để thử trực tiếp.
3. Gọi qua hàm `request()` trong [http.ts](../../dermahealth/src/api/http.ts) (đã có Bearer, refresh, Idempotency-Key).
4. Khai báo type theo schema trong Swagger (mục Schemas).
5. Xử lý lỗi theo `code` (mục 2), gắn `errors` vào form.
6. Kiểm tra bằng tài khoản bác sĩ **và** tài khoản vai trò khác (mong đợi 403) và bệnh nhân ngoài phạm vi (mong đợi 404).

## 5. Những điểm đã thay đổi so với trước — FE cần biết

| Thay đổi | Ảnh hưởng |
|---|---|
| Thêm trường `statusCode`, `timestamp`, `path` vào mọi lỗi | Tương thích ngược; FE cũ vẫn chạy |
| `message` lỗi đều tiếng Việt | Hiển thị thẳng; **không** parse nội dung để rẽ nhánh |
| 401 tách mã: `AUTH_UNAUTHORIZED` / `AUTH_TOKEN_EXPIRED` / `AUTH_TOKEN_INVALID` | Logic refresh theo status 401 giữ nguyên |
| 404 có mã riêng (`PATIENT_NOT_FOUND`, `ENCOUNTER_NOT_FOUND`, …) thay `RESOURCE_NOT_FOUND`; sai đường dẫn là `ROUTE_NOT_FOUND` | Nếu FE từng so khớp `RESOURCE_NOT_FOUND`, cần cập nhật |
| Lỗi validation trước đây có chỗ trả 409, nay 400 | FE bắt theo 409 cho các lỗi này cần đổi |
| Mật khẩu yếu khi kích hoạt lời mời / đặt lại mật khẩu: 500 → 400 kèm `errors.password` | Hiển thị lỗi tại ô mật khẩu |
| `MFA_INVALID_CODE`, `MFA_NOT_ENABLED`: thống nhất 403; `QR_INVALID`: thống nhất 422 | Cập nhật nếu FE bắt theo status cũ |
