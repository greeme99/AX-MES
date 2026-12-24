import { ServiceUnavailableException } from '@nestjs/common'
/** No universal fallback signing secret. Configure a strong deployment-specific value. */
export function requireLegacySecret(): string {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32 || secret === 'MES_JWT_SECRET_CHANGE_IN_PROD') {
    throw new ServiceUnavailableException('JWT 인증 시크릿 설정이 필요합니다.')
  }
  return secret
}
export const LEGACY_TOKEN_TTL_MS = 8 * 60 * 60 * 1000
