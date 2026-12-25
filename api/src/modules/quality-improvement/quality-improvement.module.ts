import { Module } from '@nestjs/common'
import { QualityImprovementController } from './quality-improvement.controller'
import { QualityImprovementService } from './quality-improvement.service'
@Module({ controllers: [QualityImprovementController], providers: [QualityImprovementService] })
export class QualityImprovementModule {}
