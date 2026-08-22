import { AsyncLocalStorage } from 'node:async_hooks';
import { DEFAULT_LOCALE, type Locale } from './i18n/locales';

/**
 * Contexto de tenant propagado via AsyncLocalStorage: o middleware HTTP (e os
 * crons/webhooks, explicitamente) abrem o contexto e TODA query Mongoose de
 * schema tenant-escopado é filtrada por ele automaticamente (ver
 * `tenant-scope.plugin.ts`). Funções puras em vez de service DI para que o
 * plugin do Mongoose (fora do ciclo do Nest) consiga ler o contexto.
 */
export interface TenantStore {
  tenantId: string;
  slug: string;
  /** Nome de exibição da loja (emails, descrição de cobrança no gateway). */
  name: string;
  plan: string;
  /**
   * Eixo de MERCADO da loja. Viaja junto do tenant porque quem consome o
   * contexto — preço, relatório, janela de entrega, e-mail — precisa dos três
   * para formatar corretamente, e buscar o tenant de novo em cada ponto seria
   * uma query por formatação.
   *
   * NÃO confundir com o idioma de quem está lendo: este é o mercado onde a
   * loja opera e não muda conforme o visitante.
   */
  region: string;
  currency: string;
  timeZone: string;
  /** Idioma padrão da vitrine desta loja. */
  defaultLocale: Locale;
}

/** Lançado quando uma query tenant-escopada roda sem tenant no contexto. */
export class TenantContextMissingError extends Error {
  constructor(operation: string) {
    super(
      `Operação "${operation}" em coleção multi-tenant sem tenant no contexto. ` +
        'Abra o contexto com runWithTenant() ou use a opção skipTenantScope conscientemente.',
    );
    this.name = 'TenantContextMissingError';
  }
}

const storage = new AsyncLocalStorage<TenantStore>();

/**
 * Documento de tenant mínimo (evita acoplar ao schema do Mongoose aqui).
 * `id` é opcional porque o virtual do Mongoose é tipado assim — num documento
 * hidratado ele sempre existe em runtime.
 */
interface TenantLike {
  id?: unknown;
  slug: string;
  name: string;
  plan: string;
  region?: string;
  currency?: string;
  timeZone?: string;
  defaultLocale?: string;
  /**
   * Plano já resolvido pelo schema (trial e período de graça aplicados). É um
   * virtual do Mongoose, então só existe em documentos hidratados.
   */
  effectivePlan?: string;
}

/**
 * Monta o `TenantStore` a partir de um documento de tenant. Centraliza o
 * `id as string` e a ordem dos campos que antes se repetiam em cada
 * `runWithTenant({ ... })` espalhado por crons, webhooks e signup.
 *
 * `plan` recebe o plano EFETIVO: quem consome o contexto (limites de produto,
 * gateway de pagamento, domínio próprio) deve enxergar o que a loja pode usar
 * agora — incluindo o teste gratuito e o período de graça da inadimplência —
 * e não o último plano cobrado.
 */
export function tenantStoreOf(tenant: TenantLike): TenantStore {
  return {
    tenantId: String(tenant.id),
    slug: tenant.slug,
    name: tenant.name,
    plan: tenant.effectivePlan ?? tenant.plan,
    // Os fallbacks cobrem a janela entre o deploy do código e a migração 0035,
    // e documentos antigos carregados de um backup. São os MESMOS valores que
    // estavam cravados no código antes — nenhuma loja muda de comportamento.
    region: tenant.region ?? 'BR',
    currency: tenant.currency ?? 'BRL',
    timeZone: tenant.timeZone ?? 'America/Sao_Paulo',
    defaultLocale: (tenant.defaultLocale as Locale) ?? DEFAULT_LOCALE,
  };
}

export function runWithTenant<T>(store: TenantStore, fn: () => T): T {
  return storage.run(store, fn);
}

/**
 * Fixa o contexto para o RESTANTE da execução atual. Apenas para scripts de
 * linha de comando (seed/migrações) — em código de request use `runWithTenant`,
 * que restaura o contexto anterior ao final.
 */
export function enterTenant(store: TenantStore): void {
  storage.enterWith(store);
}

export function currentTenant(): TenantStore | undefined {
  return storage.getStore();
}

export function currentTenantId(): string | undefined {
  return storage.getStore()?.tenantId;
}

export function requireTenantId(operation = 'query'): string {
  const id = currentTenantId();
  if (!id) throw new TenantContextMissingError(operation);
  return id;
}
