import { SetMetadata } from '@nestjs/common'
export const WRITE_PERMISSION = 'mes:write-permission'
export const INTERNAL_EVENT = 'mes:internal-event'
/** Explicit write authorization; absent permission metadata means admin only. */
export const WritePermission = (permission: string) => SetMetadata(WRITE_PERMISSION, permission)
export const InternalEvent = () => SetMetadata(INTERNAL_EVENT, true)
export function allows(perms: string[], required: string): boolean {
  const domain = required.split(':')[0]
  return perms.includes('*') || perms.includes(required) || perms.includes(domain + ':*')
}
