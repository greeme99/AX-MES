import NextAuth from 'next-auth'
import { authOptions } from '@/lib/auth'

// Edge Runtime: Vercel Hobby 플랜 서버리스 함수 제한 제외
export const runtime = 'nodejs'

const handler = NextAuth(authOptions)
export { handler as GET, handler as POST }
