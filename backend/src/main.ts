import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const isProduction = config.get<string>('NODE_ENV') === 'production';

  // Behind a proxy (Nginx, a hosting platform) this gives the real client IP for rate limits and logs.
  app.set('trust proxy', config.get<number>('TRUST_PROXY') ?? 0);

  // In development the Content-Security-Policy is turned off so the Swagger page can load its scripts.
  app.use(helmet({ contentSecurityPolicy: isProduction ? undefined : false }));
  app.use(cookieParser());

  // Only the Next.js app may call the API, with cookies (the refresh cookie).
  app.enableCors({ origin: config.getOrThrow<string>('FRONTEND_URL'), credentials: true });

  // Every route starts with /api, e.g. POST /api/auth/login
  app.setGlobalPrefix('api');

  // Checks every request body against its DTO and rejects unknown fields.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // API documentation at http://localhost:4000/api/docs (development only, never in production).
  if (!isProduction) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Agribusiness API')
      .setDescription('Shop management & e-commerce API. Sign in with POST /api/auth/login, then click "Authorize" and paste the accessToken.')
      .setVersion('1.0')
      .addBearerAuth()
      .addSecurityRequirements('bearer')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);

    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: { persistAuthorization: true, withCredentials: true },
    });
  }

  app.enableShutdownHooks();

  const port = config.get<number>('PORT') ?? 4000;
  await app.listen(port);
  Logger.log(`API running on http://localhost:${port}/api`, 'Bootstrap');
  if (!isProduction) Logger.log(`Swagger docs on http://localhost:${port}/api/docs`, 'Bootstrap');
}

void bootstrap();