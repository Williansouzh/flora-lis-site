import type { Collection, Connection } from 'mongoose';
import type { AppliedMigration, Migration } from './migrations/types';

export const MIGRATIONS_COLLECTION = 'schema_migrations';
export const MIGRATION_LOCK_COLLECTION = 'schema_migration_lock';

/**
 * Um lock mais velho que isto é considerado abandonado (processo de migração
 * morto no meio) e pode ser tomado. Migrações são curtas; uma hora cobre com
 * folga a criação de índices em coleções grandes.
 */
const LOCK_STALE_MS = 60 * 60 * 1000;

const LOCK_ID = 'migration-lock';

interface LockDocument {
  _id: string;
  owner: string;
  lockedAt: Date;
}

export interface MigrationStatusEntry {
  id: string;
  description: string;
  appliedAt: Date | null;
}

export interface MigrationRunResult {
  applied: string[];
  alreadyApplied: string[];
}

/**
 * Valida o registry: ids únicos e em ordem crescente. Um registry reordenado
 * silenciosamente mudaria o significado do histórico já aplicado.
 */
export function validateRegistry(migrations: Migration[]): void {
  const seen = new Set<string>();
  let previous = '';
  for (const migration of migrations) {
    if (!migration.id) throw new Error('Migração sem id no registry.');
    if (seen.has(migration.id)) {
      throw new Error(`Migração duplicada no registry: ${migration.id}`);
    }
    if (migration.id <= previous) {
      throw new Error(
        `Registry fora de ordem: "${migration.id}" após "${previous}".`,
      );
    }
    seen.add(migration.id);
    previous = migration.id;
  }
}

function controlCollection(
  connection: Connection,
): Collection<AppliedMigration> {
  return connection.collection(
    MIGRATIONS_COLLECTION,
  ) as unknown as Collection<AppliedMigration>;
}

function lockCollection(connection: Connection): Collection<LockDocument> {
  return connection.collection(
    MIGRATION_LOCK_COLLECTION,
  ) as unknown as Collection<LockDocument>;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: number }).code === 11000
  );
}

/**
 * Adquire o lock global de migração via insert de documento com _id fixo.
 * Duplicate key = outro processo migrando. Um lock abandonado (processo morto)
 * é tomado após LOCK_STALE_MS.
 */
async function acquireLock(
  connection: Connection,
  owner: string,
): Promise<void> {
  const locks = lockCollection(connection);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await locks.insertOne({ _id: LOCK_ID, owner, lockedAt: new Date() });
      return;
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      const staleCutoff = new Date(Date.now() - LOCK_STALE_MS);
      const removed = await locks.findOneAndDelete({
        _id: LOCK_ID,
        lockedAt: { $lt: staleCutoff },
      });
      if (!removed) {
        const holder = await locks.findOne({ _id: LOCK_ID });
        throw new Error(
          `Outro processo está migrando (owner=${holder?.owner ?? 'desconhecido'}, ` +
            `desde ${holder?.lockedAt?.toISOString() ?? '?'}). ` +
            'Aguarde ou remova o lock manualmente se o processo morreu.',
        );
      }
      // Lock abandonado removido — tenta inserir de novo.
    }
  }
  throw new Error('Não foi possível adquirir o lock de migração.');
}

async function releaseLock(
  connection: Connection,
  owner: string,
): Promise<void> {
  await lockCollection(connection).deleteOne({ _id: LOCK_ID, owner });
}

/** Estado de cada migração do registry contra a coleção de controle. */
export async function migrationStatus(
  connection: Connection,
  migrations: Migration[],
): Promise<MigrationStatusEntry[]> {
  validateRegistry(migrations);
  const applied = await controlCollection(connection).find({}).toArray();
  const appliedById = new Map(applied.map((doc) => [doc._id, doc]));

  // Migração aplicada que não existe mais no registry indica registry editado
  // após o fato — é erro de processo, não um estado a ignorar.
  const known = new Set(migrations.map((m) => m.id));
  for (const doc of applied) {
    if (!known.has(doc._id)) {
      throw new Error(
        `Migração aplicada "${doc._id}" não existe no registry. ` +
          'Nunca remova entradas já aplicadas.',
      );
    }
  }

  return migrations.map((migration) => ({
    id: migration.id,
    description: migration.description,
    appliedAt: appliedById.get(migration.id)?.appliedAt ?? null,
  }));
}

/**
 * Aplica, sob lock global, todas as migrações pendentes na ordem do registry.
 * Falha na primeira migração com erro: as anteriores permanecem registradas,
 * as seguintes não executam.
 */
export async function runMigrations(
  connection: Connection,
  migrations: Migration[],
  log: (message: string) => void,
): Promise<MigrationRunResult> {
  const status = await migrationStatus(connection, migrations);
  const pending = status.filter((entry) => !entry.appliedAt);
  const alreadyApplied = status
    .filter((entry) => entry.appliedAt)
    .map((entry) => entry.id);
  if (pending.length === 0) return { applied: [], alreadyApplied };

  const owner = `${process.pid}@${process.env.HOSTNAME ?? 'local'}-${Date.now()}`;
  await acquireLock(connection, owner);
  const applied: string[] = [];
  try {
    for (const migration of migrations) {
      // Reconsulta dentro do lock: outro processo pode ter aplicado no meio.
      const existing = await controlCollection(connection).findOne({
        _id: migration.id,
      });
      if (existing) continue;

      log(`Aplicando ${migration.id} — ${migration.description}`);
      const startedAt = Date.now();
      await migration.up({ connection, log });
      const durationMs = Date.now() - startedAt;
      await controlCollection(connection).insertOne({
        _id: migration.id,
        description: migration.description,
        appliedAt: new Date(),
        durationMs,
      });
      applied.push(migration.id);
      log(`Concluída ${migration.id} em ${durationMs}ms.`);
    }
  } finally {
    await releaseLock(connection, owner);
  }
  return { applied, alreadyApplied };
}
