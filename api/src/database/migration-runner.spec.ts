import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection } from 'mongoose';
import type { Migration } from './migrations/types';
import {
  MIGRATION_LOCK_COLLECTION,
  MIGRATIONS_COLLECTION,
  migrationStatus,
  runMigrations,
  validateRegistry,
} from './migration-runner';
import baseFiscal from './migrations/0003-base-fiscal';

jest.setTimeout(60_000);

describe('migration runner', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  const noopLog = (): void => undefined;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose
      .createConnection(mongod.getUri())
      .asPromise();
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await connection.collection(MIGRATIONS_COLLECTION).deleteMany({});
    await connection.collection(MIGRATION_LOCK_COLLECTION).deleteMany({});
  });

  const migrationOf = (
    id: string,
    executions: string[],
    up?: () => Promise<void>,
  ): Migration => ({
    id,
    description: `teste ${id}`,
    up: async () => {
      executions.push(id);
      if (up) await up();
    },
  });

  it('valida ids duplicados e fora de ordem no registry', () => {
    const runs: string[] = [];
    expect(() =>
      validateRegistry([migrationOf('0001-a', runs), migrationOf('0001-a', runs)]),
    ).toThrow('duplicada');
    expect(() =>
      validateRegistry([migrationOf('0002-b', runs), migrationOf('0001-a', runs)]),
    ).toThrow('fora de ordem');
  });

  it('aplica pendentes em ordem e é idempotente na segunda execução', async () => {
    const runs: string[] = [];
    const registry = [migrationOf('0001-a', runs), migrationOf('0002-b', runs)];

    const first = await runMigrations(connection, registry, noopLog);
    expect(first.applied).toEqual(['0001-a', '0002-b']);
    expect(runs).toEqual(['0001-a', '0002-b']);

    const second = await runMigrations(connection, registry, noopLog);
    expect(second.applied).toEqual([]);
    expect(second.alreadyApplied).toEqual(['0001-a', '0002-b']);
    expect(runs).toEqual(['0001-a', '0002-b']);

    const status = await migrationStatus(connection, registry);
    expect(status.every((entry) => entry.appliedAt instanceof Date)).toBe(true);
  });

  it('interrompe na primeira falha, mantém as anteriores e solta o lock', async () => {
    const runs: string[] = [];
    const registry = [
      migrationOf('0001-a', runs),
      migrationOf('0002-quebra', runs, () =>
        Promise.reject(new Error('falhou de propósito')),
      ),
      migrationOf('0003-c', runs),
    ];

    await expect(
      runMigrations(connection, registry, noopLog),
    ).rejects.toThrow('falhou de propósito');
    expect(runs).toEqual(['0001-a', '0002-quebra']);

    const status = await migrationStatus(connection, registry);
    expect(status.map((entry) => Boolean(entry.appliedAt))).toEqual([
      true,
      false,
      false,
    ]);

    // Lock liberado: a reexecução (com a migração corrigida) prossegue.
    const fixedRuns: string[] = [];
    const fixed = [
      migrationOf('0001-a', fixedRuns),
      migrationOf('0002-quebra', fixedRuns),
      migrationOf('0003-c', fixedRuns),
    ];
    const retry = await runMigrations(connection, fixed, noopLog);
    expect(retry.applied).toEqual(['0002-quebra', '0003-c']);
  });

  it('recusa rodar quando outro processo recente segura o lock', async () => {
    await connection.collection(MIGRATION_LOCK_COLLECTION).insertOne({
      _id: 'migration-lock',
      owner: 'outro-processo',
      lockedAt: new Date(),
    } as never);

    const runs: string[] = [];
    await expect(
      runMigrations(connection, [migrationOf('0001-a', runs)], noopLog),
    ).rejects.toThrow('Outro processo está migrando');
    expect(runs).toEqual([]);
  });

  it('toma um lock abandonado (mais velho que o limite de staleness)', async () => {
    await connection.collection(MIGRATION_LOCK_COLLECTION).insertOne({
      _id: 'migration-lock',
      owner: 'processo-morto',
      lockedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    } as never);

    const runs: string[] = [];
    const result = await runMigrations(
      connection,
      [migrationOf('0001-a', runs)],
      noopLog,
    );
    expect(result.applied).toEqual(['0001-a']);
  });

  it('falha quando uma migração aplicada some do registry', async () => {
    const runs: string[] = [];
    await runMigrations(connection, [migrationOf('0001-a', runs)], noopLog);
    await expect(
      migrationStatus(connection, [migrationOf('0002-b', runs)]),
    ).rejects.toThrow('não existe no registry');
  });

  it('cria a base fiscal quando fiscalprofiles ainda não existe', async () => {
    const db = connection.db;
    if (!db) throw new Error('Banco de teste indisponível.');
    await db.collection('fiscalprofiles').drop().catch(() => undefined);
    await runMigrations(connection, [baseFiscal], noopLog);

    const exists = await db
      .listCollections({ name: 'fiscalprofiles' }, { nameOnly: true })
      .hasNext();
    expect(exists).toBe(true);
    const index = (await db.collection('fiscalprofiles').listIndexes().toArray())
      .find((entry) => entry.name === 'fiscal_profile_tenant_unique');
    expect(index?.unique).toBe(true);
  });
});
