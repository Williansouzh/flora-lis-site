import type { Model } from 'mongoose';
import type { CacheInvalidationBus } from 'src/common/redis/cache-invalidation.bus';
import { TranslationsService } from './translations.service';
import type { TranslationOverrideDocument } from './schemas/translation-override.schema';

function build(rows: Array<Record<string, unknown>> = []) {
  const store = [...rows];
  const model = {
    find: jest.fn((filter?: { locale?: string }) => ({
      lean: () => ({
        exec: async () =>
          filter?.locale
            ? store.filter((r) => r.locale === filter.locale)
            : store,
      }),
    })),
    updateOne: jest.fn(async (filter, update) => {
      const set = (update as { $set: Record<string, unknown> }).$set;
      const found = store.find(
        (r) => r.locale === filter.locale && r.key === filter.key,
      );
      if (found) Object.assign(found, set);
      else store.push({ ...filter, ...set });
    }),
    deleteOne: jest.fn((filter) => ({
      exec: async () => {
        const i = store.findIndex(
          (r) => r.locale === filter.locale && r.key === filter.key,
        );
        if (i >= 0) store.splice(i, 1);
      },
    })),
  } as unknown as Model<TranslationOverrideDocument>;

  const handlers = new Map<string, () => void>();
  const bus = {
    subscribe: jest.fn(async (channel: string, fn: () => void) => {
      handlers.set(channel, fn);
    }),
    publish: jest.fn(),
  } as unknown as CacheInvalidationBus;

  return { service: new TranslationsService(model, bus), model, bus, store, handlers };
}

describe('TranslationsService', () => {
  it('serve os overrides do locale a partir do cache', async () => {
    const { service } = build([
      { locale: 'en-US', key: 'admin.orders.title', value: 'Orders' },
      { locale: 'es-419', key: 'admin.orders.title', value: 'Pedidos' },
    ]);
    await service.onModuleInit();

    expect(service.forLocale('en-US')).toEqual({
      'admin.orders.title': 'Orders',
    });
    expect(service.forLocale('es-419')['admin.orders.title']).toBe('Pedidos');
  });

  it('devolve objeto vazio para locale sem tradução', async () => {
    const { service } = build();
    await service.onModuleInit();
    expect(service.forLocale('es-419')).toEqual({});
  });

  /*
   * O ponto do cache: quem salva atualiza a PRÓPRIA réplica na hora e avisa as
   * demais pelo bus. Sem o publish, uma segunda réplica serviria o texto
   * antigo até reiniciar.
   */
  it('atualiza a própria réplica e avisa as outras ao salvar', async () => {
    const { service, bus } = build();
    await service.onModuleInit();

    await service.upsert({
      locale: 'en-US',
      key: 'admin.orders.title',
      value: 'Orders',
      baselineHash: 'abc123',
      userId: '507f1f77bcf86cd799439011',
    });

    expect(service.forLocale('en-US')['admin.orders.title']).toBe('Orders');
    expect(bus.publish).toHaveBeenCalledWith('i18n:overrides');
  });

  it('recarrega quando OUTRA réplica sinaliza', async () => {
    const { service, store, handlers } = build();
    await service.onModuleInit();
    expect(service.forLocale('en-US')).toEqual({});

    // Outra réplica gravou direto no banco e publicou no canal.
    store.push({ locale: 'en-US', key: 'x.y', value: 'Z' });
    await handlers.get('i18n:overrides')?.();
    await Promise.resolve();

    expect(service.forLocale('en-US')['x.y']).toBe('Z');
  });

  it('remover faz o baseline voltar a valer', async () => {
    const { service } = build([
      { locale: 'en-US', key: 'admin.orders.title', value: 'Orders' },
    ]);
    await service.onModuleInit();

    await service.remove('en-US', 'admin.orders.title');

    expect(service.forLocale('en-US')['admin.orders.title']).toBeUndefined();
  });

  it('rejeita na validação ANTES de tocar o banco', async () => {
    const { service, model } = build();
    await service.onModuleInit();
    (model.updateOne as jest.Mock).mockClear();

    await expect(
      service.upsert({
        locale: 'de-DE',
        key: 'x',
        value: 'y',
        baselineHash: 'h',
        userId: '507f1f77bcf86cd799439011',
      }),
    ).rejects.toMatchObject({ code: 'I18N_UNSUPPORTED_LOCALE' });

    expect(model.updateOne).not.toHaveBeenCalled();
  });

  /*
   * Fail-open: banco indisponível não pode derrubar o painel. O cache anterior
   * segue valendo e, se nunca carregou, o frontend serve o baseline.
   */
  it('mantém o cache anterior quando o banco falha', async () => {
    const { service, model } = build([
      { locale: 'en-US', key: 'a.b', value: 'Old' },
    ]);
    await service.onModuleInit();

    (model.find as jest.Mock).mockImplementationOnce(() => ({
      lean: () => ({
        exec: async () => {
          throw new Error('conexão perdida');
        },
      }),
    }));
    await service.remove('en-US', 'nao-existe');

    expect(service.forLocale('en-US')['a.b']).toBe('Old');
  });
});
