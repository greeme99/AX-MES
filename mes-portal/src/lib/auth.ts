import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'
const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === 'true' || !process.env.NEXT_PUBLIC_API_URL

// NEXTAUTH_URL이 없으면 Vercel 자동 URL 또는 fallback 사용
// VERCEL_URL은 배포별 URL (ax-mes-xxx.vercel.app) 이므로
// 고정 production URL을 우선 사용
if (!process.env.NEXTAUTH_URL) {
  if (process.env.VERCEL_ENV === 'production') {
    process.env.NEXTAUTH_URL = 'https://ax-mes.vercel.app'
  } else if (process.env.VERCEL_URL) {
    process.env.NEXTAUTH_URL = `https://${process.env.VERCEL_URL}`
  } else {
    process.env.NEXTAUTH_URL = 'http://localhost:3000'
  }
}

// ── 데모 계정 (백엔드 없이 동작) ─────────────────────────────
const DEMO_ACCOUNTS: Record<string, { id: string; name: string; email: string; role: string }> = {
  admin:    { id: 'demo-admin',    name: '관리자 (Demo)',  email: 'admin@ax-mes.demo',    role: 'ADMIN' },
  operator: { id: 'demo-operator', name: '작업자 (Demo)',  email: 'operator@ax-mes.demo', role: 'OPERATOR' },
  quality:  { id: 'demo-quality',  name: '품질담당 (Demo)',email: 'quality@ax-mes.demo',  role: 'QUALITY' },
}
const DEMO_PASSWORD = 'admin1234'

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'MES Login',
      credentials: {
        username: { label: '이메일 또는 아이디', type: 'text' },
        password: { label: '비밀번호', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) return null

        // ── Demo Mode: 백엔드 없이 로그인 ─────────────────────
        if (IS_DEMO) {
          const demoUser = DEMO_ACCOUNTS[credentials.username]
          if (demoUser && credentials.password === DEMO_PASSWORD) {
            return {
              id:          demoUser.id,
              name:        demoUser.name,
              email:       demoUser.email,
              image:       null,
              username:    credentials.username,
              roleCode:    demoUser.role,
              roleName:    demoUser.role,
              permissions: ['*'],
              department:  '데모 부서',
              accessToken: 'demo-token',
            }
          }
          return null
        }

        // ── Real Mode: 백엔드 API 인증 ─────────────────────────
        try {
          const res = await fetch(`${API_URL}/api/auth/login`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({
              username: credentials.username,
              password: credentials.password,
            }),
          })

          if (!res.ok) return null

          const body = await res.json()
          const data = body.data ?? body  // ApiResponse 래퍼 대응

          return {
            id:          data.user.id,
            name:        data.user.name,
            email:       data.user.email,
            image:       null,
            username:    data.user.username,
            roleCode:    data.user.role.code,
            roleName:    data.user.role.name,
            permissions: data.user.role.permissions,
            department:  data.user.department,
            accessToken: data.token,
          }
        } catch {
          return null
        }
      },
    }),
  ],

  session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId      = (user as any).id
        token.username    = (user as any).username
        token.roleCode    = (user as any).roleCode
        token.roleName    = (user as any).roleName
        token.permissions = (user as any).permissions
        token.department  = (user as any).department
        token.accessToken = (user as any).accessToken
      }
      return token
    },
    async session({ session, token }) {
      session.user = {
        ...session.user,
        id:          token.userId      as string,
        username:    token.username    as string,
        roleCode:    token.roleCode    as string,
        roleName:    token.roleName    as string,
        permissions: token.permissions as string[],
        department:  token.department  as string | undefined,
        accessToken: token.accessToken as string,
      } as any
      return session
    },
  },

  pages: {
    signIn: '/login',
    error:  '/login',
  },

  secret: process.env.NEXTAUTH_SECRET ?? 'AX-MES-DEMO-SECRET-KEY-2026-FIXED',

  // debug: process.env.NODE_ENV === 'development',
}
