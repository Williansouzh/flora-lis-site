import type { Migration } from './types';
import indicesCriticos from './0001-indices-criticos-de-transacao';

/**
 * Registro ordenado de TODAS as migrações. Novas migrações entram sempre no
 * fim, com o próximo prefixo numérico. Nunca remova nem reordene entradas já
 * aplicadas em qualquer ambiente — o runner valida ids únicos e ordem
 * crescente e recusa um registry inconsistente.
 */
export const migrations: Migration[] = [indicesCriticos];
