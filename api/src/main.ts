import * as Sentry from '@sentry/node';
import { ConsoleLogger, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const production = process.env.NODE_ENV === 'production';
  const applicationLogger = new ConsoleLogger({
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

  const app = await NestFactory.create(AppModule, {
    logger: applicationLogger,
  });
  const config = app.get(ConfigService);

  app.setGlobalPrefix('api');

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
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Flora & Lis — API')
      .setDescription('API da floricultura: produtos, eventos, pedidos e auth.')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = config.get<number>('port') ?? 4000;
  await app.listen(port);
  Logger.log(`API no ar em http://localhost:${port}/api`, 'Bootstrap');
  if (swaggerEnabled) {
    Logger.log(`Swagger em http://localhost:${port}/api/docs`, 'Bootstrap');
  }
}

void bootstrap();
