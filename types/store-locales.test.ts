import { describe, expect, it } from 'vitest'
import { normalizeStoreLocales } from '@/types/i18n'

/*
 * O fallback não é zelo excessivo: a API antiga não devolvia este campo, e uma
 * vitrine que quebrasse por causa disso ficaria fora do ar por uma questão de
 * idioma. Sem informação, a loja é o que sempre foi — só português.
 */
describe('normalizeStoreLocales', () => {
  it('sem informação, a loja é monolíngue em pt-BR', () => {
    expect(normalizeStoreLocales(undefined)).toEqual({
      default: 'pt-BR',
      supported: ['pt-BR'],
    })
  })

  it('preserva os idiomas que a loja oferece', () => {
    expect(
      normalizeStoreLocales({
        default: 'pt-BR',
        supported: ['pt-BR', 'en-US'],
      }),
    ).toEqual({ default: 'pt-BR', supported: ['pt-BR', 'en-US'] })
  })

  /*
   * O padrão é o idioma em que a vitrine responde SEM prefixo — ele existe
   * como URL de qualquer forma, mesmo que o lojista o tenha tirado da lista.
   */
  it('garante o idioma padrão na lista', () => {
    expect(
      normalizeStoreLocales({ default: 'en-US', supported: ['es-419'] }),
    ).toEqual({ default: 'en-US', supported: ['en-US', 'es-419'] })
  })

  it('descarta idioma que a plataforma não fala', () => {
    expect(
      normalizeStoreLocales({
        default: 'pt-BR',
        supported: ['pt-BR', 'fr-CA', 'en-US'],
      } as never),
    ).toEqual({ default: 'pt-BR', supported: ['pt-BR', 'en-US'] })
  })

  it('idioma padrão inválido cai no da plataforma', () => {
    expect(
      normalizeStoreLocales({ default: 'klingon', supported: [] } as never),
    ).toEqual({ default: 'pt-BR', supported: ['pt-BR'] })
  })
})
