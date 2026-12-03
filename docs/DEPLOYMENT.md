
```sh
cd ~/BE_Y_Te/BeCrm
git pull --ff-only origin main
./scripts/deploy-prod.sh
```

```sh
cd /workspace/dermahealth/backend
chmod +x scripts/deploy-prod.sh
./scripts/deploy-prod.sh
```

Sau khi server pull và rebuild API, `/api/docs` và `/api/docs/openapi.json` tự
hiển thị version mới. Không cần thay link và không đổi business route `/api/v1`.

## 5. Kiểm tra sau deploy

```sh
docker compose \
  --env-file .env.production \
  -f docker-compose.prod.yml \
  ps

docker compose \
  --env-file .env.production \
  -f docker-compose.prod.yml \
  logs --tail=200 api

curl -i http://127.0.0.1:43000/health/live
curl -s http://127.0.0.1:43000/api/docs/openapi.json | jq '.info.version'

curl -sSI http://127.0.0.1:43000/api/docs/swagger-ui-init.js \
  | grep -iE 'cache-control|pragma|expires'

curl -sSI http://127.0.0.1:43000/api/docs/openapi.json \
  | grep -iE 'cache-control|pragma|expires'

docker inspect \
  --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' \
  dermahealth-api

docker inspect \
  --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' \
  dermahealth-ai

docker exec dermahealth-ai python -c \
  "import torch; print(torch.cuda.is_available(), torch.cuda.get_device_name(0))"
```

Nếu user chưa có quyền Docker, thêm `sudo` trước `docker compose` trong các lệnh
kiểm tra.

Ảnh/tài liệu upload được lưu trong volume `dermahealth_object_storage` khi
production chưa cấu hình S3. Volume này tồn tại qua recreate/redeploy container
nhưng phải được đưa vào lịch backup cùng PostgreSQL. Kiểm tra volume:

```sh
docker volume inspect dermahealth_dermahealth_object_storage
```

## 6. Nginx

Nginx phải proxy domain public tới API mới tại `127.0.0.1:43000`, không phải
backend cũ ở port `3000`. Cài toàn bộ virtual host trong
`nginx/dermahealth.host.conf.example`; không chỉ copy riêng block `/api`, vì
block này còn chịu trách nhiệm redirect HTTPS, TLS 1.2+, security headers cho
SPA và 404 thật cho dotfile/file không tồn tại:

```sh
sudo nginx -T 2>&1 | grep -nE '127\.0\.0\.1:(3000|43000)'
sudo nginx -t
sudo systemctl reload nginx
```

Kiểm tra bắt buộc sau reload:

```sh
curl -sSI http://dermahealth.fitdnu.id.vn/login | grep -iE 'HTTP/|location:'
curl -sSI https://dermahealth.fitdnu.id.vn/login \
  | grep -iE 'strict-transport|content-security|x-frame|x-content-type|referrer-policy|permissions-policy'
curl -sSI https://dermahealth.fitdnu.id.vn/.env | head -n 1
openssl s_client -connect dermahealth.fitdnu.id.vn:443 -tls1_1 </dev/null
```

Kỳ vọng lần lượt: HTTP trả `308` sang cùng URL HTTPS; HTML có đủ header; `.env`
trả `404`; bắt tay TLS 1.1 thất bại.

Cloudflare là một lớp độc lập, source code không thể tự đổi cấu hình edge. Trong
SSL/TLS → Edge Certificates phải bật **Always Use HTTPS** và đặt **Minimum TLS
Version = TLS 1.2**. Origin Nginx vẫn giữ redirect/TLS policy để không phụ thuộc
duy nhất vào Cloudflare.

Swagger production:

```text
https://dermahealth.fitdnu.id.vn/api/docs
```

OpenAPI JSON production:

```text
https://dermahealth.fitdnu.id.vn/api/docs/openapi.json
```

## 7. Xóa database và dựng lại hoàn toàn

Cảnh báo: thao tác này xóa vĩnh viễn PostgreSQL, Redis và toàn bộ ảnh/tài liệu
upload trong volume của project `dermahealth`.

```sh
cd ~/BE_Y_Te/BeCrm

docker compose \
  --env-file .env.production \
  -f docker-compose.prod.yml \
  down --volumes --remove-orphans --rmi local

./scripts/deploy-prod.sh --no-cache
```

Nếu user chưa có quyền Docker, thêm `sudo` trước lệnh `docker compose`.
