import { isDemoMode } from './runtime-mode'

const DEMO_SECRET = 'AX-MES-DEMO-SECRET-KEY-2026-FIXED'

/** The published demo key must never sign or validate sessions in real mode. */
export function getAuthSecret(): string | undefined {
  const secret = process.env.NEXTAUTH_SECRET
  if (isDemoMode()) return secret || DEMO_SECRET
  if (!secret || secret.trim().length < 32 || secret.trim() === DEMO_SECRET) return undefined
  return secret
}

export function authConfigReady(): boolean {
  return Boolean(getAuthSecret() && (isDemoMode() || process.env.NEXT_PUBLIC_API_URL))
}
