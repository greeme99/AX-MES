import { Body, Controller, Get, Param, Patch, Post, Req, UnauthorizedException, UsePipes, ValidationPipe } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { WritePermission } from '../auth/guards/access-policy'
import { ShipmentHoldService } from './shipment-hold.service'
import { CreateShipmentHoldDto, ReleaseShipmentHoldDto } from './dto/shipment-hold.dto'
@ApiTags('Shipment HOLD records')
@WritePermission('quality:*')
@Controller('shipments/:shipmentId/holds')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }))
export class ShipmentHoldController {
  constructor(private readonly service: ShipmentHoldService) {}
  private actor(req: any) {
    if (!req.user?.sub) throw new UnauthorizedException('로그인이 필요합니다.')
    return { id: req.user.sub, name: req.user.username || req.user.sub, role: req.user.roleCode || req.user.role || '' }
  }
  @Get() list(@Param('shipmentId') shipmentId: string) { return this.service.list(shipmentId) }
  @Post() create(@Param('shipmentId') shipmentId: string, @Body() dto: CreateShipmentHoldDto, @Req() req: any) {
    return this.service.create(shipmentId, dto, this.actor(req))
  }
  @Patch(':holdId/release') release(@Param('shipmentId') shipmentId: string, @Param('holdId') holdId: string, @Body() dto: ReleaseShipmentHoldDto, @Req() req: any) {
    return this.service.release(shipmentId, holdId, dto.reason, this.actor(req))
  }
}
