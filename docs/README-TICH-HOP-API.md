# Hướng dẫn tích hợp API DermaHealth (dành cho team FE) — v2.9.8

Tài liệu này hướng dẫn gắn API backend vào frontend và cách xử lý lỗi theo hợp đồng lỗi mới.
Tài liệu tham chiếu chi tiết (tự sinh, luôn đúng với code):

| Cần gì | Xem ở đâu |
|---|---|
| Swagger UI (bản mới nhất) | `/api/docs` (đường dẫn cố định), hoặc `/api/docs/2.9.8` |
| File OpenAPI | `/api/docs/openapi.json` · bản lưu trong repo: [openapi.json](openapi.json) |
| Mọi mã lỗi + cách FE xử lý | [error-codes.md](error-codes.md) |
| Lỗi có thể xảy ra của từng endpoint | [error-coverage.md](error-coverage.md) |
| Hợp đồng API bác sĩ (phía FE đề xuất) | `dermahealth/docs/doctor-backend-api.md` |

> Swagger trên server chỉ hiện 2.9.8 sau khi BE build và deploy bản mới.
> Trong Swagger, endpoint mới có tiền tố `[v2.9.2 NEW]` ở phần summary.

---

## Mới ở v2.9.8: gửi tài liệu

- `POST .../attachments` nhận thêm PDF, DOCX, XLSX, PPTX (tối đa 10 MB, loại được xác định theo nội dung). Đính kèm có `kind` (`image`|`document`), `name`, `size`. Tài liệu không có thumbnail.
- Nhóm: `POST /api/v1/staff-groups/{groupId}/files?clientMessageId=<uuid>` (multipart `file`), `GET .../messages/{messageId}/file`. Mỗi tin có `file: { name, mime, size } | null`.

## Mới ở v2.9.7

- `GET /api/v1/chat/unread`: `{ count }`, tổng tin chưa đọc.
- `POST .../messages/{messageId}/pin` với `{ pinned: true|false }`, cho cả `chat/conversations/{id}` và `staff-groups/{groupId}`.
- `GET .../messages` trả thêm `pinned`. Chat nhóm: gửi tin nhận `replyToId`, mỗi tin có `replyTo`.

## Mới ở v2.9.6

- `GET /api/v1/staff-groups/{groupId}/candidates`: `[{ id, displayName, email, avatarUrl }]`, những người còn mời được.
- Thành viên trong `GET /api/v1/staff-groups/{groupId}` có thêm `avatarUrl` (có thể `null`).

## Mới ở v2.9.5: nhóm chat nội bộ (chỉ cổng quản trị)

`GET|POST /api/v1/staff-groups` · `GET /{id}` · `POST /{id}/invitations {email}` · `POST /{id}/accept` · `POST /{id}/leave` · `GET /{id}/messages?afterSeq=` · `POST /{id}/messages {body, clientMessageId, mentionIds?}` · `POST /{id}/read {lastReadSeq}`. Dành cho `doctor`, `nurse`, `medical_administrator`, `super_administrator` (vào nhóm khi được mời và chấp nhận); chỉ mời được người cùng phòng khám. Hiện chỉ có chữ, dùng polling.

## Mới ở v2.9.4: trả lời và cảm xúc

- Gửi tin kèm `replyToId` để trích dẫn. Tin trả về có `replyTo: { seq, senderRole, senderName, excerpt, attachmentCount } | null`.
- `POST /api/v1/chat/conversations/{id}/messages/{messageId}/reaction` body `{ "emoji": "👍" | "❤️" | "😂" | "😮" | "😢" | "🙏" | null }`.
- `GET .../messages` trả thêm `reactions: [{ messageId, emoji, count, mine }]` của **cả hội thoại**; thay toàn bộ danh sách cũ mỗi lần nhận.

## Mới ở v2.9.3: realtime cho chat

- `GET /api/v1/chat/conversations/{id}/events`: SSE, gửi kèm Bearer (dùng `fetch` đọc stream, không dùng `EventSource`). Mỗi dòng `data:` là `{ "type": "changed" }` (hãy gọi lại `messages`) hoặc `{ "type": "typing", "side": "patient" | "staff" }`. Server đóng sau 5 phút, client tự nối lại. `204` nghĩa là đã mở quá nhiều kết nối: chỉ polling. Vẫn giữ polling làm dự phòng.
- `POST /api/v1/chat/conversations/{id}/typing`: gọi tối đa 3 giây một lần khi đang gõ.
- `GET .../messages` trả thêm `peerReadSeq` (tin của mình có `seq <= peerReadSeq` là đã xem) và `peerOnline` (bên kia đang mở hội thoại này).

- **Đổi so với 2.9.2:** nhân viên trả lời được ngay, không cần `claim`; không còn trả `CHAT_NOT_ASSIGNED`. Người trả lời đầu tiên thành người phụ trách.

## Mới ở v2.9.2: chat bệnh nhân ↔ phòng khám

Chữ và ảnh. Chưa có WebSocket, video, thông báo đẩy/email. Mọi đường dẫn dưới đây có tiền tố `/api/v1`; dữ liệu nằm trong `data`.

### Bệnh nhân (chỉ cổng bệnh nhân)

| Method | Đường dẫn | Dùng để |
|---|---|---|
| GET | `/chat/my/clinics` | Phòng khám được phép nhắn: `[{ organizationId, name }]`, có thể rỗng |
| GET | `/chat/my/conversations` | Danh sách hội thoại của mình (mảng) |
| POST | `/chat/my/conversations` | Body `{ organizationId }`. Lấy hoặc tạo hội thoại, trả `200` kèm chi tiết |

### Nhân viên (chỉ cổng quản trị)

| Method | Đường dẫn | Dùng để |
|---|---|---|
| GET | `/chat/inbox?status=&unread=&cursor=&limit=` | Hộp thư: `{ items, nextCursor }` |
| POST | `/chat/conversations/{id}/claim` | Nhận phụ trách hội thoại (tuỳ chọn từ 2.9.3) |
| GET | `/chat/conversations/{id}/transfer-targets` | `[{ id, displayName }]` |
| POST | `/chat/conversations/{id}/transfer` | Body `{ staffUserId }`, trả `{ id, assignedStaffId }` |
| POST | `/chat/conversations/{id}/close` · `/reopen` | Đóng, mở lại |

### Cả hai cổng

| Method | Đường dẫn | Dùng để |
|---|---|---|
| GET | `/chat/conversations/{id}` | Chi tiết hội thoại |
| GET | `/chat/conversations/{id}/messages?afterSeq=0&limit=50` | `{ items, hasMore, status, lastSeq, assignedStaffId }`, `limit` tối đa 100 |
| POST | `/chat/conversations/{id}/messages` | Body `{ clientMessageId, body?, attachmentIds? }`, trả `201` |
| POST | `/chat/conversations/{id}/read` | Body `{ lastReadSeq }` |
| POST | `/chat/conversations/{id}/attachments` | `multipart/form-data`, field `file`, trả `201 { id, width, height }` |
| GET | `/chat/attachments/{attachmentId}/content?variant=thumb` | Byte ảnh WebP (bỏ `variant` để lấy ảnh lớn) |
| DELETE | `/chat/attachments/{attachmentId}` | Xóa ảnh đã tải lên nhưng chưa gửi |

### Dạng dữ liệu

```text
Hội thoại: { id, status, lastSeq, lastMessageAt, unreadCount, clinic: { id, name }, assignedStaff: { id, name } | null }
  status: open | waiting_patient | waiting_staff | closed
  Nhân viên thấy thêm: assignedToMe, patient: { id, code, name, dob, gender }
  Chi tiết thêm: canManage, workingHours: [{ dayOfWeek (0 = Chủ nhật), startMinute, endMinute }], expectedResponseHours
Tin nhắn:  { id, seq, senderRole, senderName, mine, clientMessageId, body, createdAt, deleted,
             attachmentCount, attachments: [{ id, width, height }] }
```

### Quy tắc khi gắn

- **Origin:** mọi request `POST`/`DELETE` phải đến từ đúng origin của cổng đã đăng nhập, nếu không trả `403 PORTAL_MISMATCH`. Client không gửi `Origin` (ví dụ app mobile) hiện chưa gọi được các API ghi; cần trao đổi với BE trước.
- **Gửi tin:** `clientMessageId` là UUID do client sinh. Gửi lại đúng tin đó thì giữ nguyên ID và nội dung. `body` là văn bản thuần, tối đa 4000 ký tự (không render HTML). Tối đa 5 ảnh mỗi tin.
- **Ảnh:** tải lên trước (mỗi request một ảnh), rồi đưa `id` vào `attachmentIds`. Chỉ nhận JPEG/PNG/WebP, tối đa 10 MB; HEIC bị từ chối. URL ảnh không công khai: `fetch` kèm Bearer rồi tạo blob URL.
- **Polling:** gọi `messages?afterSeq=<seq lớn nhất đã có>` mỗi 5–10 giây, chỉ khi màn hình đang hiển thị; `hasMore = true` thì gọi tiếp. Dừng khi gặp `401` (sau khi refresh không được), `403`, `404`.
- **Trạng thái:** bệnh nhân nhắn vào hội thoại đã đóng thì hội thoại mở lại. Chuyển, đóng, mở lại chỉ dành cho người phụ trách hoặc `medical_administrator` (xem `canManage`).
- **Quyền:** bệnh nhân cần có lịch hẹn hoặc lượt khám tại phòng khám. Nhân viên chat là `doctor`/`nurse` có quan hệ điều trị, hoặc `medical_administrator`. `super_administrator` luôn nhận `403`.
- **Giới hạn:** 60 tin/phút, 30 ảnh/phút.

### Mã lỗi riêng

| Status | Mã | Xử lý gợi ý |
|---|---|---|
| 403 | `CHAT_CARE_RELATIONSHIP_REQUIRED` | Mời bệnh nhân đặt lịch trước |
| 409 | `CHAT_CONVERSATION_CLOSED` | Nhân viên mở lại rồi gửi |
| 409 | `CHAT_NOT_ASSIGNED` | Hiện nút nhận hội thoại |
| 409 | `CHAT_ALREADY_CLAIMED` | Tải lại hội thoại |
| 409 | `CHAT_ATTACHMENT_UNAVAILABLE` | Chọn và tải ảnh lại |
| 409 | `CHAT_TOO_MANY_PENDING_IMAGES` | Gửi hoặc xóa bớt ảnh chờ |
| 400 | `CHAT_IMAGE_INVALID` | Chọn ảnh khác |
| 415 | `CHAT_IMAGE_HEIC_UNSUPPORTED` | Đổi sang JPEG/PNG |
| 413 | `PAYLOAD_TOO_LARGE` | Ảnh quá 10 MB |
| 422 | `IDEMPOTENCY_PAYLOAD_MISMATCH` | Đã dùng `clientMessageId` cho nội dung khác: sinh ID mới |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Chờ một chút rồi gửi lại |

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

1. Mở Swagger `/api/docs`, tìm endpoint theo tag; endpoint mới nhất có tiền tố `[v2.9.2 NEW]`.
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
