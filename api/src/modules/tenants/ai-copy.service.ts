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

/**
 * Gera os textos do banner (título, subtítulo, tagline) a partir do perfil da
 * loja, usando o Claude via HTTP REST — mesma decisão do MercadoPagoService
 * (fetch nativo, sem SDK) para não prender a versão nem inflar a imagem de
 * runtime. Desligado quando `ANTHROPIC_API_KEY` não está configurada.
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
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'Geração de textos por IA não está disponível.',
      );
    }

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

    const system =
      'Você é redator publicitário de floriculturas brasileiras. Escreve em ' +
      'português do Brasil, com tom caloroso, elegante e direto. Nunca usa ' +
      'emojis, clichês de IA ou aspas. Responde SEMPRE no formato JSON pedido.';
    const user =
      'Crie os textos do banner principal da vitrine desta floricultura.\n\n' +
      `${details}\n\n` +
      'Regras de tamanho: heroTitle até ~45 caracteres; heroSubtitle até ~120 ' +
      'caracteres; tagline até ~30 caracteres. O título deve ser convidativo e ' +
      'específico da marca (não genérico).';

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
          max_tokens: 400,
          // Copy curta: menor esforço já entrega ótimo resultado e é mais rápido.
          output_config: {
            effort: 'low',
            format: {
              type: 'json_schema',
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  heroTitle: { type: 'string' },
                  heroSubtitle: { type: 'string' },
                  tagline: { type: 'string' },
                },
                required: ['heroTitle', 'heroSubtitle', 'tagline'],
              },
            },
          },
          system,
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
    let parsed: Partial<StoreCopy>;
    try {
      parsed = JSON.parse(text) as Partial<StoreCopy>;
    } catch {
      this.logger.error('Resposta do Claude não era JSON válido.');
      throw new ServiceUnavailableException('Não foi possível gerar os textos agora.');
    }

    return {
      heroTitle: (parsed.heroTitle ?? '').trim().slice(0, 80),
      heroSubtitle: (parsed.heroSubtitle ?? '').trim().slice(0, 160),
      tagline: (parsed.tagline ?? '').trim().slice(0, 80),
    };
  }
}
