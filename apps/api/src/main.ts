import 'reflect-metadata';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');
  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction && !process.env.COOKIE_SECRET) {
    throw new Error('COOKIE_SECRET is required in production');
  }
  const expressInstance = app.getHttpAdapter().getInstance();
  expressInstance.set('trust proxy', 1);
  expressInstance.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: isProduction ? 120 : 1000,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
  );
  const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
  app.enableCors({
    origin: [appUrl, 'http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true,
  });
  app.use(cookieParser(process.env.COOKIE_SECRET));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  if (!isProduction || process.env.ENABLE_SWAGGER === 'true') {
    const config = new DocumentBuilder()
      .setTitle('SoulBridge API')
      .setDescription('Playlist conversion API for Spotify and YouTube')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);
  } else {
    logger.log('Swagger disabled in production');
  }

  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3333);
}

bootstrap();
