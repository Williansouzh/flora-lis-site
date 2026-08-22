import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, Model, createConnection } from 'mongoose';
import { runWithTenant } from 'src/common/tenant-context';
import { CompositionsRepository } from './compositions.repository';
import {
  CompositionTemplate,
  CompositionTemplateDocument,
  CompositionTemplateSchema,
} from './schemas/composition-template.schema';
import {
  CompositionVersion,
  CompositionVersionDocument,
  CompositionVersionSchema,
} from './schemas/composition-version.schema';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';
/* Subir o Mongo em memória passa dos 5s padrão quando a máquina está ocupada. */
jest.setTimeout(60_000);

const TENANT = tenantStoreFixture({
  tenantId: '507f1f77bcf86cd799439011',
  slug: 'a',
  name: 'Loja A',
  plan: 'pro',
});

describe('CompositionsRepository', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  let templates: Model<CompositionTemplateDocument>;
  let versions: Model<CompositionVersionDocument>;
  let repository: CompositionsRepository;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await createConnection(mongod.getUri()).asPromise();
    templates = connection.model(
      CompositionTemplate.name,
      CompositionTemplateSchema,
    ) as unknown as Model<CompositionTemplateDocument>;
    versions = connection.model(
      CompositionVersion.name,
      CompositionVersionSchema,
    ) as unknown as Model<CompositionVersionDocument>;
    repository = new CompositionsRepository(templates, versions);
    await Promise.all([templates.init(), versions.init()]);
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      templates.collection.deleteMany({}),
      versions.collection.deleteMany({}),
    ]);
  });

  it('permite somente um vencedor para a mesma revisão concorrente', async () => {
    await runWithTenant(TENANT, async () => {
      const template = await templates.create({
        productId: '507f1f77bcf86cd799439012',
        variantId: 'var_111111111111111111111111',
        status: 'active',
        revision: 1,
      });
      const results = await Promise.all([
        repository.claimRevision(template.id, 1),
        repository.claimRevision(template.id, 1),
      ]);

      expect(results.filter(Boolean)).toHaveLength(1);
      expect(results.find(Boolean)?.revision).toBe(2);
    });
  });

  it('não altera linhas de uma versão publicada', async () => {
    await runWithTenant(TENANT, async () => {
      const template = await templates.create({
        productId: '507f1f77bcf86cd799439012',
        variantId: 'var_111111111111111111111111',
      });
      const published = await versions.create({
        templateId: template._id,
        version: 1,
        state: 'published',
        publishedAt: new Date(),
        lines: [],
      });

      await expect(
        repository.replaceDraftLines(published.id, [], undefined),
      ).resolves.toBeNull();
      expect((await versions.findById(published.id))?.state).toBe('published');
    });
  });
});
