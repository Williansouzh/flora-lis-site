import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import ptBR from './pt-BR'

/**
 * O catálogo visto pelo motor que vai renderizá-lo.
 *
 * O gate `i18n:check` valida a FORMA das mensagens (JSON, ICU, paridade de
 * placeholders) com um parser próprio e barato. Estes testes fecham a outra
 * ponta: que o next-intl concorda com esse parser e produz o texto esperado.
 * As duas verificações juntas evitam o caso em que o gate passa e a tela
 * mostra `{count}` literal para o usuário.
 */
describe('catálogo pt-BR', () => {
  const t = createTranslator({ locale: 'pt-BR', messages: ptBR })

  it('renderiza mensagem simples', () => {
    expect(t('common.actions.save')).toBe('Salvar')
  })

  /*
   * O caso que a função `plural()` manual não cobria: zero com frase própria,
   * em vez de "0 pedidos". É a razão de ela estar marcada @deprecated.
   */
  it('aplica plural ICU, inclusive o caso zero', () => {
    expect(t('common.counts.orders', { count: 0 })).toBe('Nenhum pedido')
    expect(t('common.counts.orders', { count: 1 })).toBe('1 pedido')
    expect(t('common.counts.orders', { count: 7 })).toBe('7 pedidos')
  })

  it('interpola parâmetros nas mensagens de erro', () => {
    expect(t('errors.COUPON_CODE_TAKEN', { code: 'FLORES10' })).toContain(
      'FLORES10',
    )
  })

  /*
   * `minOrder` chega ao frontend como centavos crus (`minOrderCents`) e é
   * formatado com os dois eixos — moeda da loja, agrupamento do leitor. Aqui
   * verificamos só que a mensagem aceita o valor já formatado.
   */
  it('aceita o valor já formatado na mensagem de pedido mínimo', () => {
    expect(
      t('errors.COUPON_MIN_ORDER_NOT_MET', { minOrder: 'R$ 100,00' }),
    ).toContain('R$ 100,00')
  })

  it('pluraliza a mensagem de limite por cliente', () => {
    expect(t('errors.COUPON_ALREADY_USED', { limit: 1 })).toBe(
      'Você já usou este cupom.',
    )
    expect(t('errors.COUPON_ALREADY_USED', { limit: 3 })).toContain('3 vezes')
  })

  /*
   * Lê o CONTRATO publicado (`api/openapi/v1.json`), e não o código do Nest:
   * o artefato OpenAPI é o canal sancionado entre os dois lados (ADR-0008), e
   * importar `api/src/**` daqui violaria a fronteira que o architecture:check
   * protege. Um código novo publicado sem tradução falha este teste.
   */
  it('cobre todo código de erro publicado no contrato', async () => {
    const contract = JSON.parse(
      // cwd do vitest é a raiz do projeto; `import.meta.url` não é file:
      // URL sob jsdom.
      await readFile(resolve('api/openapi/v1.json'), 'utf8'),
    ) as {
      components: {
        schemas: { ApiError: { properties: { code: { enum: string[] } } } }
      }
    }

    const published = contract.components.schemas.ApiError.properties.code.enum
    expect(published.length).toBeGreaterThan(0)
    for (const code of published) {
      expect(Object.keys(ptBR.errors)).toContain(code)
    }
  })
})
