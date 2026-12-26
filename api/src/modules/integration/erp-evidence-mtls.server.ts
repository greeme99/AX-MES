import { createServer, type Server, type ServerOptions } from 'node:https'
import type { TLSSocket } from 'node:tls'
import type { IncomingMessage, ServerResponse } from 'node:http'

export type ErpEvidenceMtlsOptions = Pick<ServerOptions, 'key' | 'cert' | 'ca'> & {
  expectedServiceUri: string
}

export type ErpEvidenceRequestHandler = (request: IncomingMessage, response: ServerResponse) => void

/**
 * Creates an isolated mutual-TLS listener for a future trusted ERP evidence adapter.
 * It is intentionally not registered in AppModule or main.ts; no production route or
 * certificate configuration is enabled by this helper.
 */
export function createErpEvidenceMtlsServer(
  options: ErpEvidenceMtlsOptions,
  handler: ErpEvidenceRequestHandler,
): Server {
  if (!options?.key || !options.cert || !options.ca) {
    throw new Error('ERP evidence mTLS requires an explicit key, certificate, and trusted CA.')
  }
  if (!/^spiffe:\/\/[^/]+\/.+/.test(options.expectedServiceUri)) {
    throw new Error('ERP evidence mTLS requires an exact SPIFFE service URI identity.')
  }
  if (typeof handler !== 'function') throw new Error('ERP evidence mTLS requires a request handler.')

  return createServer(
    {
      key: options.key,
      cert: options.cert,
      ca: options.ca,
      requestCert: true,
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2',
    },
    (request, response) => {
      const socket = request.socket as TLSSocket
      if (!socket.encrypted || !socket.authorized) {
        response.writeHead(401, { 'content-length': '0' }).end()
        return
      }

      const peer = socket.getPeerCertificate()
      const peerUris = (peer.subjectaltname || '')
        .split(/,\s*/)
        .filter(value => value.startsWith('URI:'))
      if (!peerUris.includes(`URI:${options.expectedServiceUri}`)) {
        response.writeHead(403, { 'content-length': '0' }).end()
        return
      }

      // Peer identity comes exclusively from the TLS socket. Forwarded certificate
      // headers are deliberately ignored and cannot authenticate a request.
      handler(request, response)
    },
  )
}
