import {
  Injectable, UnauthorizedException, ConflictException,
  NotFoundException, BadRequestException,
} from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { LoginDto } from './dto/login.dto'
import { CreateUserDto } from './dto/create-user.dto'
import * as crypto from 'crypto'
import { requireLegacySecret } from './legacy-secret'
import { hashPassword, verifyPassword } from './password'
import { serializable } from '../../common/db/serializable'

// ─────────────────────────────────────────────────────────────
// 기본 역할 코드 (시드 시 자동 생성)
// ─────────────────────────────────────────────────────────────
export const DEFAULT_ROLES = [
  {
    code: 'ADMIN',
    name: '시스템 관리자',
    description: '모든 기능 접근 가능',
    permissions: ['*'],
    isSystem: true,
  },
  {
    code: 'MANAGER',
    name: '생산 관리자',
    description: '생산·품질·설비 전체 조회/수정',
    permissions: ['wo:*', 'op:*', 'machine:*', 'quality:*', 'pm:*', 'ncr:*'],
    isSystem: true,
  },
  {
    code: 'OPERATOR',
    name: '작업자',
    description: '공정 실적 입력, 자재 투입',
    permissions: ['wo:read', 'op:read', 'op:result', 'material:*'],
    isSystem: true,
  },
  {
    code: 'QUALITY',
    name: '품질 담당자',
    description: '품질검사·NCR 전담',
    permissions: ['quality:*', 'ncr:*', 'wo:read', 'op:read'],
    isSystem: true,
  },
  {
    code: 'MAINTENANCE',
    name: '정비 담당자',
    description: '설비·PM 전담',
    permissions: ['machine:*', 'pm:*', 'wo:read'],
    isSystem: true,
  },
  {
    code: 'VIEWER',
    name: '조회 전용',
    description: '모든 화면 읽기 전용',
    permissions: ['*:read'],
    isSystem: true,
  },
]

// ─────────────────────────────────────────────────────────────
// 간단 세션 토큰 생성 (NextAuth가 자체 JWT로 감싸므로 형식 무관)
// @nestjs/jwt 없이도 동작; 설치 후 JwtStrategy 연동 가능
// ─────────────────────────────────────────────────────────────
function makeToken(userId: string, username: string, roleCode: string): string {
  const payload = JSON.stringify({ sub: userId, username, roleCode, iat: Date.now() })
  const sig = crypto
    .createHmac('sha256', requireLegacySecret())
    .update(payload)
    .digest('hex')
  // base64url(payload).sig — NextAuth는 이 값을 accessToken으로 저장
  return `${Buffer.from(payload).toString('base64url')}.${sig}`
}

const USER_SELECT = {
  id:          true,
  username:    true,
  email:       true,
  name:        true,
  department:  true,
  status:      true,
  lastLoginAt: true,
  operatorId:  true,
  createdAt:   true,
  updatedAt:   true,
  role: {
    select: {
      id:          true,
      code:        true,
      name:        true,
      permissions: true,
    },
  },
} as const

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  // ── 로그인 ────────────────────────────────────────────────
  async login(dto: LoginDto) {
    requireLegacySecret()
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: dto.username },
          { email: dto.username },
        ],
      },
      select: { ...USER_SELECT, passwordHash: true },
    })

    if (!user) throw new UnauthorizedException('이메일 또는 아이디와 비밀번호가 올바르지 않습니다.')
    if (user.status === 'INACTIVE') throw new UnauthorizedException('비활성화된 계정입니다.')
    if (user.status === 'LOCKED')   throw new UnauthorizedException('잠긴 계정입니다. 관리자에게 문의하세요.')

    const verified = await verifyPassword(dto.password, user.passwordHash)
    if (!verified.valid) {
      throw new UnauthorizedException('이메일 또는 아이디와 비밀번호가 올바르지 않습니다.')
    }

    const migratedHash = verified.upgrade ? await hashPassword(dto.password) : user.passwordHash
    const updated = await this.prisma.user.updateMany({
      where: { id: user.id, status: 'ACTIVE', passwordHash: user.passwordHash },
      data: { lastLoginAt: new Date(), passwordHash: migratedHash },
    })
    if (updated.count !== 1) throw new UnauthorizedException('계정 상태가 변경되었습니다. 다시 로그인하세요.')


    const { passwordHash: _, ...safeUser } = user
    const token = makeToken(user.id, user.username, user.role.code)

    return { user: safeUser, token, expiresIn: '8h', message: '로그인 성공' }
  }

  // ── 현재 사용자 프로필 ────────────────────────────────────
  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_SELECT,
    })
    if (!user) throw new NotFoundException(`User ${userId} not found`)
    return user
  }

  // ── 전체 사용자 목록 ──────────────────────────────────────
  async findAllUsers(opts?: { roleId?: string; status?: string }) {
    return this.prisma.user.findMany({
      where: {
        ...(opts?.roleId && { roleId: opts.roleId }),
        ...(opts?.status && { status: opts.status as any }),
      },
      select: USER_SELECT,
      orderBy: { createdAt: 'desc' },
    })
  }

  // ── 사용자 생성 ───────────────────────────────────────────
  async createUser(dto: CreateUserDto) {
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ username: dto.username }, { email: dto.email }] },
    })
    if (existing) throw new ConflictException('이미 존재하는 아이디 또는 이메일입니다.')

    const role = await this.prisma.role.findUnique({ where: { id: dto.roleId } })
    if (!role) throw new NotFoundException(`Role ${dto.roleId} not found`)

    return this.prisma.user.create({
      data: {
        username:     dto.username,
        email:        dto.email,
        passwordHash: await hashPassword(dto.password),
        name:         dto.name,
        department:   dto.department,
        roleId:       dto.roleId,
        operatorId:   dto.operatorId,
      },
      select: USER_SELECT,
    })
  }

  // ── 사용자 상태 변경 ──────────────────────────────────────
  async updateUserStatus(id: string, status: 'ACTIVE' | 'INACTIVE' | 'LOCKED') {
    const user = await this.prisma.user.findUnique({ where: { id } })
    if (!user) throw new NotFoundException(`User ${id} not found`)
    if (user.status === status) throw new BadRequestException('이미 해당 상태입니다.')

    return this.prisma.user.update({
      where: { id },
      data: { status: status as any },
      select: USER_SELECT,
    })
  }

  // ── 역할 목록 ─────────────────────────────────────────────
  async findAllRoles() {
    return this.prisma.role.findMany({
      select: {
        id:          true,
        code:        true,
        name:        true,
        description: true,
        permissions: true,
        isSystem:    true,
        _count:      { select: { users: true } },
      },
      orderBy: { code: 'asc' },
    })
  }

  // ── 초기 설정 상태 확인 ───────────────────────────────────
  async getSetupStatus() {
    const count = await this.prisma.user.count()
    return { needsSetup: count === 0 }
  }

  // ── 최초 관리자 계정 생성 ────────────────────────────────
  async setupAdmin(dto: { username: string; password: string; name: string; email: string }) {
    requireLegacySecret()
    if (await this.prisma.user.count() > 0) {
      throw new BadRequestException('이미 사용자가 존재합니다. 관리자에게 계정 생성을 요청하세요.')
    }
    await this.seedDefaultRoles()
    const passwordHash = await hashPassword(dto.password)
    const user = await serializable(this.prisma, async tx => {
      if (await tx.user.count() > 0) throw new BadRequestException('초기 관리자 계정이 이미 생성되었습니다.')
      const adminRole = await tx.role.findUnique({ where: { code: 'ADMIN' } })
      if (!adminRole) throw new NotFoundException('ADMIN 역할을 찾을 수 없습니다.')
      return tx.user.create({
        data: { username: dto.username, email: dto.email, passwordHash, name: dto.name,
          department: '시스템 관리', roleId: adminRole.id, status: 'ACTIVE' },
        select: USER_SELECT,
      })
    })
    const token = makeToken(user.id, user.username, 'ADMIN')
    return { user, token, expiresIn: '8h', message: `관리자 계정 [${dto.username}]이 생성되었습니다. 로그인합니다.` }
  }

  // ── 기본 역할 시드 ────────────────────────────────────────
  async seedDefaultRoles() {
    for (const role of DEFAULT_ROLES) {
      await this.prisma.role.upsert({
        where:  { code: role.code },
        update: { name: role.name, permissions: role.permissions },
        create: role,
      })
    }
  }
}
