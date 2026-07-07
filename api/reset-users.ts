/**
 * 사용자 초기화 스크립트 — 관리자 계정 재등록 시 사용
 * 실행: cd api && npx ts-node reset-users.ts
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const count = await prisma.user.count()
  console.log(`현재 사용자 수: ${count}`)

  if (count === 0) {
    console.log('이미 사용자가 없습니다. /login 페이지에서 바로 관리자 계정 생성 가능합니다.')
    return
  }

  await prisma.user.deleteMany({})
  console.log(`✅ 사용자 ${count}명 삭제 완료`)
  console.log('   /login → 초기 설정 탭에서 관리자 계정을 새로 만드세요.')
}

main()
  .catch(e => { console.error('오류:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
