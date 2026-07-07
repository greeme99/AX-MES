import { withAuth } from 'next-auth/middleware'
import { NextResponse } from 'next/server'

/**
 * JWT 세션이 없으면 /login으로 리다이렉트.
 * 매처로 공개 경로(/login, /_next/*, /api/auth/*)는 제외.
 */
export default withAuth(
  function middleware(_req) {
    return NextResponse.next()
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
    pages: {
      signIn: '/login',
    },
  },
)

export const config = {
  matcher: [
    /*
     * 아래 패턴은 제외:
     *  - /login
     *  - /_next/static, /_next/image, /favicon.ico
     *  - /api/auth (NextAuth 자체 API)
     */
    '/((?!login|_next/static|_next/image|favicon\\.ico|api/auth).*)',
  ],
}
