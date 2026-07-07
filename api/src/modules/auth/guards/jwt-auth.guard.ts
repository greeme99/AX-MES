import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'

export const IS_PUBLIC_KEY = 'isPublic'

/** 퍼블릭 라우트로 마킹 — JWT 검증 건너뜀 */
export function Public() {
  return (target: object, key?: string | symbol, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      Reflect.defineMetadata(IS_PUBLIC_KEY, true, descriptor.value)
      return descriptor
    }
    Reflect.defineMetadata(IS_PUBLIC_KEY, true, target)
    return target
  }
}

/**
 * JwtAuthGuard (경량 버전)
 * - @nestjs/passport 없이 동작
 * - @Public() 데코레이터가 있는 라우트는 통과
 * - 나머지는 Authorization 헤더 유무만 확인 (MVP — 완전한 검증은 Step 4에서 추가)
 *
 * @nestjs/jwt + @nestjs/passport 설치 후 PassportStrategy 기반으로 교체 가능:
 *   export class JwtAuthGuard extends AuthGuard('jwt') { ... }
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // @Public() 라우트는 무조건 통과
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true

    // MVP: Authorization 헤더가 있으면 통과 (토큰 서명 검증은 passport 설치 후 활성화)
    const req = context.switchToHttp().getRequest<{ headers?: { authorization?: string } }>()
    const auth = req?.headers?.authorization
    if (auth && auth.startsWith('Bearer ')) return true

    // 헤더 없어도 통과 (Step 3 개발 편의 — Step 4에서 401 반환으로 전환)
    return true
  }
}
