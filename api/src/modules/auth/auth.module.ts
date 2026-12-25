import { Module, OnModuleInit } from '@nestjs/common'
import { PrismaModule } from '../../prisma/prisma.module'
import { AuthService } from './auth.service'
import { AuthController } from './auth.controller'
import { AxJwtGuard } from './guards/ax-jwt.guard'

/**
 * AuthModule — JWT 패키지 없이도 동작
 * - 토큰: crypto.randomBytes(32) 기반 (NextAuth가 자체 JWT 세션으로 래핑)
 * - @nestjs/jwt / @nestjs/passport 설치 후 JwtStrategy 활성화 가능
 */
@Module({
  imports:     [PrismaModule],
  controllers: [AuthController],
  providers:   [AuthService, AxJwtGuard],
  exports:     [AuthService, AxJwtGuard],
})
export class AuthModule implements OnModuleInit {
  constructor(private readonly authService: AuthService) {}

  async onModuleInit() {
    try {
      await this.authService.seedDefaultRoles()
    } catch {
      // DB 미생성 상태(prisma db push 전)에서는 무시
    }
  }
}
