# Mô hình bề mặt 2.5D cho tổn thương da (bản nghiên cứu)

Tính năng cho phép: chụp 1–3 ảnh tổn thương, phân đoạn có sửa tay, dựng mô hình bề
mặt có texture (GLB), xem tương tác, lưu góc nhìn theo lần khám và so sánh hai lần
khám.

**Đây không phải thiết bị y tế.** Hình khối là ước tính từ một ảnh, không dùng để
chẩn đoán hay kết luận đã khỏi.

## 1. Kiến trúc

```
React (dermahealth)  ──►  NestJS /api/v1  ──►  FastAPI nội bộ (be/ai)
 MaskEditor, three.js      authz, job queue      SAM 2.1, Depth Anything V2,
                           Postgres + storage    ArUco, GLB writer
```

Tính năng nằm trên domain sẵn có: `Lesion` (tổn thương), `LesionObservation` (lần
khám), `LesionImageAsset` (ảnh gốc, chỉ thêm không sửa).

## 2. Phương pháp và lý do

| Bước | Chọn | Lý do |
| --- | --- | --- |
| Phân đoạn | SAM 2.1 hiera-small, gợi ý bằng điểm bấm; chế độ tự động dùng vùng đỏ (CIELAB a*) làm gợi ý | Apache-2.0 cho cả mã và trọng số, nhận được điểm bấm để người dùng sửa |
| Dự phòng | GrabCut khi chưa có trọng số SAM | Không cần tải thêm gì; kém chính xác hơn và giao diện có cảnh báo |
| Hình khối | Lưới độ cao 2.5D: độ cong nền từ Depth Anything V2 **Small** + phần nổi minh hoạ theo mask | 1–3 ảnh không đủ cho photogrammetry |
| Định dạng | GLB 2.0 tự ghi (`ai/app/lesion3d/glb.py`) | Không thêm dependency |

Đã loại:

- **MedSAM**: không nêu rõ giấy phép trọng số, chỉ nhận khung (box).
- **Depth Anything V2 Base/Large/Giant**: CC-BY-NC-4.0, không dùng thương mại.
- **COLMAP / photogrammetry**: cần nhiều ảnh chồng lấn.
- **Mô hình Sketchfab trong đề bài**: bị hạn chế sử dụng, không tải và không dùng.

Phần chưa phải 3D thật, được gắn nhãn trong metadata và giao diện:

- Mỗi ảnh cho một mô hình riêng. Ba ảnh **không** được ghép lại.
- Phần nổi (`illustrative_relief`) suy từ mask và sắc độ, **không phải độ cao đo
  được**. Có thanh trượt để tắt.
- Mặt sau và thành bên là nền xám (`unobserved_backing`), không sinh dữ liệu giả.
- Thiếu trọng số độ sâu thì nền là mặt phẳng (`geometrySource: flat-plane`).

## 3. Luồng giao diện

Trang Tiến triển → chọn tổn thương → khối "Mô hình bề mặt 3D (nghiên cứu)" →
**Mở trình xem 3D**:

1. **Thêm lần khám (1–3 ảnh)**.
2. Chọn ảnh → **Phân đoạn ảnh này**.
3. Khoanh: mở ảnh **không tô sẵn gì**. Kéo khung quanh tổn thương (công cụ mặc định),
   hoặc bấm điểm, hoặc chủ động bấm "Đề xuất tự động". Sửa bằng cọ, tẩy, hoàn tác; chỉnh
   độ đậm để thấy mép. Khung hay điểm mới sẽ tạo lại mask và ghi đè nét cọ.
4. **Chấp nhận mask và dựng mô hình 3D** → chờ job → xem mô hình (xoay, phóng, dời,
   đặt lại, vừa khung, lưới, lớp mask, tải GLB).
5. Tab **So sánh hai lần khám**: hai khung nhìn (đồng bộ tuỳ chọn), ảnh, mask, chất
   lượng và bảng thay đổi.

Mã: `dermahealth/src/components/medical-record/lesion3d/`, API client
`src/api/lesionReconstruction.ts`. three.js được tải lười (khoảng 613 kB, gzip
158 kB), chỉ khi mở trình xem. Cổng bác sĩ/quản trị dùng chung thành phần này qua
`DermaTimeline.tsx`; thao tác ghi chỉ hiện khi người dùng có quyền.

Góc camera tự lưu sau 1,2 giây ngừng thao tác. Mức phóng chỉ để xem lại, **không
phải số đo**.

### Nút "Xem bệnh 3D" trên trang Phân tích da bằng AI

Có ở cả hai cổng, cạnh nút **Phân tích** và trong thẻ kết quả. Cửa sổ 3D mở trình
khoanh; mô hình chỉ dựng sau khi người dùng chấp nhận vùng khoanh. Màn hình này không
hiển thị số đo mm/cm².

- **Không lưu gì**: không tạo tổn thương, lần khám hay tệp nào.
- Chỉ dùng ảnh còn trong trình duyệt. Server chỉ giữ bản xem lại 224×224 của mỗi ca
  phân tích, quá nhỏ để dựng, nên ca cũ không xem lại 3D được.
- Không trừ lượt phân tích AI; chỉ giới hạn tần suất theo tài khoản.
- Endpoint: `POST ai/self-skin-3d/segmentations` (`photo`, `points` và `box` tuỳ chọn) và
  `POST ai/self-skin-3d/models` (`photo`, `mask`), chờ tối đa 55 giây.
- Cờ `derma_timeline_3d_reconstruction`: endpoint này dùng giá trị chung, không theo
  tổ chức.
- Mã: `features/selfSkin/Skin3dViewer.tsx`, `api/selfSkin3d.ts`,
  `reconstruction/self-skin-3d.*`.

Model phân loại không đổi. Mã mặc định nạp `train_combine_ensemble.pth`; muốn dùng
checkpoint khác thì đặt `AI_MODEL_PATH`. Model phân loại không tham gia dựng 3D.

## 4. Backend và pipeline xử lý

Endpoint (tiền tố `/api/v1`):

| Method và đường dẫn | Việc |
| --- | --- |
| `POST observations/:id/segmentations` | Đề xuất mask, không lưu gì |
| `POST observations/:id/reconstructions` | Multipart `mask` (PNG ≤ 5 MB), trả 202; gửi lại cùng ảnh + mask trả về bản cũ |
| `GET lesions/:id/reconstructions` | Danh sách |
| `GET lesions/:id/reconstruction-comparison?previousId&currentId` | So sánh |
| `GET reconstructions/:id` | Chi tiết, trạng thái job |
| `GET reconstructions/:id/files/{model,mask,photo}` | Stream tệp sau khi kiểm tra quyền, `no-store` |
| `POST reconstructions/:id/retry` | Chạy lại job lỗi |
| `PUT reconstructions/:id/view-state` | Lưu góc nhìn |

- **Phân quyền**: mọi endpoint kiểm tra quyền trên bệnh nhân, cờ DermaTimeline của tổ
  chức và cờ `derma_timeline_3d_reconstruction` (mặc định bật). Tạo job được ghi audit.
- **Job**: là các dòng trong bảng, cron 10 giây cộng kích chạy ngay. Tối đa 3 lần
  thử; đầu vào không hợp lệ thì lỗi ngay; job treo quá 15 phút được thu hồi.
- **AI**: `POST /v1/lesion3d/segment` và `/reconstruct`, cùng API key và semaphore
  với phân loại ảnh.
- **Kiểm tra ảnh**: JPEG/PNG/WebP, ≤ 10 MB, ≤ 25 triệu pixel. Chặn khi cạnh ngắn
  < 480 px, quá tối, quá sáng hoặc quá mờ. EXIF bị loại khỏi texture trong GLB.
- Cấu hình mới: `LESION_3D_TIMEOUT_MS` (mặc định 180000).

## 5. Thay đổi cơ sở dữ liệu

Migration `20261218090000_lesion_reconstructions`:

- Enum `LesionReconstructionStatus`, bảng `lesion_reconstructions`, index, 4 khoá ngoại.
- Duy nhất theo `(sourceAssetId, maskChecksum, pipelineVersion)`.
- Thêm dòng cờ tính năng (`ON CONFLICT DO NOTHING`).

Mask và GLB lưu ở `UploadObject` với context `lesion-reconstruction`, cố ý không đưa
vào `lesion_image_assets` vì bảng đó dành cho ảnh gốc bất biến.

## 6. Trình xem

`SurfaceViewer.tsx` dùng three.js + OrbitControls, chỉ vẽ lại khi có thay đổi. Tệp
được tải qua API có xác thực. Texture trong GLB được nạp bằng `TextureLoader` để
không phải nới CSP `connect-src`. Phần nổi là một morph target.

- Góc nhìn nhanh: mặt trên, nghiêng, cạnh bên, từ đáy lên; tự xoay 360° (tắt khi
  người dùng kéo, và không tự bật nếu hệ điều hành yêu cầu giảm chuyển động).
- **Nhìn xuyên đáy** ẩn nền xám và vẽ cả hai mặt. Thứ nhìn thấy là mặt sau của bề
  mặt đã chụp (lật gương). Không có và không được vẽ thêm cấu trúc dưới da; giao
  diện ghi rõ điều này.
- Nút toàn màn hình dùng Fullscreen API (ẩn trên trình duyệt không hỗ trợ).
- Đề xuất mask được làm mượt viền (`lesion3d-segment/1.1.0`): bỏ răng cưa và tua
  mảnh, giữ nguyên nếu diện tích sẽ đổi quá 10%.

## 7. So sánh hai lần khám

Hai mô hình phải cùng tổn thương, đã xử lý xong, và lần trước sớm hơn lần sau. Không
chồng khớp hình học vì ảnh đơn không đủ để căn chỉnh tin cậy.

## 8. Đo đạc và hiệu chuẩn

- Dùng thẻ đo ArUco `DICT_4X4_50` id 0, cạnh 20 mm
  (`dermahealth/public/dermahealth-calibration-card.svg`). Vùng thẻ bị loại khỏi mask.
- Định nghĩa số đo, trạng thái thẻ, hiệu chỉnh phối cảnh và độ tin cậy dùng chung bộ đo
  `lesion-measure/2.0.0`, xem [lesion-measurement.md](lesion-measurement.md).
- Mô hình dựng bằng phiên bản đo cũ không so sánh được với mô hình mới; cần dựng lại.
- Có thẻ mới đổi ra mm và cm². Không có thẻ chỉ có pixel (`PIXEL_ONLY`) và **không**
  tính thay đổi giữa hai lần.
- Màn hình 3D không hỏi đã kiểm cỡ in của thẻ; số theo dõi chính thức nằm ở phần đo.
- Giảm % = `(trước − sau) / trước × 100`; âm nghĩa là tăng. Giá trị thiếu, âm, không
  hữu hạn hoặc lần trước bằng 0 thì không tính và có giải thích.
- Giả định thẻ nằm sát cùng mặt phẳng với tổn thương; bỏ qua độ cong da.
- Không đo diện tích bề mặt, độ cao, thể tích.

## 9. GitHub Skills đã xem xét (không cài cái nào)

| Repo | Giấy phép | Kết luận |
| --- | --- | --- |
| <https://github.com/skills-repos/agentskills> | Apache-2.0 / CC-BY-4.0 | Là đặc tả định dạng, không có skill liên quan |
| <https://github.com/robotics-playground/skills> | MIT | README có skill three.js cho phần cứng và photogrammetry; không hợp bài toán. Chưa mở từng `SKILL.md` |
| <https://github.com/garymike/skills> | MIT | Chỉ có skill bảo mật / GitHub |

## 10. Dependency và giấy phép

| Thành phần | Giấy phép |
| --- | --- |
| `three` 0.180 (frontend) | MIT |
| `@types/three` (dev) | MIT |
| `facebook/sam2.1-hiera-small@ee5bba1d` (176 MB) | Apache-2.0 |
| `depth-anything/Depth-Anything-V2-Small-hf@5426e4f0` (95 MB) | Apache-2.0 |

Backend không thêm package. Dịch vụ AI không thêm dòng nào vào `requirements.txt`.
Trọng số nằm ở `ai/model/lesion3d/` (đã gitignore).

## 11. Kiểm thử đã chạy

Chạy ngày 2026-12-07 trên macOS arm64, không có GPU.

| Kiểm tra | Kết quả |
| --- | --- |
| AI `pytest` trên macOS (Python 3.14) | 25 đạt |
| AI `pytest` trong image Linux `ai/Dockerfile` (Python 3.12, CPU, arm64) | 25 đạt |
| Backend `jest` | 423 đạt, 68 bỏ qua; 52 suite đạt, 2 bỏ qua |
| Backend `typecheck`, `build`, `arch:check`, `contract:audit` | đạt |
| ESLint trên 13 file nguồn viết tay đã đổi | còn 10 lỗi định dạng có sẵn từ trước, không lỗi mới |
| Frontend test, build hai cổng, `security:storage-check`, ESLint phần mới | 79 test đạt, còn lại đạt |
| Migration trên Postgres 16 trống | áp dụng được |
| E2E API thật (API + AI + Postgres + Redis) | 27 đạt, **2 lỗi** do lỗi xoá có sẵn (mục 12) |
| Trình duyệt headless, cổng người dùng: lần khám 2 ảnh → phân đoạn → sửa mask → dựng → xem → tải lại | 10/10 đạt |
| Trình duyệt headless: lớp mask, góc nhìn đã lưu, so sánh, đồng bộ xoay | 5/5 đạt |
| Trang Phân tích da bằng AI → "Xem bệnh 3D", cổng bác sĩ và cổng bệnh nhân (CPU) | 8/8 đạt mỗi cổng |

ESLint cả `src/**` chưa chạy xong: nó chạy rất lâu và đã bị dừng. File sinh tự động
`endpoint-errors.generated.ts` (khoảng 490 kB) không được lint.

Test tự động phủ: định dạng sai, tệp quá lớn, ảnh thiếu/hỏng, mask rỗng hoặc sai tỉ
lệ, job lỗi và thử lại, phân đoạn thất bại, thiếu thẻ đo, giá trị không hợp lệ, truy
cập trái phép, lần khám đã xoá. Ảnh dùng trong test tự động là ảnh tổng hợp.

Thời gian trên CPU: phân đoạn khoảng 1,3 giây (lần đầu khoảng 4 giây), dựng mô hình
0,5–1,1 giây. Mô hình từ ảnh thử e2e nặng khoảng 7 MB.

Bảng trên là của đợt dựng 3D ban đầu. Kết quả đợt gia cố mới nhất: [lesion-release-readiness.md](lesion-release-readiness.md).

## 12. Hạn chế và việc còn lại

Chất lượng:

- SAM 2 và Depth Anything không được huấn luyện cho da cận cảnh hay nấm da. Chưa có
  bộ dữ liệu có nhãn nên **không có chỉ số Dice/IoU hay sai số đo**.
- Thử bằng mắt trên 5 ảnh giấy phép mở (Wikimedia): tự động cho đường viền dùng được
  trên 3 ảnh (một ảnh chỉ bắt được một trong hai tổn thương); 2 ảnh tổn thương mờ trả
  về "không có mask" và một điểm bấm cho kết quả tốt.
- Chế độ tự động dựa vào độ đỏ nên dễ bỏ sót trên da sẫm màu hoặc tổn thương nhạt màu.
- Mô hình độ sâu có thể tạo độ cong không có thật, kể cả trên ảnh phẳng.

Chưa kiểm chứng:

- GPU NVIDIA/CUDA (mới chạy trên CPU). Bộ nhớ GPU khi chạy chung với bộ phân loại
  hiện có chưa được đo.
- Ở cổng bác sĩ mới thử trang Phân tích da; phần 3D trong bệnh án chưa thử ở cổng này.
  Ứng dụng mobile chưa làm.
- Điện thoại thật và cảm ứng (mới kiểm tra bề rộng 390 px trên trình duyệt headless).

Tồn đọng:

- **Lỗi có sẵn từ trước**: `DELETE /lesions/:id` trả 500 với mọi tổn thương đã có ảnh,
  vì `deleteLesion` UPDATE bảng `lesion_image_assets` vốn có trigger chỉ cho thêm. Sửa
  lỗi này đụng đến chính sách bất biến hồ sơ y tế nên cần người quyết định.
- Xoá tổn thương không xoá tệp mask/GLB trong storage (giống cách xử lý ảnh hiện tại).
- GLB cỡ vài MB mỗi mô hình, chưa nén.
- `docs/openapi.json` chưa sinh lại: bản đang commit đã cũ hơn mã ở nhiều module
  khác. Chạy `npm run openapi:generate` khi muốn đồng bộ toàn bộ.

## 13. Cài đặt và chạy

### Phát triển (CPU)

```bash
# AI
cd be/ai
python -m venv .venv
.venv/bin/pip install torch torchvision
.venv/bin/pip install -r requirements.txt pytest httpx
.venv/bin/python scripts/fetch_lesion3d_models.py      # tải khoảng 270 MB
AI_REQUIRE_CUDA=false AI_INTERNAL_API_KEY=dev-secret .venv/bin/uvicorn app.main:app --port 8000
AI_REQUIRE_CUDA=false .venv/bin/python -m pytest -q tests

# API (be/.env: AI_SERVICE_URL, AI_API_KEY trùng với AI_INTERNAL_API_KEY ở trên)
cd be && npm ci && npm run db:generate && npm run db:migrate && npm run start:dev

# Web
cd dermahealth && npm ci && npm run dev:user     # hoặc npm run dev:admin
```

### Production

Thứ tự quan trọng: **AI và API trước, frontend sau** (frontend tự deploy khi merge
vào `main`).

1. Trên server, bằng đúng Python của dịch vụ AI:
   `python -m pip install -r ai/requirements.txt` rồi
   `python ai/scripts/fetch_lesion3d_models.py`.
2. Deploy backend **kèm khởi động lại AI**: `RESTART_AI=1 ./scripts/deploy-prod.sh`
   (script backup DB và chạy migration). Thiếu `RESTART_AI=1` thì AI cũ không có
   endpoint mới và giao diện báo dịch vụ AI lỗi.
3. Kiểm tra: phân đoạn thử một ảnh, xem `nvidia-smi`, và `metadata.device` của mô
   hình phải là `cuda`.
4. Deploy frontend.

Nếu dùng `docker-compose.prod.yml`: tải trọng số vào `ai/model/lesion3d/` **trước khi
build** vì Dockerfile chép `ai/model` vào image.

Tắt tính năng: tắt cờ `derma_timeline_3d_reconstruction` cho tổ chức.

## Phase 2 — hình học nâng cao và thử trên ảnh thật

### Những gì đo được, những gì không

| Câu hỏi | Kết luận |
| --- | --- |
| Độ sâu từ một ảnh có đổi ra mm được không? | Không. Depth Anything cho độ sâu tương đối; thẻ chỉ cho tỉ lệ trên mặt phẳng ảnh |
| Diện tích bề mặt, độ cao, thể tích | Không xuất. `metricDepth: false` |
| Mặt da lành tham chiếu, lõm/nổi | Cần hình học nhiều góc đã kiểm chứng; chưa có |
| Chồng khớp hai mô hình (ICP) | Không làm: hai lưới 2.5D ước tính không chung hệ toạ độ. Giữ so sánh cạnh nhau, xoay/phóng đồng bộ, lưu góc nhìn |

Mỗi mô hình ghi `geometryCategory`: `IMAGE_DERIVED_2_5D` hoặc `CALIBRATED_2_5D` (thẻ
đạt `VALID`/`LOW`). `meshCheck` đếm đỉnh hỏng, tam giác suy biến, cạnh hở, cạnh không
đa tạp (`mesh_check.py`); đây là số đếm lỗi, không phải điểm chất lượng. Chưa kiểm
được làm mượt quá mức và méo texture.

### Nghiên cứu dựng từ hai góc chụp (`ai/research/multiview.py`)

Chỉ là công cụ dòng lệnh, **không dùng trong ứng dụng**:

```
cd be/ai && python -m research.multiview anh1.jpg anh2.jpg --out ketqua
```

Nó tự loại ảnh tối/mờ và báo: số điểm khớp ngoài vùng thẻ, tỉ lệ điểm khớp đúng, góc tam
giác đạc, sai số chiếu lại, độ méo của thẻ dựng lại, độ lệch giữa tư thế máy ảnh tính từ
da và từ thẻ. Chỉ xuất đám mây điểm PLY, **không dựng lưới**, nên không có kiểm tra lưới.

Giới hạn đã thấy khi chạy:

- Cảnh phẳng có hai tư thế cùng khớp điểm ảnh. Khi đó thẻ phải chọn
  (`poseSource: PLANAR_CHOSEN_BY_CARD`) và phép kiểm tư thế không còn độc lập.
- Tư thế suy từ riêng một thẻ nhỏ lệch được khoảng 8°.
- Độ cao so với mặt phẳng thẻ có sai giả khoảng 0,7 mm trên mặt phẳng (dữ liệu điểm
  chiếu, nhiễu 0,2 px). Không đủ để đo độ nổi vài phần mười mm.
- **Chưa chạy trên cặp ảnh thật nào.** Test kiểm phép toán trên điểm chiếu; một lần chạy
  trên ảnh ghép chỉ xác nhận chương trình chạy hết.

### Quy trình kiểm chứng bằng vật mẫu (chưa thực hiện)

1. Chọn vật không nhạy cảm, mặt trên nhiều chi tiết, đo chiều cao bằng thước kẹp (ví dụ
   hộp nhỏ dán giấy báo, cao 5–15 mm).
2. Đặt vật và thẻ đo (đã kiểm 20 mm) trên mặt bàn phẳng có hoa văn; thẻ cách vật vài cm.
3. Chụp bằng máy ảnh gốc, không zoom: thẳng, rồi lệch 15–25°. Lặp ít nhất 5 cặp.
4. Chạy với `--region x0,y0,x1,y1` (mặt trên của vật, theo tỉ lệ ảnh 1) và
   `--reference-height-mm`. `errorMm` là sai số so với thước; chỉ khi đó mới có sai số.
5. Ghi lại mọi cặp, kể cả cặp bị từ chối. Đạt trên vật cứng **không** suy ra đạt trên da.

### Kết quả phân đoạn trên ảnh thật

9 ảnh da người lớn từ Wikimedia Commons (CC0 / CC BY / CC BY-SA), chụp rộng, không có
thẻ đo. Đánh giá bằng mắt, **không có mask chuẩn**, không phải số đo độ chính xác.

| Cách gợi ý | Khoanh dùng được | Lỗi thường gặp |
| --- | --- | --- |
| Tự động | 0/9 | khoanh cả bàn tay/chân, sai chỗ, hoặc rỗng |
| Một điểm bấm | 3/9 | khoanh cả chi |
| Kéo khung | 6/9 | ban lan hoặc mờ: viền chỉ bám theo khung |

Vì vậy `lesion3d-segment/1.2.0` thêm công cụ **Khung** (mặc định) và cảnh báo khi mô
hình không thấy mép (điểm < 0,3 hoặc mask lấp > 90% khung) hay một điểm bấm khoanh
vùng quá rộng. Ngưỡng chọn từ chính bộ ảnh nhỏ này. Cảnh báo không bắt được mọi viền
sai. Ảnh cắt sát tổn thương (như khi tải qua ứng dụng) chưa được đánh giá riêng.
Mô hình dựng từ 7 ảnh trong bộ này đều qua `meshCheck`.

Chạy lại được: `ai/research/segmentation_eval/` (danh sách ảnh, giấy phép, mã băm, gợi ý,
đánh giá bằng mắt, diện tích đã ghi):

```
cd be/ai && AI_REQUIRE_CUDA=false python -m research.segmentation_eval.run --dir /tmp/eval
```

| Chế độ | Viền không dùng được | Trong đó có cảnh báo hoặc rỗng | Cảnh báo nhầm trên viền tốt |
| --- | --- | --- | --- |
| Tự động | 9 | 3 (rỗng) | 0 |
| Một điểm | 6 | 6 | 0 |
| Khung | 3 | 2 | 0 |

Ngưỡng cảnh báo được chọn trên chính 9 ảnh này nên số trên lạc quan hơn thực tế. Người
đánh giá là người lập trình, không phải bác sĩ.
