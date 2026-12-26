import { NestFactory } from '@nestjs/core'
import { ValidationPipe, Logger } from '@nestjs/common'
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger'
import { AppModule } from './app.module'
import { ShipmentInstructionCorrelationService } from './modules/shipment/shipment-instruction-correlation.service'
import { ShipmentLotReservationEvidenceService } from './modules/shipment/shipment-lot-reservation-evidence.service'
import { startConfiguredShipmentInstructionListener } from './modules/shipment/shipment-instruction-mtls.listener'

async function bootstrap() {
  const logger = new Logger('Bootstrap')
  const app = await NestFactory.create(AppModule)

  // ── Global prefix ─────────────────────────────
  app.setGlobalPrefix('api')

  // ── CORS (Next.js dev) ────────────────────────
  app.enableCors({
    origin: [
      'http://localhost:3000',
      process.env.FRONTEND_URL ?? 'http://localhost:3000',
    ],
    credentials: true,
  })

  // ── Validation ────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  )

  // ── Swagger ───────────────────────────────────
  const config = new DocumentBuilder()
    .setTitle('MES Portal API')
    .setDescription('Manufacturing Execution System – REST API')
    .setVersion('1.0')
    .addBearerAuth()
    .build()
  const document = SwaggerModule.createDocument(app, config)
  SwaggerModule.setup('api/docs', app, document)

  const port = process.env.PORT ?? 4000
  const instructionService = app.get(ShipmentInstructionCorrelationService)
  const reservationEvidenceService = app.get(ShipmentLotReservationEvidenceService)
  const instructionListener = await startConfiguredShipmentInstructionListener(instructionService, reservationEvidenceService)
  try {
    await app.listen(port)
  } catch (error) {
    if (instructionListener?.listening) instructionListener.close()
    await app.close()
    throw error
  }
  if (instructionListener) {
    app.getHttpServer().once('close', () => instructionListener.close())
    logger.log('ERP shipment-instruction mTLS listener is enabled on its explicitly configured internal bind.')
  }
  logger.log(`🚀 MES API running on http://localhost:${port}/api`)
  logger.log(`📄 Swagger docs: http://localhost:${port}/api/docs`)
}

bootstrap()
