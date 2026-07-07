// multer 최소 타입 선언 — @types/multer 없이 컴파일 가능하게 유지
declare module 'multer' {
  import { Request } from 'express'

  interface StorageEngine {
    _handleFile(req: unknown, file: unknown, cb: (err?: unknown, info?: unknown) => void): void
    _removeFile(req: unknown, file: unknown, cb: (err: Error | null) => void): void
  }

  export function diskStorage(options: {
    destination?: string | ((req: Request, file: Express.Multer.File, cb: (err: Error | null, dest: string) => void) => void)
    filename?: (req: Request, file: Express.Multer.File, cb: (err: Error | null, filename: string) => void) => void
  }): StorageEngine

  export function memoryStorage(): StorageEngine

  interface Options {
    dest?: string
    storage?: StorageEngine
    limits?: Record<string, number>
    fileFilter?: (req: Request, file: Express.Multer.File, cb: (err: Error | null, accept?: boolean) => void) => void
  }

  function multer(options?: Options): unknown
  export default multer
}

declare namespace Express {
  namespace Multer {
    interface File {
      fieldname: string
      originalname: string
      encoding: string
      mimetype: string
      size: number
      destination: string
      filename: string
      path: string
      buffer: Buffer
    }
  }
}
