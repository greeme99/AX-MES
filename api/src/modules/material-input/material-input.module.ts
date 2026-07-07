import { Module } from '@nestjs/common'
import { MaterialInputController } from './material-input.controller'
import { MaterialInputService } from './material-input.service'
import { PrismaModule } from '../../prisma/prisma.module'

@Module({
  imports: [PrismaModule],
  controllers: [MaterialInputController],
  providers: [MaterialInputService],
  exports: [MaterialInputService],
})
export class MaterialInputModule {}
