import 'reflect-metadata';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { configureApiRouting } from '../src/common/api-contract';
import { buildOpenApiDocument } from '../src/openapi';

const outputPath = resolve(process.cwd(), 'openapi/v1.json');
const checkOnly = process.argv.includes('--check');

async function main(): Promise<void> {
  const mongo = await MongoMemoryServer.create();
  let app: INestApplication | undefined;

  try {
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = mongo.getUri();
    process.env.AUTH_SECRET =
      'openapi-generation-only-secret-with-at-least-32-characters';
    process.env.TWO_FACTOR_ENABLED = 'false';
    process.env.SWAGGER_ENABLED = 'false';

    const { AppModule } = await import('../src/app.module');
    app = await NestFactory.create(AppModule, { logger: false });
    configureApiRouting(app);
    await app.init();

    const serialized = `${JSON.stringify(buildOpenApiDocument(app), null, 2)}\n`;

    if (checkOnly) {
      let current = '';
      try {
        current = await readFile(outputPath, 'utf8');
      } catch {
        // A mensagem única abaixo cobre tanto artefato ausente quanto divergente.
      }
      if (current !== serialized) {
        throw new Error(
          'api/openapi/v1.json está desatualizado. Execute `pnpm openapi:generate` na pasta api.',
        );
      }
      return;
    }

    await mkdir(resolve(outputPath, '..'), { recursive: true });
    await writeFile(outputPath, serialized, 'utf8');
    process.stdout.write(`Contrato OpenAPI atualizado em ${outputPath}\n`);
  } finally {
    await app?.close();
    await mongo.stop();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
