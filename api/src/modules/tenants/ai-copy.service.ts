import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

export interface StoreCopyInput {
  storeName: string;
  personality?: string | null;
  occasions?: string[];
  goal?: string | null;
  region?: string;
}

export interface StoreCopy {
  heroTitle: string;
  heroSubtitle: string;
  tagline: string;
}

export interface CampaignCopyInput {
  storeName: string;
  /** Nome/tema da campanha (ex.: "Dia das Mães 2026"). */
  campaignName: string;
}

export interface CampaignCopy {
  heroTitle: string;
  heroSubtitle: string;
  ctaLabel: string;
  announcementText: string;
  collectionTitle: string;
}

/** Rótulos legíveis para montar o prompt (espelham os enums do front). */
const PERSONALITY_PT: Record<string, string> = {
  romantica: 'romântica e afetuosa',
  sofisticada: 'sofisticada e atemporal',
  natural: 'natural e orgânica',
  moderna: 'moderna e clean',
  vibrante: 'jovem e festiva',
};
const OCCASION_PT: Record<string, string> = {
  diaADia: 'buquês do dia a dia',
  casamentos: 'casamentos e eventos',
  presentes: 'presentes e datas comemorativas',
  corporativo: 'clientes corporativos e assinaturas',
};
const GOAL_PT: Record<string, string> = {
  venderEntregar: 'vender e entregar online',
  vitrineWhatsapp: 'ser vitrine e fechar pelo WhatsApp',
  agendaEventos: 'divulgar a agenda de eventos',
};

const SYSTEM =
  'Você é redator publicitário de floriculturas brasileiras. Escreve em ' +
  'português do Brasil, com tom caloroso, elegante e direto. Nunca usa aspas ' +
  'nem clichês de IA. Responde SEMPRE no formato JSON pedido.';

/**
 * Gera textos da vitrine (banner do onboarding e campanhas sazonais) com o
 * Claude via HTTP REST — mesma decisão do MercadoPagoService (fetch nativo, sem
 * SDK) para não prender a versão nem inflar a imagem de runtime. Desligado
 * quando `ANTHROPIC_API_KEY` não está configurada.
 */
@Injectable()
export class AiCopyService {
  private readonly logger = new Logger(AiCopyService.name);
  private readonly baseUrl = 'https://api.anthropic.com';
  private readonly model = 'claude-opus-4-8';

  /** Feature só existe quando a plataforma tem a credencial configurada. */
  get enabled(): boolean {
    return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  }

  async generateStoreCopy(input: StoreCopyInput): Promise<StoreCopy> {
    const occasions = (input.occasions ?? [])
      .map((o) => OCCASION_PT[o])
      .filter(Boolean)
      .join(', ');
    const details = [
      `Nome da floricultura: ${input.storeName}`,
      input.personality && PERSONALITY_PT[input.personality]
        ? `Personalidade da marca: ${PERSONALITY_PT[input.personality]}`
        : null,
      occasions ? `O que mais vende: ${occasions}` : null,
      input.goal && GOAL_PT[input.goal] ? `Objetivo: ${GOAL_PT[input.goal]}` : null,
      input.region ? `Região de atendimento: ${input.region}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    const user =
      'Crie os textos do banner principal da vitrine desta floricultura.\n\n' +
      `${details}\n\n` +
      'Regras de tamanho: heroTitle até ~45 caracteres; heroSubtitle até ~120 ' +
      'caracteres; tagline até ~30 caracteres. O título deve ser convidativo e ' +
      'específico da marca (não genérico).';

    const out = await this.complete(user, [
      'heroTitle',
      'heroSubtitle',
      'tagline',
    ]);
    return {
      heroTitle: out.heroTitle.slice(0, 80),
      heroSubtitle: out.heroSubtitle.slice(0, 160),
      tagline: out.tagline.slice(0, 80),
    };
  }

  async generateCampaignCopy(input: CampaignCopyInput): Promise<CampaignCopy> {
    const user =
      'Crie os textos de uma CAMPANHA sazonal desta floricultura.\n\n' +
      `Floricultura: ${input.storeName}\n` +
      `Campanha: ${input.campaignName}\n\n` +
      'Escreva no clima da data comemorativa da campanha. Regras de tamanho: ' +
      'heroTitle até ~45 caracteres; heroSubtitle até ~120; ctaLabel até ~30 ' +
      '(texto do botão, ex.: "Ver presentes"); announcementText até ~90 (faixa ' +
      'no topo do site, pode ter 1 emoji); collectionTitle até ~40 (título da ' +
      'coleção de produtos, ex.: "Presentes para o Dia das Mães").';

    const out = await this.complete(user, [
      'heroTitle',
      'heroSubtitle',
      'ctaLabel',
      'announcementText',
      'collectionTitle',
    ]);
    return {
      heroTitle: out.heroTitle.slice(0, 120),
      heroSubtitle: out.heroSubtitle.slice(0, 200),
      ctaLabel: out.ctaLabel.slice(0, 60),
      announcementText: out.announcementText.slice(0, 160),
      collectionTitle: out.collectionTitle.slice(0, 120),
    };
  }

  /**
   * Chamada ao Claude com structured outputs. `fields` vira o schema JSON
   * (todos obrigatórios) e o retorno é um objeto com cada campo já trimado.
   */
  private async complete(
    user: string,
    fields: string[],
  ): Promise<Record<string, string>> {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'Geração de textos por IA não está disponível.',
      );
    }

    const properties = Object.fromEntries(
      fields.map((f) => [f, { type: 'string' }]),
    );

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: 500,
          // Copy curta: menor esforço já entrega ótimo resultado e é mais rápido.
          output_config: {
            effort: 'low',
            format: {
              type: 'json_schema',
              schema: {
                type: 'object',
                additionalProperties: false,
                properties,
                required: fields,
              },
            },
          },
          system: SYSTEM,
          messages: [{ role: 'user', content: user }],
        }),
      });
    } catch (err) {
      this.logger.error(`Falha de rede ao chamar o Claude: ${String(err)}`);
      throw new ServiceUnavailableException('Não foi possível gerar os textos agora.');
    }

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      this.logger.error(`Claude respondeu ${res.status}: ${body.slice(0, 300)}`);
      throw new ServiceUnavailableException('Não foi possível gerar os textos agora.');
    }

    const data = (await res.json()) as {
      stop_reason?: string;
      content?: { type: string; text?: string }[];
    };
    if (data.stop_reason === 'refusal') {
      throw new ServiceUnavailableException('Não foi possível gerar os textos agora.');
    }

    const text = data.content?.find((b) => b.type === 'text')?.text ?? '';
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      this.logger.error('Resposta do Claude não era JSON válido.');
      throw new ServiceUnavailableException('Não foi possível gerar os textos agora.');
    }

    const out: Record<string, string> = {};
    for (const f of fields) {
      out[f] = String(parsed[f] ?? '').trim();
    }
    return out;
  }
}
