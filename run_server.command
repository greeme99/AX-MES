#!/bin/bash
# ─────────────────────────────────────────────
# MES Portal – 로컬 검증용 원클릭 기동 스크립트 (더블클릭 실행)
# DB 확인 → prisma push/generate → 시드(빈 DB 자동) → API + 포털 기동 → 브라우저
# 종료: 이 터미널에서 Ctrl+C (API/포털 함께 종료)
# ─────────────────────────────────────────────
# set -e 사용 안 함 — 중간 단계 실패로 전체 중단되지 않도록 명시적 오류 처리

# ═══════════ 서버 주소 설정 (여기만 수정하면 전체 반영) ═══════════
HOST_ADDR="localhost"        # 외부 접속 허용 시 IP로 변경 (예: 192.168.0.10)
PORTAL_PORT=3000             # Next.js 포털
API_PORT=4000                # NestJS API
DB_NAME="mes_db"
DB_USER="mes"
DB_PASS="mes1234"
DB_PORT=5432
AUTO_OPEN=1                  # 1: 기동 후 브라우저 자동 오픈, 0: 안 함
AUTO_SEED_IF_EMPTY=1         # 1: DB 비어있으면 시드 자동 적재
# ══════════════════════════════════════════════════════════════

PORTAL_URL="http://${HOST_ADDR}:${PORTAL_PORT}"
API_URL="http://${HOST_ADDR}:${API_PORT}"
DATABASE_URL="postgresql://${DB_USER}:${DB_PASS}@localhost:${DB_PORT}/${DB_NAME}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"
mkdir -p logs

echo "═══════════════════════════════════════════"
echo "   MES Portal – 로컬 검증 기동"
echo "   포털 ${PORTAL_URL} · API ${API_URL}"
echo "═══════════════════════════════════════════"
echo ""

# ── 1. PostgreSQL 확인/기동 ─────────────────────
PG_BIN="/opt/homebrew/opt/postgresql@16/bin"
[ -d "$PG_BIN" ] || PG_BIN="/usr/local/opt/postgresql@16/bin"   # Intel Mac
export PATH="$PG_BIN:$PATH"

if ! pg_isready -q 2>/dev/null; then
  echo "→  PostgreSQL 시작 중..."
  brew services start postgresql@16 >/dev/null 2>&1 || true
  for i in {1..10}; do
    pg_isready -q 2>/dev/null && break
    sleep 2
  done
fi
if pg_isready -q 2>/dev/null; then
  echo "✓  PostgreSQL 실행 중"
else
  echo "❌  PostgreSQL 기동 실패 — 최초 1회는 bash setup-local-db.sh 를 먼저 실행하세요."
  exit 1
fi

# ── 2. 환경변수 자동 생성 (설정 블록 값 반영) ────
# api/.env — 없을 때만 생성 (수동 수정 보존)
if [ ! -f "$SCRIPT_DIR/api/.env" ]; then
  echo "→  api/.env 생성 중..."
  cat > "$SCRIPT_DIR/api/.env" << EOF
DATABASE_URL="${DATABASE_URL}"
NODE_ENV=development
PORT=${API_PORT}
FRONTEND_URL=${PORTAL_URL}
JWT_SECRET=MES_JWT_SECRET_CHANGE_IN_PROD
EOF
fi

# mes-portal/.env.local — 없을 때만 생성
if [ ! -f "$SCRIPT_DIR/mes-portal/.env.local" ]; then
  echo "→  mes-portal/.env.local 생성 중..."
  NEXTAUTH_SECRET=$(openssl rand -base64 32 2>/dev/null || echo "mes-portal-dev-secret-change-me")
  cat > "$SCRIPT_DIR/mes-portal/.env.local" << EOF
NEXTAUTH_URL=${PORTAL_URL}
NEXTAUTH_SECRET=${NEXTAUTH_SECRET}
NEXT_PUBLIC_API_URL=${API_URL}
EOF
fi
echo "✓  환경변수 확인 (api/.env · mes-portal/.env.local)"

# ── 3. 의존성 확인 ─────────────────────────────
[ -d "$SCRIPT_DIR/api/node_modules" ]        || (echo "→  api npm install..." && cd "$SCRIPT_DIR/api" && npm install)
[ -d "$SCRIPT_DIR/mes-portal/node_modules" ] || (echo "→  mes-portal npm install..." && cd "$SCRIPT_DIR/mes-portal" && npm install)
echo "✓  의존성 확인"

# ── 4. Prisma 스키마 반영 + 클라이언트 생성 ─────
echo "→  prisma db push + generate..."
cd "$SCRIPT_DIR/api"
if ! npx prisma db push > /tmp/prisma-push.log 2>&1; then
  echo "❌  prisma db push 실패 — 로그:"
  tail -10 /tmp/prisma-push.log
  echo "   DATABASE_URL(${DATABASE_URL}) 및 PostgreSQL 상태를 확인하세요."
  exit 1
fi
tail -2 /tmp/prisma-push.log
if ! npx prisma generate > /tmp/prisma-gen.log 2>&1; then
  echo "❌  prisma generate 실패 — 로그:"
  tail -10 /tmp/prisma-gen.log
  exit 1
fi
echo "✓  Prisma 반영 완료"

# ── 5. 시드 (빈 DB 자동 적재 / 그 외 선택) ───────
WO_COUNT=$(psql "$DB_NAME" -tAc 'SELECT COUNT(*) FROM "WorkOrder"' 2>/dev/null || echo "0")
if [ "${AUTO_SEED_IF_EMPTY}" -eq 1 ] && [ "${WO_COUNT:-0}" -eq 0 ] 2>/dev/null; then
  echo "→  DB 비어있음 감지 → 샘플 시드 자동 적재 (날짜는 오늘 기준으로 시프트)..."
  npm run db:seed-sample || echo "⚠  시드 실패 — 서버는 계속 기동합니다 (수동: cd api && npm run db:seed-sample)"
  echo "✓  시드 단계 완료"
else
  read -t 10 -p "샘플 시드 재적재? 기존 데이터 삭제됨 (y/N, 10초 후 건너뜀): " RESEED || true
  echo ""
  if [[ "$RESEED" == "y" || "$RESEED" == "Y" ]]; then
    echo "→  seed-sample 적재 중..."
    npm run db:seed-sample || echo "⚠  시드 실패 — 서버는 계속 기동합니다"
    echo "✓  시드 단계 완료"
  else
    echo "✓  시드 건너뜀 (현재 WO ${WO_COUNT}건)"
  fi
fi

# ── 6. 포트 정리 + 종료 트랩 선등록 ─────────────
# (중간에 Ctrl+C 해도 백그라운드 서버가 고아로 남지 않도록 서버 기동 전에 등록)
API_PID=""
WEB_PID=""
cleanup() {
  echo ""
  echo "→  서버 종료 중..."
  [ -n "$API_PID" ] && kill "$API_PID" 2>/dev/null
  [ -n "$WEB_PID" ] && kill "$WEB_PID" 2>/dev/null
  lsof -ti:${API_PORT}    | xargs kill -9 2>/dev/null
  lsof -ti:${PORTAL_PORT} | xargs kill -9 2>/dev/null
  echo "✓  종료 완료"
  exit 0
}
trap cleanup INT TERM

lsof -ti:${API_PORT}    | xargs kill -9 2>/dev/null
lsof -ti:${PORTAL_PORT} | xargs kill -9 2>/dev/null
sleep 1

# ── 7. NestJS API 기동 (백그라운드) ─────────────
echo "→  NestJS API 기동 중 (포트 ${API_PORT})..."
cd "$SCRIPT_DIR/api"
PORT=${API_PORT} npm run start:dev > "$SCRIPT_DIR/logs/api.log" 2>&1 &
API_PID=$!

for i in {1..30}; do
  if curl -sf "${API_URL}/health/ping" >/dev/null 2>&1 || curl -sf "${API_URL}/api/items" >/dev/null 2>&1; then
    echo "✓  API 준비 완료 (${API_URL})"
    break
  fi
  [ $i -eq 30 ] && echo "⚠  API 응답 없음 — logs/api.log 확인"
  sleep 2
done

# ── 8. Next.js 포털 기동 (백그라운드) ───────────
# stale 청크 방지 — .next 캐시 정리 후 기동 (ChunkLoadError 재발 방지)
if [ -d "$SCRIPT_DIR/mes-portal/.next" ]; then
  echo "→  .next 빌드 캐시 정리 중..."
  rm -rf "$SCRIPT_DIR/mes-portal/.next"
fi
echo "→  Next.js 포털 기동 중 (포트 ${PORTAL_PORT}, 첫 컴파일 10~30초)..."
cd "$SCRIPT_DIR/mes-portal"
npm run dev -- --port ${PORTAL_PORT} > "$SCRIPT_DIR/logs/web.log" 2>&1 &
WEB_PID=$!

PORTAL_READY=0
for i in {1..20}; do
  if curl -sf "${PORTAL_URL}" >/dev/null 2>&1; then
    echo "✓  포털 준비 완료 (${PORTAL_URL})"
    PORTAL_READY=1
    break
  fi
  sleep 3
done
if [ "$PORTAL_READY" -eq 0 ]; then
  echo "⚠  포털 응답 없음 — web.log 마지막 20줄:"
  tail -20 "$SCRIPT_DIR/logs/web.log"
fi

# ── 9. 완료 + 브라우저 ─────────────────────────
echo ""
echo "═══════════════════════════════════════════"
echo "   ✅  기동 완료"
echo "═══════════════════════════════════════════"
echo "   🌐  포털:    ${PORTAL_URL}"
echo "   📋  Swagger: ${API_URL}/api/docs"
echo "   🏥  헬스:    ${API_URL}/health"
echo "   📄  로그:    logs/api.log · logs/web.log"
echo ""
echo "   종료: 이 창에서 Ctrl+C"
echo ""
if [ "${AUTO_OPEN}" -eq 1 ]; then
  open "${PORTAL_URL}"
fi

# ── 10. 로그 실시간 표시하며 대기 (종료 트랩은 6단계에서 등록됨) ──
tail -f "$SCRIPT_DIR/logs/api.log" "$SCRIPT_DIR/logs/web.log"
