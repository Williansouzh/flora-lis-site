import * as Sentry from '@sentry/node';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { parseTrustedProxies } from './common/trusted-proxy';
import { configureApiRouting } from './common/api-contract';
import { buildOpenApiDocument } from './openapi';
import { RealtimeService } from './common/realtime/realtime.service';
import { PersistentLogger } from './modules/observability/app-log.sink';

async function bootstrap() {
  const production = process.env.NODE_ENV === 'production';
  // Além do stdout, grava warn/error no Mongo para a tela de logs do superadmin.
  const applicationLogger = new PersistentLogger({
    json: production,
    colors: production ? false : undefined,
    compact: production,
    maxStringLength: 5_000,
  });
  Logger.overrideLogger(applicationLogger);

  // Initialize Sentry before anything else — only active when SENTRY_DSN is set.
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV ?? 'production',
      tracesSampleRate: 0.1,
    });
    Logger.log('Sentry inicializado.', 'Bootstrap');
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: applicationLogger,
  });
  const config = app.get(ConfigService);
  const trustedProxies = parseTrustedProxies(
    config.get<string>('trustedProxies') ??
      'loopback,linklocal,uniquelocal',
  );

  // A API só é exposta na rede interna. O Express descarta X-Forwarded-For
  // vindo de peers fora desta allowlist e resolve `req.ip` até o primeiro hop
  // não confiável.
  app.set('trust proxy', trustedProxies);
  Logger.log(
    `Trusted proxies configurados: ${trustedProxies.join(', ')}`,
    'Bootstrap',
  );

  configureApiRouting(app);

  app.use(helmet());
  app.enableCors({
    origin: config.get<string>('corsOrigin'),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  /*
   * Swagger fica FORA do ar em produção por padrão: a página lista todas as
   * rotas administrativas e os shapes dos DTOs, um mapa pronto para quem
   * procura superfície de ataque. Defina SWAGGER_ENABLED=true para publicá-la
   * conscientemente (ex.: ambiente de homologação fechado).
   */
  const swaggerEnabled =
    process.env.SWAGGER_ENABLED === 'true' ||
    (process.env.NODE_ENV !== 'production' &&
      process.env.SWAGGER_ENABLED !== 'false');

  if (swaggerEnabled) {
    const document = buildOpenApiDocument(app);
    SwaggerModule.setup('api/docs', app, document, {
      jsonDocumentUrl: '/api/openapi/v1.json',
    });
  }

  const port = config.get<number>('port') ?? 4000;
  await app.listen(port);
  app.get(RealtimeService).attach(app.getHttpServer());
  Logger.log(`API no ar em http://localhost:${port}/api/v1`, 'Bootstrap');
  if (swaggerEnabled) {
    Logger.log(`Swagger em http://localhost:${port}/api/docs`, 'Bootstrap');
  }
}

void bootstrap();
