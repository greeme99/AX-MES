import { NotFoundException } from '@nestjs/common'

export class MesNotFoundException extends NotFoundException {
  constructor(entity: string, id: string) {
    super(`${entity} [${id}] 을(를) 찾을 수 없습니다.`)
  }
}
