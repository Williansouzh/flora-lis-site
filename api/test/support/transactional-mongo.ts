import { MongoMemoryReplSet } from 'mongodb-memory-server';

/**
 * Mongo descartável para suítes que afirmam atomicidade multi-documento.
 * Não substitua por MongoMemoryServer: standalone faz o TransactionRunner
 * cair no modo best-effort e deixa testes transacionais falsamente verdes.
 */
export function createTransactionalMongo(): Promise<MongoMemoryReplSet> {
  return MongoMemoryReplSet.create({
    replSet: {
      count: 1,
      storageEngine: 'wiredTiger',
    },
  });
}
