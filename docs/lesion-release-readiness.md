# Sẵn sàng phát hành: đo tổn thương và 3D

Ngày 2026-12-07. Người deploy đọc mục 1–4; người duyệt phát hành đọc cả mục 5–6.

**Đánh giá:** có thể phát hành phần đo 2D và 2.5D ở mức *công cụ theo dõi tham khảo*, sau
khi hoàn tất các bước kiểm trên server ở mục 3. **Không** đủ cơ sở cho tuyên bố độ chính
xác lâm sàng. Dựng 3D nhiều góc vẫn chỉ là nghiên cứu.

## 1. Cần có trên server

- Không thêm thư viện mới.
- Trọng số `ai/model/lesion3d/` (SAM 2.1 small, Depth Anything V2 small), tải bằng
  `python ai/scripts/fetch_lesion3d_models.py`. **Script deploy không kiểm thư mục này**;
  thiếu thì phân đoạn rơi về GrabCut và nền 3D phẳng.
- AI **phải** khởi động lại (`RESTART_AI=1`): có endpoint đo mới.
- Một migration: `20261219090000_lesion_measurements` (thêm bảng, không đổi bảng cũ).
  Script tự backup DB trước.

## 2. Thứ tự

1. Backend và AI: commit, push `main`; trên server
   `git pull origin main && RESTART_AI=1 ./scripts/deploy-prod.sh`.
2. Kiểm mục 3.
3. Frontend: push `UAT`, merge `main`.

Frontend cũ chạy được với backend mới. Frontend mới với backend cũ thì **hỏng** phần đo
và khung ở "Xem bệnh 3D".

## 3. Kiểm trên server trước khi mở frontend

- `ls ai/model/lesion3d/` có hai thư mục mô hình.
- `nvidia-smi` thấy tiến trình AI.
- Đo thử một ảnh: phương pháp hiển thị là SAM 2, không phải GrabCut.
- Dựng một mô hình 3D: `geometrySource` là `depth-anything-v2-small`.
- Một bệnh nhân khác không mở được bản đo (403).

## 4. Cờ tính năng và quay lui

| Cờ | Tắt thì |
| --- | --- |
| `derma_timeline` | tắt cả dòng thời gian và đo |
| `derma_timeline_3d_reconstruction` | endpoint 3D trả 403; đo 2D vẫn chạy (đã thử) |
| `derma_timeline_clinician_review` | bác sĩ không xác nhận được |

Cờ được lưu đệm khoảng một phút. Đo 2D không có cờ riêng.

Quay lui: revert frontend trước, rồi revert backend và deploy lại với `RESTART_AI=1`.
Giữ nguyên bảng mới: đã thử `prisma migrate deploy` bằng mã cũ trên DB mới, không lỗi.

## 5. Kết quả kiểm tra (máy phát triển macOS, CPU)

| Kiểm tra | Kết quả |
| --- | --- |
| AI `pytest` | 49 đạt |
| Backend `jest` | 447 đạt, 68 bỏ qua (cần DB) |
| Hai bộ tích hợp cần DB (chat, hàng đợi) | 67 đạt, 1 lỗi. Lỗi ở chat, **xảy ra cả trên mã đã commit** |
| Backend typecheck, build, arch, contract | đạt |
| Frontend test, build hai cổng, tsc, ESLint phần đã đổi | 86 test đạt |
| API thật: đo (quyền, bất biến, xoá) | 30/30 |
| API thật: 3D (script cũ, cập nhật kỳ vọng xoá thành 409) | 29/29 |
| API thật: tắt/bật cờ 3D | 4/4 |
| Trình duyệt: đo hai lần khám, biểu đồ, phóng đồng bộ, màn hình điện thoại | 19/19, ảnh dựng sẵn có thẻ |
| Trình duyệt: sửa mask và "Xem bệnh 3D" | 10/10, ảnh da thật công khai |
| Migration trên DB trống | đạt; bảng mới khớp schema |
| Phân đoạn trên 9 ảnh thật | xem lesion-3d-reconstruction.md |

Chưa kiểm: GPU/CUDA, server production, ảnh thật có thẻ in, cặp ảnh nhiều góc thật,
cổng bác sĩ trên trình duyệt sau đợt gia cố (quyền xác nhận đã kiểm qua API), thiết bị
cảm ứng thật, `npm run lint` toàn bộ.

## 6. An toàn dữ liệu và rủi ro đã biết

Đã kiểm: bệnh nhân khác nhận 403, không đăng nhập nhận 401; bản đo và ảnh gốc chỉ thêm
(trigger chặn sửa/xoá); "Xem bệnh 3D" không lưu gì; tổn thương có hồ sơ không xoá được
(409). Đây không phải đợt kiểm thử bảo mật đầy đủ.

| Rủi ro | Mức | Xử lý |
| --- | --- | --- |
| Bản production hiện tại hiển thị số viết cứng "+24.5%" | cao | phát hành đợt này |
| Phân đoạn sai với ban lan/mờ; một viền sai không bị cảnh báo | cao | người đo soát, bác sĩ xác nhận |
| Cỡ in thẻ chỉ dựa vào người đo tự khai | trung bình | bác sĩ kiểm khi xác nhận |
| Số mm trong màn hình 3D không qua bước kiểm thẻ (có ghi chú) | trung bình | dùng số ở mục đo |
| Bệnh nhân không xoá/ẩn được tổn thương tạo nhầm đã có hồ sơ | trung bình | quyết định sản phẩm |
| Lệch sẵn giữa `schema.prisma` và migration (khoảng 80 câu SQL, không thuộc đợt này) | trung bình | không chạy `prisma db push` trên production |
