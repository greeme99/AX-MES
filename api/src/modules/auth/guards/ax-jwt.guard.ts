// 플랫폼 표준 인증 Guard (WP2-b 2단계, 08_IAM·ADR-006). Keycloak JWKS 검증 + legacy 토큰 병행(dual-mode).
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import * as crypto from 'crypto'
import {
  createVerifier,
  mapRolesToPermissions,
  toLegacyRoleCode,
  MES_ROLE_PERMISSIONS,
  AxTokenError,
  type AxJwtClaims,
} from '@ax/auth'
import { IS_PUBLIC_KEY } from './jwt-auth.guard'

/**
 * AUTH_MODE (Configuration over Coding — 환경변수로 단계 전환, task-plan-wp2-sso 설계결정 3)
 * - legacy: 기존 동작 그대로 (Keycloak 미사용)
 * - dual:   Keycloak 토큰 우선 검증, 실패 시 legacy 토큰 수용. 무토큰은 통과(현행 호환) ← PoC 기본값
 * - oidc:   Keycloak 토큰만 수용. 무토큰·검증실패는 401 ← PoC 판정 후 고정
 */
type AuthMode = 'legacy' | 'dual' | 'oidc'

export interface AuthenticatedUser {
  source: 'keycloak' | 'legacy' | 'anonymous'
  sub: string
  username: string
  roleCode: string
  permissions: string[]
  claims?: AxJwtClaims
}

@Injectable()
export class AxJwtGuard implements CanActivate {
  private readonly logger = new Logger(AxJwtGuard.name)
  private readonly mode: AuthMode
  private readonly verify: ReturnType<typeof createVerifier> | null

  constructor(private readonly reflector: Reflector) {
    this.mode = (process.env.AUTH_MODE as AuthMode) ?? 'dual'
    const issuer = process.env.OIDC_ISSUER ?? 'http://localhost:8081/realms/ax-enterprise'
    this.verify = this.mode === 'legacy' ? null : createVerifier({ issuer })
    this.logger.log(`AxJwtGuard 활성 — mode=${this.mode}`)
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true

    const req = context
      .switchToHttp()
      .getRequest<{ headers: { authorization?: string }; user?: AuthenticatedUser }>()
    const auth = req.headers.authorization
    const token = auth?.startsWith('Bearer ') ? auth.slice(7) : undefined

    // ── 무토큰 ──────────────────────────────────────────────
    if (!token) {
      if (this.mode === 'oidc') throw new UnauthorizedException('인증 토큰이 필요합니다')
      // legacy·dual — 현행 호환(기존 API는 무보호였음). PoC 판정 후 oidc 고정으로 차단.
      req.user = { source: 'anonymous', sub: '', username: '', roleCode: 'VIEWER', permissions: ['*:read'] }
      return true
    }

    // ── 1순위. Keycloak 검증 (dual·oidc) ────────────────────
    if (this.verify) {
      try {
        const claims = await this.verify(token)
        req.user = {
          source: 'keycloak',
          sub: claims.sub,
          username: claims.preferredUsername,
          roleCode: toLegacyRoleCode(claims.roles),
          permissions: mapRolesToPermissions(claims, MES_ROLE_PERMISSIONS),
          claims,
        }
        return true
      } catch (err) {
        if (this.mode === 'oidc') {
          const code = err instanceof AxTokenError ? err.code : 'VERIFY_FAILED'
          throw new UnauthorizedException(`토큰 검증 실패 (${code})`)
        }
        // dual — legacy 검증으로 폴백
      }
    }

    // ── 2순위. legacy 토큰 검증 (legacy·dual) ───────────────
    const legacyUser = this.verifyLegacyToken(token)
    if (legacyUser) {
      req.user = legacyUser
      return true
    }

    throw new UnauthorizedException('유효하지 않은 토큰입니다')
  }

  /** 기존 makeToken 형식(base64url(JSON).hmacSha256hex) 검증 — auth.service.ts와 동일 시크릿 */
  private verifyLegacyToken(token: string): AuthenticatedUser | null {
    const [payloadB64, sig] = token.split('.')
    if (!payloadB64 || !sig) return null
    try {
      const payload = Buffer.from(payloadB64, 'base64url').toString()
      const expected = crypto
        .createHmac('sha256', process.env.JWT_SECRET ?? 'MES_JWT_SECRET_CHANGE_IN_PROD')
        .update(payload)
        .digest('hex')
      if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null
      const data = JSON.parse(payload) as { sub: string; username: string; roleCode: string }
      return {
        source: 'legacy',
        sub: data.sub,
        username: data.username,
        roleCode: data.roleCode,
        permissions: [], // legacy 권한은 기존 프론트 can()이 세션 기준으로 판단 — 서버측은 roleCode만 제공
      }
    } catch {
      return null
    }
  }
}
