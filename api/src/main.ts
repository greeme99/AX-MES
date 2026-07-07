import { NestFactory } from '@nestjs/core'
import { ValidationPipe, Logger } from '@nestjs/common'
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger'
import { AppModule } from './app.module'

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
  await app.listen(port)
  logger.log(`🚀 MES API running on http://localhost:${port}/api`)
  logger.log(`📄 Swagger docs: http://localhost:${port}/api/docs`)
}

bootstrap()
