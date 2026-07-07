#!/bin/bash
# ─────────────────────────────────────────────
# MES Portal – 로컬 PostgreSQL 셋업 (Homebrew)
# 실행: bash setup-local-db.sh
# ─────────────────────────────────────────────
set -e

echo "═══════════════════════════════════════════"
echo "   MES Portal – PostgreSQL 셋업 (Homebrew)"
echo "═══════════════════════════════════════════"
echo ""

# ── Homebrew 확인 ──────────────────────────────
if ! command -v brew &>/dev/null; then
  echo "❌  Homebrew가 설치되지 않았습니다."
  echo "    /bin/bash -c \"\$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)\""
  exit 1
fi
echo "✓  Homebrew 확인"

# ── PostgreSQL 설치 ────────────────────────────
if brew list postgresql@16 &>/dev/null; then
  echo "✓  PostgreSQL@16 이미 설치됨"
else
  echo "→  PostgreSQL@16 설치 중... (2~3분 소요)"
  brew install postgresql@16
  echo "✓  PostgreSQL@16 설치 완료"
fi

# ── PATH 설정 ──────────────────────────────────
PG_BIN="/opt/homebrew/opt/postgresql@16/bin"
if [ ! -d "$PG_BIN" ]; then
  PG_BIN="/usr/local/opt/postgresql@16/bin"   # Intel Mac fallback
fi
export PATH="$PG_BIN:$PATH"

# ── 서비스 시작 ────────────────────────────────
echo "→  PostgreSQL 서비스 시작 중..."
brew services start postgresql@16
sleep 3

# 실행 확인
for i in {1..10}; do
  if pg_isready -q; then
    echo "✓  PostgreSQL 실행 중"
    break
  fi
  sleep 2
done

# ── DB & 유저 생성 ─────────────────────────────
echo "→  DB 및 유저 생성 중..."

# mes 유저 생성 (이미 있으면 무시)
psql postgres -tc "SELECT 1 FROM pg_user WHERE usename='mes'" | grep -q 1 || \
  psql postgres -c "CREATE USER mes WITH PASSWORD 'mes1234';"

# mes_db 생성 (이미 있으면 무시)
psql postgres -tc "SELECT 1 FROM pg_database WHERE datname='mes_db'" | grep -q 1 || \
  createdb -O mes mes_db

# 권한 부여
psql postgres -c "GRANT ALL PRIVILEGES ON DATABASE mes_db TO mes;" 2>/dev/null || true
psql mes_db -c "GRANT ALL ON SCHEMA public TO mes;" 2>/dev/null || true
echo "✓  DB 준비 완료 (mes_db / user: mes / pw: mes1234)"

# ── .env 파일 생성 ─────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/api/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "→  api/.env 생성 중..."
  cat > "$ENV_FILE" << 'EOF'
DATABASE_URL="postgresql://mes:mes1234@localhost:5432/mes_db"
NODE_ENV=development
PORT=4000
FRONTEND_URL=http://localhost:3000
EOF
  echo "✓  api/.env 생성 완료"
else
  echo "✓  api/.env 이미 존재"
fi

# ── Prisma 마이그레이션 ────────────────────────
echo ""
echo "→  Prisma DB 푸시 중..."
cd "$SCRIPT_DIR/api"
npx prisma db push --accept-data-loss 2>&1 | tail -5
echo "✓  스키마 적용 완료"

# ── 시드 데이터 ────────────────────────────────
echo "→  시드 데이터 적재 중..."
npm run db:seed
echo "✓  시드 완료"

# ── 완료 ───────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════"
echo "   ✅  DB 셋업 완료!"
echo "═══════════════════════════════════════════"
echo ""
echo "   이제 NestJS API를 시작하세요:"
echo "   cd api && npm run start:dev"
echo ""
echo "   포털은 이미 실행 중: http://localhost:3000"
echo "   API 문서: http://localhost:4000/api/docs"
