import type { Migration } from './types';

const migration: Migration = {
  id: '0003-base-fiscal',
  description: 'Cria índice do perfil fiscal e inicializa campos fiscais.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');
    const fiscalProfiles = db.collection('fiscalprofiles');
    // `listIndexes` lança NamespaceNotFound quando o módulo fiscal nunca foi
    // usado e a coleção ainda não existe (cenário normal em banco novo/Atlas).
    // `createIndex` abaixo cria a coleção; só precisamos inspecionar/remover o
    // índice legado quando o namespace já existir.
    const collectionExists = await db
      .listCollections({ name: 'fiscalprofiles' }, { nameOnly: true })
      .hasNext();
    if (collectionExists) {
      const indexes = await fiscalProfiles.listIndexes().toArray();
      const tenantIndex = indexes.find(
        (index) =>
          index.key &&
          Object.keys(index.key).length === 1 &&
          index.key.tenantId === 1,
      );
      if (tenantIndex && !tenantIndex.unique && tenantIndex.name) {
        await fiscalProfiles.dropIndex(tenantIndex.name);
      }
    }
    await fiscalProfiles.createIndex(
      { tenantId: 1 },
      { unique: true, name: 'fiscal_profile_tenant_unique' },
    );
    await db.collection('products').updateMany({}, [
      {
        $set: {
          ncm: { $ifNull: ['$ncm', ''] },
          cest: { $ifNull: ['$cest', ''] },
          origem: { $ifNull: ['$origem', ''] },
          cfop: { $ifNull: ['$cfop', ''] },
          csosn: { $ifNull: ['$csosn', ''] },
          cst: { $ifNull: ['$cst', ''] },
          unidade: { $ifNull: ['$unidade', 'UN'] },
        },
      },
    ]);
    await db.collection('orders').updateMany(
      { fiscal: { $exists: false } },
      { $set: { fiscal: { docType: 'nfce', buyerCnpj: '', status: 'nao_fiscal', chave: '', numero: '', serie: '', protocolo: '', danfeUrl: '', xmlUrl: '', providerId: '', lastError: '', requestedAt: null, authorizedAt: null } } },
    );
    log('Base fiscal inicializada.');
  },
};

export default migration;
