// 플랫폼 표준 인증 Guard (WP2-b 2단계, 08_IAM·ADR-006). Keycloak JWKS 검증 + legacy 토큰 병행(dual-mode).
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException, ForbiddenException,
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
import { WRITE_PERMISSION, INTERNAL_EVENT, allows } from './access-policy'
import { PrismaService } from '../../../prisma/prisma.service'
import { requireLegacySecret, LEGACY_TOKEN_TTL_MS } from '../legacy-secret'

/**
 * AUTH_MODE (Configuration over Coding — 환경변수로 단계 전환, task-plan-wp2-sso 설계결정 3)
 * - legacy: 기존 동작 그대로 (Keycloak 미사용)
 * - dual:   Keycloak 우선, legacy 폴백. 개발 환경에서만 비인증 읽기 허용.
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

  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {
    const mode = process.env.AUTH_MODE ?? 'dual'
    if (!['legacy', 'dual', 'oidc'].includes(mode)) throw new Error('지원하지 않는 AUTH_MODE')
    this.mode = mode as AuthMode
    const issuer = process.env.OIDC_ISSUER ?? 'http://localhost:8081/realms/ax-enterprise'
    const audience = process.env.OIDC_AUDIENCE?.trim()
    // OIDC mode is strict: without an audience, jose would skip aud validation.
    // Dual mode may omit it only outside production for legacy local development.
    if (this.mode === 'oidc' && !audience) throw new Error('AUTH_MODE=oidc requires OIDC_AUDIENCE')
    if (process.env.NODE_ENV === 'production' && this.mode !== 'legacy' && !audience) {
      throw new Error('Production OIDC verification requires OIDC_AUDIENCE')
    }
    this.verify = this.mode === 'legacy' ? null : createVerifier({ issuer, ...(audience ? { audience } : {}) })
    this.logger.log(`AxJwtGuard 활성 — mode=${this.mode}`)
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()]
    const req = context.switchToHttp().getRequest<{
      method: string; headers: { authorization?: string; 'x-internal-event-secret'?: string };
      user?: AuthenticatedUser
    }>()
    // Internal relay authentication is separate from user sessions, in all auth modes.
    if (this.reflector.getAllAndOverride<boolean>(INTERNAL_EVENT, targets)) {
      const expected = process.env.INTERNAL_EVENT_SECRET?.trim()
      const provided = req.headers['x-internal-event-secret']
      if (!expected || typeof provided !== 'string' || !this.equalSecret(provided, expected)) {
        throw new UnauthorizedException('유효한 내부 이벤트 인증이 필요합니다.')
      }
      return true
    }
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true

    const readOnly = ['GET', 'HEAD', 'OPTIONS'].includes(req.method)
    const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : undefined
    if (!token) {
      // Preserve development read-only PoC compatibility, never anonymous writes or production reads.
      if (this.mode === 'oidc' || !readOnly || process.env.NODE_ENV === 'production') {
        throw new UnauthorizedException('인증 토큰이 필요합니다')
      }
      req.user = { source: 'anonymous', sub: '', username: '', roleCode: 'VIEWER', permissions: ['*:read'] }
      return true
    }

    let user: AuthenticatedUser | null = null
    if (this.verify) {
      try {
        const claims = await this.verify(token)
        user = { source: 'keycloak', sub: claims.sub, username: claims.preferredUsername,
          roleCode: toLegacyRoleCode(claims.roles), permissions: mapRolesToPermissions(claims, MES_ROLE_PERMISSIONS), claims }
      } catch (err) {
        if (this.mode === 'oidc') {
          const code = err instanceof AxTokenError ? err.code : 'VERIFY_FAILED'
          throw new UnauthorizedException(`토큰 검증 실패 (${code})`)
        }
      }
    }
    if (!user) user = await this.verifyLegacyToken(token)
    if (!user) throw new UnauthorizedException('유효하지 않은 토큰입니다')
    req.user = user
    if (!readOnly) {
      const permission = this.reflector.getAllAndOverride<string>(WRITE_PERMISSION, targets) ?? '*'
      if (!allows(user.permissions, permission)) throw new ForbiddenException('해당 업무의 변경 권한이 없습니다.')
    }
    return true
  }

  /** Validate a socket bearer with the same verifier and current account lookup as HTTP requests. */
  async authenticateToken(token: string): Promise<AuthenticatedUser | null> {
    if (typeof token !== 'string' || token.length === 0) return null
    let user: AuthenticatedUser | null = null
    if (this.verify) {
      try {
        const claims = await this.verify(token)
        user = { source: 'keycloak', sub: claims.sub, username: claims.preferredUsername,
          roleCode: toLegacyRoleCode(claims.roles), permissions: mapRolesToPermissions(claims, MES_ROLE_PERMISSIONS), claims }
      } catch {
        // dual mode follows the HTTP guard's legacy-token fallback; oidc mode does not.
        if (this.mode === 'oidc') return null
      }
    }
    return user ?? await this.verifyLegacyToken(token)
  }

  private equalSecret(provided: string, expected: string): boolean {
    const actual = Buffer.from(provided)
    const wanted = Buffer.from(expected)
    return actual.length === wanted.length && crypto.timingSafeEqual(actual, wanted)
  }

  /** 기존 makeToken 형식(base64url(JSON).hmacSha256hex) 검증 — auth.service.ts와 동일 시크릿 */
  private async verifyLegacyToken(token: string): Promise<AuthenticatedUser | null> {
    const parts = token.split('.')
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null
    const [payloadB64, sig] = parts
    const secret = requireLegacySecret()
    let data: { sub: string; username: string; roleCode: string; iat: number }
    try {
      const payload = Buffer.from(payloadB64, 'base64url').toString()
      const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex')
      if (!this.equalSecret(sig, expected)) return null
      data = JSON.parse(payload)
      const now = Date.now()
      if (typeof data.sub !== 'string' || !Number.isSafeInteger(data.iat) ||
        data.iat > now + 30_000 || now - data.iat >= LEGACY_TOKEN_TTL_MS) return null
    } catch { return null }
    const account = await this.prisma.user.findUnique({
      where: { id: data.sub },
      select: { id: true, username: true, status: true, role: { select: { code: true, permissions: true } } },
    })
    if (!account || account.status !== 'ACTIVE') return null
    return { source: 'legacy', sub: account.id, username: account.username,
      roleCode: account.role.code, permissions: account.role.permissions }
  }
}
