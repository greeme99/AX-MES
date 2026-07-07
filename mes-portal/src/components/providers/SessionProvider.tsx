'use client'

import { SessionProvider as NextAuthSessionProvider, useSession } from 'next-auth/react'
import { useEffect } from 'react'
import { setAuthToken } from '@/lib/api-client'

/** 세션 변경 시 api-client에 Bearer 토큰을 자동 주입하는 내부 컴포넌트 */
function TokenInjector() {
  const { data: session } = useSession()

  useEffect(() => {
    const token = (session?.user as any)?.accessToken ?? null
    setAuthToken(token)
  }, [session])

  return null
}

export default function SessionProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextAuthSessionProvider>
      <TokenInjector />
      {children}
    </NextAuthSessionProvider>
  )
}
