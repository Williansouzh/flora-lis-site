import type { Connection } from 'mongoose';

export interface MigrationContext {
  connection: Connection;
  log: (message: string) => void;
}

/**
 * Uma migração versionada de schema/dados.
 *
 * Regras:
 *  - `id` é estável, único e ordenável ("0001-descricao-curta"). A ordem de
 *    execução é a ordem do registry, e o id nunca muda depois de aplicado.
 *  - `up` precisa ser idempotente por si só sempre que possível (createIndex,
 *    updateMany com filtro condicional) — o runner garante execução única por
 *    ambiente, mas uma migração re-executável torna o restore de backup e o
 *    ambiente de staging muito mais previsíveis.
 *  - Não há `down`: em produção, reverter é restaurar backup + corrigir com uma
 *    NOVA migração. Rollback automático de dados dá falsa confiança.
 */
export interface Migration {
  id: string;
  description: string;
  up(ctx: MigrationContext): Promise<void>;
}

/** Documento da coleção de controle `schema_migrations`. */
export interface AppliedMigration {
  _id: string;
  description: string;
  appliedAt: Date;
  durationMs: number;
}
