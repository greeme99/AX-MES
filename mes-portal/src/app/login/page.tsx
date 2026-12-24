'use client'

import { useState, useEffect, FormEvent, Suspense } from 'react'
import { signIn } from 'next-auth/react'
import { isDemoMode } from '@/lib/runtime-mode'
import { useRouter, useSearchParams } from 'next/navigation'
import { Factory, Lock, User, AlertCircle, CheckCircle, Settings, WifiOff, Eye, EyeOff } from 'lucide-react'

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? ''
const IS_DEMO = isDemoMode()

type Tab = 'login' | 'setup'

// 규칙집 STD-AUTH-01. 개별 모듈 로그인도 SSO 와 같은 Keycloak 계정(아이디·비밀번호)을 사용한다.
// 모듈 자체 계정 로그인은 NEXT_PUBLIC_LEGACY_LOGIN=true 일 때만 노출한다.
const SSO_ONLY = !IS_DEMO && process.env.NEXT_PUBLIC_LEGACY_LOGIN !== 'true'

const OAUTH_ERRORS: Record<string, string> = {
  OAuthSignin: 'Keycloak SSO 로그인 요청을 시작할 수 없습니다. Keycloak(:8081) 및 ax-mes-web 클라이언트 등록 상태를 확인하세요.',
  OAuthCallback: 'Keycloak SSO 인증 콜백 처리에 실패했습니다. 클라이언트 redirect URI 또는 Docker/Keycloak 상태를 확인하세요.',
  OAuthCreateAccount: 'SSO 사용자 세션을 생성할 수 없습니다.',
  AccessDenied: '접근 권한이 거부되었습니다.',
}

function SsoOnlyLogin() {
  const params = useSearchParams()
  const [busy, setBusy] = useState(false)
  const rawCallback = params.get('callbackUrl') ?? '/'
  const callbackUrl = (() => {
    try {
      const u = new URL(rawCallback)
      return u.pathname + u.search + u.hash || '/'
    } catch {
      return rawCallback.startsWith('/') ? rawCallback : '/'
    }
  })()
  const errCode = params.get('error')
  const errMsg = errCode ? (OAUTH_ERRORS[errCode] ?? `SSO 로그인 오류 (${errCode})`) : null

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white/5 backdrop-blur border border-white/10 rounded-2xl shadow-2xl p-6 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-600 rounded-2xl mb-4 shadow-lg shadow-blue-500/30">
          <Factory className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-2xl font-bold text-white">AX-MES Portal</h1>
        <p className="text-slate-400 text-sm mt-1 mb-5">AX Platform 통합 계정으로 로그인합니다.</p>
        {errMsg && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-left text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errMsg}</span>
          </div>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => { setBusy(true); signIn('keycloak', { callbackUrl }) }}
          className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg text-sm transition-colors cursor-pointer"
        >
          {busy ? 'SSO 로그인 중...' : 'AX Platform SSO 로그인'}
        </button>
        <a href="http://localhost:3010/" className="mt-3 block text-xs text-slate-400 underline">AX-EP 포털로 이동</a>
      </div>
    </div>
  )
}

function Input({
  label, type = 'text', value, onChange, placeholder, icon: Icon, autoFocus,
}: {
  label: string; type?: string; value: string; onChange: (v: string) => void
  placeholder?: string; icon?: React.ComponentType<{ className?: string }>; autoFocus?: boolean
}) {
  const [passwordVisible, setPasswordVisible] = useState(false)
  const isPassword = type === 'password'

  return (
    <div>
      <label className="block text-xs font-medium text-slate-400 mb-1.5">{label}</label>
      <div className="relative">
        {Icon && <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />}
        <input
          type={isPassword && passwordVisible ? 'text' : type} value={value} onChange={e => onChange(e.target.value)}
          className={`w-full bg-white/5 border border-white/10 rounded-lg ${Icon ? 'pl-9' : 'pl-3'} ${isPassword ? 'pr-12' : 'pr-4'} py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500`}
          placeholder={placeholder}
          autoComplete={type === 'password' ? 'new-password' : 'off'}
          autoFocus={autoFocus}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setPasswordVisible(visible => !visible)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            aria-label={passwordVisible ? '비밀번호 숨기기' : '비밀번호 표시'}
          >
            {passwordVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
    </div>
  )
}

function SetupForm({ onSuccess, apiReachable }: { onSuccess: () => void; apiReachable: boolean }) {
  const [form, setForm] = useState({ username: 'admin', name: '시스템 관리자', email: 'admin@mes.local', password: '', confirm: '', setupSecret: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)
  const [done, setDone]       = useState(false)
  const f = (k: keyof typeof form) => (v: string) => setForm(p => ({ ...p, [k]: v }))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.username || !form.name || !form.password || !form.email || !form.setupSecret) { setError('모든 필드를 입력해주세요.'); return }
    if (form.password.length < 12) { setError('비밀번호는 12자 이상이어야 합니다.'); return }
    if (form.password !== form.confirm) { setError('비밀번호가 일치하지 않습니다.'); return }
    setLoading(true); setError(null)
    try {
      const res  = await fetch(`${API_URL}/api/auth/setup`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-setup-admin-secret': form.setupSecret },
        body: JSON.stringify({ username: form.username, password: form.password, name: form.name, email: form.email }),
      })
      const body = await res.json()
      if (!res.ok) { setError(body?.message ?? '설정 실패'); return }
      setDone(true)
      setForm(p => ({ ...p, password: '', confirm: '', setupSecret: '' }))
      setTimeout(onSuccess, 1500)
    } catch {
      setError('서버에 연결할 수 없습니다.')
    } finally {
      setLoading(false)
      setForm(p => ({ ...p, setupSecret: '' }))
    }
  }

  if (!apiReachable) return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center">
        <WifiOff className="w-6 h-6 text-red-400" />
      </div>
      <p className="text-sm text-red-400 font-medium">API 서버에 연결할 수 없습니다</p>
    </div>
  )

  if (done) return (
    <div className="flex flex-col items-center gap-3 py-6">
      <div className="w-12 h-12 bg-green-500/20 rounded-full flex items-center justify-center">
        <CheckCircle className="w-6 h-6 text-green-400" />
      </div>
      <p className="text-sm text-green-400 font-medium">관리자 계정이 생성되었습니다!</p>
    </div>
  )

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      {error && (
        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 text-red-400 px-3 py-2.5 rounded-lg text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />{error}
        </div>
      )}
      <Input label="아이디 *"              value={form.username} onChange={f('username')} placeholder="admin"           icon={User} autoFocus />
      <Input label="이름 *"                value={form.name}     onChange={f('name')}     placeholder="시스템 관리자" />
      <Input label="이메일 *"              value={form.email}    onChange={f('email')}    placeholder="admin@mes.local" type="email" />
      <Input label="비밀번호 * (12자 이상)" type="password"        value={form.password}    onChange={f('password')}      placeholder="••••••" icon={Lock} />
      <Input label="비밀번호 확인 *"        type="password"        value={form.confirm}     onChange={f('confirm')}       placeholder="••••••" icon={Lock} />
      <Input label="운영 설정 인증키 *" type="password" value={form.setupSecret} onChange={f('setupSecret')} placeholder="운영 설정 인증키" icon={Lock} />
      <p className="text-xs text-slate-400">운영 관리자에게 발급받은 설정 인증키를 입력하세요. 저장되지 않습니다.</p>
      <button type="submit" disabled={loading}
        className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
      >
        {loading ? '계정 생성 중...' : '관리자 계정 생성 후 로그인'}
      </button>
    </form>
  )
}

function LoginForm({ callbackUrl, apiReachable }: { callbackUrl: string; apiReachable: boolean }) {
  const router = useRouter()
  const [username, setUsername] = useState(IS_DEMO ? 'admin' : '')
  const [password, setPassword] = useState(IS_DEMO ? 'admin1234' : '')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!username || !password) { setError('이메일 또는 아이디와 비밀번호를 입력해주세요.'); return }
    setLoading(true); setError(null)
    const result = await signIn('credentials', { username, password, redirect: false, callbackUrl })
    if (!result?.ok || result.error) {
      setError('아이디 또는 비밀번호가 올바르지 않습니다.')
      setLoading(false)
    } else {
      router.push(callbackUrl)
    }
  }

  if (!apiReachable && !IS_DEMO) return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center">
        <WifiOff className="w-6 h-6 text-red-400" />
      </div>
      <p className="text-sm text-red-400 font-medium">API 서버에 연결할 수 없습니다</p>
    </div>
  )

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {IS_DEMO && (
        <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg px-3 py-2.5 text-xs text-blue-300">
          🎯 <strong>Demo 계정:</strong> admin / admin1234
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 text-red-400 px-3 py-2.5 rounded-lg text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />{error}
        </div>
      )}
      <Input label="이메일 또는 아이디" value={username} onChange={setUsername} placeholder="email@example.com" icon={User} autoFocus />
      <Input label="비밀번호" type="password"  value={password}  onChange={setPassword} placeholder="••••••" icon={Lock} />
      <button type="submit" disabled={loading}
        className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
      >
        {loading ? '로그인 중...' : '로그인'}
      </button>

      {/* SSO 로그인 (WP2-b — Keycloak OIDC, 데모 모드 제외) */}
      {!IS_DEMO && (
        <>
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-[11px] text-slate-500">또는</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>
          <button type="button" disabled={loading}
            onClick={() => signIn('keycloak', { callbackUrl })}
            className="w-full bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 font-medium py-2.5 rounded-lg text-sm transition-colors"
          >
            SSO 로그인 (사내 통합계정)
          </button>
        </>
      )}
    </form>
  )
}

// ── useSearchParams는 Suspense 내부에서만 사용 ────────────────
function LoginPageInner() {
  const params = useSearchParams()
  // 절대 URL(https://...)을 상대 경로로 변환하여 router.push 실패 방지
  const rawCallback = params.get('callbackUrl') ?? '/'
  const callbackUrl = (() => {
    try {
      const url = new URL(rawCallback)
      return url.pathname + url.search + url.hash || '/'
    } catch {
      return rawCallback.startsWith('/') ? rawCallback : '/'
    }
  })()


  const [tab, setTab]                   = useState<Tab>('login')
  const [needsSetup, setNeedsSetup]     = useState<boolean | null>(null)
  const [apiReachable, setApiReachable] = useState<boolean | null>(IS_DEMO ? true : null)
  const [checking, setChecking]         = useState(!IS_DEMO)

  useEffect(() => {
    if (IS_DEMO) return
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    fetch(`${API_URL}/api/auth/setup/status`, { signal: controller.signal })
      .then(r => { if (!r.ok) throw new Error('setup status'); return r.json() })
      .then(b => {
        clearTimeout(timer)
        setApiReachable(true)
        const ns = b?.needsSetup ?? b?.data?.needsSetup ?? false
        setNeedsSetup(ns)
        if (ns) setTab('setup')
      })
      .catch(() => { clearTimeout(timer); setApiReachable(false); setNeedsSetup(null) })
      .finally(() => setChecking(false))
  }, [])

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-600 rounded-2xl mb-4 shadow-lg shadow-blue-500/30">
            <Factory className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">AX-MES Portal</h1>
          <p className="text-slate-400 text-sm mt-1">Manufacturing Execution System{IS_DEMO ? ' · Demo' : ''}</p>
        </div>

        <div className="bg-white/5 backdrop-blur border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
          {!IS_DEMO && needsSetup === true && (
            <div className="flex border-b border-white/10">
              <button onClick={() => setTab('login')}
                className={`flex-1 py-3.5 text-sm font-medium transition-colors ${tab === 'login' ? 'text-white bg-white/5 border-b-2 border-blue-500' : 'text-slate-400 hover:text-slate-200'}`}
              >로그인</button>
              <button onClick={() => setTab('setup')}
                className={`flex-1 py-3.5 text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${tab === 'setup' ? 'text-white bg-white/5 border-b-2 border-emerald-500' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <Settings className="w-3.5 h-3.5" />
                초기 설정
                {needsSetup === true && (
                  <span className="ml-1 bg-emerald-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold leading-none">필요</span>
                )}
              </button>
            </div>
          )}

          <div className="p-6">
            {checking ? (
              <div className="flex flex-col items-center gap-2 py-10">
                <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <p className="text-xs text-slate-500">API 서버 확인 중...</p>
              </div>
            ) : (IS_DEMO || needsSetup !== true || tab === 'login') ? (
              <>
                <LoginForm callbackUrl={callbackUrl} apiReachable={apiReachable === true} />
                {apiReachable && needsSetup && !IS_DEMO && (
                  <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                    <p className="text-xs text-amber-400 font-medium">⚠ 등록된 사용자가 없습니다</p>
                    <p className="text-xs text-amber-500/70 mt-0.5">
                      <button onClick={() => setTab('setup')} className="underline hover:text-amber-300">초기 설정 탭</button>에서 관리자 계정을 먼저 만들어주세요.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <>
                <SetupForm onSuccess={() => { setNeedsSetup(false); setTab('login') }} apiReachable={apiReachable === true} />
              </>
            )}
          </div>

          <div className="px-6 pb-5 border-t border-white/5 pt-3">
            <p className="text-xs text-slate-600 text-center">
              {IS_DEMO ? 'Demo Mode — 실제 데이터는 저장되지 않습니다' : '로그인 후 시스템 > 사용자 관리에서 추가 계정을 생성할 수 있습니다'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      {SSO_ONLY ? <SsoOnlyLogin /> : <LoginPageInner />}
    </Suspense>
  )
}
