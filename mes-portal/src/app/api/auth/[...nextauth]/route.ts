import NextAuth from 'next-auth'
import { authOptions } from '@/lib/auth'
import { authConfigReady } from '@/lib/auth-config'

// Edge Runtime: Vercel Hobby 플랜 서버리스 함수 제한 제외
export const runtime = 'nodejs'

const handler = NextAuth(authOptions)
const guarded: typeof handler = (...args: Parameters<typeof handler>) => {
  if (!authConfigReady()) return Response.json({ message: 'MES 인증 설정이 구성되지 않았습니다.' }, { status: 503 })
  return handler(...args)
}
export { guarded as GET, guarded as POST }
