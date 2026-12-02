# Runbook trước khi triển khai: hai cổng đăng nhập (user / admin)

Áp dụng cho đợt có migration `20261202090000_refresh_session_portal`. Không sửa
`scripts/deploy-prod.sh`; runbook này chỉ liệt kê việc phải làm quanh nó. Không bước nào
trong tài liệu này được chạy trên production cho tới khi bước "bản sao" đạt.

## 0. Tóm tắt thay đổi cần biết
- Migration chỉ **thêm** cột `refresh_sessions.portal` (nullable) và một CHECK. Mã cũ bỏ qua cột này.
- Mọi người dùng phải đăng nhập lại một lần (token cũ không có `portal`, session cũ có `portal` null).
- Backend khởi động lỗi nếu cấu hình portal sai (xem mục 2).
- Ứng dụng mobile/native không đăng nhập được (không gửi `Origin`).

## 1. Sao lưu (bắt buộc, trước mọi thứ khác)
1. Dump DB production ra file ngoài thư mục deploy và kiểm tra không rỗng:
   `pg_dump --format=custom --file ~/db-backups/pre-portal-$(date +%F-%H%M).dump "<URL không có ?schema>"`.
   `deploy-prod.sh` cũng tự backup vào `~/db-backups` trước khi migrate; vẫn làm tay thêm một bản để biết chắc tên file.
2. Sao lưu `.env.production` (giữ quyền 600, không dán nội dung vào chat/ticket).
3. Sao lưu volume object storage nếu chưa dùng S3 (xem DEPLOYMENT.md mục 5).
4. Ghi lại commit đang chạy và nội dung `dist` hiện tại (`deploy-prod.sh` giữ `dist.prev`).

## 2. Thay đổi `.env.production`
| Biến | Giá trị |
|---|---|
| `PORTAL_USER_ORIGIN` | `https://dermahealth.fitdnu.id.vn` (khớp chính xác, không dấu `/` cuối) |
| `PORTAL_ADMIN_ORIGIN` | `https://admin-dermahealth.fitdnu.id.vn` |
| `FRONTEND_ORIGINS` | phải chứa cả hai origin trên |
| `COOKIE_DOMAIN` | **xóa dòng này**; còn đặt thì ứng dụng không khởi động |
| `COOKIE_SECURE` | `true` (cookie có tiền tố `__Secure-`) |

Ràng buộc kiểm lúc khởi động: hai origin khác nhau, đều https ở production, đều nằm trong `FRONTEND_ORIGINS`.
`APP_PUBLIC_URL` không còn dùng để dựng link kích hoạt/đặt lại mật khẩu (đã dùng origin của cổng).
Kiểm tên biến mà không in giá trị: `grep -E '^(PORTAL_USER_ORIGIN|PORTAL_ADMIN_ORIGIN|COOKIE_DOMAIN)=' .env.production | sed 's/=.*/=<set>/'`.

## 3. Thử migration trên bản sao trước
1. Khôi phục bản dump vào một DB tạm, **không** phải production: `createdb portal_rehearsal && pg_restore --no-owner -d portal_rehearsal <file.dump>`.
2. Trỏ `DATABASE_URL` của một shell riêng vào DB tạm rồi chạy `npm run db:migrate`. Kỳ vọng: áp đúng `20261202090000_refresh_session_portal`, không lỗi.
3. Kiểm: `\d refresh_sessions` có cột `portal` và CHECK; số dòng `refresh_sessions` không đổi; mọi dòng cũ có `portal IS NULL`.
4. (Tùy chọn) chạy `scripts/audit-token-link-exposure.ts` trên bản sao để xem quy mô lộ link. Script chỉ đọc.
5. Khởi động API với `.env` mới trỏ vào DB tạm và làm bước 6 ở đó nếu có thể; xong thì `dropdb portal_rehearsal`.

## 4. Triển khai
Chạy `scripts/deploy-prod.sh` theo DEPLOYMENT.md mục 4 (backup, build, migrate, restart). Đảm bảo nginx của cả hai host
proxy `/api/` tới API và `server_name admin-dermahealth.fitdnu.id.vn` đúng. FE hai host phải đã được deploy theo checklist
ở `.ai/PERMISSIONS.md` mục 12 **trước hoặc cùng lúc**, nếu không người dùng không đăng nhập được.

## 5. Smoke test đăng nhập (sau deploy, dùng tài khoản thử, không dùng tài khoản thật của khách)
Với mỗi dòng: gửi `POST /api/v1/auth/sessions` với header `Origin` đúng như bảng.

| Tài khoản | Origin | Kỳ vọng |
|---|---|---|
| patient | user | 200, cookie `__Secure-refresh_token_user` |
| patient | admin | 401 `AUTH_INVALID_CREDENTIALS` |
| doctor (hoặc nurse, receptionist) | admin | 200, cookie `__Secure-refresh_token_admin` |
| doctor | user | 401 `AUTH_INVALID_CREDENTIALS` |
| super_administrator | admin | 200 |
| super_administrator | user | 401 `AUTH_INVALID_CREDENTIALS` |
| bất kỳ | không có/sai Origin | 401 `AUTH_INVALID_CREDENTIALS` |
| patient (đã đăng nhập ở user) | refresh bằng Origin admin | 401 `AUTH_SESSION_EXPIRED`, session bị thu hồi |

Kiểm thêm: (a) token của cổng này gọi route của cổng kia → 403 `PORTAL_MISMATCH`; (b) super_administrator `POST /appointments` → 403;
(c) `GET /notifications` sau một yêu cầu đặt lại mật khẩu không chứa link; (d) link trong email thử trỏ đúng host (nhân viên → admin, bệnh nhân → user);
(e) audit có `auth.login.success` / `auth.login.failed` với `portal`, không có email thô.

## 6. Hoàn tác
- **Lỗi ứng dụng, DB còn tốt (trường hợp thường gặp):** `rm -rf dist && mv dist.prev dist && pm2 restart <app>` (lệnh do `deploy-prod.sh` in ra).
  Cột `portal` thêm vào là nullable nên mã cũ chạy bình thường với DB đã migrate; **không** cần hoàn tác migration.
  Khôi phục `.env.production` cũ nếu cần (mã cũ không đọc biến portal nhưng bỏ qua được; `COOKIE_DOMAIN` cũ dùng lại được ở mã cũ).
  Sau khi quay lại, người dùng lại phải đăng nhập (cookie đổi tên).
- **Dữ liệu hỏng hoặc migration lỗi giữa chừng:** dừng API, khôi phục từ bản dump ở mục 1 (`pg_restore --clean`), rồi quay lại mã cũ như trên.
  Cảnh báo: mọi ghi nhận sau thời điểm dump sẽ mất; cân nhắc xuất riêng dữ liệu mới trước khi khôi phục.
- Nếu chỉ cần gỡ ràng buộc cột: không làm trong lúc sự cố; cột và CHECK vô hại với mã cũ.
- Sau hoàn tác, chạy lại smoke test đăng nhập của phiên bản cũ (mỗi vai trò, một cổng).

## 7. Lưu giữ dữ liệu idempotency và ảnh tự phân tích

### Biến môi trường (đều có mặc định)
| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `IDEMPOTENCY_TTL_MS` | `86400000` (24 giờ) | Thời gian sống của bản ghi ở route thường |
| `IDEMPOTENCY_CLINICAL_TTL_MS` | `604800000` (7 ngày) | Thời gian sống của bản ghi ở route lâm sàng |
| `IDEMPOTENCY_IN_PROGRESS_TTL_MS` | `180000` | Thời gian giữ khóa của request đang chạy; phải lớn hơn `AI_TIMEOUT_MS` |
| `SELF_SKIN_IMAGE_RETENTION_DAYS` | `30` | Số ngày giữ ảnh tự phân tích |

Hai TTL phải lớn hơn `IDEMPOTENCY_IN_PROGRESS_TTL_MS`, nếu không ứng dụng không khởi động.

### Hành vi sau khi triển khai
- Bản ghi hết hạn không còn được replay: cùng khóa được coi là request mới (có thể thực hiện lại thao tác).
- Tác vụ chạy mỗi giờ **xóa mọi bản ghi đã hết hạn**, kể cả bản ghi cũ trước đợt này. Lần chạy đầu có thể xóa nhiều dòng; không hoàn tác được, nên sao lưu trước (mục 1).
- Ảnh tự phân tích quá hạn bị xóa lúc 3 giờ sáng.

### Script một lần: làm rỗng response đã lưu của bản ghi cũ
`.ai/proposals/minimise-stored-responses.proposed.ts` (đề xuất, chưa chạy). Bản ghi cũ của `POST /ai/skin-analysis-cases` và `POST /uploads` chưa hết hạn còn chứa nguyên response, có ảnh; tác vụ dọn chỉ xóa chúng khi hết hạn (tối đa 7 ngày). Script làm rỗng `response_body` ngay.
1. Chép sang `scripts/` sau khi được duyệt. Ghi lại thời điểm bản mới chạy (`ROLLOUT_AT`, dạng ISO).
2. Chạy thử trên bản sao DB: `ROLLOUT_AT=... npx ts-node -r tsconfig-paths/register scripts/minimise-stored-responses.proposed.ts` (chỉ đếm, rồi rollback).
3. Ghi thật: thêm `--apply` và `CONFIRM_DB=<host/db đúng như script in ra>`.
Rủi ro: không hoàn tác được; bản sao lưu cũ vẫn còn dữ liệu, cần áp thời hạn lưu giữ cho cả backup.
