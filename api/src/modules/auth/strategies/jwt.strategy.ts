import { requireLegacySecret } from '../legacy-secret'
/**
 * JwtPayload 타입만 export — 실제 PassportStrategy는 @nestjs/passport + passport-jwt 설치 후 활성화
 *
 * 활성화 방법:
 *   cd api && npm install @nestjs/jwt @nestjs/passport passport passport-jwt
 *   npm install -D @types/passport-jwt
 *   그 다음 이 파일의 JwtStrategy 클래스 주석을 해제하고 AuthModule에 등록
 */

export interface JwtPayload {
  sub:      string   // userId
  username: string
  roleCode: string
}

/*
import { Injectable, UnauthorizedException } from '@nestjs/common'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import { PrismaService } from '../../../prisma/prisma.service'

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest:   ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey:      requireLegacySecret(),
    })
  }

  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where:  { id: payload.sub },
      select: { id: true, status: true, role: { select: { code: true, permissions: true } } },
    })
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException('비활성 또는 잠긴 계정입니다.')
    return { userId: payload.sub, username: payload.username, roleCode: payload.roleCode, permissions: user.role.permissions }
  }
}
*/
