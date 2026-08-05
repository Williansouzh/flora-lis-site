/**
 * Biblioteca de textos de comunicação com o cliente. A loja edita os
 * templates; o que ela NÃO editar cai no pacote do **tom da marca** escolhido
 * — a mesma confirmação de pedido soa afetuosa numa floricultura romântica e
 * formal numa funerária, sem que ninguém precise escrever as duas.
 *
 * Resolução de um texto (primeiro que existir vence):
 *   1. override salvo pela loja
 *   2. pacote do tom da marca ativo
 *   3. pacote neutro (loja sem tom escolhido)
 */
import type { BrandTone } from './brand-tone'

export const MESSAGE_TEMPLATE_KEYS = [
  'orderConfirmation',
  'deliveryUpdate',
  'occasionReminder',
  'abandonedCart',
] as const
export type MessageTemplateKey = (typeof MESSAGE_TEMPLATE_KEYS)[number]

/**
 * Variáveis disponíveis. `sample` alimenta a pré-visualização do painel: um
 * template só é revisável quando se lê a frase montada, não o esqueleto.
 */
export const TEMPLATE_VARIABLES = {
  cliente_nome: { label: 'Nome do cliente', sample: 'Marina' },
  loja_nome: { label: 'Nome da loja', sample: 'Flora & Lis' },
  pedido_numero: { label: 'Número do pedido', sample: '#A4F2' },
  pedido_total: { label: 'Total do pedido', sample: 'R$ 189,00' },
  data_entrega: { label: 'Data da entrega', sample: '12/08' },
  link_pedido: { label: 'Link de acompanhamento', sample: 'flora.lis/p/A4F2' },
} as const
export type TemplateVariableName = keyof typeof TEMPLATE_VARIABLES

export interface MessageTemplateDefinition {
  key: MessageTemplateKey
  label: string
  hint: string
  /** Variáveis que fazem sentido neste texto (as demais não são oferecidas). */
  variables: readonly TemplateVariableName[]
  maxLength: number
}

export const MESSAGE_TEMPLATE_DEFINITIONS: Record<
  MessageTemplateKey,
  MessageTemplateDefinition
> = {
  orderConfirmation: {
    key: 'orderConfirmation',
    label: 'Confirmação de pedido',
    hint: 'Enviada assim que o pagamento é confirmado.',
    variables: ['cliente_nome', 'loja_nome', 'pedido_numero', 'pedido_total', 'link_pedido'],
    maxLength: 500,
  },
  deliveryUpdate: {
    key: 'deliveryUpdate',
    label: 'Acompanhamento de entrega',
    hint: 'Enviada quando o pedido sai para entrega.',
    variables: ['cliente_nome', 'loja_nome', 'pedido_numero', 'data_entrega', 'link_pedido'],
    maxLength: 500,
  },
  occasionReminder: {
    key: 'occasionReminder',
    label: 'Lembrete de ocasião',
    hint: 'Aniversário do cliente, data comemorativa, reposição combinada.',
    variables: ['cliente_nome', 'loja_nome', 'data_entrega'],
    maxLength: 500,
  },
  abandonedCart: {
    key: 'abandonedCart',
    label: 'Carrinho abandonado',
    hint: 'Enviada quando o cliente sai sem finalizar o pedido.',
    variables: ['cliente_nome', 'loja_nome', 'link_pedido'],
    maxLength: 500,
  },
}

/** Override salvo pela loja. Corpo vazio = "usar o padrão do tom". */
export interface MessageTemplate {
  key: MessageTemplateKey
  body: string
}

type MessagePack = Record<MessageTemplateKey, string>

/** Loja sem tom escolhido: neutro, correto e curto. */
export const NEUTRAL_MESSAGE_PACK: MessagePack = {
  orderConfirmation:
    'Olá, {{cliente_nome}}! Recebemos o seu pedido {{pedido_numero}} ({{pedido_total}}). Acompanhe por aqui: {{link_pedido}}',
  deliveryUpdate:
    'Olá, {{cliente_nome}}! O pedido {{pedido_numero}} saiu para entrega em {{data_entrega}}. Detalhes: {{link_pedido}}',
  occasionReminder:
    'Olá, {{cliente_nome}}! Passando para lembrar da data de {{data_entrega}}. Podemos preparar algo?',
  abandonedCart:
    'Olá, {{cliente_nome}}! Seu carrinho na {{loja_nome}} ainda está guardado: {{link_pedido}}',
}

/**
 * Pacotes por tom. A diferença entre eles é a razão de a biblioteca existir:
 * "Seu pedido está a caminho 💐" é acolhedor numa loja de presentes e
 * inadequado numa entrega de coroa fúnebre.
 */
export const TONE_MESSAGE_PACKS: Record<BrandTone, MessagePack> = {
  romantico: {
    orderConfirmation:
      'Que alegria, {{cliente_nome}}! 💐 Seu pedido {{pedido_numero}} está confirmado e já vamos começar a montar. Total: {{pedido_total}}. Acompanhe em {{link_pedido}}',
    deliveryUpdate:
      '{{cliente_nome}}, seu presente saiu para entrega e chega em {{data_entrega}}! Vamos avisar assim que estiver nas mãos de quem você ama. {{link_pedido}}',
    occasionReminder:
      'Oi, {{cliente_nome}}! Uma data especial se aproxima ({{data_entrega}}). Que tal surpreender com flores? A {{loja_nome}} prepara com carinho.',
    abandonedCart:
      '{{cliente_nome}}, guardamos as flores que você escolheu 🌸 Elas esperam por você em {{link_pedido}}',
  },
  sobrio: {
    orderConfirmation:
      'Prezado(a) {{cliente_nome}}, confirmamos o recebimento do pedido {{pedido_numero}}, no valor de {{pedido_total}}. Nossa equipe já está preparando o arranjo. Acompanhamento: {{link_pedido}}',
    deliveryUpdate:
      'Prezado(a) {{cliente_nome}}, o pedido {{pedido_numero}} está a caminho do local informado, com entrega prevista para {{data_entrega}}. Qualquer alteração de horário, estamos à disposição.',
    occasionReminder:
      'Prezado(a) {{cliente_nome}}, a {{loja_nome}} permanece à disposição para a homenagem de {{data_entrega}}.',
    abandonedCart:
      'Prezado(a) {{cliente_nome}}, seu pedido na {{loja_nome}} permanece salvo e pode ser concluído em {{link_pedido}}. Se preferir atendimento direto, responda esta mensagem.',
  },
  corporativo: {
    orderConfirmation:
      '{{cliente_nome}}, pedido {{pedido_numero}} confirmado — total {{pedido_total}}. Nota fiscal e comprovante ficam disponíveis em {{link_pedido}}',
    deliveryUpdate:
      '{{cliente_nome}}, o pedido {{pedido_numero}} sai para entrega em {{data_entrega}}. O comprovante com foto é anexado ao pedido: {{link_pedido}}',
    occasionReminder:
      '{{cliente_nome}}, a próxima reposição da {{loja_nome}} está agendada para {{data_entrega}}. Confirma ou prefere reagendar?',
    abandonedCart:
      '{{cliente_nome}}, seu orçamento na {{loja_nome}} está salvo e pronto para aprovação: {{link_pedido}}',
  },
  botanico: {
    orderConfirmation:
      'Olá, {{cliente_nome}}! Pedido {{pedido_numero}} confirmado ({{pedido_total}}). Suas plantas vão com o guia de rega e de luz. Acompanhe em {{link_pedido}}',
    deliveryUpdate:
      '{{cliente_nome}}, suas plantas saíram para entrega e chegam em {{data_entrega}} 🌿 Assim que receber, deixe-as em luz indireta por alguns dias.',
    occasionReminder:
      'Oi, {{cliente_nome}}! Já faz um tempo desde a última muda. A {{loja_nome}} tem novidades para {{data_entrega}}.',
    abandonedCart:
      '{{cliente_nome}}, suas plantas continuam reservadas na {{loja_nome}} 🌱 {{link_pedido}}',
  },
  festivo: {
    orderConfirmation:
      'Boa, {{cliente_nome}}! 🎉 Pedido {{pedido_numero}} fechado — {{pedido_total}}. Já estamos separando! {{link_pedido}}',
    deliveryUpdate:
      '{{cliente_nome}}, saiu para entrega! Chega em {{data_entrega}} 🚚 Acompanhe: {{link_pedido}}',
    occasionReminder:
      '{{cliente_nome}}, {{data_entrega}} está chegando! A {{loja_nome}} tem combo pronto para a data — garanta o seu.',
    abandonedCart:
      '{{cliente_nome}}, seu carrinho ainda está aí 👀 Finalize agora: {{link_pedido}}',
  },
}

/** Texto de fábrica de um template, dado o tom ativo da loja. */
export function defaultMessageBody(
  key: MessageTemplateKey,
  tone?: BrandTone,
): string {
  return (tone ? TONE_MESSAGE_PACKS[tone] : NEUTRAL_MESSAGE_PACK)[key]
}

/**
 * Texto efetivo: o override da loja quando houver conteúdo, senão o padrão do
 * tom. Override em branco NÃO é "mensagem vazia" — é a loja voltando ao
 * padrão; texto de sistema em branco chegaria ao cliente como mensagem vazia.
 */
export function resolveMessageBody(
  key: MessageTemplateKey,
  tone?: BrandTone,
  overrides?: MessageTemplate[],
): string {
  const override = overrides?.find((template) => template.key === key)?.body
  return override?.trim() ? override : defaultMessageBody(key, tone)
}

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g

/**
 * Substitui as variáveis pelos valores do pedido.
 *
 * Variável desconhecida vira string vazia em vez de vazar `{{...}}` para o
 * cliente: o painel já avisa sobre nomes inválidos ANTES de salvar
 * (`unknownVariables`), então chegar aqui com um nome errado é o caso raro em
 * que a saída silenciosa é menos pior que o texto quebrado.
 */
export function renderTemplate(
  body: string,
  values: Partial<Record<TemplateVariableName, string>>,
): string {
  return body.replace(VARIABLE_PATTERN, (_match, name: string) => {
    const value = values[name as TemplateVariableName]
    return value ?? ''
  })
}

/** Amostra com os valores de exemplo — a pré-visualização do painel. */
export function previewTemplate(body: string): string {
  return body.replace(VARIABLE_PATTERN, (match, name: string) => {
    const variable = TEMPLATE_VARIABLES[name as TemplateVariableName]
    return variable ? variable.sample : match
  })
}

/** Nomes de variável que não existem (ou não valem para este template). */
export function unknownVariables(
  body: string,
  key: MessageTemplateKey,
): string[] {
  const allowed = new Set<string>(MESSAGE_TEMPLATE_DEFINITIONS[key].variables)
  const found = new Set<string>()
  for (const match of body.matchAll(VARIABLE_PATTERN)) {
    if (!allowed.has(match[1])) found.add(match[1])
  }
  return [...found]
}
