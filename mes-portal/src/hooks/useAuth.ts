'use client'

import { useSession, signOut } from 'next-auth/react'

export interface AuthUser {
  id:          string
  name:        string
  email:       string
  username:    string
  roleCode:    string
  roleName:    string
  permissions: string[]
  department?: string
  accessToken: string
}

export function useAuth() {
  const { data: session, status } = useSession()

  const user    = session?.user as AuthUser | undefined
  const isAuth  = status === 'authenticated' && !!user?.accessToken
  const loading = status === 'loading'

  /** 특정 권한 보유 여부 확인 */
  const can = (permission: string): boolean => {
    if (!isAuth || !user?.permissions) return false
    // '*' = 전체 권한 (ADMIN)
    if (user.permissions.includes('*')) return true
    // '*:read' = 전체 읽기
    if (permission.endsWith(':read') && user.permissions.includes('*:read')) return true
    return user.permissions.includes(permission) || user.permissions.includes(permission.split(':')[0] + ':*')
  }

  const logout = () => signOut({ callbackUrl: '/login' })

  return { user, isAuth, loading, can, logout }
}
