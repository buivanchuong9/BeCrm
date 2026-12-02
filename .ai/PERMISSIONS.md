# PERMISSIONS.md — Rà soát phân quyền & thiết kế lại theo hai cổng đăng nhập

> **Trạng thái: kế hoạch đã duyệt; Phase 0 (hotfix F1) đã làm xong, chờ duyệt để sang Phase 1.** Xem mục 11 (nhật ký) và các quyết định cuối D1–D10 ở đó.
> Mọi nội dung dưới đây lấy từ việc đọc mã thực tế trong `be/src` và `be/prisma/schema.prisma`.
> Chỗ nào chưa đọc hết hoặc chưa kiểm chứng được sẽ ghi rõ là **CHƯA XÁC MINH**.
> Không chạy ứng dụng, không đụng DB, không in giá trị `.env`.

---

## 0. Tóm tắt điều hành

1. **Hiện tại không có khái niệm "cổng" (portal).** Token chứa toàn bộ `memberships` của tài khoản; đăng nhập không xem `Origin`; refresh cookie chỉ có một tên (`refresh_token`) và một `Domain` cấu hình bằng `COOKIE_DOMAIN`.
2. **Có lỗ hổng IDOR nghiêm trọng đang tồn tại, độc lập với thiết kế hai cổng:** nhóm `patients/:patientId/allergies` **không kiểm tra quyền sở hữu** (mục 5, F1). Phải sửa ở Slice 4 bất kể quyết định về portal.
3. **Bất biến "super_administrator không tạo bản ghi lâm sàng" hiện KHÔNG được giữ đầy đủ.** `POST /encounters` trả 403 đúng, nhưng còn ít nhất 4 đường khác để super_administrator tạo/ghi dữ liệu lâm sàng (mục 5, F2).
4. **Có rò rỉ xuyên tổ chức (multi-tenant)** ở `users` (mục 5, F3).
5. **Điểm cần quyết định trước khi code (mục 9):** ứng dụng mobile không gửi header `Origin`; "cơ sở (facility)" trong code hiện chỉ được kiểm tới cấp **Organization**, chưa tới `ClinicLocation`.

Thiết kế mục tiêu khả thi và gần như không cần đổi các policy hiện có, nhờ một nguyên tắc: **lọc `memberships` theo cổng ngay lúc ký token** (token chỉ chứa giao của vai trò thật và vai trò được phép của cổng). Mọi policy hiện có đọc `principal.memberships` nên tự động chỉ thấy các vai trò hợp lệ của cổng.

---

## 1. Kiến trúc phân quyền hiện tại

### 1.1 Chuỗi guard toàn cục (`src/app.module.ts:136-139`)
Thứ tự: `JwtAuthGuard` → `RolesGuard` → `PermissionsGuard` → `CsrfOriginGuard` (và `ThrottlerGuard`).

| Thành phần | File | Hành vi thực tế |
|---|---|---|
| Xác thực | `core/security/jwt-auth.guard.ts`, `jwt.strategy.ts` | Mặc định mọi route cần JWT; chỉ `@Public()` bỏ qua. RS256. Token lấy từ `Authorization: Bearer`; riêng route kết thúc `/queue/stream` chấp nhận `?token=`. `validate()` chỉ copy claim thành principal, **không tra DB** (không kiểm tra user bị khóa/thu hồi trong thời hạn token). |
| Claims | `core/security/auth.types.ts`, `identity/token.service.ts` | `sub, email, displayName, memberships[]` (mỗi phần tử: `organizationId, clinicLocationId, departmentId, role`). **Không có `portal`.** TTL mặc định 10 phút. |
| Vai trò | `common/authorization/roles.guard.ts` | `@Roles(...)`: **super_administrator luôn qua** mọi cổng vai trò (cố ý, có ghi chú: chỉ chứng minh "được vào route", không cho phép ghi lâm sàng). |
| Quyền | `permissions.guard.ts`, `policy-engine.service.ts` | `@RequirePermission(code)`: tra bảng `RolePermission` (cache 5 phút), gộp **mọi** vai trò của principal (không phân biệt tổ chức trừ khi truyền `organizationId`). |
| CSRF | `core/http/csrf-origin.guard.ts` | Chỉ áp cho request **không an toàn** (POST/PUT/PATCH/DELETE) **có cookie `refresh_token`**: đòi `Origin` ∈ `FRONTEND_ORIGINS` (+ localhost khi không phải production). Request dùng Bearer không cookie không bị kiểm. |
| CORS | `bootstrap.ts:38-60` | `FRONTEND_ORIGINS`; `credentials: true`. |
| Chính sách theo tài nguyên | `modules/*/policies/*.ts` và rải rác trong service | **Không có một điểm tập trung.** Xem 1.3. |

### 1.2 Đăng nhập / refresh / đăng xuất (`identity/auth.controller.ts`, `auth.service.ts`)
- `POST /auth/sessions` (public, throttle 5/phút): tìm user theo email; email lạ / không có hash / status ≠ active → `verifyDummy` (cân bằng thời gian) + audit `auth.login.failed` + lỗi chung `AUTH_INVALID_CREDENTIALS`. Sai mật khẩu → tăng đếm, khóa 2 phút sau 5 lần. Thành công → ký access token (toàn bộ memberships), tạo refresh family, set cookie.
- **Không đọc `Origin` khi đăng nhập.** Không có khái niệm cổng.
- `POST /auth/session-refreshes` (public, throttle 20/phút): đọc cookie `refresh_token`, xoay vòng nguyên tử (CAS), phát hiện tái sử dụng → thu hồi cả family. Access token mới được ký lại từ `memberships` hiện thời trong DB.
- `DELETE /auth/sessions/current`, `DELETE /auth/sessions` (đăng xuất tất cả): dùng cookie.
- Cookie (`refresh-cookie.options.ts`): tên `refresh_token`, `path=/api/v1/auth`, `httpOnly`, `secure/sameSite` theo env, **`domain = COOKIE_DOMAIN`** nếu có. `docs/DEPLOYMENT.md:133` ghi `COOKIE_DOMAIN=dermahealth.fitdnu.id.vn` cho production → cookie **không phải host-only**.
- `RefreshSession` (schema): `userId, familyId, tokenHash, deviceLabel, ip, userAgent, issuedAt, expiresAt, revokedAt, revokedReason, replacedById`. **Không có cột `portal`.**
- Audit đăng nhập hiện có: `auth.login.success` / `auth.login.failed` (+ `auth.refresh.reuse_detected`, `auth.logout`, `auth.logout_all`). Ghi `actorId, ip, userAgent, requestId, result`. **Chưa ghi portal, chưa phân loại nguyên nhân thất bại** (sai mật khẩu và email lạ cùng một action). Lưu ý: `NEVER_SUPPRESSED_PREFIXES` (`core/audit/audit.service.ts:39`) hiện không có tiền tố `auth.` → nếu quản trị tạm dừng audit, log đăng nhập cũng bị tạm dừng.
- Rò rỉ nhỏ có sẵn: `AUTH_ACCOUNT_LOCKED` chỉ xuất hiện cho tài khoản **có thật** → phân biệt được tài khoản tồn tại sau vài lần sai.

### 1.3 Cấu hình (`core/configuration/env.validation.ts`)
- Có `FRONTEND_ORIGINS` (danh sách origin, phải https ở production), `COOKIE_DOMAIN` (tùy chọn), `COOKIE_SECURE`, `COOKIE_SAME_SITE` (production bắt buộc `strict` + secure).
- **Chưa có** `PORTAL_USER_ORIGIN` / `PORTAL_ADMIN_ORIGIN`. `FRONTEND_ORIGINS` trong `DEPLOYMENT.md` mới chỉ có origin cổng người dùng; origin admin chưa có trong CORS/CSRF.

### 1.4 Mô hình dữ liệu liên quan (`prisma/schema.prisma`)
- `enum UserRole` (13 giá trị — xem mục 2).
- `User` (email, passwordHash, status, mfa, failedLoginCount, lockedUntil) ↔ `UserMembership` (userId, **organizationId**, clinicLocationId?, departmentId?, role, status, startsAt/endsAt) ↔ `Organization`/`ClinicLocation`/`Department`.
- `Patient.userId` (unique, nullable) nối tài khoản với hồ sơ bệnh nhân; `Patient.organizationId`, `primaryDoctorId`, `PatientCareTeamMember`.
- Tenant chính là **Organization**. `ClinicLocation` là cấp con.
- Tự đăng ký bệnh nhân (`registration.service.ts`) tạo membership `patient` + hàng `Patient` nguyên tử.
- Một tài khoản có thể có nhiều membership (có ghi chú trong `appointments.service.ts:139`: tài khoản staff/owner có thể mang thêm membership `patient` để UAT).

### 1.5 Chính sách theo tài nguyên (đã đọc)
| Tệp | Nội dung chính |
|---|---|
| `patients/policies/patient-policies.ts` + `patients.repository.findVisibleById` | **Điểm kiểm tra IDOR chuẩn.** Hiển thị bệnh nhân nếu: super_administrator (tất cả); **hoặc** chính chủ (`userId`); **hoặc** bác sĩ chính; **hoặc** nằm trong care team còn hiệu lực; **hoặc** vai trò org-wide (`medical_administrator`, `receptionist`) cùng organization. Trả `null` → các service trả 404 (chống dò). |
| `encounters/policies/encounter-policies.ts` + `encounters.repository.findVisibleById` | Tương tự cho lượt khám, nhưng "org-wide" gồm **8 vai trò** (receptionist, medical_administrator, doctor, nurse, lab_technician, imaging_technician, pharmacist, care_coordinator). `assertCanCreateEncounter`: chỉ `receptionist`, `doctor`, `medical_administrator` — **không** có đường vòng cho super_administrator (ghi chú trong mã). |
| `patients/policies/lifetime-medical-record-policies.ts` | Xem bệnh án trọn đời: super_administrator, chính chủ, medical_administrator cùng org, bác sĩ có quan hệ điều trị. **Cố ý loại receptionist.** |
| `lesion-tracking.assertPatientAccess` | Tự cài riêng. `read/write/review`; **coi super_administrator là bác sĩ được phân công** (ghi chú trong mã). |
| `doctor-decision`, `clinical-orders`, `medical-records`, `workflow-runtime`, `ai-assessment` | Đều bắt đầu bằng `encounters.findVisibleById`; thêm kiểm vai trò theo từng thao tác (`assertDoctor`, `assertHasRole`, `requireRole`...). |
| `queue/policies/queue-policies.ts` | `assertClinicInScope`: super_administrator qua; còn lại cần vai trò trong **organization** của cơ sở (không kiểm `clinicLocationId` của membership). |

> Hệ quả: có **ít nhất 5 bản cài đặt kiểm tra quyền truy cập bệnh nhân khác nhau** (patients.repository, lifetime policy, lesion-tracking, consents, allergies — cái cuối là không có). Đây là gốc rễ của F1.

---

## 2. Kiểm kê vai trò (từ `enum UserRole`)

| # | Vai trò | Nhóm | Cổng hiện hành → Cổng đề xuất |
|---|---|---|---|
| 1 | `patient` | Bệnh nhân | user |
| 2 | `super_administrator` | Nhân viên (Owner/nền tảng) | admin |
| 3 | `medical_administrator` | Nhân viên | admin |
| 4 | `system_administrator` | Nhân viên | admin |
| 5 | `doctor` | Nhân viên lâm sàng | admin |
| 6 | `nurse` | Nhân viên lâm sàng | admin |
| 7 | `receptionist` | Nhân viên | admin |
| 8 | `lab_technician` | Nhân viên | admin |
| 9 | `imaging_technician` | Nhân viên | admin |
| 10 | `pharmacist` | Nhân viên | admin |
| 11 | `care_coordinator` | Nhân viên | admin |
| 12 | `customer_care_employee` | Nhân viên | admin |
| 13 | `clinical_process_designer` | Nhân viên | admin |

**Bản đồ trung tâm đề xuất (một nơi duy nhất):**
```
user  -> [patient]
admin -> [super_administrator, medical_administrator, system_administrator, doctor, nurse,
          receptionist, lab_technician, imaging_technician, pharmacist, care_coordinator,
          customer_care_employee, clinical_process_designer]   // = mọi giá trị UserRole trừ patient
```
Đề xuất **sinh `admin` bằng cách lấy `Object.values(UserRole)` trừ `patient`** và thêm test khẳng định hai tập rời nhau và hợp lại phủ toàn bộ enum — để thêm vai trò mới trong schema mà quên gán cổng sẽ làm test đỏ (fail-closed).

Lưu ý lỗi phát hiện trong mã: `allergies.service.ts:13` dùng `CLINICIAN_ROLES = {'doctor','nurse','admin','staff'}`; `admin` và `staff` **không tồn tại** trong enum → vô nghĩa, chỉ có `doctor`/`nurse` hiệu lực.

---

## 3. Ma trận Vai trò × Cổng × Tài nguyên/Hành động

Ký hiệu: **✔** được (theo mã hiện tại), **S** = chỉ phạm vi hẹp (self / được phân công / cùng organization), **—** không, **✔\*** = được nhưng **vi phạm bất biến** (xem F2), **?** = CHƯA XÁC MINH chi tiết. Cột "Cổng" là cổng được phép sau thiết kế.

| Tài nguyên / hành động | patient | super_admin | medical_admin | system_admin | doctor | nurse | receptionist | lab/imaging/pharm | care_coord | cust_care | process_designer | Cổng |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Đăng nhập / refresh / đăng xuất | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | theo vai trò |
| Hồ sơ cá nhân `/me` | S | S | S | S | S | S | S | S | S | S | S | cả hai |
| Danh sách / chi tiết bệnh nhân | S (tự) | ✔ tất cả | S org | — | S được phân công | S care team | S org | — | — | — | — | patient: user; staff: admin |
| Sửa bệnh nhân (trường liên hệ) | S (tự) | — | ✔ org | — | — | — | S org (chỉ liên hệ) | — | — | — | — | cả hai |
| Gán `primaryDoctorId` | — | — | ✔ org | — | — | — | — | — | — | — | — | admin |
| **Tạo lượt khám (`POST /encounters`)** | — | **— (403)** | S org | — | S | — | S org | — | — | — | — | admin |
| Tạo lượt khám gián tiếp qua đặt lịch | (đặt cho mình) | **✔\*** | — | — | — | — | ✔ | — | — | — | — | patient: user; receptionist: admin |
| Xem chi tiết lượt khám | S (tự) | ✔ | S org | — | S org | S org | S org | S org | S org | — | — | cả hai (patient chỉ của mình) |
| Chuyển trạng thái / đóng lượt khám | — | — | S | — | S | S (một số cạnh) | S (một số cạnh) | S (một số cạnh) | S | — | — | admin |
| Chẩn đoán / kế hoạch / duyệt AI (`doctor-decision`) | — | — | — | — | S | — | — | — | — | — | — | admin |
| Bệnh án (`medical-records`) đọc | S (tự) | ✔ | S org | — | S | S | S | S | S | — | — | cả hai |
| Bệnh án ghi (kê đơn, tài liệu, ký) | — | — | S (một số) | — | S | — | — | — | — | — | — | admin |
| Bệnh án trọn đời (đọc) | S (tự) | ✔ | S org | — | S có quan hệ | — | — (cố ý) | — | — | — | — | cả hai |
| **Dị ứng — đọc/tạo** (`allergies`) | **✔\* (mọi bệnh nhân)** | **✔\*** | **✔\*** | **✔\*** | **✔\*** | **✔\*** | **✔\*** | **✔\*** | **✔\*** | **✔\*** | **✔\*** | **sửa (F1)** |
| Dị ứng — xác minh/sửa/đánh dấu nhầm | — | — | — | — | ✔ (mọi org!) | ✔ (mọi org!) | — | — | — | — | — | admin |
| Y lệnh cận lâm sàng (`clinical-orders`) | — | ? | S | — | S (tạo) | S | — | S (theo vai trò được giao) | — | — | — | admin |
| Tổn thương/diễn tiến da (`lesion-tracking`) đọc | S | ✔ | S org | — | S | S | — | — | — | — | — | cả hai |
| Tổn thương — ghi/đánh giá bác sĩ | S (ghi tự) | **✔\*** | — | — | S | S (ghi) | — | — | — | — | — | patient ghi: user; còn lại admin |
| AI da liễu (`skin-analysis-cases`) tạo | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ? | ? | ? | ? | cả hai |
| AI — duyệt ca (`@Roles('doctor')`) | — | **✔\*** | — | — | S | — | — | — | — | — | — | admin |
| AI entitlement (`patients/me/ai-entitlement`) xin mua/đổi | S (tự) | — | — | — | — | — | — | — | — | — | — | user |
| AI entitlement — duyệt (`@Roles`) | — | ✔ | ✔ | ✔ | — | — | — | — | — | — | — | admin |
| Lịch hẹn: xem | S (tự) | ✔ | S org | — | S | ? | S org | ? | ? | ? | ? | cả hai |
| Lịch hẹn: đặt | S (tự) | **✔\*** | — | — | — | — | ✔ (thay mặt) | — | — | — | — | patient: user; receptionist: admin |
| Hàng đợi / check-in / kiosk | — | ✔ | S | — | S | S | S | S | S | — | — | admin |
| Walk-in công khai (`@Public`) | (không cần đăng nhập) | | | | | | | | | | | — (xem F4) |
| Workflow template soạn/xuất bản | — | — | S (xuất bản) | — | ? | — | — | — | — | — | S (soạn) | admin |
| Workflow runtime (kích hoạt, task) | — | — | S | — | S | S | — | S | S | — | — | admin |
| Care plan / follow-up | S (xác nhận) | ✔ (tạo/xác nhận) | S | S (automation) | ? | ? | — | — | S | — | — | cả hai |
| Cảnh báo lâm sàng / yêu cầu lượt khám | — | **✔\*** (qua `has()`) | S | S | S | — | — | — | S | — | — | admin |
| Báo cáo/ xuất báo cáo bệnh nhân | S (tự) | ✔ | S org | — | S | S | **S org (?)** | — | — | — | — | cả hai |
| Người dùng `GET /users` | — | ✔ | ✔ **(toàn hệ thống!)** | ✔ **(toàn hệ thống!)** | — | — | — | — | — | — | — | admin |
| Người dùng `:userId` xem/sửa | S (tự) | ✔ | ✔ **(mọi tổ chức!)** | ✔ **(mọi tổ chức!)** | S (tự) | S (tự) | S (tự) | S (tự) | S (tự) | S (tự) | S (tự) | admin (+ tự) |
| Mời nhân viên / gán vai trò | — | ✔ | S (theo quyền) | S (theo quyền) | — | — | — | — | — | — | — | admin |
| Owner governance (break-glass, feature flag, role-permission, dangerous action) | — | ✔ | tùy quyền | tùy quyền | — | — | — | — | — | — | — | admin |
| Thông báo (`/notifications`) | S (tự) | ✔ | ✔ | ✔ | S (tự) | S (tự) | S (tự) | S (tự) | S (tự) | S (tự) | S (tự) | cả hai |
| Upload / presign / confirm | ✔ (của mình) | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | cả hai |
| Tải tệp `GET uploads/:fileId/content` (`@Public`, URL ký) | (chữ ký HMAC + hạn) | | | | | | | | | | | — |

> Ma trận trên phản ánh **hành vi hiện tại của mã**, không phải ý định sản phẩm. Các ô đánh **✔\*** hoặc ghi "(!)" là điểm cần sửa. Các ô **?** cần đọc sâu hơn ở Slice 3–4 trước khi gán `@Portal`/vai trò (xem mục 8).

---

## 4. Kiểm kê endpoint & rủi ro IDOR

Tổng 274 handler trong 34 controller (xác nhận bằng cách đếm decorator HTTP trong `src/**/*.controller.ts`; khớp 275 operation Swagger). Bảng dưới gom theo controller; "ID do client cấp" là tham số đường dẫn/body/query dùng để định danh tài nguyên.

Ký hiệu rủi ro: 🔴 xác nhận có lỗ hổng · 🟠 rủi ro cao / bất biến bị vi phạm · 🟡 cần xác minh/chuẩn hóa · 🟢 kiểm tra sở hữu đạt yêu cầu.

### 4.1 Xác thực & người dùng
| Controller | Endpoint (rút gọn) | ID do client cấp | Kiểm tra hiện tại | Rủi ro |
|---|---|---|---|---|
| `auth` | `POST /auth/sessions`, `session-refreshes`, `DELETE sessions[/current]`, `forgot/reset-password`, `invitations/activation`, `registrations` | — (public) | Throttle; dummy-verify; refresh theo cookie | 🟡 chưa có portal (mục 6) |
| `me` | `/me`, `/me/preferences`, `/me/mfa*` | — | Dùng `principal.userId` | 🟢 |
| `users` | `GET /users` | — | `@Roles(medical_admin, system_admin)`; **không lọc tổ chức** | 🔴 F3 |
| `users` | `GET/PATCH /users/:userId`, `GET/PUT /users/:userId/preferences` | `userId` | `assertCanManage`: tự, hoặc **bất kỳ** medical/system/super admin (không kiểm tổ chức) | 🔴 F3 |
| `users` | `POST /users/:userId/memberships` | `userId`, `organizationId` | `@RequirePermission(USER_ROLE_ASSIGN)`; kiểm membership cùng `organizationId` (super_admin bỏ qua) | 🟡 chưa thấy chặn gán `super_administrator`/`patient` qua DTO — CHƯA XÁC MINH |
| `users` | `GET /users/invitations`, `DELETE invitations/:id` | `organizationId`, `invitationId` | Permission + membership org; `revoke` — CHƯA XÁC MINH tổ chức của lời mời | 🟡 |

### 4.2 Bệnh nhân & hồ sơ
| Controller | Endpoint | ID do client cấp | Kiểm tra hiện tại | Rủi ro |
|---|---|---|---|---|
| `patients` | `GET /patients`, `GET/PATCH /patients/:patientId`, `/patients/me` | `patientId` | `findVisibleById` / scope danh sách; `PATCH` có kiểm trường | 🟢 |
| `allergies` | `GET/POST /patients/:patientId/allergies` | `patientId` (+ `clinicLocationId`, `encounterId` trong body) | **Chỉ kiểm bệnh nhân tồn tại**. Không kiểm sở hữu/quan hệ/tổ chức. Body `clinicLocationId`/`encounterId` không được kiểm thuộc bệnh nhân | 🔴 **F1** |
| `allergies` | `POST .../:allergyId/verifications|corrections|entered-in-error`, `POST /patients/:patientId/allergy-knowledge-assessments` | `patientId`, `allergyId` | `isClinician` (doctor/nurse **ở bất kỳ tổ chức nào**) + allergy thuộc patient; **không kiểm tổ chức/quan hệ điều trị** | 🔴 F1 |
| `consents` | `GET /patients/:patientId/consents`, `POST consent-grants|consent-withdrawals`, `PUT consents/:type` | `patientId` | `findVisibleById` + `canViewConsentReadOnly` / `assertCanChangeConsent` (chỉ chính chủ) | 🟢 |
| `lifetime-medical-record` | `GET .../lifetime-medical-record`, `PUT narrative`, `POST/PUT problem-list`, `current-medications` | `patientId`, `entryId`, `medicationId` | `findPatientCore` + `assertCanViewLifetimeRecord` (403 `RECORD_ACCESS_DENIED`); các hàm ghi dùng lại **chính hàm "xem"** làm kiểm ghi | 🟡 quyền ghi = quyền xem (kể cả bệnh nhân/med-admin sửa problem-list/thuốc) — cần xác nhận ý định |
| `lesion-tracking` | `/patients/:patientId/lesions[...]`, `adverse-events`, `:lesionId/*`, `:observationId/submit`, `:comparisonId/*` | `patientId`, `lesionId`, `observationId`, `comparisonId`, `assetId` | Mỗi route suy `patientId` từ **chính tài nguyên** rồi `assertPatientAccess`; `patientId` trên URL không dùng để cấp quyền | 🟢 về IDOR; 🟠 F2 (super_admin = bác sĩ) |
| `doctors/me/*`, `patients/:id/clinical-summary` | dashboard, patients, appointments, clinical-summary | `patientId` (clinical-summary) | Phạm vi lấy từ token (membership `doctor`); bệnh nhân ngoài phạm vi → 404 | 🟢 (mới ở v2.9.0) |
| `care-plans` | `/patients/:patientId/care-plan`, `care-automation-runs`, `/:carePlanId/activities`, `/:activityId/advance|confirmations|transitions` | `patientId`, `carePlanId`, `activityId` | `assertPatientVisible` (findVisibleById) cho cả plan lẫn activity; thêm kiểm vai trò ở use-case (`care_coordinator`, `medical_administrator`, `super_administrator`, `patient`...) | 🟢 IDOR; 🟡 `advance` cố ý **không** có cổng vai trò; 🟠 super_admin tạo/xác nhận activity |
| `operations` (nhóm `/patients/:patientId/...`) | alerts, encounter-requests, medication-reminders, progress-photos, health-summary, health-score-history, reports/* | `patientId` | `this.patient()` = `findVisibleById` | 🟢 IDOR; 🟡 receptionist (org-wide) đọc `health-summary`/`reports/export`? CHƯA XÁC MINH vai trò gating |
| `operations` | `POST /alerts/:alertId/close`, `/encounter-requests/:requestId/decide`, `PATCH /medication-reminders/:id/taken`, `POST /prescriptions/:id/refill-request` | `alertId`, `requestId`, `id` | Tải bản ghi → `findVisibleById` theo `patientId`/`encounterId` của bản ghi | 🟢 IDOR; 🟠 `has()` cho super_admin qua (F2) |
| `operations` (uploads) | `POST /uploads/:fileId/confirm`, `progress-photos` (`fileId` trong body) | `fileId` | `ownerId = principal.userId` | 🟢 |
| `operations` (uploads) | `GET /uploads/:fileId/content` (`@Public`) | `fileId`, `expires`, `signature` | Chữ ký HMAC + hạn dùng; tệp phải `confirmed` | 🟢 (URL ký) |
| `operations` | `/audit`, `/integrations/connections/:id/*`, `/operational-kpis`, `/support/tickets`, `/audit/client-events` | `id` | `require()` vai trò (medical/system admin; super_admin qua); `connections/:id` có lọc tổ chức? CHƯA XÁC MINH | 🟡 |

### 4.3 Lượt khám & lâm sàng
| Controller | Endpoint | ID | Kiểm tra | Rủi ro |
|---|---|---|---|---|
| `encounters` | `GET /encounters[/:id|/active|/:id/events]` | `encounterId` | `findVisibleById` (404) / scope danh sách | 🟢 |
| `encounters` | `POST /encounters` | `dto.patientId` | `assertCanCreateEncounter` (receptionist/doctor/medical_admin) + `findVisibleById(patientId)` | 🟢 bất biến giữ; 🟡 không kiểm `clinicLocationId` của người tạo |
| `encounters` | `POST :id/transitions|closures` (+alias) | `encounterId` | `findVisibleById` + `assertCanTransition`/`assertCanCloseEncounter` | 🟢 |
| `ai-assessment` | `/encounters/:encounterId/intake|ai-assessments*`, `GET /ai-assessments/:assessmentId` | `encounterId`, `assessmentId` | `findVisibleById`; `assertOwnEncounter` (patient) | 🟢 |
| `doctor-decision` | reviews/diagnoses/clinical-plan/revisions | `encounterId`, `aiAssessmentId`, `diagnosisId` | `assertDoctor` + `loadEncounter` | 🟢; 🟡 `assertDoctor` kiểm vai trò ở **bất kỳ** tổ chức (khả năng truy cập vẫn do `findVisibleById` giới hạn) |
| `clinical-orders` | create/list/result/ack theo `encounterId`, `orderId` | `encounterId`, `orderId` | `findVisibleById` + `assertAssignedRole` theo tổ chức của lượt khám | 🟢 |
| `medical-records` | `/encounters/:id/medical-record|prescriptions|documents|...`, `/:recordId/*`, `/:orderId/dispense|administer|adherence*`, `/:grantId/end`, `/:documentId/review|flag...` | `encounterId`, `recordId`, `orderId`, `documentId`, `grantId` | `findVisibleById` (qua `visible()`/`recordVisible()`); `requireRole`; `requireStaffRole` = **mọi vai trò khác patient** | 🟡 `requireStaffRole` quá rộng (gồm super_admin, customer_care, process_designer…) — đã có ghi chú "follow-up" trong mã |
| `skin-analysis-case` | `GET/POST /ai/skin-analysis-cases`, `/:caseId`, `/:caseId/review` | `caseId`, `patientId`/`encounterId` (body/query) | `findVisibleById` cho patient/encounter; `@Roles('doctor')` cho list/detail/review | 🟢 IDOR; 🟠 super_admin qua RolesGuard rồi **ghi review lâm sàng** (F2) |
| `skin-analysis` | `POST /ai/skin-analysis` | — | không gắn bệnh nhân | 🟢 |
| `ai-entitlements` | `/patients/me/ai-entitlement/*` | — / `requestId` | `findByUserId(principal)`; quyết định: `findVisibleById(request.patientId)` + `@Roles(admin…)` | 🟢 |
| `appointments` | list/detail/book/cancel/reschedule/missed/status/check-in-token(+alias) | `appointmentId`, `onBehalfOfPatientId` | `findVisibleById` + `assertCanModify`...; đặt lịch thay mặt cần `findVisibleById` | 🟢 IDOR; 🟠 super_admin đặt lịch ⇒ tạo `MedicalEncounter` (F2) |
| `queue-tickets` / `queue-stations` / `kiosk-devices` / `check-ins` | list/call/ack/skip/... theo `ticketId`, `clinicLocationId`, `deviceId` | `ticketId`, `clinicLocationId`, `deviceId` | `assertClinicInScope` (cấp **tổ chức**) | 🟡 không kiểm `clinicLocationId` của membership |
| `queue-tickets` | `POST /queue-tickets/walk-ins` (`@Public`) | `clinicLocationId`, `phone` | **Không xác thực**; tìm bệnh nhân theo `phone` trong tổ chức rồi tạo ticket/lượt khám | 🔴 F4 |
| `workflow` (templates/instances/tasks) | nhiều route theo `templateId`, `versionId`, `instanceId`, `taskId`, `encounterId`, `patientId` (query) | như trên | Runtime: `findVisibleById` + `assertHasRole(org)`; templates: `assertHasRole` theo tổ chức; `patients.findVisibleById` cho `?patientId=` | 🟢 phần đọc; 🟡 template theo tổ chức — CHƯA XÁC MINH từng route |
| `notifications` | list/unread/read/retry | `notificationId`, `userId`/`scope` | `assertCanAccessNotification` (chủ hoặc admin) | 🟢 |
| `practitioners` | list/availability/schedule(+exceptions) | `practitionerId`, `exceptionId` | `requireAssignment`… | 🟡 CHƯA XÁC MINH |
| `organizations`, `clinic-locations`, `departments` | list | — | CHƯA XÁC MINH có lọc theo membership | 🟡 |
| `owner/*` | break-glass, dangerous-actions, feature-flags, role-permissions | `grantId`, `requestId`, `key`, `organizationId` | `@RequirePermission` | 🟡 CHƯA XÁC MINH kiểm tra tổ chức từng route |
| `health` | `/health/live|ready` | — | `@Public` | 🟢 |

> **Phạm vi chưa đọc hết:** `practitioners.service` (781 dòng), `workflow-templates.service` (661), `workflow-runtime.service` (1053, đã quét điểm kiểm tra chính), `owner-governance/*`, `organizations.service`, `kiosk-devices.service`, `check-in.service`, các use-case `notifications`. Ở Slice 4 sẽ đọc tiếp và bổ sung vào bảng này **trước** khi sửa; không khẳng định "đã rà soát toàn bộ" cho tới khi hoàn tất.

---

## 5. Phát hiện bảo mật (xếp theo mức độ)

### F1 🔴 NGHIÊM TRỌNG — `allergies`: IDOR không có kiểm tra quyền
- **Bằng chứng:** `allergies.service.ts` `list()` / `create()` chỉ gọi `assertPatientExists(patientId)` (`findUnique` theo id, không so sánh `userId`/care team/tổ chức). Controller không có `@Roles`/`@RequirePermission`.
- **Kịch bản:** mọi người dùng đã đăng nhập (kể cả bệnh nhân A) gọi `GET /patients/<id bệnh nhân B>/allergies` → đọc dị ứng của B; `POST` cùng URL → **ghi** dị ứng giả vào hồ sơ B (nguy cơ an toàn lâm sàng). Thêm nữa `clinicLocationId`/`encounterId` trong body không được kiểm thuộc bệnh nhân.
- `verify/correct/enterInError/assess` yêu cầu `doctor`/`nurse` **ở bất kỳ tổ chức nào** và không kiểm quan hệ điều trị với bệnh nhân.
- **Cần làm:** dùng chung một `PatientAccessService` (mục 7.4); đọc = cùng điều kiện `findVisibleById` (hoặc hẹp hơn); ghi bởi bệnh nhân = chỉ chính chủ; ghi/xác minh bởi nhân viên = bác sĩ/điều dưỡng có quan hệ điều trị hoặc cùng tổ chức. Cần xác nhận với bạn mức quyền mong muốn (mục 9).

### F2 🟠 CAO — super_administrator vẫn tạo/ghi được dữ liệu lâm sàng qua đường vòng
`POST /encounters` đúng (403). Nhưng:
1. **`POST /appointments`** — `assertCanBook` cho super_administrator qua; `canBookOnBehalf` liệt kê super_administrator; `findVisibleById` của super_admin trả mọi bệnh nhân; hàm `book` tạo `MedicalEncounter` (`appointments.service.ts:195`). ⇒ super_admin tạo được lượt khám.
2. **`operations.decideEncounterRequest`** — `require()`→`has()` luôn cho super_admin qua, rồi `prisma.medicalEncounter.create` (`operations.service.ts:276`). Hiện bị chặn "ngẫu nhiên" bởi đòi `clinicLocationId` trên membership (super_admin thường không có) — **không phải** biện pháp bảo mật.
3. **`lesion-tracking.assertPatientAccess`** — super_admin được coi là "bác sĩ được phân công": tạo tổn thương, ghi quan sát, so sánh, **đánh giá của bác sĩ**, sửa mask.
4. **`skin-analysis-case` `POST /:caseId/review`** — `@Roles('doctor')` nhưng `RolesGuard` cho super_admin qua; service chỉ kiểm `findVisibleById` ⇒ super_admin ghi đánh giá lâm sàng.
5. **`operations.has()`** (cảnh báo lâm sàng, đóng cảnh báo, nhắc thuốc…) và **care-plans** (`create-follow-up-activity`, `confirm-follow-up-activity` cho super_admin).
6. `queue` `assertClinicInScope` cho super_admin qua (tạo hàng đợi/walk-in nhân viên) — chưa xác minh có tạo `MedicalEncounter` (walk-in công khai thì có, dòng 477).
- **Đề xuất:** thêm một nguyên thủy dùng chung `assertNotPlatformOnly(principal)` / `assertClinicalAuthor(principal)` (true nếu principal có ít nhất một vai trò lâm sàng **khác** super_administrator trong tổ chức liên quan) và gọi ở mọi điểm ghi nêu trên; viết **test bất biến** liệt kê các route ghi lâm sàng và khẳng định super_administrator-only principal nhận 403.

### F3 🔴 CAO — `users`: rò rỉ & sửa xuyên tổ chức
- `GET /users`: lọc theo tìm kiếm/trạng thái/vai trò, **không lọc tổ chức**; `medical_administrator` của tổ chức A thấy toàn bộ người dùng hệ thống.
- `assertCanManage`: bất kỳ medical/system/super admin đều xem và `PATCH` (`displayName`, `phone`, `avatarFileId`) và đọc/ghi preferences của **bất kỳ** `userId`, kể cả tổ chức khác và kể cả super_administrator. `avatarFileId` **không** được kiểm là tệp đã xác nhận thuộc user mục tiêu trên `PATCH /users/:userId` (khác `PATCH /me`, nơi có kiểm `INVALID_AVATAR_UPLOAD`).
- **Cần làm:** giới hạn theo giao của tổ chức (người quản trị phải có vai trò trong ít nhất một tổ chức mà user mục tiêu có membership), trừ super_administrator; chặn sửa tài khoản có vai trò cao hơn.

### F4 🟡 TRUNG BÌNH — `POST /queue-tickets/walk-ins` công khai
- Không xác thực; `clinicLocationId`, `phone`, `fullName` từ client; tìm bệnh nhân có sẵn theo `phone` trong tổ chức, rồi tạo `QueueTicket` và `MedicalEncounter`. Ai biết `clinicLocationId` (UUID) và số điện thoại có thể gắn lượt chờ/lượt khám vào bệnh nhân khác, hoặc spam hàng đợi.
- Đây **không** thuộc thiết kế hai cổng nhưng là rủi ro IDOR/lạm dụng cần ghi nhận. Đề xuất: chỉ document và để chủ sản phẩm quyết (kiosk có thiết bị tin cậy thay thế?). **Không đổi trong các slice nếu bạn không yêu cầu.**

### F5 🟡 — Token không có portal; roles chứa toàn bộ memberships
Một token staff chứa cả vai trò `patient` nếu tài khoản có; không thể phân biệt ngữ cảnh. Quyền thu hồi vai trò chỉ có hiệu lực sau tối đa 10 phút (TTL token) vì `JwtStrategy` không tra DB.

### F6 🟡 — Cookie không host-only, một tên cho mọi cổng
`COOKIE_DOMAIN` được set ở production (theo `DEPLOYMENT.md`). Ngoài ra nếu giữ nguyên, cookie cho `dermahealth.fitdnu.id.vn` **sẽ không được gửi tới** `admin-dermahealth.fitdnu.id.vn` (hai host anh em, không phải subdomain), nên cần bỏ `Domain` để mỗi host tự giữ cookie của mình.

### F7 🟡 — Đăng nhập không kiểm `Origin`; CORS/CSRF chưa có origin admin
`FRONTEND_ORIGINS` (theo `DEPLOYMENT.md`) chưa chứa `https://admin-dermahealth.fitdnu.id.vn`; sau khi triển khai admin portal, request từ origin này bị CORS chặn và `CsrfOriginGuard` trả 403 cho refresh/logout.

### F8 🟡 — Phạm vi "org-wide" rộng
`encounters.findVisibleById` cho 8 vai trò nhân viên thấy **mọi** lượt khám trong tổ chức; trong khi `patients` hẹp hơn (chỉ receptionist/medical_admin). Một điều dưỡng/kỹ thuật viên đọc được chi tiết mọi lượt khám trong tổ chức. Giữ nguyên (không đổi chính sách hiện có theo ràng buộc) nhưng ghi lại để chủ sản phẩm cân nhắc "nguyên tắc tối thiểu cần biết".

### F9 🟡 — `AUTH_ACCOUNT_LOCKED` làm lộ sự tồn tại tài khoản
Chỉ trả khi tài khoản có thật và đang khóa. Đề xuất: trả cùng lỗi chung `AUTH_INVALID_CREDENTIALS` cho cả trường hợp khóa (giữ khóa thật ở phía server, ghi nguyên nhân vào audit). Ảnh hưởng UX (người dùng không biết bị khóa) → cần bạn xác nhận.

### F10 🟡 — Audit đăng nhập có thể bị tạm dừng
Thêm tiền tố `auth.` vào `NEVER_SUPPRESSED_PREFIXES`.

---

## 6. Kiến trúc đề xuất (hai cổng)

### 6.1 Cấu hình (Slice 1)
- Thêm vào `envSchema`: `PORTAL_USER_ORIGIN`, `PORTAL_ADMIN_ORIGIN` — **bắt buộc**, mỗi giá trị là một origin hợp lệ (`new URL(x).origin === x`), **https ở production**, **hai giá trị khác nhau**. Validate trong `validateEnv()` cùng kiểu với `FRONTEND_ORIGINS`.
- Yêu cầu cả hai origin **phải nằm trong `FRONTEND_ORIGINS`** (hoặc sinh `frontendOrigins` = union khi khởi động) để CORS/CSRF không lệch với cổng. Đề xuất: validate "cả hai ∈ FRONTEND_ORIGINS" và báo lỗi rõ.
- **`COOKIE_DOMAIN`**: bỏ khỏi cấu hình (hoặc cấm đặt ở production) — cookie luôn host-only. Nếu môi trường đã đặt `COOKIE_DOMAIN`, **ném lỗi khởi động** (fail loudly) thay vì lặng lẽ bỏ qua.
- `configuration.ts`: `portals: { user: {origin}, admin: {origin} }`.

### 6.2 Bản đồ cổng ↔ vai trò (một nơi) (Slice 1)
`src/common/authorization/portals.ts` (mới; nằm trong `common` để không vi phạm `arch:check`):
```ts
export type Portal = 'user' | 'admin';
export const PORTAL_ALLOWED_ROLES: Record<Portal, readonly UserRole[]> = {
  user:  ['patient'],
  admin: ALL_ROLES.filter(r => r !== 'patient'),
};
export function resolvePortalFromOrigin(origin: string|undefined, cfg): Portal | null; // so khớp CHÍNH XÁC
export function filterMembershipsForPortal(memberships, portal): MembershipScope[];
```
- So khớp `Origin` **chính xác** (không `startsWith`/`includes`); không dùng `Referer`; không tin `X-Forwarded-Host`; không bao giờ đọc portal từ body/query/claim do client gửi.
- Không có fallback `localhost` cho portal ở production. Ở dev, `PORTAL_*_ORIGIN` được đặt tường minh (ví dụ hai cổng localhost khác nhau) — không tự động coi `localhost` là cổng nào.

### 6.3 JWT & cô lập vai trò (Slice 1–2)
- `AccessTokenClaims` thêm `portal: 'user'|'admin'` (bắt buộc). `signAccessToken(..., portal)`; `memberships` = `filterMembershipsForPortal(userMemberships, portal)`; **nếu rỗng → không ký**, trả `AUTH_INVALID_CREDENTIALS` y hệt sai mật khẩu.
- `JwtStrategy.validate`: từ chối nếu `payload.portal` không phải `'user'|'admin'` (token cũ không có claim ⇒ 401 `AUTH_TOKEN_INVALID`). Đồng thời **kiểm lại** rằng mọi `membership.role` ∈ `PORTAL_ALLOWED_ROLES[portal]` (phòng thủ chiều sâu; token ký đúng nhưng chứa vai trò sai cổng bị từ chối). `AuthenticatedPrincipal.portal` được thêm.
- `TokenService.verifyAccessToken` (dùng cho đăng ký tùy chọn xác thực) áp cùng quy tắc.
- **"Refresh token cũng chứa claim portal"**: refresh token hiện là chuỗi ngẫu nhiên không phải JWT (băm SHA-256 lưu trong `RefreshSession`). Đề xuất đáp ứng yêu cầu bằng cách **ghi `portal` vào `RefreshSession`** (cột mới) — tương đương về bảo mật (server-side, không thể giả mạo) và không phải đổi định dạng token. *Đây là một sai khác có chủ đích so với thiết kế (mục 9, D1).*
- **Refresh:** đọc cookie đúng tên theo cổng; tải `RefreshSession.portal`; **bắt buộc `Origin` hiện tại ↔ portal của session** (nếu lệch → thu hồi nhẹ/từ chối với `AUTH_SESSION_EXPIRED` và audit `portal_mismatch`); ký access token mới với **cùng portal** và lọc memberships theo portal (membership có thể đã đổi trong DB). Không có cách đổi portal.
- Session cũ (portal NULL) → coi như hết hạn, buộc đăng nhập lại (xem mục 8, migration).
- Nhập nhằng tài khoản hai vai trò (patient + staff): đăng nhập ở mỗi cổng cho token riêng, chỉ chứa vai trò hợp lệ của cổng; hai refresh session độc lập (cookie khác tên, family khác).

### 6.4 Đăng nhập (Slice 2)
Thứ tự trong `AuthService.login` (giữ nguyên các biện pháp chống dò thời gian hiện có):
1. Resolve `portal` từ `Origin` (null/không khớp ⇒ **trả lỗi chung như sai thông tin**, audit `invalid_origin`). *Không* làm lộ thông tin tồn tại tài khoản.
2. Tìm user, xác minh mật khẩu (giữ `verifyDummy`).
3. Sau khi mật khẩu đúng: tính giao vai trò. Rỗng ⇒ lỗi chung `AUTH_INVALID_CREDENTIALS` + audit `portal_role_mismatch`.
4. Lỗi chung duy nhất có **cùng status, cùng `code`, cùng `message`** cho: email lạ, sai mật khẩu, trạng thái không active, sai cổng, Origin lạ. Cân nhắc đưa cả `AUTH_ACCOUNT_LOCKED` về lỗi chung (F9).
5. Sai cổng **không** tăng `failedLoginCount` (tránh khóa người dùng thật) — nhưng chỉ xảy ra sau khi mật khẩu đúng nên không phải vector dò mật khẩu.

Lý do Origin không phải ranh giới tin cậy cho kẻ có thông tin đăng nhập: client không phải trình duyệt có thể giả `Origin`. Điều đó **không nâng quyền**: cổng chỉ quyết định *tập con* vai trò thật của tài khoản. Bệnh nhân giả Origin admin ⇒ giao rỗng ⇒ bị từ chối; nhân viên giả Origin user ⇒ chỉ có thể nhận token `patient` nếu tài khoản vốn có vai trò đó. Ranh giới thực sự là **giao (vai trò thật ∩ cổng)** + guard theo route.

### 6.5 Cookie (Slice 2)
- Tên: `refresh_token_user` / `refresh_token_admin` (ở production có thể thêm tiền tố `__Secure-`; **không dùng `__Host-`** vì tiền tố đó đòi `Path=/` trong khi cookie hiện tại giới hạn `Path=/api/v1/auth` — giữ đường dẫn hẹp tốt hơn).
- **Bỏ `Domain`** (host-only), `HttpOnly`, `Secure` (production), `SameSite` giữ như hiện nay (`strict` ở production). Lưu ý: hai host cùng "site" (cùng tên miền đăng ký) nên `SameSite` **không** đủ để tách cổng — Origin check + cookie riêng + host-only làm việc đó. (Hai host sẽ không chia sẻ cookie vì không có `Domain`.)
- `clearCookie` phải dùng đúng thuộc tính; test hiện có `refresh-cookie.options.spec.ts` được cập nhật.
- `CsrfOriginGuard`: ngoài danh sách cho phép, **đòi `Origin` ∈ {PORTAL_USER_ORIGIN, PORTAL_ADMIN_ORIGIN}** và khớp cổng của cookie được gửi.

### 6.6 Decorator & guard theo cổng (Slice 3)
- `@Portal('user'|'admin'...)` ở `common/authorization/portal.decorator.ts`; `PortalGuard` đăng ký `APP_GUARD` **ngay sau `JwtAuthGuard`**, trước `RolesGuard`.
- Quy tắc: route không `@Public` mà **thiếu `@Portal` ⇒ từ chối (fail-closed)** và một **test khởi động duyệt toàn bộ route** (dùng `DiscoveryService`/`Reflector`) làm hỏng CI nếu có handler không khai báo. Đặt `@Portal` ở mức class khi cả controller cùng cổng; mức handler ghi đè.
- `PortalGuard` so `request.user.portal` với danh sách khai báo, **và** (phòng thủ chiều sâu) so `Origin` của request nếu có với cổng của token — nếu lệch ⇒ 403 `PORTAL_MISMATCH` (code mới trong `error-codes.ts`; thông điệp tiếng Việt chung, không tiết lộ chi tiết). *Đề xuất tùy chọn:* chỉ kiểm Origin cho request không an toàn để tránh phá GET qua proxy; cần bạn xác nhận (mục 9).
- Cả hai chuỗi guard (portal và role) đều phải đạt.

### 6.7 Cô lập dữ liệu bệnh nhân & IDOR (Slice 4)
- Tạo `PatientAccessService` (một nơi) hợp nhất `findVisibleById`, `assertCanViewLifetimeRecord`, `lesion assertPatientAccess`, `consents` và **allergies (mới)**: `resolve(principal, patientId, mode: 'read'|'write'|'review')`. Giữ nguyên ma trận quyền hiện có; chỉ thay chỗ **không có kiểm tra** (F1) và chuẩn hóa 404-thay-403 khi phù hợp. *Không* gộp theo kiểu thay đổi hành vi của các route đang đúng.
- Route dành cho bệnh nhân (cổng `user`): suy `patientId` từ principal (`patients.findByUserId`); nếu URL có `:patientId` thì **phải bằng** id suy được, nếu không ⇒ 404 (không bao giờ dùng id client để cấp quyền). Giữ nguyên hình dạng URL hiện có để không phá FE; có thể thêm bí danh `/patients/me/...` sau.
- Trường tham chiếu trong body (`encounterId`, `clinicLocationId`, `onBehalfOfPatientId`, `fileId`, `avatarFileId`…) phải được kiểm thuộc cùng bệnh nhân/tổ chức.
- Bất biến super_administrator: `assertClinicalAuthor` (F2).
- Mục tiêu "nhân viên theo chính sách cơ sở": chỉ ràng buộc theo **Organization** như hiện nay, trừ khi bạn quyết định cấp `ClinicLocation` (D3).

### 6.8 Audit đăng nhập (Slice 2)
Mỗi lần đăng nhập thành công/thất bại ghi **một** sự kiện `auth.login.success` / `auth.login.failed` (+ `auth.login.portal_denied`…):
- `afterRedacted` JSON (không cần cột mới): `{ portal, category, userKnown }`; `category` ∈ `success | unknown_account | bad_password | inactive_account | locked | portal_role_mismatch | invalid_origin`.
- Định danh: `actorId` nếu tìm thấy user; nếu không, **băm có muối** của email (`sha256(email + pepper)` cắt 16 hex) trong `afterRedacted.accountRef` — không ghi email thô. Không ghi mật khẩu, token, hash, cookie, `Authorization`.
- `occurredAt`, `ip`, `userAgent`, `requestId` có sẵn. `sourceModule: 'identity'`, `severity`: `info` (thành công) / `warning` (thất bại).
- Thêm `auth.` vào `NEVER_SUPPRESSED_PREFIXES`.
- Test khẳng định payload audit không chứa chuỗi mật khẩu/token/email thô.

---

## 7. Danh sách tệp sẽ chỉnh (dự kiến chính xác)

**Slice 1 — cấu hình, bản đồ cổng, claim**
- `src/core/configuration/env.validation.ts`, `configuration.ts`, `env.validation.spec.ts`
- `src/common/authorization/portals.ts` (mới) + spec
- `src/core/security/auth.types.ts`, `jwt.strategy.ts`
- `src/modules/identity/token.service.ts`
- `.env.example` (chỉ thêm khóa mẫu, **không giá trị thật**); `docs/DEPLOYMENT.md` (tài liệu, **không** sửa `deploy-prod.sh`/nginx)

**Slice 2 — đăng nhập/refresh/đăng xuất/cookie/audit**
- `src/modules/identity/auth.controller.ts`, `auth.service.ts`, `refresh-sessions.repository.ts`, `refresh-cookie.options.ts` (+ spec)
- `prisma/schema.prisma` + migration cộng thêm cho `RefreshSession.portal` (mục 8)
- `src/core/http/csrf-origin.guard.ts` (+ spec), `src/core/audit/audit.service.ts` (tiền tố bất khả tạm dừng), `src/core/errors/error-codes.ts` (mã `PORTAL_MISMATCH`)
- `src/modules/identity/registration.service.ts`, `password-reset.service.ts`, `staff-invitations.service.ts` (chỗ ký token/đăng nhập tự động sau đăng ký phải nhận `portal`)

**Slice 3 — decorator/guard/route**
- `src/common/authorization/portal.decorator.ts`, `portal.guard.ts` (mới), `authorization.module.ts`, `src/app.module.ts` (APP_GUARD)
- Thêm `@Portal(...)` vào **tất cả** controller (34 file) — danh sách ở mục 4
- Test duyệt route (mới)

**Slice 4 — IDOR & bất biến**
- `src/modules/patients/allergies.service.ts` (+ DTO/controller), `patient-access` (mới/hợp nhất), `users.controller.ts`/`users.repository.ts`, `appointments.service.ts` + `appointment-policies.ts`, `operations.service.ts`, `lesion-tracking.service.ts`, `skin-analysis-case.service.ts`, `care-plans` use-cases
- Test: IDOR theo từng nhóm, bất biến super_administrator

**Slice 5** — test hồi quy, rà soát bảo mật cuối, cập nhật tài liệu (`docs/openapi.json`, `error-codes.md`, README).

---

## 8. Trình tự thực hiện, kiểm thử, migration, rủi ro

### 8.1 Trình tự và cổng kiểm tra
Sau **mỗi slice** chạy `npm run typecheck`, `npm test`, `npm run arch:check` và báo cáo đúng kết quả đã chạy. Lưu ý: môi trường hiện tại **không tải được các thư viện native** (argon2, engine Prisma, `unrs-resolver`), nên `npm test` có thể không chạy được nguyên trạng — trước đây phải dùng shim trong thư mục tạm. Tôi sẽ nói rõ điều này trong báo cáo từng slice và **không** khẳng định "test đã qua" nếu chỉ chạy được qua shim hoặc không chạy được.

### 8.2 Test bắt buộc (đối chiếu yêu cầu)
| Yêu cầu | Cách kiểm |
|---|---|
| Bệnh nhân đăng nhập cổng admin bị từ chối | unit `AuthService` + e2e-giả |
| Nhân viên đăng nhập cổng user bị từ chối | tương tự |
| Hai lỗi trên **giống hệt** lỗi sai thông tin | so sánh `status/code/message/errors` bằng nhau với sai mật khẩu, email lạ |
| Token user không gọi được route admin và ngược lại | `PortalGuard` test + test duyệt route |
| Token cũ không có `portal` bị từ chối | `JwtStrategy.validate`/guard |
| Bệnh nhân không đọc dữ liệu bệnh nhân khác bằng đổi ID | allergies, lifetime record, lesions, consents, care plan, operations |
| super_administrator tạo encounter → 403 | `POST /encounters` **và** các đường gián tiếp (F2) |
| doctor/receptionist hợp lệ tạo được trong phạm vi | test chính sách hiện có + facility |
| Hồi quy: refresh giữ cổng, giao vai trò, Origin thiếu/sai, cô lập cookie, an toàn audit | spec riêng |

### 8.3 Migration (cộng thêm, không phá)
- Thêm cột **nullable** `portal` (text, ràng buộc CHECK `IN ('user','admin')` nếu cần) vào `refresh_sessions`; **không** xóa cột/dữ liệu.
- Hệ quả khi triển khai: mọi refresh session hiện có có `portal = NULL` ⇒ bị coi hết hạn ⇒ **toàn bộ người dùng phải đăng nhập lại một lần**; access token cũ (không có `portal`) bị từ chối ngay ⇒ cũng phải đăng nhập lại. Cần thông báo trước.
- ⚠️ **Phải sao lưu cơ sở dữ liệu trước khi áp dụng migration.** Tôi sẽ nhắc lại lúc tạo migration. Tôi sẽ **không** chạy migration trên DB production và không chạy `db:seed:demo*`.
- Không cần migration cho audit (dùng `afterRedacted`), cho cấu hình (env), hay cho cổng-vai trò (mã).

### 8.4 Rủi ro & phương án giảm thiểu
| Rủi ro | Giảm thiểu |
|---|---|
| Đăng xuất hàng loạt khi deploy | Thông báo; triển khai vào khung giờ thấp điểm |
| Cấu hình sai `PORTAL_*_ORIGIN` ⇒ không ai đăng nhập được | Validate lúc khởi động (fail-fast), tài liệu hóa, kiểm tra `FRONTEND_ORIGINS` chứa cả hai |
| `COOKIE_DOMAIN` còn trong `.env` production | Khởi động báo lỗi rõ ràng (đã chọn fail loudly) |
| Ứng dụng mobile không gửi `Origin` | Quyết định D2 |
| FE: cùng một bản build phục vụ cả hai host; FE phải biết cổng nào để chuyển hướng/ẩn menu | FE chỉ cần xử lý lỗi chung; không cần đổi API shape. Phía FE nên khai báo: nếu `memberships` không có vai trò mong đợi thì đăng xuất |
| Tài khoản staff dùng membership `patient` để UAT (ghi chú trong `appointments.service.ts`) sẽ **không còn** thấy vai trò patient trên cổng admin | Họ dùng cổng user cho việc đó; thông báo cho đội QA |
| `PortalGuard` kiểm Origin cho GET qua CDN/proxy có thể làm gãy | Chỉ kiểm cho method không an toàn; cổng quyết định bằng claim |
| Thay đổi `allergies` có thể làm bệnh nhân/nhân viên mất quyền đang (vô tình) có | Xác nhận ma trận ở D4 trước khi sửa; thêm test mô tả rõ |
| Regression ở chính sách hiện có | Không đổi policy ngoài các điểm đã nêu; thêm test đặc tả hành vi hiện có trước khi sửa |

---

## 9. Sai khác so với thiết kế & câu hỏi cần bạn duyệt

**D1 — "Refresh token chứa claim portal".** Refresh token hiện là chuỗi ngẫu nhiên (không phải JWT). Đề xuất lưu `portal` phía server trong `RefreshSession` (cột mới) thay vì biến nó thành JWT. Bảo mật tương đương/tốt hơn (không thể giả mạo, thu hồi được), tránh đổi định dạng và băm. → *Chấp thuận?*

**D2 — Ứng dụng mobile (`mobile-dermahealth`) dùng cùng `/auth/sessions`, `/auth/session-refreshes`, `/auth/sessions/current` và là client gốc nên **không có `Origin`**.** Quy tắc "từ chối khi thiếu Origin" sẽ chặn toàn bộ đăng nhập mobile. Lựa chọn:
  - (a) Giữ đúng yêu cầu — mobile ngừng đăng nhập được cho tới khi có kênh khác.
  - (b) **Đề xuất:** cho phép *riêng* cổng `user` nhận yêu cầu thiếu Origin kèm cấu hình bật tường minh (`PORTAL_USER_ALLOW_NATIVE_CLIENTS=true`) — vì cổng này chỉ có thể cấp vai trò `patient`, nên giả mạo không nâng quyền; cổng `admin` **luôn** đòi Origin hợp lệ. Cookie refresh của mobile cần cách lưu riêng (hiện cách mobile lưu refresh token **CHƯA XÁC MINH** — chưa tìm thấy trong mã mobile).
  → *Chọn (a) hay (b)?*

**D3 — "Facility".** Trong mã, ranh giới tenant là **Organization**; `ClinicLocation` chỉ được kiểm ở hàng đợi theo tổ chức. "Đúng cơ sở" cho `doctor/receptionist` tạo encounter = cùng Organization (hiện tại) hay cùng `ClinicLocation` của membership? Đổi sang `ClinicLocation` là thay đổi chính sách. → *Giữ mức Organization?*

**D4 — Ma trận mong muốn cho `allergies`** (F1). Đề xuất: đọc = ai `findVisibleById`; tạo "bệnh nhân tự khai" = chỉ chính chủ **hoặc** nhân viên có quyền ghi theo `findVisibleById`; xác minh/sửa/đánh dấu nhầm = `doctor`/`nurse` có quan hệ điều trị hoặc cùng tổ chức. → *Xác nhận?*

**D5 — Danh sách đường vòng bất biến super_administrator (F2).** Chặn super_administrator ghi ở: đặt lịch (`POST /appointments`), quyết định yêu cầu lượt khám, ghi/đánh giá lesion-tracking, đánh giá `skin-analysis-case`, `operations.has()` các hành động lâm sàng, care-plan activity. Một số có thể là chủ ý sản phẩm (vd. Owner đặt lịch hộ). → *Xác nhận từng điểm hoặc cho phép tôi chặn tất cả ghi lâm sàng, để lại lịch hẹn?* (Lưu ý: đặt lịch tự động tạo encounter nên không thể "chỉ để lại lịch hẹn" mà không tách logic.)

**D6 — `AUTH_ACCOUNT_LOCKED` (F9).** Đổi thành lỗi chung? → *Có/không.*

**D7 — F3 `users`.** Giới hạn xuyên tổ chức là thay đổi hành vi cho medical/system admin nhiều tổ chức. → *Xác nhận.*

**D8 — F4 walk-in công khai.** Ngoài phạm vi thiết kế; chỉ ghi nhận. → *Bạn muốn xử lý trong lần này không?*

**D9 — `PortalGuard` kiểm `Origin` mỗi request không an toàn** (ngoài claim). Bật hay chỉ dựa vào claim? Đề xuất bật cho POST/PUT/PATCH/DELETE.

**D10 — Tên cookie** `refresh_token_user`/`refresh_token_admin` (+ `__Secure-` ở production). Có đồng ý?

---

## 10. Điều kiện dừng

Tôi **dừng ở đây**. Chưa sửa mã, chưa tạo migration. Vui lòng duyệt kế hoạch và trả lời các mục **D1–D10** (đặc biệt D2, D3, D4, D5) trước khi tôi bắt đầu Slice 1.


---

## 11. Nhật ký thực hiện

### Quyết định cuối (thay thế các câu hỏi ở mục 9)
D1 lưu `portal` phía server trên `RefreshSession` (cột nullable mới), refresh token vẫn opaque · D2 không hỗ trợ native/mobile, cả hai cổng luôn đòi Origin khớp chính xác · D3 ranh giới tenant = Organization · D4 dị ứng: đọc = bệnh nhân hiển thị theo `findVisibleById`; bệnh nhân chỉ tạo cho chính mình; nhân viên chỉ ghi/xác minh/sửa nếu là doctor/nurse **và** thấy bệnh nhân; tham chiếu trong body phải thuộc bệnh nhân · D5 super_administrator không ghi dữ liệu lâm sàng ở bất kỳ đường nào, kể cả `POST /appointments` · D6 `AUTH_ACCOUNT_LOCKED` trả lỗi chung · D7 `users` giới hạn theo tổ chức chung, super_admin ngoại lệ, chặn sửa tài khoản vai trò cao hơn, kiểm `avatarFileId` như `PATCH /me` · D8 walk-in công khai ngoài phạm vi, là hạng mục kế tiếp · D9 Origin phải khớp cổng với POST/PUT/PATCH/DELETE, không kiểm với GET · D10 cookie `refresh_token_user`/`refresh_token_admin`, tiền tố `__Secure-` ở production.

### Phase 0 — F1 allergies (xong)
- Đã sửa `allergies.service.ts` theo D4. Không migration, không phụ thuộc cổng.
- Dùng lại `PatientsRepository.findVisibleById` (cùng module), không thêm quy tắc mới.
- Phát hiện thêm, chưa sửa vì ngoài phạm vi hotfix: `CLINICIAN_ROLES` vẫn chứa `'admin'`, `'staff'` (không có trong enum, vô hại). Sẽ dọn khi hợp nhất `PatientAccessService` ở Phase 2.
- Tài liệu Swagger sinh tự động (`endpoint-errors.generated.ts`, `docs/error-coverage.md`, `docs/openapi.json`) chưa được sinh lại; các endpoint allergies giờ có thêm 404/403/400 mà docs chưa phản ánh.

### Phase 1 — cổng, token, đăng nhập, refresh, cookie, guard, audit (xong)
Sai khác so với kế hoạch gốc (đã áp dụng, lý do ngắn):
- Bản đồ cổng–vai trò đặt ở `src/core/security/portals.ts` (không phải `common/authorization`): `core/security/auth.types` và `jwt.strategy` cần nó, và `core` không được import `common`. Kiểu tên `PortalId` (decorator mới là `@Portal`).
- `PortalOriginService` là nơi duy nhất đọc `Origin`; `PortalGuard` đứng ngay sau `JwtAuthGuard`; `PortalModule` là global.
- Tiền tố audit: mã gốc **đã có** `auth.login`; nay thay `auth.mfa_`, `auth.login`, `auth.password_reset` bằng `auth.` để bao cả refresh/logout (mục 1.2 ghi "chưa có" là chưa chính xác).
- Tên cookie dựng bởi `core/security/portal-cookies.ts` (một hàm). Có `__Secure-` khi `COOKIE_SECURE=true`.
- CSRF guard bỏ ngoại lệ `localhost` ở dev: portal luôn so khớp chính xác theo `PORTAL_*_ORIGIN`. CORS vẫn dùng `FRONTEND_ORIGINS`.
- `POST /auth/registrations` (tự đăng ký) chỉ chấp nhận Origin của cổng `user`, nếu không trả `PORTAL_MISMATCH`.
- Phân loại `@Portal` hiện tại (gõ rõ trên từng controller): admin-only cho nhóm nhân viên thuần (users, owner/*, workflow, queue, doctor-decision, clinical-orders, medical-records ghi, audit/integrations/dashboard...), user-only cho `SelfAiEntitlementsController`, còn lại `user`+`admin` (policy theo vai trò/sở hữu quyết định tiếp). Phase 2 sẽ siết thêm nếu phát hiện lệch.
- Phát hiện mới: email mời nhân viên và đặt lại mật khẩu dựng link từ `APP_PUBLIC_URL` (cổng user). Link kích hoạt nhân viên nên trỏ tới origin admin; chưa đổi vì thuộc cấu hình/triển khai.
- Phát hiện mới: bản build FE dùng chung `VITE_API_BASE_URL=https://dermahealth.fitdnu.id.vn` cho cả hai host, nên cookie refresh của cổng admin nằm trên host API; vẫn tách theo tên và host-only nhưng FE admin nên gọi API cùng origin (qua nginx) nếu có thể.

### Phase 2 — cô lập dữ liệu và bất biến (xong)
**Đã đọc thêm các module từng ghi CHƯA XÁC MINH và kết quả:**
- `organizations`, `clinic-locations`, `departments`: dữ liệu tham chiếu, cố ý cho mọi người dùng đã đăng nhập xem (docs/api.md mục 25, không phải PHI). Không đổi; ghi nhận là quyết định sản phẩm.
- `practitioners`: đã giới hạn theo tổ chức (`organizationScope` + `assertCanManageSchedule`). Đạt.
- `workflow-templates`: ghi đã kiểm theo tổ chức của template; **đọc `listVersions`/`getVersion` không kiểm** → đã sửa (404 khi khác tổ chức).
- `workflow-runtime`, `clinical-orders`, `doctor-decision`, `medical-records`, `ai-assessment`: đi qua `encounters.findVisibleById`; đạt.
- `owner-governance`: quyền chỉ cấp mặc định cho `super_administrator` (`DEFAULT_ROLE_PERMISSIONS`). Không đổi.
- `kiosk-devices`, `check-in`, `queue-*`: kiểm theo tổ chức (`assertClinicInScope`, `appointment.organizationId !== device.organizationId`). Không ghi bản ghi lâm sàng (trừ walk-in công khai, xem F4). Đạt.
- `notifications`: admin của tổ chức A xem/đánh dấu đã đọc/thử lại thông báo của mọi tổ chức → **đã sửa** (giới hạn theo người dùng chung tổ chức).
- `operations` `GET /audit`: admin của tổ chức A đọc audit của mọi tổ chức → **đã sửa**.
- `operations` `integrations/*`: `IntegrationConnection` không có `organizationId` (tài nguyên toàn cục); không thể giới hạn nếu không đổi schema. Ghi nhận, không sửa.
- `identity` `assign`/`invite`/`revoke`/`GET invitations`: kiểm "có membership bất kỳ trong tổ chức" nên quyền từ vai trò ở tổ chức A có thể dùng cho tổ chức B nếu người đó chỉ là doctor ở B → **đã sửa** bằng `PolicyEngineService.assertInOrganization`.

**Đã sửa (D5–D7 và IDOR còn lại):** `@ClinicalWrite()` + `ClinicalWriteGuard` (super_administrator-only → 403 trên mọi route ghi lâm sàng, test quét toàn bộ route); bỏ bypass super_admin ở đặt lịch, lesion-tracking (đọc-only), lifetime-record (ghi), care-plans, operations (cảnh báo/yêu cầu lượt khám), duyệt ca da; `PatientAccessService` dùng chung thay 4 chỗ bọc 404 trùng lặp (allergies, consents, care-plans, operations); `users` theo D7 (`UserAccessService`).
**Không đổi vì đã đúng/khác hành vi:** `lifetime-medical-record` và `lesion-tracking` giữ policy riêng (403 `RECORD_ACCESS_DENIED`/`LESION_ACCESS_DENIED` khác 404), nên chưa gộp vào `PatientAccessService`.
**Hành vi thay đổi có chủ đích:** super_administrator không còn đặt lịch, tạo/ghi tổn thương, ghi bệnh án trọn đời, tạo cảnh báo/lượt khám qua yêu cầu, xác nhận/tạo hoạt động care-plan. Test cũ "super_administrator tạo chẩn đoán lesion" đã được đổi thành kỳ vọng bị từ chối (đúng D5).

### Phase 3 — kiểm toán bảo mật (xong, hồ sơ nằm ngoài repo)
Skill `security-audit` cài thủ công từ cloudflare/security-audit-skill@c1c8a8c (sao chép thư mục `skills/security-audit` vào `~/.claude/skills`, không dùng gói npm trung gian). Chạy profile `quick`, phạm vi hẹp, chỉ đọc mã (máy không có sandbox nên không thực thi mã đích). Hồ sơ: `~/audits/dermahealth-be/run-1`. Run **chưa hoàn tất**: không có agent xác minh độc lập.
Đã sửa (6, mỗi mục có test hồi quy): link đặt lại mật khẩu lộ qua `GET /notifications`; "end all sessions" chỉ thu hồi một family; `owner/feature-flags` và `owner/break-glass` không ràng buộc tổ chức; `workflow activate`/`protocolRef` nhận template của tổ chức khác; `POST /audit/client-events` giả mạo được sự kiện máy chủ; `primaryDoctorId` không kiểm tra.
Chưa sửa, cần thêm thông tin: integrations không có cột tổ chức; role gate không gắn với tổ chức của tài nguyên (tài khoản đa tổ chức); báo cáo bệnh nhân yếu hơn lifetime record; care-plan advance/transition không có role gate; walk-in công khai (D8, hạng mục kế tiếp).

## 12. Checklist thay đổi frontend cho đợt triển khai hai cổng

Chỉ là danh sách việc cho FE (`dermahealth`); backend không sửa FE. Tick khi đã làm.

**Gọi API và cookie**
- [ ] Mọi `fetch` tới API đều có `credentials: "include"` (`src/api/http.ts` đã có; kiểm các chỗ gọi `fetch` riêng, upload, tải file).
- [ ] Mỗi host gọi API **cùng origin** qua đường dẫn tương đối `/api/v1/...`: giữ `VITE_API_BASE_URL` rỗng ở bản build production (file `.env` hiện để rỗng). Không đặt nó trỏ sang host người dùng cho bản admin, nếu không cookie refresh của admin nằm trên host khác và `Origin` vẫn là host admin.
- [ ] nginx của **cả hai** host proxy `/api/` tới API (việc hạ tầng, ngoài FE). Host admin là `admin-dermahealth.fitdnu.id.vn` (không phải `admin.dermahealth`).
- [ ] Không đọc hay ghi cookie refresh từ JS (HttpOnly, tên `refresh_token_user` / `refresh_token_admin`, có tiền tố `__Secure-` ở production). Đừng hardcode tên cookie.
- [ ] Không tự đặt header `Origin` (trình duyệt tự gửi). Không gọi API từ mọi origin khác hai host trên (kể cả preview/staging) trừ khi origin đó được thêm vào `PORTAL_*_ORIGIN` và `FRONTEND_ORIGINS`.

**Đăng nhập và phiên**
- [ ] Sau triển khai mọi người dùng phải đăng nhập lại; thông báo "phiên đã hết hạn" thay vì lỗi chung khi gặp `AUTH_SESSION_EXPIRED` ở lần refresh đầu.
- [ ] Trang đăng nhập bệnh nhân chỉ ở host người dùng; trang đăng nhập nhân viên chỉ ở host admin. Đăng nhập sai cổng trả `AUTH_INVALID_CREDENTIALS` (cùng thông điệp với sai mật khẩu): đừng gợi ý "đúng tài khoản nhưng sai cổng".
- [ ] `AUTH_ACCOUNT_LOCKED` không còn trả cho đăng nhập; không dựa vào mã này để hiện giao diện khóa tài khoản.
- [ ] "Đăng xuất mọi nơi" chỉ kết thúc phiên của cổng hiện tại; ghi rõ điều này trong giao diện nếu có nút đó.
- [ ] Đặt lại mật khẩu kết thúc phiên ở **cả hai** cổng: sau khi đặt lại, chuyển về trang đăng nhập.
- [ ] Link kích hoạt nhân viên và link đặt lại mật khẩu của nhân viên trỏ tới host admin (backend đã dựng đúng host); route `/activate-account` và `/reset-password` phải tồn tại ở **cả hai** bản build.
- [ ] Ứng dụng mobile/native không còn đăng nhập được (không có `Origin` hợp lệ, quyết định D2).

**Xử lý lỗi `PORTAL_MISMATCH` (403)**
- [ ] Thêm `PORTAL_MISMATCH` vào bảng ánh xạ mã lỗi (`frontend: FORBIDDEN_NOTICE`, thông điệp lấy từ `message` của API). Không thử lại, không đăng xuất.
- [ ] Nhân viên mở host người dùng hoặc bệnh nhân mở host admin không nên thấy lỗi này trong luồng bình thường; nếu thấy, đó là lỗi cấu hình host: hiển thị thông báo và ghi `requestId`.

**Ẩn thao tác theo vai trò** (API vẫn là nơi quyết định; việc ẩn chỉ tránh nút dẫn tới 403/404)
- [ ] `super_administrator`: ẩn đặt lịch hẹn, tạo/sửa tổn thương và chẩn đoán lesion, ghi bệnh án trọn đời, tạo lượt khám/cảnh báo, xác nhận/tạo hoạt động care-plan, duyệt ca da. Vẫn xem được dữ liệu lâm sàng.
- [ ] Dị ứng: nút thêm/xác minh/sửa/đánh dấu nhầm chỉ hiện cho bệnh nhân (trên hồ sơ của chính mình) và doctor/nurse nhìn thấy bệnh nhân. Ẩn với receptionist và admin. Xác minh/sửa/đánh dấu nhầm chỉ cho doctor/nurse.
- [ ] Trang người dùng nội bộ (`/users`): chỉ hiện người dùng cùng tổ chức, không cho sửa tài khoản vai trò cao hơn mình; ô chọn avatar chỉ nhận file của chính người đó.
- [ ] Chủ sở hữu (`owner/*`): feature-flag và break-glass chỉ hiện dữ liệu của tổ chức mình, trừ super_administrator.
- [ ] Nhật ký audit và thông báo: chỉ của tổ chức chung; thông báo "đặt lại mật khẩu" hiện nội dung ẩn, không có link.
- [ ] `PATCH /patients/{id}` với `primaryDoctorId`: chỉ cho chọn bác sĩ đang hoạt động trong cùng tổ chức bệnh nhân (lỗi 400 nếu khác).
- [ ] Nhóm route chỉ-admin (users, owner, workflow, queue, doctor-decision, clinical-orders, audit, integrations, dashboard) không được gọi từ bản build người dùng; bản người dùng chỉ dùng route có `@Portal('user')`.

## 13. Tự phân tích da bằng AI (self-service)

Quyết định sản phẩm: mọi tài khoản đã đăng nhập, ở cả hai cổng, mọi vai trò (kể cả `super_administrator`) được phân tích da cho **chính mình**.

| Endpoint | Ai | Quy tắc |
|---|---|---|
| `POST /api/v1/ai/self-skin-analyses` | mọi tài khoản | multipart, bắt buộc `Idempotency-Key`, 5 lần/phút/tài khoản |
| `GET /api/v1/ai/self-skin-analyses` | chủ sở hữu | chỉ ca của mình |
| `GET /api/v1/ai/self-skin-analyses/{caseId}` | chủ sở hữu | ca người khác: 404 |

- Chủ sở hữu lấy từ token (`ownerUserId`); body không có `patientId`/`encounterId`/chủ sở hữu.
- Không tạo lượt khám, không gắn bệnh nhân, không phát sự kiện tạo tổn thương, không ghi hồ sơ lâm sàng. Vì vậy không đánh dấu `@ClinicalWrite` (D5 không bị nới: super_administrator vẫn không ghi dữ liệu lâm sàng).
- Ca self-service không xuất hiện trong danh sách/chi tiết/đánh giá của bác sĩ (`/ai/skin-analysis-cases`).
- Hạn mức: tài khoản có hồ sơ bệnh nhân dùng hạn mức bệnh nhân đó; không có hồ sơ dùng hạn mức tháng của gói `free`, tính theo tài khoản (không có lượt mua thêm).
- Ảnh minh họa bị xóa sau `SELF_SKIN_IMAGE_RETENTION_DAYS` ngày (mặc định 30); kết quả chữ vẫn giữ.
- Kết quả luôn kèm `notADiagnosis: true` và dòng cảnh báo không phải chẩn đoán.
- Nhân viên muốn phân tích cho bệnh nhân vẫn dùng luồng lượt khám hiện có.
- Idempotency của `POST /ai/self-skin-analyses`: khóa gắn với hash của các trường và byte ảnh. Cùng khóa, khác nội dung: 422 `IDEMPOTENCY_PAYLOAD_MISMATCH`. Bản ghi idempotency chỉ lưu mã trạng thái và `caseId`; replay dựng lại kết quả từ hồ sơ ca, nên ảnh chỉ nằm ở bảng artifact và chịu thời hạn lưu giữ.
- Bị từ chối vì hết lượt được audit `ai.skin_analysis_case.quota_denied` (người, thời điểm, kết quả; không có ảnh hay thông tin sức khỏe). Áp dụng cho cả luồng lượt khám.

## 14. Idempotency (mọi route yêu cầu `Idempotency-Key`)

- Ba route upload (`POST /ai/self-skin-analyses`, `POST /ai/skin-analysis-cases`, `POST /uploads`) băm trường và byte tệp sau khi đọc upload. Cùng khóa, khác nội dung: 422 `IDEMPOTENCY_PAYLOAD_MISMATCH`. Chỉ lưu mã trạng thái và id tài nguyên; replay dựng lại phản hồi từ tài nguyên và kiểm quyền lại. Replay của `/ai/skin-analysis-cases` không có `device`.
- Bản ghi `in_progress` còn hạn: 409 `IDEMPOTENCY_IN_PROGRESS`. Hết hạn sau `IDEMPOTENCY_IN_PROGRESS_TTL_MS` (mặc định 180000, phải lớn hơn `AI_TIMEOUT_MS`); chỉ một request được nhận lại. Request lỗi giải phóng khóa.
- Header `Idempotency-Key` được khai báo bắt buộc trong OpenAPI (từ chính decorator `RequireIdempotencyKey`).

## 15. Chế độ demo (`DEMO_SUPER_ADMIN_FULL_ACCESS`)

Mặc định tắt. Bật thì **chỉ một tài khoản** (`DEMO_SUPER_ADMIN_EMAIL`), khi đang là `super_administrator`, trên **cổng admin**, được thêm mọi vai trò nhân viên trong tổ chức của nó (hàm duy nhất `applyDemoAccess`).

**Nới:** ghi dữ liệu lâm sàng (D5), mọi thao tác nhân viên theo vai trò/quyền, và coi như bác sĩ được phân công đối với tổn thương da.
**Không bao giờ nới:** cổng người dùng (không thêm vai trò `patient`), super_administrator khác, quy tắc Origin/cổng, `patientId` lấy từ token ở route bệnh nhân, phạm vi `PatientAccessService`, kiểm tra tham chiếu của dị ứng, giới hạn tần suất, lỗi đăng nhập chung, quorum tác vụ nguy hiểm, phạm vi tổ chức.
Mọi request ghi của tài khoản này được audit `demo_mode.super_admin_write` trước khi chạy (không bị tạm dừng audit); khởi động log một cảnh báo. `GET /me` trả `demoFullAccess`.

**Cập nhật (theo yêu cầu chủ sản phẩm):** khi cờ bật, riêng tài khoản demo đăng nhập được **cả hai cổng** và dùng được route của cả hai cổng. Ghi dữ liệu vẫn phải đến từ đúng Origin của phiên. Các dòng ở trên nói cổng người dùng không đổi chỉ còn đúng với mọi tài khoản khác.
