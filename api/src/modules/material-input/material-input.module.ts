import { Module } from '@nestjs/common'
import { MaterialInputController } from './material-input.controller'
import { MaterialInputService } from './material-input.service'
import { PrismaModule } from '../../prisma/prisma.module'
import { MaterialScanGateService } from './material-scan-gate.service'

@Module({
  imports: [PrismaModule],
  controllers: [MaterialInputController],
  providers: [MaterialInputService, MaterialScanGateService],
  exports: [MaterialInputService],
})
export class MaterialInputModule {}
