import type { Migration } from './types';

const migration: Migration = {
  id: '0010-composition-templates',
  description:
    'Cria receitas versionadas e define finished_good como produção padrão.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const templates = db.collection('compositiontemplates');
    const versions = db.collection('compositionversions');

    await templates.createIndex(
      { tenantId: 1, variantId: 1 },
      { unique: true, name: 'tenantId_1_variantId_1' },
    );
    await templates.createIndex({ tenantId: 1, status: 1, updatedAt: -1 });
    await versions.createIndex(
      { tenantId: 1, templateId: 1, version: 1 },
      { unique: true, name: 'tenantId_1_templateId_1_version_1' },
    );
    await versions.createIndex({ tenantId: 1, templateId: 1, state: 1 });

    const products = db.collection('products');
    const result = await products.updateMany(
      { variants: { $elemMatch: { productionPolicy: { $exists: false } } } },
      { $set: { 'variants.$[variant].productionPolicy': 'finished_good' } },
      { arrayFilters: [{ 'variant.productionPolicy': { $exists: false } }] },
    );

    log(
      `${result.modifiedCount} Product(s) receberam productionPolicy ` +
        'finished_good; nenhuma composição foi criada automaticamente.',
    );
  },
};

export default migration;

