/**
 * @ax/auth 로컬 폴백 shim.
 *
 * 원래 이 심볼들은 저장소 외부 패키지(@ax/auth = file:../../AX-Platform/...)에서 왔다.
 * 그 경로는 AX-MES 저장소에 포함되지 않으므로 Vercel 빌드에서 module-not-found로 실패한다.
 * (로컬에는 ../../AX-Platform이 존재해 재현되지 않던 환경 의존 버그)
 * 데모 배포가 단독으로 빌드되도록 동일 시그니처를 로컬에 구현한다.
 * AX-Platform이 함께 배포되는 환경으로 승격되면 이 파일을 제거하고 import를 되돌린다.
 */

/** Keycloak realm role — 'mes:admin' 처럼 '<domain>:<role>' 형식 */
export type AxRole = `${string}:${string}`

/** 역할 → 권한 매핑 테이블 */
export const MES_ROLE_PERMISSIONS: Record<string, string[]> = {
  'mes:admin':    ['*'],
  'mes:manager':  ['*:read', 'production:*', 'quality:*', 'equipment:*', 'logistics:*'],
  'mes:operator': ['*:read', 'production:write', 'workorder:write'],
  'mes:quality':  ['*:read', 'quality:write', 'inspection:write', 'ncr:write'],
  'mes:viewer':   ['*:read'],
}

/** 레거시 roleCode 우선순위 — 상위 역할이 있으면 그것을 사용 */
const LEGACY_ROLE_ORDER: Array<[AxRole, string]> = [
  ['mes:admin',    'ADMIN'],
  ['mes:manager',  'MANAGER'],
  ['mes:quality',  'QUALITY'],
  ['mes:operator', 'OPERATOR'],
  ['mes:viewer',   'VIEWER'],
]

/** Keycloak roles 배열 → 기존 시스템의 단일 roleCode */
export function toLegacyRoleCode(roles: readonly string[] | undefined | null): string {
  if (!roles || roles.length === 0) return 'VIEWER'
  for (const [axRole, legacy] of LEGACY_ROLE_ORDER) {
    if (roles.includes(axRole)) return legacy
  }
  const first = roles.find(r => r.includes(':'))
  return first ? first.split(':')[1].toUpperCase() : 'VIEWER'
}

/** claims.roles → 권한 문자열 배열 (중복 제거) */
export function mapRolesToPermissions(
  claims: { roles?: readonly string[] } | undefined | null,
  table: Record<string, string[]> = MES_ROLE_PERMISSIONS,
): string[] {
  const roles = claims?.roles ?? []
  const perms = new Set<string>()
  for (const role of roles) {
    for (const p of table[role] ?? []) perms.add(p)
  }
  if (perms.size === 0) perms.add('*:read')
  return Array.from(perms)
}
