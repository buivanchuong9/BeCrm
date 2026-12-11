#!/usr/bin/env sh
# Deploy backend DermaHealth bang PM2, chay bang user thuong (KHONG can sudo/Docker).
# Thay the ban deploy-prod.sh dung Docker Compose cu.
#
# Chay (trong thu muc backend):   ./scripts/deploy-prod.sh
#
# Bien tuy chon:
#   ENV_FILE        file env (mac dinh: .env.production, neu khong co thi .env)
#   APP_NAME        tien trinh PM2 cua API (mac dinh: dermahealth-api)
#   AI_APP_NAME     tien trinh PM2 cua AI (mac dinh: dermahealth-ai)
#   RESTART_AI=1    restart ca dich vu AI (kem kiem tra GPU va file model)
#   RESTART_ASR=1   cap nhat code va restart Qwen ASR (phai cai san, xem ai/qwen-asr/README.md;
#                   khong cap nhat thu vien hay model)
#   ASR_DIR         noi cai Qwen ASR (mac dinh: /workspace/ai-services/qwen-asr)
#   NODE_BIN_DIR    thu muc bin cua Node 22 (mac dinh: nvm v22.23.5 tren server)
#   PM2_HOME        thu muc PM2 (mac dinh: /workspace/.pm2)
#   BACKUP_DIR      noi luu backup DB (mac dinh: ~/db-backups)
#   PG_DUMP         duong dan pg_dump neu khong tu tim thay
#   HEALTH_URL      URL kiem tra suc khoe API sau khi restart (khong bat buoc)
#   ALLOW_DIRTY=1   cho phep deploy khi working tree co thay doi chua commit
#   ALLOW_REMOTE_DB=1  cho phep DATABASE_URL khong tro ve localhost
#
# TUYET DOI khong chay db:seed:demo* tren production.

set -eu

case "${1:-}" in
  ""|--no-cache) ;;  # --no-cache giu lai cho tuong thich, bo qua (npm ci luon cai sach)
  *) echo "Usage: $0 [--no-cache]" >&2; exit 2 ;;
esac

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

NODE_BIN_DIR=${NODE_BIN_DIR:-/workspace/.nvm/versions/node/v22.23.5/bin}
PM2_HOME=${PM2_HOME:-/workspace/.pm2}
APP_NAME=${APP_NAME:-dermahealth-api}
AI_APP_NAME=${AI_APP_NAME:-dermahealth-ai}
ASR_APP_NAME=${ASR_APP_NAME:-qwen-asr}
ASR_DIR=${ASR_DIR:-/workspace/ai-services/qwen-asr}
BACKUP_DIR=${BACKUP_DIR:-"$HOME/db-backups"}
HEALTH_URL=${HEALTH_URL:-}
export PATH="$NODE_BIN_DIR:$PATH"
export PM2_HOME

umask 077

fail() { echo "ERROR: $*" >&2; exit 1; }
step() { echo; echo "==> $*"; }

PM2_JS="$NODE_BIN_DIR/../lib/node_modules/pm2/bin/pm2"
pm2c() {
  if command -v pm2 >/dev/null 2>&1; then
    pm2 "$@"
  else
    node "$PM2_JS" "$@"
  fi
}

rollback_hint() {
  echo "ERROR: $APP_NAME khong on dinh sau deploy." >&2
  pm2c logs "$APP_NAME" --lines 40 --nostream >&2 || true
  cat >&2 <<EOF

Quay lai code cu:   rm -rf dist && mv dist.prev dist && pm2 restart $APP_NAME
Migration da chay KHONG tu hoan tac. Neu schema moi lam ban cu loi,
khoi phuc DB tu: $BACKUP_FILE (dung pg_restore, doc huong dan truoc khi chay).
EOF
  exit 1
}

# ---------------------------------------------------------------- kiem tra
step "Kiem tra moi truong"

node_major=$(node -p 'process.versions.node.split(".")[0]')
[ "$node_major" = "22" ] || fail "Can Node 22 (package.json engines), dang la $(node -v)."

if ! command -v pm2 >/dev/null 2>&1 && [ ! -f "$PM2_JS" ]; then
  fail "Khong tim thay pm2 (thu dat NODE_BIN_DIR dung thu muc Node 22)."
fi
pm2c describe "$APP_NAME" >/dev/null 2>&1 || fail "PM2 khong co tien trinh '$APP_NAME'."

if [ -z "${ENV_FILE:-}" ]; then
  if [ -f "$ROOT_DIR/.env.production" ]; then
    ENV_FILE="$ROOT_DIR/.env.production"
  elif [ -f "$ROOT_DIR/.env" ]; then
    ENV_FILE="$ROOT_DIR/.env"
  else
    fail "Khong thay .env.production hoac .env (hoac dat ENV_FILE)."
  fi
fi
[ -s "$ENV_FILE" ] || fail "File env rong hoac khong ton tai: $ENV_FILE"

perm=$(stat -c %a "$ENV_FILE" 2>/dev/null || echo "?")
if [ "$perm" != "600" ]; then
  echo "CANH BAO: $ENV_FILE co quyen $perm, nen la 600 (chmod 600 \"$ENV_FILE\")." >&2
fi

if ! grep -q '^AI_API_KEY=.' "$ENV_FILE"; then
  echo "CANH BAO: khong thay AI_API_KEY trong $ENV_FILE (tao bang: openssl rand -hex 32)." >&2
fi

DB_URL=$(grep -m1 '^DATABASE_URL=' "$ENV_FILE" | cut -d= -f2- | sed -e "s/^[\"']//" -e "s/[\"']\$//")
[ -n "$DB_URL" ] || fail "Khong doc duoc DATABASE_URL trong $ENV_FILE."

if [ "${ALLOW_REMOTE_DB:-0}" != "1" ]; then
  case "$DB_URL" in
    *@127.0.0.1:*|*@localhost:*) ;;
    *) fail "DATABASE_URL khong tro ve 127.0.0.1/localhost; dung de tranh migrate nham DB (ALLOW_REMOTE_DB=1 de bo qua)." ;;
  esac
fi

step "Kiem tra Git"
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "Thu muc nay khong nam trong Git repo."
if [ -n "$(git status --porcelain -- .)" ] && [ "${ALLOW_DIRTY:-0}" != "1" ]; then
  git status --short -- . >&2
  fail "Working tree co thay doi chua commit hoac file la. Chi deploy tu commit sach (ALLOW_DIRTY=1 de bo qua)."
fi
echo "Commit: $(git log -1 --format='%h %s')"

if [ "${RESTART_AI:-0}" = "1" ]; then
  step "Kiem tra GPU va model truoc khi restart AI"
  command -v nvidia-smi >/dev/null 2>&1 || fail "Khong co nvidia-smi."
  nvidia-smi --query-gpu=name,driver_version --format=csv,noheader >/dev/null 2>&1 \
    || fail "GPU/driver khong khoe; khong restart AI (khong chap nhan chay CPU)."
  [ -s "$ROOT_DIR/ai/model/train_combine_ensemble.pth" ] || fail "Thieu checkpoint ai/model/train_combine_ensemble.pth."
  for f in vocab.txt bpe.codes; do
    [ -s "$ROOT_DIR/ai/model/phobert-tokenizer/$f" ] || fail "Thieu tokenizer ai/model/phobert-tokenizer/$f."
  done
  pm2c describe "$AI_APP_NAME" >/dev/null 2>&1 || fail "PM2 khong co tien trinh '$AI_APP_NAME'."
fi

if [ "${RESTART_ASR:-0}" = "1" ]; then
  step "Kiem tra Qwen ASR"
  [ -x "$ASR_DIR/start.sh" ] && [ -x "$ASR_DIR/env/bin/python" ] \
    || fail "Qwen ASR chua cai o $ASR_DIR (xem ai/qwen-asr/README.md)."
  pm2c describe "$ASR_APP_NAME" >/dev/null 2>&1 || fail "PM2 khong co tien trinh '$ASR_APP_NAME'."
fi

# ---------------------------------------------------------------- chuan bi
step "Cai dependency tu lockfile"
npm ci --include=dev  # server co the dat NODE_ENV=production; build can tsc, nest
npm run db:generate

step "Kiem tra kieu (typecheck)"
npm run typecheck

# ---------------------------------------------------------------- backup DB
step "Backup database"
PG_DUMP=${PG_DUMP:-}
if [ -z "$PG_DUMP" ]; then
  if command -v pg_dump >/dev/null 2>&1; then
    PG_DUMP=pg_dump
  elif [ -x /workspace/.micromamba/envs/derma-postgres/bin/pg_dump ]; then
    PG_DUMP=/workspace/.micromamba/envs/derma-postgres/bin/pg_dump
  else
    fail "Khong tim thay pg_dump (dat PG_DUMP=/duong/dan/pg_dump)."
  fi
fi
mkdir -p "$BACKUP_DIR"
BACKUP_FILE="$BACKUP_DIR/dermahealth-$(date +%Y%m%d-%H%M%S).dump"
# Prisma them ?schema=... vao URL, pg_dump khong chap nhan nen cat bo query string.
if ! "$PG_DUMP" "${DB_URL%%\?*}" -Fc -f "$BACKUP_FILE"; then
  rm -f "$BACKUP_FILE"
  fail "Backup loi. Dung lai, chua thay doi gi tren he thong."
fi
[ -s "$BACKUP_FILE" ] || fail "File backup rong: $BACKUP_FILE"
echo "Backup: $BACKUP_FILE"

# ---------------------------------------------------------------- build
step "Giu ban dist hien tai de quay lai"
rm -rf dist.prev
if [ -d dist ]; then
  cp -a dist dist.prev
fi

step "Build"
npm run build
[ -s dist/main.js ] || fail "Build khong tao dist/main.js."

# ---------------------------------------------------------------- migrate
step "Chay migration (prisma migrate deploy, chi tien, khong tu hoan tac)"
DATABASE_URL="$DB_URL" npm run db:migrate

# ---------------------------------------------------------------- AI (tuy chon)
if [ "${RESTART_AI:-0}" = "1" ]; then
  step "Khoi dong lai $AI_APP_NAME"
  pm2c restart "$AI_APP_NAME" --update-env
  sleep 20
  if ! pm2c describe "$AI_APP_NAME" | grep -i status | grep -q online; then
    pm2c logs "$AI_APP_NAME" --lines 40 --nostream >&2 || true
    fail "$AI_APP_NAME khong online. Dung truoc khi restart API. Kiem tra nvidia-smi va log."
  fi
  echo "AI online. Kiem tra bang nvidia-smi rang tien trinh AI dang dung GPU."
fi

# ---------------------------------------------------------------- restart API
step "Khoi dong lai $APP_NAME (PM2 fork mode: co gian doan ngan)"
pm2c restart "$APP_NAME" --update-env
sleep 15

if [ -n "$HEALTH_URL" ]; then
  command -v curl >/dev/null 2>&1 || fail "HEALTH_URL duoc dat nhung may khong co curl."
  ok=0
  i=0
  while [ "$i" -lt 20 ]; do
    if curl -fsS -o /dev/null "$HEALTH_URL"; then
      ok=1
      break
    fi
    i=$((i + 1))
    sleep 3
  done
  [ "$ok" -eq 1 ] || rollback_hint
fi

pm2c describe "$APP_NAME" | grep -i status | grep -q online || rollback_hint

# ---------------------------------------------------------------- Qwen ASR (tuy chon)
# Chay sau API: ASR loi thi API van da deploy xong.
if [ "${RESTART_ASR:-0}" = "1" ]; then
  step "Cap nhat va khoi dong lai $ASR_APP_NAME"
  rm -rf "$ASR_DIR/app" "$ASR_DIR/scripts"
  cp -R "$ROOT_DIR/ai/qwen-asr/app" "$ROOT_DIR/ai/qwen-asr/scripts" "$ASR_DIR/"
  pm2c restart "$ASR_APP_NAME"
  asr_token=$(grep -m1 '^API_TOKEN=' "$ASR_DIR/.env" | cut -d= -f2-)
  asr_ok=0
  i=0
  while [ "$i" -lt 40 ]; do
    if curl -fsS -o /dev/null -H "Authorization: Bearer $asr_token" http://127.0.0.1:8010/health/model 2>/dev/null; then
      asr_ok=1
      break
    fi
    i=$((i + 1))
    sleep 3
  done
  [ "$asr_ok" -eq 1 ] || fail "$ASR_APP_NAME chua san sang sau 2 phut. API da deploy xong. Xem: pm2 logs $ASR_APP_NAME"
  echo "ASR san sang."
fi

step "Hoan tat"
echo "Commit dang chay: $(git rev-parse --short HEAD)"
echo "Backup DB: $BACKUP_FILE"
pm2c status