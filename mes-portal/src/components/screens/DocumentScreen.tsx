'use client'

import { DESIGN_DEMO_MODE } from '@/lib/api-client'

import { useState, useEffect, useRef } from 'react'
import {
  FileText, FilePlus, Upload, CheckCircle, Archive,
  Download, Eye, Search, Filter, Clock, AlertCircle,
} from 'lucide-react'
import {
  documentApi,
  type Document as MesDocument,
  type DocumentType,
  type DocumentSummary,
  type CreateDocumentDto,
} from '@/lib/api-client'

// ── 상수 ────────────────────────────────────────────────────────
const DOC_TYPE_LABELS: Record<DocumentType, string> = {
  SOP:                '작업 표준 절차서',
  WORK_INSTRUCTION:   '작업지시서/도면',
  QUALITY_PLAN:       '품질 관리 계획',
  SAFETY:             '안전 지침',
  MAINTENANCE_MANUAL: '유지보수 매뉴얼',
  FORM:               '서식/양식',
  OTHER:              '기타',
}

const STATUS_CONFIG = {
  DRAFT:    { label: '초안',   bg: 'bg-slate-100 text-slate-600' },
  REVIEW:   { label: '검토중', bg: 'bg-yellow-100 text-yellow-700' },
  APPROVED: { label: '승인됨', bg: 'bg-green-100  text-green-700' },
  OBSOLETE: { label: '폐기',   bg: 'bg-red-100    text-red-600'   },
}

function formatBytes(bytes?: number | null) {
  if (!bytes) return '-'
  if (bytes < 1024)        return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// ── 등록 모달 ──────────────────────────────────────────────────
function CreateDocumentModal({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (doc: MesDocument) => void
}) {
  const [form, setForm] = useState<CreateDocumentDto>({
    title: '', type: 'SOP', version: '1.0',
  })
  const [file, setFile]     = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError]   = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const f = (k: keyof CreateDocumentDto, v: string) =>
    setForm(p => ({ ...p, [k]: v }))

  const handleSubmit = async () => {
    if (!form.title.trim()) { setError('제목을 입력해주세요'); return }
    setLoading(true); setError(null)
    try {
      const doc = await documentApi.create(form)
      if (file) await documentApi.uploadFile(doc.id, file)
      onCreated(doc)
    } catch (e: any) {
      setError(e?.message ?? '등록 실패')
    } finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h3 className="font-semibold text-gray-900">문서 등록</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">✕</button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 rounded-lg px-3 py-2 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />{error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">제목 *</label>
            <input
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="문서 제목을 입력하세요"
              value={form.title}
              onChange={e => f('title', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">유형 *</label>
              <select
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.type}
                onChange={e => f('type', e.target.value as DocumentType)}
              >
                {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">버전</label>
              <input
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.version ?? ''}
                onChange={e => f('version', e.target.value)}
                placeholder="1.0"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">설명</label>
            <textarea
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              rows={2}
              placeholder="문서에 대한 간단한 설명"
              value={form.description ?? ''}
              onChange={e => f('description', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">유효 시작일</label>
              <input
                type="date"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.effectiveAt ?? ''}
                onChange={e => f('effectiveAt', e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">만료일</label>
              <input
                type="date"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.expiresAt ?? ''}
                onChange={e => f('expiresAt', e.target.value)}
              />
            </div>
          </div>

          {/* 파일 첨부 */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">파일 첨부 (선택)</label>
            <div
              className="border-2 border-dashed border-gray-200 rounded-lg p-4 text-center cursor-pointer hover:border-blue-400 transition-colors"
              onClick={() => fileRef.current?.click()}
            >
              {file ? (
                <p className="text-sm text-blue-600 font-medium">{file.name} ({formatBytes(file.size)})</p>
              ) : (
                <p className="text-sm text-gray-400">클릭하여 파일 선택</p>
              )}
            </div>
            <input ref={fileRef} type="file" className="hidden" onChange={e => setFile(e.target.files?.[0] ?? null)} />
          </div>
        </div>

        <div className="flex justify-end gap-2 px-6 py-4 border-t">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50"
          >취소</button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white rounded-lg"
          >{loading ? '등록 중...' : '등록'}</button>
        </div>
      </div>
    </div>
  )
}

// ── 파일 업로드 모달 ────────────────────────────────────────────
function UploadModal({
  doc,
  onClose,
  onDone,
}: {
  doc: MesDocument
  onClose: () => void
  onDone: (updated: MesDocument) => void
}) {
  const [file, setFile]     = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const handleUpload = async () => {
    if (!file) return
    setLoading(true)
    try {
      const updated = await documentApi.uploadFile(doc.id, file)
      onDone(updated)
    } finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 space-y-4">
        <h3 className="font-semibold text-gray-900">파일 첨부 — {doc.docNumber}</h3>
        <div
          className="border-2 border-dashed border-gray-200 rounded-lg p-6 text-center cursor-pointer hover:border-blue-400"
          onClick={() => fileRef.current?.click()}
        >
          {file
            ? <p className="text-sm text-blue-600 font-medium">{file.name}</p>
            : <p className="text-sm text-gray-400">클릭하여 파일 선택</p>
          }
        </div>
        <input ref={fileRef} type="file" className="hidden" onChange={e => setFile(e.target.files?.[0] ?? null)} />
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm border border-gray-200 rounded-lg">취소</button>
          <button
            onClick={handleUpload}
            disabled={!file || loading}
            className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white rounded-lg"
          >{loading ? '업로드 중...' : '업로드'}</button>
        </div>
      </div>
    </div>
  )
}

// ── 메인 화면 ──────────────────────────────────────────────────
export default function DocumentScreen() {
  const [docs, setDocs]       = useState<MesDocument[]>([])
  const [summary, setSummary] = useState<DocumentSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch]   = useState('')
  const [typeFilter, setTypeFilter]   = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [uploadTarget, setUploadTarget] = useState<MesDocument | null>(null)
  const [selected, setSelected] = useState<MesDocument | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const [docRes, sumRes] = await Promise.all([
        documentApi.list({
          q:      search || undefined,
          type:   typeFilter  || undefined,
          status: statusFilter || undefined,
          limit:  50,
        }),
        documentApi.summary(),
      ])
      setDocs(Array.isArray(docRes) ? docRes : (docRes as any).data ?? [])
      setSummary(sumRes as any)
    } catch {
      setDocs([])
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [search, typeFilter, statusFilter])

  const handleApprove = async (doc: MesDocument) => {
    await documentApi.approve(doc.id, 'system')
    load()
  }

  const handleObsolete = async (doc: MesDocument) => {
    if (!confirm(`[${doc.docNumber}] ${doc.title}\n이 문서를 폐기 처리하시겠습니까?`)) return
    await documentApi.obsolete(doc.id)
    load()
  }

  const kpiCards = [
    { label: '전체',   value: summary?.total    ?? '-', icon: FileText,     color: 'text-blue-600',  bg: 'bg-blue-50' },
    { label: '승인됨', value: summary?.approved  ?? '-', icon: CheckCircle,  color: 'text-green-600', bg: 'bg-green-50' },
    { label: '검토중', value: summary?.review     ?? '-', icon: Clock,        color: 'text-yellow-600',bg: 'bg-yellow-50' },
    { label: '초안',   value: summary?.draft      ?? '-', icon: FilePlus,     color: 'text-slate-600', bg: 'bg-slate-50' },
  ]

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-6">
      {/* 헤더 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-900">문서 관리</h1>
          <p className="text-sm text-gray-500 mt-0.5">SOP / 작업 표준 / 품질 계획 문서 관리</p>
        </div>
        <button
          disabled={DESIGN_DEMO_MODE} onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          <FilePlus className="w-4 h-4" />
          <span className="hidden sm:inline">문서 등록</span>
        </button>
      </div>

      {/* KPI 카드 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpiCards.map(c => (
          <div key={c.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-gray-500">{c.label}</span>
              <div className={`${c.bg} rounded-lg p-1.5`}>
                <c.icon className={`w-4 h-4 ${c.color}`} />
              </div>
            </div>
            <div className="text-2xl font-bold text-gray-900">{c.value}</div>
          </div>
        ))}
      </div>

      {/* 필터 */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="문서 제목 검색..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <select
            className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
          >
            <option value="">전체 유형</option>
            {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select
            className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="">전체 상태</option>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 문서 목록 */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mr-3" />
            로딩 중...
          </div>
        ) : docs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400">
            <FileText className="w-10 h-10 mb-2 opacity-30" />
            <p className="text-sm">등록된 문서가 없습니다</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">문서번호</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">제목</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 hidden md:table-cell">유형</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500">상태</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500 hidden sm:table-cell">버전</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 hidden lg:table-cell">파일</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 hidden lg:table-cell">수정일</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {docs.map(doc => {
                  const sc = STATUS_CONFIG[doc.status]
                  return (
                    <tr
                      key={doc.id}
                      className={`hover:bg-gray-50 cursor-pointer transition-colors ${selected?.id === doc.id ? 'bg-blue-50' : ''}`}
                      onClick={() => setSelected(s => s?.id === doc.id ? null : doc)}
                    >
                      <td className="px-4 py-3 font-mono text-xs text-gray-600">{doc.docNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900 line-clamp-1">{doc.title}</div>
                        {doc.description && (
                          <div className="text-xs text-gray-400 line-clamp-1 mt-0.5">{doc.description}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell text-xs text-gray-500">
                        {DOC_TYPE_LABELS[doc.type]}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${sc.bg}`}>
                          {sc.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center hidden sm:table-cell text-xs text-gray-500">
                        v{doc.version} <span className="text-gray-300">/ Rev.{doc.revision}</span>
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell">
                        {doc.fileName ? (
                          <div className="flex items-center gap-1 text-xs text-blue-600">
                            <Download className="w-3.5 h-3.5" />
                            <span className="line-clamp-1 max-w-[120px]">{doc.fileName}</span>
                            <span className="text-gray-400">({formatBytes(doc.fileSize)})</span>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-300">없음</span>
                        )}
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell text-xs text-gray-400">
                        {new Date(doc.updatedAt).toLocaleDateString('ko-KR')}
                      </td>
                      <td className="px-4 py-3">
                        <div
                          className="flex items-center gap-1"
                          onClick={e => e.stopPropagation()}
                        >
                          <button
                            disabled={DESIGN_DEMO_MODE} onClick={() => setUploadTarget(doc)}
                            title="파일 첨부"
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                          >
                            <Upload className="w-3.5 h-3.5" />
                          </button>
                          {doc.status === 'REVIEW' && (
                            <button
                              disabled={DESIGN_DEMO_MODE} onClick={() => handleApprove(doc)}
                              title="승인"
                              className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {doc.status !== 'OBSOLETE' && (
                            <button
                              disabled={DESIGN_DEMO_MODE} onClick={() => handleObsolete(doc)}
                              title="폐기"
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 선택 문서 상세 패널 */}
      {selected && (
        <div className="bg-white rounded-xl border border-blue-100 shadow-sm p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">{selected.docNumber} — {selected.title}</h3>
            <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">✕</button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div><span className="text-xs text-gray-500 block">유형</span>{DOC_TYPE_LABELS[selected.type]}</div>
            <div><span className="text-xs text-gray-500 block">버전</span>v{selected.version} / Rev.{selected.revision}</div>
            <div>
              <span className="text-xs text-gray-500 block">상태</span>
              <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_CONFIG[selected.status].bg}`}>
                {STATUS_CONFIG[selected.status].label}
              </span>
            </div>
            <div><span className="text-xs text-gray-500 block">파일 크기</span>{formatBytes(selected.fileSize)}</div>
          </div>
          {selected.description && (
            <div><span className="text-xs text-gray-500 block mb-1">설명</span>
              <p className="text-sm text-gray-700">{selected.description}</p>
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            {selected.effectiveAt && (
              <div><span className="text-xs text-gray-500 block">유효 시작</span>
                {new Date(selected.effectiveAt).toLocaleDateString('ko-KR')}
              </div>
            )}
            {selected.expiresAt && (
              <div><span className="text-xs text-gray-500 block">만료일</span>
                {new Date(selected.expiresAt).toLocaleDateString('ko-KR')}
              </div>
            )}
            {selected.approvedAt && (
              <div><span className="text-xs text-gray-500 block">승인일</span>
                {new Date(selected.approvedAt).toLocaleDateString('ko-KR')}
              </div>
            )}
          </div>
          {selected.fileUrl && (
            <a
              href={`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}${selected.fileUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm text-blue-600 hover:underline"
            >
              <Download className="w-4 h-4" />
              {selected.fileName ?? '파일 다운로드'}
            </a>
          )}
        </div>
      )}

      {/* 모달 */}
      {showCreate && (
        <CreateDocumentModal
          onClose={() => setShowCreate(false)}
          onCreated={doc => { setShowCreate(false); setDocs(p => [doc, ...p]); load() }}
        />
      )}
      {uploadTarget && (
        <UploadModal
          doc={uploadTarget}
          onClose={() => setUploadTarget(null)}
          onDone={updated => {
            setUploadTarget(null)
            setDocs(p => p.map(d => d.id === updated.id ? updated : d))
          }}
        />
      )}
    </div>
  )
}
