/**
 * Campos extras de pedido — o que muda entre uma floricultura romântica e uma
 * funerária não é só a cor: é o que o formulário PERGUNTA.
 *
 * A loja liga os grupos que fazem sentido para o segmento dela; cada grupo
 * ligado renderiza os mesmos campos no checkout da vitrine e no PDV, a partir
 * desta única definição. Acrescentar um grupo aqui basta para os dois lados —
 * é o que impede que o PDV e o site divirjam sobre o que é um pedido.
 */

export const ORDER_FIELD_KEYS = [
  'deceased',
  'company',
  'recurring',
  'restrictions',
  'cardMessage',
  'deliveryInstructions',
  'deliveryPhoto',
  'approval',
] as const
export type OrderFieldKey = (typeof ORDER_FIELD_KEYS)[number]

export type OrderFieldInputType =
  | 'text'
  | 'textarea'
  | 'date'
  | 'time'
  | 'select'
  | 'tel'

export interface OrderFieldInput {
  /** Sufixo do nome. O nome completo sai de `orderFieldName`. */
  name: string
  label: string
  type: OrderFieldInputType
  options?: readonly { value: string; label: string }[]
  placeholder?: string
  maxLength?: number
  /** Ocupa a linha inteira na grade de duas colunas. */
  wide?: boolean
}

export interface OrderFieldGroup {
  key: OrderFieldKey
  label: string
  hint: string
  /**
   * Grupo sem entrada de texto: é uma REGRA operacional da loja (ex.: exigir
   * foto na entrega), não um dado que o cliente digita. Aparece na
   * configuração e no PDV como aviso, e nunca no formulário do cliente.
   */
  operational?: boolean
  inputs: readonly OrderFieldInput[]
}

const RECURRENCE_OPTIONS = [
  { value: 'semanal', label: 'Semanal' },
  { value: 'quinzenal', label: 'Quinzenal' },
  { value: 'mensal', label: 'Mensal' },
] as const

export const ORDER_FIELD_GROUPS: Record<OrderFieldKey, OrderFieldGroup> = {
  deceased: {
    key: 'deceased',
    label: 'Dados do falecido',
    hint: 'Nome, local e horário do velório — o que a equipe precisa para entregar a tempo.',
    inputs: [
      { name: 'name', label: 'Nome do falecido', type: 'text', maxLength: 120 },
      {
        name: 'chapel',
        label: 'Velório / capela',
        type: 'text',
        maxLength: 160,
        placeholder: 'Ex.: Capela 3 — Cemitério da Saudade',
      },
      { name: 'wakeDate', label: 'Data do velório', type: 'date' },
      { name: 'wakeTime', label: 'Horário', type: 'time' },
      {
        name: 'religion',
        label: 'Religião (opcional)',
        type: 'text',
        maxLength: 60,
        placeholder: 'Orienta a escolha das flores',
        wide: true,
      },
    ],
  },
  company: {
    key: 'company',
    label: 'Dados da empresa',
    hint: 'CNPJ e razão social para faturamento e nota fiscal.',
    inputs: [
      { name: 'legalName', label: 'Razão social', type: 'text', maxLength: 160 },
      { name: 'tradeName', label: 'Nome fantasia', type: 'text', maxLength: 160 },
      { name: 'cnpj', label: 'CNPJ', type: 'text', maxLength: 18, placeholder: '00.000.000/0000-00' },
      { name: 'stateRegistration', label: 'Inscrição estadual', type: 'text', maxLength: 30 },
    ],
  },
  recurring: {
    key: 'recurring',
    label: 'Pedido recorrente',
    hint: 'Frequência da reposição — para assinatura de escritório e recepção.',
    inputs: [
      {
        name: 'frequency',
        label: 'Frequência',
        type: 'select',
        options: RECURRENCE_OPTIONS,
      },
      { name: 'startDate', label: 'Início', type: 'date' },
      {
        name: 'notes',
        label: 'Observações da recorrência',
        type: 'textarea',
        maxLength: 300,
        wide: true,
      },
    ],
  },
  restrictions: {
    key: 'restrictions',
    label: 'Restrições e alergias',
    hint: 'Flores a evitar, alergias e sensibilidades de quem recebe.',
    inputs: [
      {
        name: 'details',
        label: 'Restrições / alergias',
        type: 'textarea',
        maxLength: 300,
        placeholder: 'Ex.: sem lírios, alergia a pólen…',
        wide: true,
      },
    ],
  },
  cardMessage: {
    key: 'cardMessage',
    label: 'Mensagem de cartão',
    hint: 'Campo de mensagem sempre visível, além do cartão pago do checkout.',
    inputs: [
      {
        name: 'text',
        label: 'Mensagem do cartão',
        type: 'textarea',
        maxLength: 300,
        placeholder: 'Escreva a mensagem que vai junto…',
        wide: true,
      },
      { name: 'signature', label: 'Assinatura', type: 'text', maxLength: 60 },
    ],
  },
  deliveryInstructions: {
    key: 'deliveryInstructions',
    label: 'Instruções de entrega especial',
    hint: 'Portaria, horário combinado, contato alternativo no destino.',
    inputs: [
      {
        name: 'details',
        label: 'Instruções especiais',
        type: 'textarea',
        maxLength: 400,
        placeholder: 'Ex.: entregar na portaria, avisar antes de subir…',
        wide: true,
      },
      { name: 'contactPhone', label: 'Contato no local', type: 'tel', maxLength: 20 },
    ],
  },
  deliveryPhoto: {
    key: 'deliveryPhoto',
    label: 'Foto da entrega obrigatória',
    hint: 'A equipe precisa registrar a foto antes de marcar o pedido como entregue.',
    operational: true,
    inputs: [],
  },
  approval: {
    key: 'approval',
    label: 'Aprovação hierárquica',
    hint: 'Acima do valor informado, o pedido aguarda aprovação de quem autoriza.',
    inputs: [
      {
        name: 'approver',
        label: 'Quem aprova',
        type: 'text',
        maxLength: 120,
        placeholder: 'Nome e cargo',
      },
      {
        name: 'approverEmail',
        label: 'E-mail do aprovador',
        type: 'text',
        maxLength: 160,
      },
    ],
  },
}

/**
 * Configuração de um grupo pela loja. `required` é independente de `enabled`
 * porque a maioria dos casos é "peça, mas não trave o checkout" — só luto e
 * B2B costumam exigir.
 */
export interface OrderFieldConfig {
  key: OrderFieldKey
  enabled: boolean
  required: boolean
}

/**
 * Reconcilia a configuração salva com a lista atual de grupos — mesmo papel do
 * `mergeHomeSections`. Grupo novo entra DESLIGADO: ligar um campo muda o
 * formulário que o cliente final preenche, e isso nunca pode acontecer por
 * conta de um deploy.
 */
export function mergeOrderFields(saved?: OrderFieldConfig[]): OrderFieldConfig[] {
  const bySaved = new Map(saved?.map((config) => [config.key, config]) ?? [])
  return ORDER_FIELD_KEYS.map((key) => {
    const config = bySaved.get(key)
    return {
      key,
      enabled: config?.enabled ?? false,
      required: config?.required ?? false,
    }
  })
}

/** Grupos ligados, na ordem canônica, já com o `required` da loja. */
export function enabledOrderFields(
  configs?: OrderFieldConfig[],
): { group: OrderFieldGroup; required: boolean }[] {
  return mergeOrderFields(configs)
    .filter((config) => config.enabled)
    .map((config) => ({
      group: ORDER_FIELD_GROUPS[config.key],
      required: config.required,
    }))
}

/**
 * Nome do campo no formulário. Underscore (e não ponto) de propósito: o valor
 * trafega dentro de um objeto plano que vira documento no Mongo, e chave com
 * ponto ali é caminho de subdocumento.
 */
export function orderFieldName(group: OrderFieldKey, input: string): string {
  return `${group}_${input}`
}

/** Uma resposta já congelada para o pedido. */
export interface OrderExtraField {
  key: string
  label: string
  value: string
}

/**
 * Converte o que o formulário coletou no que o PEDIDO guarda: pares
 * `{ key, label, value }`, com o rótulo congelado.
 *
 * O rótulo é copiado (e não referenciado) pelo mesmo motivo que o `unitCost`
 * do item é congelado na venda: a loja pode desligar o grupo ou o produto pode
 * renomear o campo amanhã, e o pedido de hoje precisa continuar legível.
 * Valores vazios são descartados — pedido não guarda campo em branco.
 */
export function freezeOrderFields(
  configs: OrderFieldConfig[] | undefined,
  values: Record<string, string> | undefined,
): OrderExtraField[] {
  if (!values) return []
  const frozen: OrderExtraField[] = []
  for (const { group } of enabledOrderFields(configs)) {
    for (const input of group.inputs) {
      const key = orderFieldName(group.key, input.name)
      const value = values[key]?.trim()
      if (!value) continue
      frozen.push({ key, label: `${group.label} · ${input.label}`, value })
    }
  }
  return frozen
}

/**
 * Campos obrigatórios ligados que ficaram em branco. O checkout e o PDV
 * compartilham esta verificação — o servidor a repete, porque validação de
 * cliente é conveniência, não garantia.
 */
export function missingRequiredOrderFields(
  configs: OrderFieldConfig[] | undefined,
  values: Record<string, string> | undefined,
): { name: string; label: string }[] {
  const missing: { name: string; label: string }[] = []
  for (const { group, required } of enabledOrderFields(configs)) {
    if (!required) continue
    for (const input of group.inputs) {
      // Só o primeiro campo de cada grupo é exigido: pedir CNPJ *e* inscrição
      // estadual *e* nome fantasia travaria o checkout de metade das empresas.
      if (input !== group.inputs[0]) continue
      const name = orderFieldName(group.key, input.name)
      if (!values?.[name]?.trim()) missing.push({ name, label: input.label })
    }
  }
  return missing
}
