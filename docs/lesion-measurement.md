# Đo tổn thương bằng thẻ đo và theo dõi tiến triển (Phase 1)

Đo **diện tích chiếu 2D** của vùng da nhìn thấy trên ảnh, theo thời gian.
**Không phải thiết bị y tế, chưa kiểm định lâm sàng.** Diện tích giảm trên ảnh không
chứng minh tổn thương đã khỏi.

## 1. Kiến trúc và luồng dữ liệu

```
Chụp → Tải ảnh → Khoanh (SAM 2.1, sửa tay) → Đo thử → Kiểm thẻ 20 mm → Lưu → So sánh
React                NestJS /api/v1                         FastAPI (be/ai)
LesionMeasurementCard  quyền, lưu bản đo, so sánh           /v1/lesion3d/segment, /measure
```

Dùng lại: `Lesion`, `LesionObservation`, `LesionImageAsset` (ảnh gốc, chỉ thêm), trình
khoanh vùng và form thêm lần khám của tính năng 3D.

## 2. Quy trình chụp

In thẻ ở 100%, kiểm ô đen dài đúng 20 mm; đặt thẻ sát tổn thương, cùng mặt phẳng; máy
song song mặt da; đủ sáng, không loá; không zoom số; lần sau cùng vùng, cùng tư thế.
Ảnh bị từ chối khi: cạnh ngắn < 480 px, quá tối, cháy sáng nặng hoặc quá mờ
(ngưỡng kỹ thuật trong `image_io.py`, chưa kiểm định).

## 3. Hiệu chuẩn bằng ArUco

`DICT_4X4_50`, chỉ id đã đăng ký (id 0 = 20 mm), tinh chỉnh góc dưới điểm ảnh. Marker
lạ hoặc bị che coi như không có thẻ. Hệ thống **không thể tự biết thẻ in đúng cỡ**, nên
người đo phải xác nhận đã kiểm bằng thước; không xác nhận thì không lưu số mm.

| Trạng thái | Điều kiện | Kết quả |
| --- | --- | --- |
| `NONE` | không thấy thẻ đã đăng ký | chỉ điểm ảnh |
| `INVALID` | cạnh thẻ < 40 px, tỉ lệ cạnh > 1,6 hoặc góc lệch > 20° | chỉ điểm ảnh |
| `LOW` | cạnh < 80 px, tỉ lệ > 1,15, góc lệch > 10°, nhiều thẻ lệch tỉ lệ > 5% | có mm, đánh dấu tin cậy thấp |
| `VALID` | còn lại | có mm |

Ngoài ra bản đo bị hạ xuống `LOW` khi vùng khoanh chạm mép ảnh hoặc điểm xa nhất cách
tâm thẻ quá 5 lần cạnh thẻ.

### Hiệu chỉnh phối cảnh: chọn theo độ nghiêng

Nghiên cứu trên cảnh tổng hợp (thẻ 200 px, nhiễu góc 0,5 px, tổn thương cách thẻ ~2,5
cạnh thẻ). Số là sai số diện tích:

| Góc lệch của thẻ | Affine: lệch hệ thống | Homography: lệch | Affine: nhiễu 95% | Homography: nhiễu 95% |
| --- | --- | --- | --- | --- |
| 0° | 0,9% | 0,9% | ±0,7% | ±7,7% |
| 3,7° | 3,1% | 0,9% | ±0,8% | ±7,6% |
| 6,4° | 4,7% | 0,6% | ±0,9% | ±9,1% |
| 14° | 8,9% | 0,9% | ±1,1% | ±10,5% |

Vì vậy: góc lệch ≤ 5° dùng phép affine từ 4 góc; > 5° dùng homography. Một thẻ 20 mm
đơn lẻ **không** sửa được độ cong da, thẻ lệch mặt phẳng hay méo ống kính.

## 4. Thuật toán đo (`ai/app/lesion3d/measurement.py`, `lesion-measure/2.0.0`)

| Chỉ số | Định nghĩa |
| --- | --- |
| Diện tích | tổng mọi điểm ảnh trong mask, mỗi điểm nhân kích thước của nó trên mặt phẳng thẻ (`|det H| / |w|³`) |
| Chiều dài | khoảng cách lớn nhất giữa hai điểm biên (Feret cực đại) |
| Chiều rộng | bề rộng đo vuông góc với trục chiều dài |
| Chu vi | độ dài đường biên sau khi đơn giản hoá 1 px |
| Đường kính tương đương | đường kính hình tròn cùng diện tích |

**Sai số ±**: lan truyền 200 lần nhiễu góc thẻ 0,5 px (hạt giống cố định), lấy nửa khoảng
95%. Đây là **mức tối thiểu**: chưa gồm độ cong da, mặt phẳng, ống kính và cách khoanh.
Không có điểm "độ tin cậy %" nào được tạo ra.

## 5. Khoanh vùng

Mở ảnh không tô sẵn; người đo kéo khung, bấm điểm hoặc chủ động xin đề xuất tự động, rồi sửa bằng cọ. Máy chủ **đo lại** từ mask được gửi
lên và không nhận số đo do trình duyệt tính. Mask được lưu riêng, kèm mã băm, phương
pháp, cờ đã sửa tay; ảnh gốc không bao giờ bị ghi đè.

Nguồn gốc của mask: `segmentationMethod` (AI hay tô tay), `maskEdited` (sửa tay),
`confirmed_by` (bác sĩ). Hai trường đầu **do trình duyệt khai**, máy chủ không tự kiểm
được; chỉ xác nhận của bác sĩ là do máy chủ ghi.

## 6. Bản đo, xác nhận và so sánh

- Bảng `lesion_measurements` chỉ thêm (trigger cơ sở dữ liệu). Sửa = bản mới. Thay đổi
  duy nhất được phép là bác sĩ xác nhận, một lần.
- Bản bác sĩ được phân công tự đo là đã xác nhận.
- Bản **được dùng** của một lần khám: bản đã xác nhận mới nhất; nếu chưa có thì bản mới
  nhất. Bản nháp của bệnh nhân không thay được bản bác sĩ đã xác nhận.
- `thay đổi tuyệt đối = mốc − hiện tại`; `phần trăm giảm = (mốc − hiện tại) / mốc × 100`.
- Không tính phần trăm khi: thiếu mốc, lần đó chưa đo hoặc chỉ có điểm ảnh, khác phiên
  bản thuật toán; mốc bằng 0 thì chỉ có thay đổi tuyệt đối.
- Thay đổi không lớn hơn sai số thẻ của hai ảnh được ghi “Nằm trong sai số đo”.

## 7. API và cơ sở dữ liệu

| Phương thức | Đường dẫn (`/api/v1`) | Ghi chú |
| --- | --- | --- |
| POST | `observations/:id/measurement-segmentations` | đề xuất mask, không lưu |
| POST | `observations/:id/measurement-previews` | đo thử, không lưu |
| POST | `observations/:id/measurements` | lưu bản đo; gửi lại y hệt trả về bản cũ |
| GET | `lesions/:id/measurements?baselineObservationId=` | lịch sử và so sánh |
| POST | `measurements/:id/confirm` | chỉ bác sĩ được phân công |
| GET | `measurements/:id/mask` | tải mask sau khi kiểm quyền, `no-store` |

Quyền dùng đúng `assertPatientAccess` sẵn có và cờ `derma_timeline`. Migration:
`20261219090000_lesion_measurements`. Đo là hình học thuần trên CPU nên chạy đồng bộ
(không hàng đợi); phân đoạn dùng mô hình như tính năng 3D. Không ghi ảnh vào log; có
audit khi tạo và xác nhận.

## 8. Thay đổi hành vi kèm theo

- Gỡ mọi kết quả viết cứng trên giao diện (“+24.5%”, điểm chất lượng 88/92, diện tích
  2,4 → 1,8 cm², các câu kết luận hồi phục). Thiếu dữ liệu thì ghi là thiếu.
- So sánh tự động cũ (`comparison.py`) không còn trả cm²: mask của nó chưa ai duyệt.
- `DELETE /lesions/:id` trả 409 `LESION_HAS_CLINICAL_RECORDS` thay vì 500: ảnh và dòng
  thời gian chỉ thêm, nên tổn thương đã có hồ sơ không xoá được.
- So sánh 3D không tính phần trăm giữa hai phiên bản đo khác nhau (mô hình dựng trước
  đợt này cần dựng lại).

## 9. Dependency, giấy phép, GitHub Skills

Không thêm dependency. OpenCV (Apache-2.0), NumPy (BSD), SAM 2.1 (Apache-2.0). Không cài
Agent Skill nào cho đợt này; phương pháp chọn bằng thử nghiệm ở mục 3.

## 10. Triển khai và quay lui

1. Backend + AI trước: `git pull` rồi `RESTART_AI=1 ./scripts/deploy-prod.sh` (script tự
   chạy migration). Không cần tải thêm mô hình.
2. Sau đó mới deploy frontend (giao diện mới gọi API mới).

Quay lui: revert commit rồi deploy lại; bảng mới để nguyên, không ảnh hưởng phần cũ.

## 11. Hạn chế và việc nghiên cứu còn lại

- Chưa có dữ liệu da thật có số đo chuẩn: **chưa biết sai số lâm sàng**. Test chỉ chứng
  minh hình học trên cảnh tổng hợp.
- Chưa đo lặp lại giữa nhiều người chụp, nhiều máy; ngưỡng ở mục 3 là kinh nghiệm kỹ thuật.
- Chưa bù méo ống kính, độ cong da. Chồng ảnh là căn tay, chỉ để nhìn.
- Chưa tự kiểm được thẻ in đúng cỡ (dựa vào xác nhận của người đo).
- Việc tiếp theo: bộ ảnh có đo bằng thước để đánh giá sai số; thẻ nhiều marker để hiệu
  chỉnh phối cảnh ổn định hơn.
