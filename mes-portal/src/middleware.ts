import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'

const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === 'true'

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // 공개 경로는 항상 통과
  const isPublic =
    pathname.startsWith('/login') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/favicon')

  if (isPublic) return NextResponse.next()

  // Demo Mode: 미들웨어 인증 우회 — NextAuth 쿠키 검증 없이 통과
  if (IS_DEMO) return NextResponse.next()

  // Real Mode: JWT 토큰 검증
  const token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET ?? 'AX-MES-DEMO-SECRET-KEY-2026-FIXED',
  })

  if (!token) {
    const loginUrl = new URL('/login', req.url)
    loginUrl.searchParams.set('callbackUrl', req.url)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico).*)'],
}
