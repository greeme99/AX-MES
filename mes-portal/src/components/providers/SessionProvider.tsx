'use client'

import { SessionProvider as NextAuthSessionProvider, signOut, useSession } from 'next-auth/react'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { DESIGN_DEMO_MODE, getAuthToken, SESSION_REJECTED, setAuthToken, subscribeAuthToken } from '@/lib/api-client'

function SessionGate({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession()
  const pathname = usePathname()
  const onLogin = pathname === '/login'
  const accessToken = status === 'authenticated'
    ? (session?.user as { accessToken?: string } | undefined)?.accessToken || null
    : null
  const installedToken = useSyncExternalStore(subscribeAuthToken, getAuthToken, () => null)
  const redirecting = useRef(false)

  useEffect(() => {
    setAuthToken(accessToken)
  }, [accessToken])

  useEffect(() => {
    if (DESIGN_DEMO_MODE || onLogin) {
      redirecting.current = false
      return
    }
    const reauthenticate = () => {
      if (redirecting.current) return
      redirecting.current = true
      setAuthToken(null)
      const callback = '/login?callbackUrl=' + encodeURIComponent(window.location.pathname + window.location.search)
      // Clear the HttpOnly NextAuth session; if that fails, still leave protected UI.
      void signOut({ callbackUrl: callback }).catch(() => window.location.assign(callback))
    }
    window.addEventListener(SESSION_REJECTED, reauthenticate)
    if (status !== 'loading' && !accessToken) reauthenticate()
    return () => window.removeEventListener(SESSION_REJECTED, reauthenticate)
  }, [status, accessToken, onLogin])

  // Mounting business components before the session is hydrated fires anonymous
  // GETs against production. Wait until the current bearer has been installed.
  if (!DESIGN_DEMO_MODE && !onLogin &&
      (status !== 'authenticated' || !accessToken || installedToken !== accessToken)) {
    return <main role="status" className="flex-1 grid place-items-center text-sm text-gray-500">로그인 세션 확인 중…</main>
  }

  return <>{children}</>
}

export default function SessionProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextAuthSessionProvider refetchInterval={60} refetchOnWindowFocus>
      <SessionGate>{children}</SessionGate>
    </NextAuthSessionProvider>
  )
}
