import { describe, expect, it } from 'vitest'
import {
  BRAND_TONE_DEFINITIONS,
  brandTonePatch,
  brandToneOf,
} from './brand-tone'
import {
  enabledOrderFields,
  freezeOrderFields,
  mergeOrderFields,
  missingRequiredOrderFields,
  ORDER_FIELD_KEYS,
  orderFieldName,
  type OrderFieldConfig,
} from './order-fields'
import {
  defaultMessageBody,
  previewTemplate,
  renderTemplate,
  resolveMessageBody,
  unknownVariables,
} from './message-templates'
import {
  NICHE_THEMES,
  nicheHomeSections,
  nicheOrderFields,
  nicheThemeById,
  nicheThemePatch,
} from '@/lib/store-themes'

describe('tom da marca', () => {
  it('escreve o tom mesmo quando nenhuma parte visual é aceita', () => {
    const patch = brandTonePatch('sobrio', [])
    expect(patch).toEqual({ brandTone: 'sobrio' })
  })

  it('aplica só as partes aceitas', () => {
    const patch = brandTonePatch('sobrio', ['motion', 'colors'])
    expect(patch.motion).toBe('off')
    expect(patch.primaryColor).toBe(BRAND_TONE_DEFINITIONS.sobrio.colors.primaryColor)
    // Tipografia e textos não foram aceitos: nem aparecem no patch, para que
    // um spread não sobrescreva o que a loja já tinha.
    expect(patch).not.toHaveProperty('fontPreset')
    expect(patch).not.toHaveProperty('manifestoText')
  })

  it('o tom sóbrio desliga as animações e o efeito de hover', () => {
    const sobrio = BRAND_TONE_DEFINITIONS.sobrio
    expect(sobrio.motion).toBe('off')
    expect(sobrio.layout.cardHover).toBe('none')
  })

  it('ignora tom desconhecido guardado no tema', () => {
    expect(brandToneOf({ brandTone: 'romantico' })).toBe('romantico')
    expect(brandToneOf({ brandTone: '' })).toBeUndefined()
    expect(brandToneOf(undefined)).toBeUndefined()
  })
})

describe('campos extras do pedido', () => {
  it('completa a configuração salva e faz grupo novo nascer desligado', () => {
    const merged = mergeOrderFields([
      { key: 'deceased', enabled: true, required: true },
    ])
    expect(merged).toHaveLength(ORDER_FIELD_KEYS.length)
    expect(merged.find((f) => f.key === 'deceased')).toEqual({
      key: 'deceased',
      enabled: true,
      required: true,
    })
    expect(merged.every((f) => f.key === 'deceased' || !f.enabled)).toBe(true)
  })

  it('lista só os grupos ligados, na ordem canônica', () => {
    const configs: OrderFieldConfig[] = [
      { key: 'company', enabled: true, required: false },
      { key: 'deceased', enabled: true, required: true },
    ]
    expect(enabledOrderFields(configs).map((entry) => entry.group.key)).toEqual([
      'deceased',
      'company',
    ])
  })

  it('congela rótulo e valor, e descarta campo de grupo desligado', () => {
    const configs = mergeOrderFields([
      { key: 'deceased', enabled: true, required: false },
    ])
    const frozen = freezeOrderFields(configs, {
      [orderFieldName('deceased', 'name')]: 'José da Silva',
      [orderFieldName('deceased', 'chapel')]: '   ',
      // Grupo desligado: um payload forjado não vira campo no pedido.
      [orderFieldName('company', 'cnpj')]: '00.000.000/0001-00',
    })
    expect(frozen).toEqual([
      {
        key: 'deceased_name',
        label: 'Dados do falecido · Nome do falecido',
        value: 'José da Silva',
      },
    ])
  })

  it('exige apenas a primeira pergunta de cada grupo obrigatório', () => {
    const configs = mergeOrderFields([
      { key: 'company', enabled: true, required: true },
    ])
    expect(missingRequiredOrderFields(configs, {})).toEqual([
      { name: 'company_legalName', label: 'Razão social' },
    ])
    const filled = { [orderFieldName('company', 'legalName')]: 'Flora Ltda' }
    expect(missingRequiredOrderFields(configs, filled)).toEqual([])
  })

  it('não exige nada quando o grupo está ligado mas é opcional', () => {
    const configs = mergeOrderFields([
      { key: 'company', enabled: true, required: false },
    ])
    expect(missingRequiredOrderFields(configs, {})).toEqual([])
  })
})

describe('biblioteca de textos', () => {
  it('cai no pacote do tom quando não há override', () => {
    expect(resolveMessageBody('orderConfirmation', 'sobrio')).toBe(
      defaultMessageBody('orderConfirmation', 'sobrio'),
    )
    expect(resolveMessageBody('orderConfirmation', 'sobrio')).not.toBe(
      defaultMessageBody('orderConfirmation', 'romantico'),
    )
  })

  it('override em branco volta ao padrão em vez de enviar mensagem vazia', () => {
    const resolved = resolveMessageBody('orderConfirmation', 'romantico', [
      { key: 'orderConfirmation', body: '   ' },
    ])
    expect(resolved).toBe(defaultMessageBody('orderConfirmation', 'romantico'))
  })

  it('usa o override quando ele tem conteúdo', () => {
    const resolved = resolveMessageBody('abandonedCart', 'festivo', [
      { key: 'abandonedCart', body: 'Volta lá, {{cliente_nome}}!' },
    ])
    expect(resolved).toBe('Volta lá, {{cliente_nome}}!')
  })

  it('substitui as variáveis conhecidas e apaga as desconhecidas', () => {
    const rendered = renderTemplate('Oi {{cliente_nome}}, {{nao_existe}}fim', {
      cliente_nome: 'Marina',
    })
    expect(rendered).toBe('Oi Marina, fim')
  })

  it('a amostra preenche com exemplos e preserva o que não conhece', () => {
    expect(previewTemplate('Oi {{cliente_nome}} {{nao_existe}}')).toBe(
      'Oi Marina {{nao_existe}}',
    )
  })

  it('aponta variáveis que não valem para o template', () => {
    // `pedido_total` existe no sistema, mas não é oferecido no lembrete.
    expect(
      unknownVariables('{{cliente_nome}} {{pedido_total}}', 'occasionReminder'),
    ).toEqual(['pedido_total'])
    expect(unknownVariables('{{cliente_nome}}', 'occasionReminder')).toEqual([])
  })
})

describe('temas por nicho', () => {
  it('carrega e valida os arquivos JSON', () => {
    expect(NICHE_THEMES.length).toBeGreaterThanOrEqual(2)
    expect(nicheThemeById('serenidade')?.brandTone).toBe('sobrio')
    expect(nicheThemeById('inexistente')).toBeUndefined()
  })

  it('o patch traz estilo, tom e textos, e preserva a identidade da loja', () => {
    const serenidade = nicheThemeById('serenidade')!
    const patch = nicheThemePatch(serenidade)
    expect(patch.motion).toBe('off')
    expect(patch.brandTone).toBe('sobrio')
    expect(patch.heroTitle).toBe(serenidade.content.heroTitle)
    // Nada de logo, favicon, redes ou contato.
    expect(patch).not.toHaveProperty('logoUrl')
    expect(patch).not.toHaveProperty('instagramUrl')
  })

  it('liga as seções listadas e desliga o resto', () => {
    const sections = nicheHomeSections(nicheThemeById('serenidade')!)
    const enabled = sections.filter((s) => s.enabled).map((s) => s.key)
    expect(enabled).toEqual(nicheThemeById('serenidade')!.homeSections)
    expect(sections.some((s) => !s.enabled)).toBe(true)
  })

  it('liga os campos do segmento com a obrigatoriedade do tema', () => {
    const fields = nicheOrderFields(nicheThemeById('serenidade')!)
    expect(fields.find((f) => f.key === 'deceased')).toEqual({
      key: 'deceased',
      enabled: true,
      required: true,
    })
    expect(fields.find((f) => f.key === 'company')?.enabled).toBe(false)
  })
})
