import { Module } from '@nestjs/common'
import { RoutingService } from './routing.service'
import { RoutingController } from './routing.controller'
import { PrismaModule } from '@/prisma/prisma.module'

@Module({
  imports:     [PrismaModule],
  providers:   [RoutingService],
  controllers: [RoutingController],
  exports:     [RoutingService],
})
export class RoutingModule {}
