import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'

import { isDemoMode } from './lib/runtime-mode'
import { authConfigReady, getAuthSecret } from './lib/auth-config'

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
  if (isDemoMode()) return NextResponse.next()
  if (!authConfigReady()) return NextResponse.json({ message: 'MES 인증 설정이 구성되지 않았습니다.' }, { status: 503 })

  // Real Mode: JWT 토큰 검증
  const token = await getToken({
    req,
    secret: getAuthSecret(),
  })

  if (!token || !token.accessToken || (token.authSource === 'legacy' &&
      (typeof token.expiresAt !== 'number' || Date.now() >= token.expiresAt))) {
    const loginUrl = new URL('/login', req.url)
    loginUrl.searchParams.set('callbackUrl', req.url)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico).*)'],
}
