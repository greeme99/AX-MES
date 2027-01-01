// 플레이북 따라 하기 진도를 로그인 계정에 저장한다. 바뀐 사례만 받는다.
import { BadRequestException, Body, Controller, Get, Module, Patch, Req, UnauthorizedException } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { WritePermission } from '../auth/guards/access-policy'

type Request = { user?: { sub?: string } }

export function validCases(cases: unknown): cases is Record<string, number[]> {
  if (!cases || typeof cases !== 'object' || Array.isArray(cases)) return false
  const entries = Object.entries(cases)
  return entries.length <= 500 && entries.every(([id, items]) =>
    /^[A-Z0-9-]{1,20}$/.test(id) && Array.isArray(items) && items.length <= 100 &&
    items.every(i => Number.isInteger(i) && i >= 0 && i < 100))
}

function subject(req: Request): string {
  if (!req.user?.sub) throw new UnauthorizedException('로그인이 필요합니다.')
  return req.user.sub
}

@Controller('me/playbook-progress')
class PlaybookController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@Req() req: Request) {
    const sub = subject(req)
    const rows = await this.prisma.$queryRaw<{ progress: unknown }[]>`SELECT progress FROM public.playbook_progress WHERE user_sub = ${sub}`
    return { progress: rows[0]?.progress ?? {} }
  }

  // 자기 진도 저장은 읽기 권한만 있는 사용자도 할 수 있다.
  @Patch()
  @WritePermission('*:read')
  async patch(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const sub = subject(req)
    const cases = body?.cases
    if (!validCases(cases)) throw new BadRequestException('invalid playbook progress')
    const json = JSON.stringify(cases)
    const rows = await this.prisma.$queryRaw<{ progress: unknown }[]>`INSERT INTO public.playbook_progress AS t (user_sub, progress) VALUES (${sub}, (SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb) FROM jsonb_each(${json}::jsonb) WHERE value <> '[]'::jsonb)) ON CONFLICT (user_sub) DO UPDATE SET progress = (SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb) FROM jsonb_each(t.progress || ${json}::jsonb) WHERE value <> '[]'::jsonb), updated_at = now() RETURNING progress`
    return { progress: rows[0].progress }
  }
}

@Module({ controllers: [PlaybookController] })
export class PlaybookModule {}
