// 감사로그 전역 인터셉터 — 모든 생성/수정/삭제 API 성공 시 자동 적재 (비밀번호 마스킹)
import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common'
import { Observable } from 'rxjs'
import { tap } from 'rxjs/operators'
import { AuditService } from './audit.service'

const ACTION_MAP: Record<string, string> = {
  POST: 'CREATE',
  PUT: 'UPDATE',
  PATCH: 'UPDATE',
  DELETE: 'DELETE',
}

const SENSITIVE_KEYS = ['password', 'passwordHash', 'access_token', 'refresh_token', 'token', 'pin', 'badgeProof']

function maskSensitive(body: unknown): unknown {
  if (!body || typeof body !== 'object') return body
  const clone: Record<string, unknown> = { ...(body as Record<string, unknown>) }
  for (const key of Object.keys(clone)) {
    if (SENSITIVE_KEYS.some((s) => key.toLowerCase().includes(s.toLowerCase()))) {
      clone[key] = '***'
    }
  }
  return clone
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly auditService: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest()
    const method: string = req.method
    const actionType = ACTION_MAP[method]

    // 조회는 적재하지 않음
    if (!actionType) return next.handle()

    // /api/{targetType}/{targetId?}
    const segments: string[] = (req.url as string).split('?')[0].split('/').filter(Boolean)
    const apiIdx = segments[0] === 'api' ? 1 : 0
    const targetType = segments[apiIdx] ?? 'unknown'
    const targetId = segments[apiIdx + 1]

    const user = req.user as { userId?: string; username?: string } | undefined

    return next.handle().pipe(
      tap(() => {
        this.auditService.record({
          actorId: user?.userId,
          actorName: user?.username,
          actionType: targetType === 'auth' ? 'LOGIN' : actionType,
          targetType,
          targetId,
          method,
          path: req.url,
          afterJson: maskSensitive(req.body),
          ipAddress: req.ip ?? req.connection?.remoteAddress,
        })
      }),
    )
  }
}
