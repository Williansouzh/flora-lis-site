import { randomBytes } from 'node:crypto';
import { promises as dns } from 'node:dns';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TenantsService } from './tenants.service';
import {
  DOMAIN_VERIFY_PREFIX,
  type TenantDocument,
} from './schemas/tenant.schema';

export interface DomainInstructions {
  domain: string;
  status: 'pending' | 'verified';
  /** Registro TXT que prova a posse. */
  txt: { name: string; value: string };
  /** Para onde o domínio deve apontar. */
  cname: { name: string; value: string };
  verifiedAt: Date | null;
}

/**
 * Domínio próprio: posse comprovada por DNS antes de rotear qualquer tráfego.
 *
 * Sem esta etapa, `customDomain` era texto livre — bastava um lojista digitar
 * o domínio de outra empresa para que a plataforma passasse a resolvê-lo, e a
 * loja legítima perdia o roteamento. A verificação por TXT é o mesmo mecanismo
 * que Google Workspace, Vercel e Shopify usam, e é o pré-requisito para emitir
 * certificado (o Let's Encrypt só assina domínio que aponta para cá).
 */
@Injectable()
export class CustomDomainService {
  private readonly logger = new Logger(CustomDomainService.name);
  private readonly platformDomain: string;

  constructor(
    private readonly tenants: TenantsService,
    config: ConfigService,
  ) {
    this.platformDomain = (config.get<string>('platformDomain') ?? '').toLowerCase();
  }

  /**
   * Registra a INTENÇÃO de usar um domínio e devolve as instruções de DNS.
   * O domínio ainda não roteia nada — só passa a valer depois de `verify()`.
   */
  async request(
    tenant: TenantDocument,
    rawDomain: string,
  ): Promise<DomainInstructions> {
    const domain = normalizeDomain(rawDomain);
    this.assertValidDomain(domain);

    // Um domínio já verificado por OUTRA loja não pode ser reivindicado.
    const owner = await this.tenants.findByCustomDomain(domain);
    if (owner && String(owner.id) !== String(tenant.id)) {
      throw new ConflictException(
        'Este domínio já está em uso por outra loja da plataforma.',
      );
    }

    // Token novo a cada pedido: trocar de domínio invalida a prova anterior.
    const token = `flora-verify=${randomBytes(16).toString('hex')}`;
    const updated = await this.tenants.update(tenant.id as string, {
      customDomain: domain,
      customDomainStatus: 'pending',
      customDomainToken: token,
      customDomainVerifiedAt: null,
    });

    return this.instructionsFor(updated);
  }

  /** Consulta o DNS e confirma a posse se o TXT esperado estiver publicado. */
  async verify(tenant: TenantDocument): Promise<DomainInstructions> {
    const domain = tenant.customDomain;
    if (!domain || !tenant.customDomainToken) {
      throw new BadRequestException('Nenhum domínio pendente de verificação.');
    }

    const recordName = `${DOMAIN_VERIFY_PREFIX}.${apex(domain)}`;
    let found: string[] = [];
    try {
      // resolveTxt devolve fragmentos por registro — concatena cada um.
      const records = await dns.resolveTxt(recordName);
      found = records.map((chunks) => chunks.join(''));
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'ENOTFOUND' || code === 'ENODATA') {
        throw new BadRequestException(
          `Nenhum registro TXT encontrado em ${recordName}. ` +
            'A propagação do DNS pode levar alguns minutos.',
        );
      }
      this.logger.warn(`Falha ao consultar ${recordName}: ${(err as Error).message}`);
      throw new BadRequestException(
        'Não foi possível consultar o DNS agora. Tente novamente em instantes.',
      );
    }

    if (!found.includes(tenant.customDomainToken)) {
      throw new BadRequestException(
        `O registro TXT em ${recordName} não confere. Verifique se o valor ` +
          'copiado está exatamente igual ao exibido no painel.',
      );
    }

    const updated = await this.tenants.update(tenant.id as string, {
      customDomainStatus: 'verified',
      customDomainVerifiedAt: new Date(),
    });
    this.logger.log(`Loja "${tenant.slug}" verificou o domínio ${domain}.`);
    return this.instructionsFor(updated);
  }

  /** Remove o domínio próprio e volta ao subdomínio da plataforma. */
  async remove(tenant: TenantDocument): Promise<void> {
    await this.tenants.update(tenant.id as string, {
      customDomain: null,
      customDomainStatus: 'pending',
      customDomainToken: null,
      customDomainVerifiedAt: null,
    });
  }

  instructionsFor(tenant: TenantDocument): DomainInstructions {
    const domain = tenant.customDomain ?? '';
    return {
      domain,
      status: tenant.customDomainStatus,
      txt: {
        name: `${DOMAIN_VERIFY_PREFIX}.${apex(domain)}`,
        value: tenant.customDomainToken ?? '',
      },
      cname: {
        name: domain,
        value: `${tenant.slug}.${this.platformDomain}`,
      },
      verifiedAt: tenant.customDomainVerifiedAt,
    };
  }

  /**
   * Rejeita o que não pode ser domínio de loja: formato inválido, domínio da
   * própria plataforma (contornaria a resolução por slug) e sufixos reservados.
   */
  private assertValidDomain(domain: string): void {
    if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) {
      throw new BadRequestException(
        'Domínio inválido. Use o formato "loja.com.br" ou "www.loja.com.br".',
      );
    }
    if (
      this.platformDomain &&
      (domain === this.platformDomain || domain.endsWith(`.${this.platformDomain}`))
    ) {
      throw new BadRequestException(
        'Este domínio pertence à plataforma. Use o endereço da sua loja ou um domínio próprio.',
      );
    }
    if (/\.(local|localhost|internal|test|invalid|example)$/.test(domain)) {
      throw new BadRequestException('Domínio reservado.');
    }
  }
}

function normalizeDomain(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

/**
 * Domínio-base onde o TXT deve ser publicado. Um lojista que informa
 * `www.loja.com.br` cria o registro em `_flora-verify.loja.com.br` — pedir o
 * TXT sob o `www` confundiria quem edita o DNS.
 */
function apex(domain: string): string {
  return domain.replace(/^www\./, '');
}
