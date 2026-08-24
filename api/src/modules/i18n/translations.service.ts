import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CacheInvalidationBus } from 'src/common/redis/cache-invalidation.bus';
import { setCatalogOverrides } from 'src/common/i18n/catalog';
import { SUPPORTED_LOCALES, type Locale } from 'src/common/i18n/locales';
import {
  TranslationOverride,
  TranslationOverrideDocument,
} from './schemas/translation-override.schema';
import { validateOverride } from './translations.validator';

/** Canal de invalidação entre réplicas. */
const CACHE_CHANNEL = 'i18n:overrides';

/**
 * Prefixo das chaves do catálogo da API (e-mail e notificação).
 *
 * Os dois catálogos dividem uma coleção só, e por isso precisam de espaços de
 * nome separados: `errors.notFound` existe dos DOIS lados e quer dizer coisas
 * diferentes. Prefixar aqui, e não nos arquivos, mantém o `api/src/messages/`
 * legível — quem escreve o template pede `otp.subject`, não `api.otp.subject`.
 */
const API_PREFIX = 'api.';

export interface StoredOverride {
  locale: Locale;
  key: string;
  value: string;
  baselineHash: string;
  updatedAt: Date;
}

/**
 * Armazenamento dos overrides de tradução.
 *
 * DIVISÃO DELIBERADA DE RESPONSABILIDADE — vale entender antes de mexer:
 *
 * O catálogo BASELINE vive no frontend (`messages/`), não aqui. A API não pode
 * importá-lo: é a fronteira que o `architecture:check` protege, e a imagem
 * Docker da API sequer contém esses arquivos.
 *
 * Então as validações que DEPENDEM do baseline — a chave existe? os
 * placeholders batem? o baseline mudou desde a tradução? — acontecem no BFF,
 * que tem o catálogo em mãos, e chegam aqui já resolvidas (`baselineHash` vem
 * calculado). O que esta camada valida é o que ela pode saber sozinha: idioma
 * suportado, tamanho, ICU balanceado, ausência de HTML com atributos. É
 * backstop, não a validação principal.
 *
 * A alternativa seria a API receber o texto do baseline em cada request e
 * confiar nele — o que transformaria a validação de placeholders em teatro,
 * já que o cliente escolheria contra o que está sendo validado.
 */
@Injectable()
export class TranslationsService implements OnModuleInit {
  private readonly logger = new Logger(TranslationsService.name);

  /**
   * Cache em MEMÓRIA por réplica: locale → (chave → mensagem).
   *
   * Por processo, e não por request. Esta leitura fica no caminho de render de
   * toda página do painel; uma ida ao banco ali somaria um round-trip a cada
   * navegação. A invalidação vem por evento — quando o superadmin salva, as
   * demais réplicas são avisadas pelo bus — e não por TTL.
   */
  private overrides = new Map<Locale, Map<string, string>>();

  constructor(
    @InjectModel(TranslationOverride.name)
    private readonly model: Model<TranslationOverrideDocument>,
    private readonly cacheBus: CacheInvalidationBus,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.reload();
    await this.cacheBus.subscribe(CACHE_CHANNEL, () => {
      void this.reload();
    });
  }

  private async reload(): Promise<void> {
    try {
      const rows = await this.model.find().lean().exec();
      const next = new Map<Locale, Map<string, string>>();
      for (const row of rows) {
        const bucket = next.get(row.locale) ?? new Map<string, string>();
        bucket.set(row.key, row.value);
        next.set(row.locale, bucket);
      }
      this.overrides = next;
      this.publishToApiCatalog();
    } catch (error) {
      /*
       * Falha aqui NÃO derruba nada: o cache anterior segue valendo e, se
       * nunca carregou, o frontend serve o baseline em arquivo. Catálogo
       * indisponível é problema de tradução, não de disponibilidade.
       */
      this.logger.warn(
        `Não foi possível recarregar traduções: ${
          error instanceof Error ? error.message : 'erro desconhecido'
        }. O baseline em arquivo continua servindo.`,
      );
    }
  }

  /**
   * Overrides de um locale, para o frontend mesclar sobre o baseline.
   *
   * As chaves da API ficam de fora: mescladas no catálogo do frontend, elas
   * inventariam um namespace `api` que nenhum `t()` referencia e que o gate de
   * CI acusaria como chave órfã.
   */
  forLocale(locale: Locale): Record<string, string> {
    const entries = [...(this.overrides.get(locale) ?? [])].filter(
      ([key]) => !key.startsWith(API_PREFIX),
    );
    return Object.fromEntries(entries);
  }

  /**
   * Empurra as traduções da API para o catálogo em memória que os templates
   * usam.
   *
   * Fica aqui, e não num serviço próprio, porque a fonte é a mesma consulta:
   * um segundo serviço significaria um segundo `find()` e uma segunda
   * assinatura no bus para chegar exatamente ao mesmo resultado.
   */
  private publishToApiCatalog(): void {
    const next: Partial<Record<Locale, Record<string, string>>> = {};
    for (const locale of SUPPORTED_LOCALES) {
      const bucket = this.overrides.get(locale);
      if (!bucket) continue;
      const entries: Record<string, string> = {};
      for (const [key, value] of bucket) {
        if (key.startsWith(API_PREFIX)) {
          entries[key.slice(API_PREFIX.length)] = value;
        }
      }
      if (Object.keys(entries).length > 0) next[locale] = entries;
    }
    setCatalogOverrides(next);
  }

  /** Todos os overrides de um locale, com metadados, para o painel. */
  async listStored(locale: Locale): Promise<StoredOverride[]> {
    const rows = await this.model.find({ locale }).lean().exec();
    return rows.map((row) => ({
      locale: row.locale,
      key: row.key,
      value: row.value,
      baselineHash: row.baselineHash,
      updatedAt: row.updatedAt,
    }));
  }

  /**
   * Grava (ou substitui) uma tradução.
   *
   * `baselineHash` chega calculado pelo BFF — é ele quem conhece o texto
   * original e pode dizer, mais tarde, que a tradução envelheceu.
   */
  async upsert(input: {
    locale: string;
    key: string;
    value: string;
    baselineHash: string;
    userId: string;
  }): Promise<void> {
    validateOverride(input);

    await this.model.updateOne(
      { locale: input.locale, key: input.key },
      {
        $set: {
          value: input.value,
          baselineHash: input.baselineHash,
          updatedBy: new Types.ObjectId(input.userId),
        },
      },
      { upsert: true },
    );
    await this.invalidate();
  }

  /** Remove a tradução e faz o baseline valer de novo. */
  async remove(locale: string, key: string): Promise<void> {
    await this.model.deleteOne({ locale, key }).exec();
    await this.invalidate();
  }

  private async invalidate(): Promise<void> {
    await this.reload();
    this.cacheBus.publish(CACHE_CHANNEL);
  }
}
