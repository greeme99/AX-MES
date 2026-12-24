import {
  Controller, Post, Get, Patch, Body, Param, Query, Headers, UnauthorizedException,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger'
import { AuthService } from './auth.service'
import { timingSafeEqual } from 'node:crypto'
import { SetupAdminDto } from './dto/setup-admin.dto'
import { LoginDto } from './dto/login.dto'
import { CreateUserDto } from './dto/create-user.dto'
import { Public } from './guards/jwt-auth.guard'

@ApiTags('Auth / RBAC')
@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ── 초기 설정 (Public — JWT 인증 없이 접근 가능) ─────────────
  @Public()
  @Get('auth/setup/status')
  @ApiOperation({ summary: '초기 설정 필요 여부 확인 (사용자 0명이면 needsSetup: true)' })
  getSetupStatus() {
    return this.authService.getSetupStatus()
  }

  @Public()
  @Post('auth/setup')
  @ApiOperation({ summary: '최초 관리자 계정 생성 (사용자 0명일 때만 동작)' })
  setupAdmin(@Body() dto: SetupAdminDto, @Headers('x-setup-admin-secret') provided?: string) {
    if (process.env.NODE_ENV === 'production') {
      const expected = process.env.SETUP_ADMIN_SECRET
      if (!expected || typeof provided !== 'string' || Buffer.byteLength(provided) !== Buffer.byteLength(expected) ||
        !timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) {
        throw new UnauthorizedException('초기 관리자 생성에는 별도의 설정 인증이 필요합니다.')
      }
    }
    return this.authService.setupAdmin(dto)
  }

  // ── 인증 ─────────────────────────────────────────────────────
  @Public()
  @Post('auth/login')
  @ApiOperation({ summary: '로그인' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto)
  }

  @Get('auth/profile/:userId')
  @ApiOperation({ summary: '사용자 프로필 조회' })
  getProfile(@Param('userId') userId: string) {
    return this.authService.getProfile(userId)
  }

  // ── 사용자 관리 ──────────────────────────────────────────────
  @Get('users')
  @ApiOperation({ summary: '사용자 목록' })
  @ApiQuery({ name: 'roleId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ['ACTIVE', 'INACTIVE', 'LOCKED'] })
  findAllUsers(
    @Query('roleId') roleId?: string,
    @Query('status') status?: string,
  ) {
    return this.authService.findAllUsers({ roleId, status })
  }

  @Post('users')
  @ApiOperation({ summary: '사용자 생성' })
  createUser(@Body() dto: CreateUserDto) {
    return this.authService.createUser(dto)
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: '사용자 상태 변경 (ACTIVE / INACTIVE / LOCKED)' })
  updateUserStatus(
    @Param('id') id: string,
    @Body('status') status: 'ACTIVE' | 'INACTIVE' | 'LOCKED',
  ) {
    return this.authService.updateUserStatus(id, status)
  }

  // ── 역할 관리 ─────────────────────────────────────────────────
  @Get('roles')
  @ApiOperation({ summary: '역할 목록 (권한 코드 포함)' })
  findAllRoles() {
    return this.authService.findAllRoles()
  }
}
