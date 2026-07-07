'use client'

import { useState, useCallback } from 'react'
import { lotApi, type LotSearchResult, type LotTrace, ApiError } from '@/lib/api-client'

interface UseTraceabilityReturn {
  query:        string
  setQuery:     (q: string) => void
  results:      LotSearchResult[]
  searching:    boolean
  searchError:  string | null
  search:       (q: string) => Promise<void>

  trace:        LotTrace | null
  tracing:      boolean
  traceError:   string | null
  fetchTrace:   (lotNo: string) => Promise<void>
  clearTrace:   () => void
}

export function useTraceability(): UseTraceabilityReturn {
  const [query,       setQuery]       = useState('')
  const [results,     setResults]     = useState<LotSearchResult[]>([])
  const [searching,   setSearching]   = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [trace,      setTrace]      = useState<LotTrace | null>(null)
  const [tracing,    setTracing]    = useState(false)
  const [traceError, setTraceError] = useState<string | null>(null)

  const search = useCallback(async (q: string) => {
    if (!q.trim()) { setResults([]); return }
    setSearching(true); setSearchError(null)
    try {
      const data = await lotApi.search(q)
      setResults(data ?? [])
    } catch (e) {
      setSearchError(e instanceof ApiError ? e.message : '검색 실패')
    } finally {
      setSearching(false)
    }
  }, [])

  const fetchTrace = useCallback(async (lotNo: string) => {
    setTracing(true); setTraceError(null); setTrace(null)
    try {
      const data = await lotApi.trace(lotNo)
      setTrace(data)
    } catch (e) {
      setTraceError(e instanceof ApiError ? e.message : '추적 데이터를 불러오지 못했습니다.')
    } finally {
      setTracing(false)
    }
  }, [])

  const clearTrace = useCallback(() => {
    setTrace(null); setTraceError(null)
  }, [])

  return {
    query, setQuery,
    results, searching, searchError, search,
    trace, tracing, traceError, fetchTrace, clearTrace,
  }
}
