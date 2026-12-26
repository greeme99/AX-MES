import { readFileSync } from 'node:fs'
import type { Server } from 'node:https'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { HttpException } from '@nestjs/common'
import { ShipmentInstructionCorrelationService } from './shipment-instruction-correlation.service'
import { ShipmentLotReservationEvidenceService } from './shipment-lot-reservation-evidence.service'
import { createErpEvidenceMtlsServer } from '../integration/erp-evidence-mtls.server'

const INSTRUCTION_PATH = '/internal/erp/shipment-instruction-issued'
const RESERVATION_PATH = '/internal/erp/shipment-lot-reservation-created'
const MAX_BODY_BYTES = 512 * 1024
const CONFIG_KEYS = [
  'ERP_SHIPMENT_INSTRUCTION_MTLS_KEY_FILE',
  'ERP_SHIPMENT_INSTRUCTION_MTLS_CERT_FILE',
  'ERP_SHIPMENT_INSTRUCTION_MTLS_CA_FILE',
  'ERP_SHIPMENT_INSTRUCTION_MTLS_EXPECTED_SPIFFE_URI',
  'ERP_SHIPMENT_INSTRUCTION_MTLS_BIND_HOST',
  'ERP_SHIPMENT_INSTRUCTION_MTLS_PORT',
] as const

function reply(response: ServerResponse, status: number, body: unknown) {
  const encoded = Buffer.from(JSON.stringify(body))
  response.writeHead(status, { 'content-type': 'application/json', 'content-length': encoded.length, 'cache-control': 'no-store' })
  response.end(encoded)
}
function statusFor(error: unknown) {
  return error instanceof HttpException ? error.getStatus() : 500
}

/** Dedicated HTTPS listener. It is absent unless all explicit mTLS settings are supplied. */
export function createShipmentInstructionEventHandler(
  service: ShipmentInstructionCorrelationService,
  reservationEvidenceService: ShipmentLotReservationEvidenceService,
) {
  return (request: IncomingMessage, response: ServerResponse) => {
    if (request.method !== 'POST' || ![INSTRUCTION_PATH, RESERVATION_PATH].includes(request.url ?? '')) {
      reply(response, 404, { error: 'not_found' })
      return
    }
    const mediaType = String(request.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
    if (mediaType !== 'application/cloudevents+json' && mediaType !== 'application/json') {
      reply(response, 415, { error: 'unsupported_media_type' })
      request.resume()
      return
    }
    const chunks: Buffer[] = []
    let bytes = 0
    let tooLarge = false
    request.on('data', chunk => {
      const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      bytes += value.length
      if (bytes > MAX_BODY_BYTES) {
        tooLarge = true
        chunks.length = 0
      } else if (!tooLarge) chunks.push(value)
    })
    request.on('end', () => {
      if (tooLarge) {
        reply(response, 413, { error: 'payload_too_large' })
        return
      }
      let body: unknown
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch {
        reply(response, 400, { error: 'invalid_json' })
        return
      }
      const ingest = request.url === RESERVATION_PATH
        ? reservationEvidenceService.ingest(body)
        : service.ingest(body).then(async result => {
            const data = (body as { data?: { shipmentInstructionId?: unknown } })?.data
            if (typeof data?.shipmentInstructionId === 'string') {
              await reservationEvidenceService.reconcilePendingForInstruction(data.shipmentInstructionId)
            }
            return result
          })
      void ingest.then(
        result => reply(response, request.url === RESERVATION_PATH
          ? (result.outcome === 'recorded' ? 202 : 200)
          : (result.outcome === 'stale' ? 202 : 200), result),
        error => reply(response, statusFor(error), { error: statusFor(error) === 500 ? 'internal_error' : 'invalid_or_conflicting_erp_evidence' }),
      )
    })
    request.on('error', () => {
      if (!response.headersSent) reply(response, 400, { error: 'request_error' })
    })
  }
}

export async function startConfiguredShipmentInstructionListener(
  service: ShipmentInstructionCorrelationService,
  reservationEvidenceService: ShipmentLotReservationEvidenceService,
): Promise<Server | null> {
  const values = CONFIG_KEYS.map(key => process.env[key])
  if (values.every(value => !value)) return null
  if (values.some(value => !value)) throw new Error('ERP shipment-instruction mTLS listener requires all explicit ERP_SHIPMENT_INSTRUCTION_MTLS_* settings.')
  const [keyFile, certFile, caFile, expectedServiceUri, host, rawPort] = values as string[]
  const port = Number(rawPort)
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error('ERP shipment-instruction mTLS port is invalid.')
  const server = createErpEvidenceMtlsServer({
    key: readFileSync(keyFile), cert: readFileSync(certFile), ca: readFileSync(caFile), expectedServiceUri,
  }, createShipmentInstructionEventHandler(service, reservationEvidenceService))
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      server.removeListener('error', reject)
      resolve()
    })
  })
  return server
}
