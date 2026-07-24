import mongoose from 'mongoose';
import { migrations } from './migrations/registry';
import { migrationStatus, runMigrations } from './migration-runner';

/**
 * CLI de migrações versionadas.
 *
 *   pnpm migrate           aplica todas as pendentes (sob lock global)
 *   pnpm migrate:status    lista aplicadas/pendentes sem alterar nada
 *
 * Roda no deploy ANTES de subir a nova versão da API. Não usa o AppModule de
 * propósito: subir o Nest inteiro ligaria crons/workers no meio do deploy.
 */
async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI não definida.');
  }

  const statusOnly = process.argv.includes('--status');
  const connection = await mongoose
    .createConnection(uri, { serverSelectionTimeoutMS: 10_000 })
    .asPromise();

  try {
    if (statusOnly) {
      const status = await migrationStatus(connection, migrations);
      for (const entry of status) {
        const state = entry.appliedAt
          ? `aplicada em ${entry.appliedAt.toISOString()}`
          : 'PENDENTE';
        console.log(`${entry.id}  ${state}  ${entry.description}`);
      }
      const pending = status.filter((entry) => !entry.appliedAt).length;
      console.log(`\n${status.length} migração(ões), ${pending} pendente(s).`);
      return;
    }

    const result = await runMigrations(connection, migrations, (message) =>
      console.log(message),
    );
    if (result.applied.length === 0) {
      console.log('Nenhuma migração pendente.');
    } else {
      console.log(`Aplicadas: ${result.applied.join(', ')}`);
    }
  } finally {
    await connection.close();
  }
}

void main().catch((error: unknown) => {
  console.error(
    'Migração falhou:',
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
