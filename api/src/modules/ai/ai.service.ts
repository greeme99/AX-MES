import { Injectable, Logger } from '@nestjs/common'

const AI_URL = process.env.AI_SERVICE_URL ?? 'http://localhost:8000'

/** 5분 인메모리 캐시 */
interface CacheEntry<T> { data: T; expiresAt: number }
const cache = new Map<string, CacheEntry<unknown>>()
const TTL_MS = 5 * 60 * 1000

function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const entry = cache.get(key) as CacheEntry<T> | undefined
  if (entry && Date.now() < entry.expiresAt) return Promise.resolve(entry.data)
  return fn().then(data => {
    cache.set(key, { data, expiresAt: Date.now() + TTL_MS })
    return data
  })
}

async function fetchAI(path: string, params?: Record<string, string | number>): Promise<unknown> {
  const url = new URL(`${AI_URL}${path}`)
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v))
    })
  }
  const res = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`AI service error: ${res.status}`)
  return res.json()
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name)

  async getHealth() {
    return fetchAI('/health').catch(() => ({ status: 'unreachable', db: 'unknown' }))
  }

  async getQualitySummary() {
    return cached('quality:summary', () => fetchAI('/predict/quality/summary'))
      .catch(e => { this.logger.warn(`AI summary failed: ${e.message}`); return this.fallbackSummary() })
  }

  async getQualityHeatmap() {
    return cached('quality:heatmap', () => fetchAI('/predict/quality/heatmap'))
      .catch(e => { this.logger.warn(`AI heatmap failed: ${e.message}`); return this.fallbackHeatmap() })
  }

  async getQualityTrend(workCenterId?: string, itemId?: string, days = 14) {
    const key = `quality:trend:${workCenterId}:${itemId}:${days}`
    const params: Record<string, string | number> = { days }
    if (workCenterId) params.workCenterId = workCenterId
    if (itemId)       params.itemId       = itemId
    return cached(key, () => fetchAI('/predict/quality/trend', params))
      .catch(e => { this.logger.warn(`AI trend failed: ${e.message}`); return this.fallbackTrend() })
  }

  async getQualityAnomalies() {
    return cached('quality:anomalies', () => fetchAI('/predict/quality/anomalies'))
      .catch(e => { this.logger.warn(`AI anomalies failed: ${e.message}`); return { anomalies: [], count: 0 } })
  }

  /** AI 서비스 미기동 시 정적 fallback */
  private fallbackSummary() {
    return {
      totalCells: 0, avgDefectRate: 0, maxDefectRate: 0,
      criticalCount: 0, highCount: 0, mediumCount: 0, lowCount: 0,
      anomalyCount: 0, generatedAt: new Date().toISOString(),
      _fallback: true,
    }
  }
  private fallbackHeatmap() {
    return { heatmap: [], highRiskCount: 0, anomalyCount: 0, avgDefectRate: 0, _fallback: true }
  }
  private fallbackTrend() {
    return { points: [], currentRate: 0, predictedRate: 0, riskLevel: 'LOW', trend: 'STABLE', _fallback: true }
  }
}
