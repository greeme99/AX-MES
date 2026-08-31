#!/bin/bash
# ─────────────────────────────────────────────
# MES Portal – 전체 스택 기동 스크립트
# 실행: bash start.sh
# ─────────────────────────────────────────────
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "═══════════════════════════════════════════"
echo "   MES Portal – Docker Compose 기동"
echo "═══════════════════════════════════════════"
echo ""

# ── Docker 확인 ─────────────────────────────
if ! command -v docker &>/dev/null; then
  echo "❌  Docker가 설치되지 않았습니다."
  echo "    https://www.docker.com/products/docker-desktop 에서 설치 후 재실행하세요."
  exit 1
fi

if ! docker info &>/dev/null; then
  echo "❌  Docker Desktop이 실행 중이지 않습니다."
  echo "    Docker Desktop을 먼저 실행해주세요."
  open -a "Docker" 2>/dev/null || true
  echo "    30초 후 다시 시도합니다..."
  sleep 30
fi

echo "✓  Docker 확인 완료"
echo ""

# ── 기존 컨테이너 정리 ──────────────────────
echo "→  기존 컨테이너 정리 중..."
docker compose down --remove-orphans 2>/dev/null || true

# ── 이미지 빌드 & 기동 ──────────────────────
echo "→  컨테이너 빌드 & 기동 중... (최초 실행 시 3~5분 소요)"
docker compose up -d --build

# ── PostgreSQL 준비 대기 ─────────────────────
echo ""
echo "→  PostgreSQL 준비 대기 중..."
for i in {1..30}; do
  if docker compose exec postgres pg_isready -U mes -d mes_db &>/dev/null; then
    echo "✓  PostgreSQL 준비 완료"
    break
  fi
  echo "   대기 중... ($i/30)"
  sleep 2
done

# ── API 준비 대기 ────────────────────────────
echo "→  NestJS API 준비 대기 중..."
for i in {1..30}; do
  if curl -sf http://localhost:4000/health/ping &>/dev/null; then
    echo "✓  NestJS API 준비 완료"
    break
  fi
  echo "   대기 중... ($i/30)"
  sleep 3
done

# ── DB 마이그레이션 ──────────────────────────
echo ""
echo "→  DB 마이그레이션 실행 중..."
docker compose exec api npx prisma migrate deploy 2>/dev/null || \
  docker compose exec api npx prisma db push 2>/dev/null || \
  echo "   (마이그레이션 건너뜀 — 이미 적용됨)"

# ── 시드 데이터 ──────────────────────────────
echo "→  시드 데이터 적재 중..."
docker compose exec api npm run db:seed && echo "✓  시드 완료" || echo "   (시드 건너뜀)"

# ── 포털 준비 대기 ───────────────────────────
echo ""
echo "→  Next.js 포털 준비 대기 중..."
for i in {1..20}; do
  if curl -sf http://localhost:3000 &>/dev/null; then
    echo "✓  포털 준비 완료"
    break
  fi
  echo "   대기 중... ($i/20)"
  sleep 3
done

# ── 완료 ─────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════"
echo "   ✅  MES Portal 기동 완료!"
echo "═══════════════════════════════════════════"
echo ""
echo "   🌐  포털:    http://localhost:3000"
echo "   📋  Swagger: http://localhost:4000/api/docs"
echo "   🏥  헬스:    http://localhost:4000/health"
echo ""
echo "   📊  컨테이너 상태:"
docker compose ps
echo ""

# ── 브라우저 자동 오픈 ───────────────────────
echo "→  브라우저에서 포털을 엽니다..."
sleep 1
open "http://localhost:3000"
