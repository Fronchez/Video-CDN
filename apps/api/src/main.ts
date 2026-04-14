import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { buildAllowedOrigins, isProduction, parseBoolean, validateProductionEnv } from './runtime-config';

async function bootstrap() {
  // Prisma uses BigInt for several quota/storage fields; expose them as strings in JSON responses.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (BigInt.prototype as any).toJSON = function toJSON() {
    return this.toString();
  };

  validateProductionEnv();

  const app = await NestFactory.create(AppModule, { cors: false });
  if (parseBoolean(process.env.TRUST_PROXY, isProduction())) {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: false,
      hsts: isProduction(),
      contentSecurityPolicy: false,
    }),
  );
  app.use(cookieParser(process.env.COOKIE_SECRET));
  const allowedOrigins = buildAllowedOrigins();
  app.enableCors({
    origin: ((origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} is not allowed by CORS`), false);
    }) as CorsOptions['origin'],
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const swaggerEnabled = parseBoolean(process.env.SWAGGER_ENABLED, !isProduction());
  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('API Видео CDN')
      .setDescription(
        [
          'API платформы видеохостинга, CDN и iframe-встраивания.',
          'RBAC и permission-map применяются на уровне ролей и action-key.',
          'Дополнительно доступен compat-слой `/compat/kodik/*` для migration-friendly интеграций в формате, близком к Kodik-style API.',
        ].join(' '),
      )
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(Number(process.env.API_PORT ?? 4000));
}

bootstrap();
