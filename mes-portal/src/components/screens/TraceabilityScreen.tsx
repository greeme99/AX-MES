'use client'

// ─────────────────────────────────────────────────────────────
// TraceabilityScreen – LOT / WO번호 기반 계보 추적 화면
// Step 2-B: 생산 → 공정 → 실적 → 검사 전 이력 시각화
// ─────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from 'react'
import {
  Search, AlertCircle, Clock, CheckCircle, XCircle,
  Box, MapPin, Tag, Layers, Users, RefreshCw, ArrowRight,
} from 'lucide-react'
import { useTraceability } from '@/hooks/useTraceability'
import { DESIGN_DEMO_MODE, ncrApi, type Ncr, type LotSearchResult, type LotTraceOperation, type WoStatus, type OpStatus } from '@/lib/api-client'

// ── 상수 ─────────────────────────────────────────────────────
const WO_STATUS_LABEL: Record<WoStatus, string> = {
  PLANNED:     '계획',
  RELEASED:    '릴리즈',
  IN_PROGRESS: '진행중',
  ON_HOLD:     '보류',
  COMPLETED:   '완료',
  CLOSED:      '마감',
  CANCELLED:   '취소',
}
const WO_STATUS_COLOR: Record<WoStatus, string> = {
  PLANNED:     'bg-gray-100 text-gray-600',
  RELEASED:    'bg-blue-100 text-blue-700',
  IN_PROGRESS: 'bg-yellow-100 text-yellow-700',
  ON_HOLD:     'bg-orange-100 text-orange-700',
  COMPLETED:   'bg-green-100 text-green-700',
  CLOSED:      'bg-purple-100 text-purple-700',
  CANCELLED:   'bg-red-100 text-red-600',
}

const OP_STATUS_LABEL: Record<OpStatus, string> = {
  WAITING:     '대기',
  IN_PROGRESS: '진행중',
  COMPLETED:   '완료',
  SKIPPED:     '스킵',
  ON_HOLD:     '보류',
}
const OP_STATUS_COLOR: Record<OpStatus, string> = {
  WAITING:     'border-gray-300 bg-gray-50 text-gray-500',
  IN_PROGRESS: 'border-yellow-400 bg-yellow-50 text-yellow-700',
  COMPLETED:   'border-green-400 bg-green-50 text-green-700',
  SKIPPED:     'border-gray-400 bg-gray-100 text-gray-500',
  ON_HOLD:     'border-orange-400 bg-orange-50 text-orange-700',
}

const RESULT_COLOR: Record<string, string> = {
  PASS:        'text-green-600 bg-green-50',
  FAIL:        'text-red-600 bg-red-50',
  CONDITIONAL: 'text-orange-600 bg-orange-50',
}
const RESULT_LABEL: Record<string, string> = {
  PASS: '합격', FAIL: '불합격', CONDITIONAL: '조건부합격',
}
const INSP_LABEL: Record<string, string> = {
  INCOMING: '수입검사', IN_PROCESS: '공정검사', FINAL: '최종검사', OUTGOING: '출하검사',
}

// ── 날짜 포맷 ─────────────────────────────────────────────────
function fmt(v?: string | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString('ko-KR', {
    month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}
function fmtDate(v?: string | null) {
  if (!v) return '-'
  return new Date(v).toLocaleDateString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

// ── 검색결과 행 ───────────────────────────────────────────────
function SearchResultRow({
  r, selected, onClick,
}: { r: LotSearchResult; selected: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-3 py-2.5 border-b border-gray-100 hover:bg-blue-50 transition-colors ${
        selected ? 'bg-blue-50 border-l-2 border-l-blue-500' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Tag className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <span className="text-[11px] font-mono font-semibold text-gray-800 truncate">{r.lotNo ?? r.woNumber}</span>
        </div>
        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${WO_STATUS_COLOR[r.status]}`}>
          {WO_STATUS_LABEL[r.status]}
        </span>
      </div>
      <div className="mt-0.5 pl-5.5 text-[10px] text-gray-500 truncate">
        {r.item.itemCode} · {r.item.name}
      </div>
      <div className="mt-0.5 pl-5.5 text-[10px] text-gray-400">
        {fmtDate(r.plannedStart)} → {fmtDate(r.plannedEnd)}
      </div>
    </button>
  )
}

// LOT is resolved to its persisted WO. Query NCRs by that exact WO id.
function LotNcrHistory({ workOrderId }: { workOrderId: string }) {
  const [rows, setRows] = useState<Ncr[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  useEffect(() => {
    let cancelled = false
    ncrApi.list({ workOrderId, limit: 50 })
      .then(r => { if (!cancelled) { setRows(r.data); setTotal(r.total) } })
      .catch(() => { if (!cancelled) setError(true) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [workOrderId])
  const statusLabel: Record<Ncr['status'], string> = { OPEN: '개설', REWORK_IN_PROGRESS: '재작업중', CLOSED: '종결', SCRAPPED: '폐기' }
  return (
    <section className="bg-white border border-gray-200 rounded-lg p-3 mb-4" aria-label="부적합 이력">
      <h3 className="text-[11px] font-semibold text-gray-700 mb-2">NCR 부적합 이력 {loading || error ? '' : '(' + total + '건)'}</h3>
      {loading ? <p className="text-[10px] text-gray-500">NCR 조회 중…</p> :
       error ? <p className="text-[11px] text-red-600">부적합 이력을 불러오지 못했습니다.</p> :
       rows.length === 0 ? <p className="text-[10px] text-gray-400">등록된 부적합 이력 없음</p> :
       <div className="space-y-2">
         {rows.map(r => <article key={r.id} className="border rounded p-2 text-[11px]">
           <div className="flex flex-wrap gap-2 items-center">
             <span className="font-mono font-semibold text-red-700">{r.ncrNumber}</span>
             <span>{statusLabel[r.status]}</span>
             <span>불량 {Number(r.defectQty)}</span>
             <span>{r.operation?.routingStep?.operationName ?? (r.operation ? '공정 ' + r.operation.sequence : '작업지시 단위')}</span>
           </div>
           <p className="mt-1 text-gray-600 break-words">{r.description}</p>
         </article>)}
         {total > rows.length && <p className="text-[10px] text-gray-500">최근 {rows.length}건 표시 · 전체 {total}건</p>}
       </div>}
    </section>
  )
}

// ── 공정 타임라인 카드 ────────────────────────────────────────
type MaterialRow = { lotNo: string | null; actualQty: string | number; inputAt: string | null; material: { itemCode: string; name: string; unit: string } }

function LotMaterials({ rows }: { rows: MaterialRow[] }) {
  return (
    <div className="border border-gray-200 rounded-lg p-3">
      <h3 className="text-[11px] font-semibold text-gray-700 mb-2">투입 자재 ({rows.length}건)</h3>
      {rows.length === 0 ? <p className="text-[10px] text-gray-400">자재투입 기록이 없습니다</p> : (
        <ul className="space-y-1 text-[10px] text-gray-700">
          {rows.map((r, i) => (
            <li key={i} className="flex flex-wrap gap-2">
              <span className="font-mono">{r.material.itemCode}</span>
              <span>{r.material.name}</span>
              <span>{Number(r.actualQty)} {r.material.unit}</span>
              <span className="font-mono text-blue-700">{r.lotNo ?? 'LOT 미등록'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function OpCard({ op, last, inspectionOnly = false }: { op: LotTraceOperation; last: boolean; inspectionOnly?: boolean }) {
  const [open, setOpen] = useState(true)

  const totalGood   = op.productionResults.reduce((s, r) => s + Number(r.goodQty), 0)
  const totalDefect = op.productionResults.reduce((s, r) => s + Number(r.defectQty), 0)
  const defectRate  = totalGood + totalDefect > 0
    ? ((totalDefect / (totalGood + totalDefect)) * 100).toFixed(1)
    : '-'

  const mainOperator = op.laborLogs[0]?.operator

  return (
    <div className="flex gap-3">
      {/* 타임라인 선 */}
      <div className="flex flex-col items-center shrink-0 pt-1">
        <div className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[10px] font-bold shrink-0 ${OP_STATUS_COLOR[op.status]}`}>
          {op.sequence}
        </div>
        {!last && <div className="w-0.5 flex-1 bg-gray-200 my-1" />}
      </div>

      {/* 카드 내용 */}
      <div className={`flex-1 mb-4 border rounded-lg overflow-hidden ${op.status === 'COMPLETED' ? 'border-green-200' : 'border-gray-200'}`}>
        {/* 헤더 */}
        <button
          onClick={() => setOpen(o => !o)}
          className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
        >
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-[11px] font-semibold text-gray-800">
              {op.routingStep?.operationName ?? `공정 ${op.sequence}`}
            </span>
            {op.routingStep?.workCenter && (
              <span className="text-[10px] text-gray-500">[{op.routingStep.workCenter.name}]</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${OP_STATUS_COLOR[op.status]}`}>
              {OP_STATUS_LABEL[op.status]}
            </span>
            <span className="text-gray-400 text-[10px]">{open ? '▲' : '▼'}</span>
          </div>
        </button>

        {open && (
          <div className="px-3 py-2.5 space-y-3">
            {/* 기본정보 */}
            <div className="grid grid-cols-3 gap-2 text-[10px]">
              <div>
                <span className="text-gray-400">설비</span>
                <div className="font-medium text-gray-700 mt-0.5">
                  {op.machine ? `${op.machine.machineCode} ${op.machine.name}` : '-'}
                </div>
              </div>
              <div>
                <span className="text-gray-400">작업자</span>
                <div className="font-medium text-gray-700 mt-0.5 flex items-center gap-1">
                  <Users className="w-3 h-3 text-gray-400" />
                  {mainOperator ? `${mainOperator.name} (${mainOperator.employeeNo})` : '-'}
                </div>
              </div>
              <div>
                <span className="text-gray-400">시작 / 완료</span>
                <div className="font-medium text-gray-700 mt-0.5">
                  {fmt(op.startedAt)} → {fmt(op.completedAt)}
                </div>
              </div>
            </div>

            {/* 생산실적 */}
            {!inspectionOnly && op.productionResults.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Layers className="w-3 h-3 text-blue-400" />
                  <span className="text-[10px] font-semibold text-gray-600">생산실적</span>
                </div>
                <div className="flex gap-4 text-[10px]">
                  <div className="flex items-center gap-1 text-green-700">
                    <CheckCircle className="w-3 h-3" />
                    <span>양품 <b>{totalGood}</b></span>
                  </div>
                  <div className="flex items-center gap-1 text-red-600">
                    <XCircle className="w-3 h-3" />
                    <span>불량 <b>{totalDefect}</b></span>
                  </div>
                  <div className="text-gray-500">
                    불량률 <b>{defectRate}%</b>
                  </div>
                  <div className="text-gray-400">
                    최종보고: {fmt(op.productionResults[op.productionResults.length - 1]?.reportedAt)}
                  </div>
                </div>
              </div>
            )}

            {/* 검사이력 */}
            {op.inspections.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <CheckCircle className="w-3 h-3 text-purple-400" />
                  <span className="text-[10px] font-semibold text-gray-600">검사이력</span>
                </div>
                <div className="space-y-1">
                  {op.inspections.map((ins, i) => (
                    <div key={i} className="flex items-center gap-3 text-[10px] bg-gray-50 rounded px-2 py-1.5">
                      <span className="text-gray-500 shrink-0">{INSP_LABEL[ins.inspectionType] ?? ins.inspectionType}</span>
                      <span className={`px-1.5 py-0.5 rounded font-medium shrink-0 ${RESULT_COLOR[ins.result] ?? ''}`}>
                        {RESULT_LABEL[ins.result] ?? ins.result}
                      </span>
                      <span className="text-gray-500">합격 {ins.passQty} / 불합격 {ins.failQty}</span>
                      <span className="text-gray-400 ml-auto shrink-0">{fmt(ins.inspectedAt)}</span>
                      {ins.note && <span className="text-gray-400 truncate max-w-[120px]" title={ins.note}>{ins.note}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 실적/검사 없음 */}
            {(inspectionOnly ? op.inspections.length === 0 : op.productionResults.length === 0 && op.inspections.length === 0) && (
              <div className="text-[10px] text-gray-400 py-1">실적 및 검사 데이터 없음</div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── 메인 화면 ─────────────────────────────────────────────────
export default function TraceabilityScreen({ inspectionOnly = false, modelSearch = false }: { inspectionOnly?: boolean; modelSearch?: boolean } = {}) {
  const {
    query, setQuery,
    results, searching, searchError, search,
    trace, tracing, traceError, fetchTrace, clearTrace,
  } = useTraceability()
  const visibleOperations = inspectionOnly ? (trace?.operations.filter(op => op.inspections.length > 0) ?? []) : (trace?.operations ?? [])

  const [selectedLotNo, setSelectedLotNo] = useState<string | null>(null)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // 디바운스 검색
  function handleInput(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value
    setQuery(v)
    if (selectedLotNo) { setSelectedLotNo(null); clearTrace() }
    if (searchTimer.current) clearTimeout(searchTimer.current)
    if (modelSearch && DESIGN_DEMO_MODE) return
    searchTimer.current = setTimeout(() => search(v), 350)
  }

  function handleSelect(r: LotSearchResult) {
    const lotNo = r.lotNo ?? r.woNumber
    setSelectedLotNo(lotNo)
    fetchTrace(lotNo)
  }

  function handleRefresh() {
    if (selectedLotNo) fetchTrace(selectedLotNo)
  }

  // 컴포넌트 언마운트 시 타이머 정리
  useEffect(() => {
    return () => { if (searchTimer.current) clearTimeout(searchTimer.current) }
  }, [])

  return (
    <div className="flex h-full overflow-hidden bg-gray-50">

      {/* ── 왼쪽: 검색 패널 ────────────────────────────────── */}
      <div className="w-64 flex flex-col border-r border-gray-200 bg-white shrink-0">
        {/* 검색 헤더 */}
        <div className="px-3 py-3 border-b border-gray-100">
          <div className="text-[11px] font-semibold text-gray-700 mb-2 flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-blue-500" />
            {inspectionOnly ? 'LOT 검사결과 조회' : 'LOT / WO 검색'}
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input
              value={query}
              onChange={handleInput}
              placeholder={modelSearch ? '모델 품목코드/명, LOT 또는 WO' : 'LOT-… 또는 WO-…'}
              disabled={modelSearch && DESIGN_DEMO_MODE}
              className="w-full pl-8 pr-3 py-1.5 text-[11px] border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>
        </div>

        {modelSearch && <p className="px-3 py-2 text-[10px] text-gray-500 border-b border-gray-100">모델 코드/품목명 검색은 저장된 작업지시 중 최근 최대 20개 LOT/WO를 찾습니다. 자재구성이나 ERP model mapping은 포함하지 않습니다.</p>}
        {modelSearch && DESIGN_DEMO_MODE && <p className="px-3 py-2 text-[10px] text-amber-700 bg-amber-50">데모 모드에서는 실제 모델/LOT 계보 검색을 제공하지 않습니다.</p>}
        {/* 검색 결과 */}
        <div className="flex-1 overflow-y-auto">
          {searching && (
            <div className="flex items-center justify-center py-8 text-gray-400 text-[11px] gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              검색 중…
            </div>
          )}
          {searchError && (
            <div className="px-3 py-3 text-[11px] text-red-500 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5" /> {searchError}
            </div>
          )}
          {!searching && !searchError && query && results.length === 0 && (
            <div className="px-3 py-8 text-center text-[11px] text-gray-400">검색 결과 없음</div>
          )}
          {!searching && !query && (
            <div className="px-3 py-6 text-center text-[11px] text-gray-400">
              LOT번호 또는 WO번호를 입력하세요
            </div>
          )}
          {results.map(r => (
            <SearchResultRow
              key={r.id}
              r={r}
              selected={selectedLotNo === (r.lotNo ?? r.woNumber)}
              onClick={() => handleSelect(r)}
            />
          ))}
        </div>
      </div>

      {/* ── 오른쪽: 계보 패널 ──────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-200 bg-white shrink-0">
          <div className="flex items-center gap-2">
            <Box className="w-4 h-4 text-blue-500" />
            <span className="text-[12px] font-semibold text-gray-800">
              {trace ? `${inspectionOnly ? 'LOT 검사결과' : 'LOT 계보'}: ${trace.lotNo ?? '-'}` : inspectionOnly ? 'LOT 검사결과 조회' : modelSearch ? '모델별 생산 계통도' : 'LOT 계보 추적'}
            </span>
            {trace && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${WO_STATUS_COLOR[trace.status]}`}>
                {WO_STATUS_LABEL[trace.status]}
              </span>
            )}
          </div>
          {trace && (
            <button
              onClick={handleRefresh}
              disabled={tracing}
              className="flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-800 px-2 py-1 rounded hover:bg-blue-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${tracing ? 'animate-spin' : ''}`} />
              새로고침
            </button>
          )}
        </div>

        {/* 콘텐츠 */}
        <div className="flex-1 overflow-y-auto p-4">

          {/* 로딩 */}
          {tracing && (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-400">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-400" />
              <span className="text-[12px]">LOT 계보 조회 중…</span>
            </div>
          )}

          {/* 에러 */}
          {!tracing && traceError && (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <AlertCircle className="w-8 h-8 text-red-400" />
              <span className="text-[12px] text-red-500">{traceError}</span>
              <button onClick={handleRefresh} className="text-[11px] text-blue-600 hover:underline">
                다시 시도
              </button>
            </div>
          )}

          {/* 빈 상태 */}
          {!tracing && !traceError && !trace && (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-300">
              <Box className="w-10 h-10" />
              <span className="text-[12px]">좌측에서 LOT 또는 WO를 선택하면<br className="hidden" /> 계보가 표시됩니다</span>
            </div>
          )}

          {/* 계보 상세 */}
          {!tracing && !traceError && trace && (
            <div className="max-w-3xl mx-auto">

              {!inspectionOnly && <div className="bg-white border border-gray-200 rounded-lg p-4 mb-5">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px]">
                  <div>
                    <div className="text-gray-400 text-[10px]">WO 번호</div>
                    <div className="font-mono font-semibold text-gray-800 mt-0.5">{trace.woNumber}</div>
                  </div>
                  <div>
                    <div className="text-gray-400 text-[10px]">LOT 번호</div>
                    <div className="font-mono font-semibold text-blue-700 mt-0.5">{trace.lotNo ?? '-'}</div>
                  </div>
                  <div>
                    <div className="text-gray-400 text-[10px]">품목</div>
                    <div className="font-medium text-gray-800 mt-0.5">{trace.item.name}</div>
                    <div className="text-gray-400 text-[10px]">{trace.item.itemCode}</div>
                  </div>
                  <div>
                    <div className="text-gray-400 text-[10px]">수량</div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className="font-semibold text-gray-800">계획 {trace.plannedQty}</span>
                      <ArrowRight className="w-3 h-3 text-gray-400" />
                      <span className="font-semibold text-green-700">완료 {trace.completedQty}</span>
                    </div>
                    {Number(trace.defectQty) > 0 && (
                      <div className="text-red-500 text-[10px] mt-0.5">불량 {trace.defectQty}</div>
                    )}
                  </div>
                  <div>
                    <div className="text-gray-400 text-[10px]">계획 기간</div>
                    <div className="font-medium text-gray-700 mt-0.5">
                      {fmtDate(trace.plannedStart)} ~ {fmtDate(trace.plannedEnd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-gray-400 text-[10px]">실적 기간</div>
                    <div className="font-medium text-gray-700 mt-0.5">
                      {trace.actualStart ? `${fmtDate(trace.actualStart)} ~ ${fmtDate(trace.actualEnd)}` : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-gray-400 text-[10px]">라우팅 버전</div>
                    <div className="font-medium text-gray-700 mt-0.5">
                      {trace.routing ? `v${trace.routing.version}` : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-gray-400 text-[10px]">총 공정</div>
                    <div className="font-medium text-gray-700 mt-0.5">
                      {trace.operations.length}개
                    </div>
                  </div>
                </div>

                {/* 상태 KPI 바 */}
                <div className="mt-3 pt-3 border-t border-gray-100 flex items-center gap-3">
                  {(['WAITING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED', 'ON_HOLD'] as OpStatus[]).map(s => {
                    const cnt = trace.operations.filter(o => o.status === s).length
                    if (cnt === 0) return null
                    return (
                      <div key={s} className="flex items-center gap-1 text-[10px]">
                        <span className={`px-1.5 py-0.5 rounded ${OP_STATUS_COLOR[s]}`}>{OP_STATUS_LABEL[s]}</span>
                        <span className="font-semibold text-gray-700">{cnt}</span>
                      </div>
                    )
                  })}
                  <div className="ml-auto text-[10px] flex items-center gap-1 text-gray-500">
                    <Clock className="w-3 h-3" />
                    완료율 {trace.operations.length > 0
                      ? Math.round(trace.operations.filter(o => o.status === 'COMPLETED' || o.status === 'SKIPPED').length / trace.operations.length * 100)
                      : 0}%
                  </div>
                </div>
              </div>}

              {!inspectionOnly && <LotNcrHistory key={trace.id} workOrderId={trace.id} />}
              {!inspectionOnly && <LotMaterials rows={(trace as unknown as { materialInputs?: MaterialRow[] }).materialInputs ?? []} />}

              {/* 공정 타임라인 */}
              <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                {inspectionOnly ? '검사 결과' : '공정 계보'}
              </div>
              {visibleOperations.length === 0 ? (
                <div className="text-center text-[11px] text-gray-400 py-8">{inspectionOnly ? '이 LOT에 검사 기록이 없습니다.' : '공정 데이터 없음 (미릴리즈 상태)'}</div>
              ) : (
                visibleOperations.map((op, i) => (
                  <OpCard key={op.id} op={op} last={i === visibleOperations.length - 1} inspectionOnly={inspectionOnly} />
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
