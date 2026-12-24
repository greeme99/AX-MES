import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import KeycloakProvider from 'next-auth/providers/keycloak'
import { isDemoMode } from './runtime-mode'
import { authConfigReady, getAuthSecret } from './auth-config'
import { toLegacyRoleCode, mapRolesToPermissions, MES_ROLE_PERMISSIONS, type AxRole } from '@ax/auth'

const API_URL = process.env.NEXT_PUBLIC_API_URL
const IS_DEMO = isDemoMode()

// ── Keycloak SSO (WP2-b 3단계 — 08_IAM 설계서) ────────────────
const KEYCLOAK_ISSUER = process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8081/realms/ax-enterprise'

/** JWT payload 파싱 (표시·매핑용 — 서명 검증은 next-auth의 id_token 검증과 백엔드 JWKS Guard가 수행) */
function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
  } catch {
    return {}
  }
}

/** Keycloak refresh_token으로 access_token 갱신 (만료 15분 대응) */
async function refreshKeycloakToken(refreshToken: string) {
  const res = await fetch(`${KEYCLOAK_ISSUER}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: 'ax-mes-web',
      refresh_token: refreshToken,
    }),
  })
  if (!res.ok) throw new Error('refresh failed')
  return res.json() as Promise<{ access_token: string; refresh_token: string; expires_in: number }>
}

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
        if (!credentials?.username || !credentials?.password || !authConfigReady()) return null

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

        // ── Real Mode: legacy login only when explicitly enabled.
        if (!API_URL || process.env.NEXT_PUBLIC_LEGACY_LOGIN !== 'true') return null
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
          if (typeof data.token !== 'string' || !data.token) return null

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

    // ── Keycloak SSO (public client + PKCE — realm: ax-enterprise) ──
    KeycloakProvider({
      clientId: 'ax-mes-web',
      clientSecret: '', // public client — token_endpoint_auth_method: none
      issuer: KEYCLOAK_ISSUER,
      authorization: { params: { scope: 'openid profile email ax-claims' } },
      client: { token_endpoint_auth_method: 'none' },
      checks: ['pkce', 'state'],
    }),
  ],

  session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },

  callbacks: {
    async jwt({ token, user, account }) {
      // ── Keycloak SSO 첫 로그인 — 클레임을 기존 AuthUser 형태로 변환 (useAuth 무수정 원칙) ──
      if (account?.provider === 'keycloak' && account.access_token) {
        const claims = decodeJwtPayload(account.access_token)
        const realmRoles = Array.isArray((claims.realm_access as { roles?: unknown[] } | undefined)?.roles)
          ? (claims.realm_access as { roles: unknown[] }).roles
          : []
        const rawRoles = [
          ...(Array.isArray(claims.roles) ? claims.roles : []),
          ...(Array.isArray(claims.portal_roles) ? claims.portal_roles : []),
          ...realmRoles,
        ].filter((r): r is string => typeof r === 'string')
        const axRoles = rawRoles.filter((r): r is AxRole => r.includes(':'))
        const isSuperAdmin = rawRoles.some((r) =>
          ['portal-admin', 'portal-master', 'portal-pmo', 'platform:admin', 'mes:admin'].includes(r),
        )
        token.userId      = String(claims.sub ?? '')
        token.username    = String(claims.preferred_username ?? '')
        token.name        = String(claims.name ?? claims.preferred_username ?? token.name ?? '')
        token.email       = String(claims.email ?? token.email ?? '')
        token.roleCode    = isSuperAdmin ? 'ADMIN' : toLegacyRoleCode(axRoles)
        token.roleName    = token.roleCode
        token.permissions = isSuperAdmin ? ['*'] : mapRolesToPermissions({ roles: axRoles }, MES_ROLE_PERMISSIONS)
        token.department  = undefined
        token.accessToken = account.access_token
        token.refreshToken = account.refresh_token
        token.expiresAt   = (account.expires_at ?? 0) * 1000
        token.authSource  = 'keycloak'
        return token
      }

      if (user) {
        token.userId      = (user as any).id
        token.username    = (user as any).username
        token.roleCode    = (user as any).roleCode
        token.roleName    = (user as any).roleName
        token.permissions = (user as any).permissions
        token.department  = (user as any).department
        token.accessToken = (user as any).accessToken
        token.authSource  = 'legacy'
        token.expiresAt   = Date.now() + 8 * 60 * 60 * 1000
      }

      const invalidate = () => {
        token.accessToken = undefined
        token.refreshToken = undefined
        token.permissions = []
      }

      // NextAuth's rolling session must not outlive the backend's fixed token.
      if (token.authSource === 'legacy' &&
          (typeof token.expiresAt !== 'number' || Date.now() >= token.expiresAt)) {
        invalidate()
      }

      // Refresh before OIDC expiry; a missing or failed refresh requires login.
      if (token.authSource === 'keycloak' &&
          (typeof token.expiresAt !== 'number' || Date.now() > token.expiresAt - 60_000)) {
        if (typeof token.refreshToken !== 'string' || !token.refreshToken) {
          if (typeof token.expiresAt !== 'number' || Date.now() >= token.expiresAt) invalidate()
        } else {
          try {
            const refreshed = await refreshKeycloakToken(token.refreshToken)
            if (!refreshed.access_token || !Number.isFinite(refreshed.expires_in) || refreshed.expires_in <= 0) throw new Error('invalid refresh')
            token.accessToken = refreshed.access_token
            token.refreshToken = refreshed.refresh_token || token.refreshToken
            token.expiresAt = Date.now() + refreshed.expires_in * 1000
          } catch {
            invalidate()
          }
        }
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

  secret: getAuthSecret(),

  // debug: process.env.NODE_ENV === 'development',
}
