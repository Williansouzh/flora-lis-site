import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.setGlobalPrefix('api');

  // Segurança: cabeçalhos (helmet) + CORS restrito à origem do frontend.
  app.use(helmet());
  app.enableCors({
    origin: config.get<string>('corsOrigin'),
    credentials: true,
  });

  // Validação global: rejeita campos desconhecidos e converte tipos.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Documentação OpenAPI em /api/docs.
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Flora & Lis — API')
    .setDescription('API da floricultura: produtos, eventos, pedidos e auth.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = config.get<number>('port') ?? 4000;
  await app.listen(port);
  Logger.log(`API no ar em http://localhost:${port}/api`, 'Bootstrap');
  Logger.log(`Swagger em http://localhost:${port}/api/docs`, 'Bootstrap');
}

void bootstrap();
