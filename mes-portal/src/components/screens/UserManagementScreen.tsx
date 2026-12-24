'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'
import { useAuth } from '@/hooks/useAuth'

import { useEffect, useState, useCallback } from 'react'
import {
  authApi, MesUser, Role, CreateUserDto, UserStatus,
} from '@/lib/api-client'
import {
  Users, Plus, RefreshCw, ShieldCheck, Lock, Unlock,
  UserX, UserCheck, KeyRound,
} from 'lucide-react'

// ─── 역할 권한 태그 색상 ─────────────────────────────────────
const ROLE_COLOR: Record<string, string> = {
  ADMIN:       'bg-red-100 text-red-700',
  MANAGER:     'bg-blue-100 text-blue-700',
  OPERATOR:    'bg-green-100 text-green-700',
  QUALITY:     'bg-purple-100 text-purple-700',
  MAINTENANCE: 'bg-orange-100 text-orange-700',
  VIEWER:      'bg-gray-100 text-gray-600',
}

const STATUS_COLOR: Record<UserStatus, string> = {
  ACTIVE:   'bg-green-100 text-green-700',
  INACTIVE: 'bg-gray-100 text-gray-500',
  LOCKED:   'bg-red-100 text-red-700',
}

const STATUS_LABEL: Record<UserStatus, string> = {
  ACTIVE:   '활성',
  INACTIVE: '비활성',
  LOCKED:   '잠금',
}

// ─── 사용자 생성 모달 ─────────────────────────────────────────
function CreateUserModal({
  roles,
  onClose,
  onCreated,
}: {
  roles: Role[]
  onClose: () => void
  onCreated: () => void
}) {
  const [form, setForm] = useState<CreateUserDto>({
    username: '', email: '', password: '', name: '', roleId: roles[0]?.id ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (k: keyof CreateUserDto, v: string) =>
    setForm(prev => ({ ...prev, [k]: v }))

  const handleSubmit = async () => {
    if (!form.username || !form.email || !form.password || !form.name || !form.roleId) {
      setError('필수 항목을 모두 입력해주세요.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await authApi.createUser(form)
      onCreated()
      onClose()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '사용자 생성 실패')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg">
        <div className="flex items-center justify-between p-5 border-b">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            신규 사용자 등록
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">{error}</div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">아이디 *</label>
              <input
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                placeholder="admin"
                value={form.username}
                onChange={e => set('username', e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">이름 *</label>
              <input
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                placeholder="홍길동"
                value={form.name}
                onChange={e => set('name', e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">이메일 *</label>
            <input
              type="email"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              placeholder="user@company.com"
              value={form.email}
              onChange={e => set('email', e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">비밀번호 * (6자 이상)</label>
            <input
              type="password"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              placeholder="••••••"
              value={form.password}
              onChange={e => set('password', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">역할 *</label>
              <select
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                value={form.roleId}
                onChange={e => set('roleId', e.target.value)}
              >
                {roles.map(r => (
                  <option key={r.id} value={r.id}>{r.name} ({r.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">부서</label>
              <input
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                placeholder="생산부"
                value={form.department ?? ''}
                onChange={e => set('department', e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 px-5 py-4 border-t">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50">
            취소
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? '등록 중...' : '사용자 등록'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── 역할 카드 ──────────────────────────────────────────────
function RoleCard({ role }: { role: Role }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between mb-2">
        <div>
          <span className={`inline-block text-xs font-bold px-2 py-0.5 rounded-full mb-1 ${ROLE_COLOR[role.code] ?? 'bg-gray-100 text-gray-700'}`}>
            {role.code}
          </span>
          <div className="font-medium text-gray-900 text-sm">{role.name}</div>
          {role.description && (
            <div className="text-xs text-gray-400 mt-0.5">{role.description}</div>
          )}
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-gray-800">{role._count?.users ?? 0}</div>
          <div className="text-xs text-gray-400">사용자</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {role.permissions.slice(0, 5).map(p => (
          <span key={p} className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono">{p}</span>
        ))}
        {role.permissions.length > 5 && (
          <span className="text-xs text-gray-400">+{role.permissions.length - 5}개</span>
        )}
      </div>
    </div>
  )
}

// ─── 메인 화면 ────────────────────────────────────────────────
export default function UserManagementScreen({ initialTab = "users" }: { initialTab?: "users" | "roles" }) {
  const { can } = useAuth()
  const canManage = !DESIGN_DEMO_MODE && can('*')
  const [users, setUsers]       = useState<MesUser[]>([])
  const [roles, setRoles]       = useState<Role[]>([])
  const [loading, setLoading]   = useState(true)
  const [activeTab, setTab]     = useState<'users' | 'roles'>(initialTab)
  const [filterStatus, setFS]   = useState<string>('')
  const [filterRole, setFR]     = useState<string>('')
  const [showCreate, setCreate] = useState(false)
  const [actionId, setActionId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [u, r] = await Promise.all([
        authApi.listUsers({ status: filterStatus as UserStatus | undefined }),
        authApi.listRoles(),
      ])
      setUsers(u)
      setRoles(r)
    } catch { /* API 미연결 상태 허용 */ }
    finally { setLoading(false) }
  }, [filterStatus])

  useEffect(() => { load() }, [load])

  const filteredUsers = users.filter(u =>
    !filterRole || u.role.id === filterRole
  )

  const handleStatusChange = async (id: string, status: UserStatus) => {
    if (!canManage) return
    setActionId(id)
    try {
      await authApi.updateUserStatus(id, status)
      load()
    } catch { /* ignore */ }
    finally { setActionId(null) }
  }

  // KPI 요약
  const activeCount   = users.filter(u => u.status === 'ACTIVE').length
  const inactiveCount = users.filter(u => u.status === 'INACTIVE').length
  const lockedCount   = users.filter(u => u.status === 'LOCKED').length

  return (
    <div className="flex flex-col gap-5 p-5">
      {/* 헤더 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-blue-600" />
            사용자 & 권한 관리
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">RBAC 기반 사용자 계정 및 역할 권한 관리</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50"
          >
            <RefreshCw className="w-4 h-4" /> 새로고침
          </button>
          <button
            disabled={!canManage} onClick={() => { if (canManage) setCreate(true) }}
            className="flex items-center gap-1.5 px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" /> 사용자 추가
          </button>
        </div>
      </div>

      {/* KPI 요약 */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: '전체 계정', value: users.length, color: 'text-gray-800' },
          { label: '활성', value: activeCount, color: 'text-green-600' },
          { label: '비활성', value: inactiveCount, color: 'text-gray-500' },
          { label: '잠금', value: lockedCount, color: 'text-red-600' },
        ].map(k => (
          <div key={k.label} className="bg-white border border-gray-200 rounded-xl p-4 text-center">
            <div className={`text-3xl font-bold ${k.color}`}>{k.value}</div>
            <div className="text-xs text-gray-500 mt-1">{k.label}</div>
          </div>
        ))}
      </div>

      {/* 탭 */}
      <div className="flex border-b border-gray-200">
        {[
          { key: 'users', label: '사용자 목록', icon: Users },
          { key: 'roles', label: '역할 & 권한', icon: KeyRound },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as 'users' | 'roles')}
            className={`flex items-center gap-1.5 px-5 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === t.key
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* 사용자 목록 탭 */}
      {activeTab === 'users' && (
        <>
          {/* 필터 */}
          <div className="flex gap-3">
            <select
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm min-w-[140px]"
              value={filterStatus}
              onChange={e => setFS(e.target.value)}
            >
              <option value="">전체 상태</option>
              <option value="ACTIVE">활성</option>
              <option value="INACTIVE">비활성</option>
              <option value="LOCKED">잠금</option>
            </select>
            <select
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm min-w-[160px]"
              value={filterRole}
              onChange={e => setFR(e.target.value)}
            >
              <option value="">전체 역할</option>
              {roles.map(r => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          {/* 테이블 */}
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center h-40 text-gray-400 text-sm">로딩 중...</div>
            ) : filteredUsers.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-gray-400 gap-2">
                <Users className="w-8 h-8 opacity-40" />
                <span className="text-sm">
                  {users.length === 0
                    ? '사용자가 없습니다. 새 사용자를 추가하거나 API 서버를 확인해주세요.'
                    : '필터 조건에 해당하는 사용자가 없습니다.'}
                </span>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-4 py-3 font-medium text-gray-600">아이디</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">이름</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">이메일</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">역할</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">부서</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">상태</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">마지막 로그인</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">작업</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(user => (
                    <tr key={user.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono font-medium text-gray-800">{user.username}</td>
                      <td className="px-4 py-3 font-medium">{user.name}</td>
                      <td className="px-4 py-3 text-gray-500">{user.email}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${ROLE_COLOR[user.role.code] ?? 'bg-gray-100 text-gray-700'}`}>
                          {user.role.name}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-500">{user.department ?? '-'}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-medium px-2 py-1 rounded-full ${STATUS_COLOR[user.status]}`}>
                          {STATUS_LABEL[user.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs">
                        {user.lastLoginAt
                          ? new Date(user.lastLoginAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })
                          : '-'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          {user.status !== 'ACTIVE' && (
                            <button
                              onClick={() => handleStatusChange(user.id, 'ACTIVE')}
                              disabled={!canManage || actionId === user.id}
                              title="활성화"
                              className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg disabled:opacity-50"
                            >
                              <UserCheck className="w-4 h-4" />
                            </button>
                          )}
                          {user.status === 'ACTIVE' && (
                            <button
                              onClick={() => handleStatusChange(user.id, 'INACTIVE')}
                              disabled={!canManage || actionId === user.id}
                              title="비활성화"
                              className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg disabled:opacity-50"
                            >
                              <UserX className="w-4 h-4" />
                            </button>
                          )}
                          {user.status !== 'LOCKED' ? (
                            <button
                              onClick={() => handleStatusChange(user.id, 'LOCKED')}
                              disabled={!canManage || actionId === user.id}
                              title="잠금"
                              className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-50"
                            >
                              <Lock className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              onClick={() => handleStatusChange(user.id, 'ACTIVE')}
                              disabled={!canManage || actionId === user.id}
                              title="잠금 해제"
                              className="p-1.5 text-orange-500 hover:bg-orange-50 rounded-lg disabled:opacity-50"
                            >
                              <Unlock className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* 역할 & 권한 탭 */}
      {activeTab === 'roles' && (
        <div>
          {loading ? (
            <div className="text-center text-gray-400 py-10 text-sm">로딩 중...</div>
          ) : (
            <>
              <div className="mb-3 text-sm text-gray-500">
                시스템 기본 역할 {roles.filter(r => r.isSystem).length}개 — 앱 시작 시 자동 생성됩니다.
              </div>
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
                {roles.map(r => <RoleCard key={r.id} role={r} />)}
              </div>
              {roles.length === 0 && (
                <div className="text-center text-gray-400 py-10 text-sm">
                  역할 데이터 없음 — API 서버를 실행하면 기본 역할이 자동 생성됩니다.
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 사용자 생성 모달 */}
      {showCreate && canManage && (
        <CreateUserModal
          roles={roles}
          onClose={() => setCreate(false)}
          onCreated={load}
        />
      )}
    </div>
  )
}
