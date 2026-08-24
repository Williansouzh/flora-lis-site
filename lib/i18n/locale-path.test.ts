import { describe, expect, it } from 'vitest'
import {
  localeAlternates,
  localeFromSegment,
  localePath,
  localeSegment,
  splitLocalePath,
} from './locale-path'

describe('localeSegment', () => {
  /*
   * O padrão sem prefixo não é economia de bytes: `/pt/produtos` ao lado de
   * `/produtos` seriam duas URLs para a mesma página, dividindo o SEO que a
   * loja já acumulou.
   */
  it('não prefixa o idioma padrão', () => {
    expect(localeSegment('pt-BR')).toBe('')
  })

  it('usa o segmento curto, não a tag CLDR', () => {
    expect(localeSegment('en-US')).toBe('en')
    expect(localeSegment('es-419')).toBe('es')
  })
})

describe('localeFromSegment', () => {
  it('reconhece os segmentos que existem', () => {
    expect(localeFromSegment('en')).toBe('en-US')
    expect(localeFromSegment('es')).toBe('es-419')
  })

  it('aceita maiúsculas — URL digitada à mão', () => {
    expect(localeFromSegment('EN')).toBe('en-US')
  })

  /* `pt` não é segmento: o padrão não é prefixado. */
  it('não reconhece o idioma padrão nem um segmento qualquer', () => {
    expect(localeFromSegment('pt')).toBeNull()
    expect(localeFromSegment('produtos')).toBeNull()
    expect(localeFromSegment('')).toBeNull()
  })
})

describe('splitLocalePath', () => {
  it('separa o prefixo do resto', () => {
    expect(splitLocalePath('/en/produtos')).toEqual({
      locale: 'en-US',
      pathname: '/produtos',
    })
  })

  it('trata a raiz de um idioma', () => {
    expect(splitLocalePath('/en')).toEqual({ locale: 'en-US', pathname: '/' })
    expect(splitLocalePath('/en/')).toEqual({ locale: 'en-US', pathname: '/' })
  })

  /*
   * `null` e não `'pt-BR'`: sem prefixo, o cookie e o `Accept-Language` ainda
   * decidem. Com prefixo, a URL manda e mais nada opina.
   */
  it('devolve null quando não há prefixo', () => {
    expect(splitLocalePath('/produtos')).toEqual({
      locale: null,
      pathname: '/produtos',
    })
    expect(splitLocalePath('/')).toEqual({ locale: null, pathname: '/' })
  })

  it('não confunde uma rota que começa parecido', () => {
    expect(splitLocalePath('/eventos')).toEqual({
      locale: null,
      pathname: '/eventos',
    })
    // `/entrega` começa com "en" mas o segmento inteiro é que conta.
    expect(splitLocalePath('/entrega')).toEqual({
      locale: null,
      pathname: '/entrega',
    })
  })

  it('preserva query e profundidade do caminho', () => {
    expect(splitLocalePath('/es/produtos/rosas-vermelhas')).toEqual({
      locale: 'es-419',
      pathname: '/produtos/rosas-vermelhas',
    })
  })
})

describe('localePath', () => {
  it('prefixa quando o idioma não é o padrão', () => {
    expect(localePath('/produtos', 'en-US')).toBe('/en/produtos')
    expect(localePath('/', 'es-419')).toBe('/es')
  })

  it('tira o prefixo no idioma padrão', () => {
    expect(localePath('/en/produtos', 'pt-BR')).toBe('/produtos')
    expect(localePath('/es', 'pt-BR')).toBe('/')
  })

  /*
   * Idempotência é o que permite usar a função direto no `href` de um link,
   * sem antes descobrir em que idioma a página atual está.
   */
  it('troca um prefixo por outro', () => {
    expect(localePath('/en/produtos', 'es-419')).toBe('/es/produtos')
    expect(localePath('/en/produtos', 'en-US')).toBe('/en/produtos')
  })
})

describe('localeAlternates', () => {
  /*
   * Só os idiomas que a LOJA oferece. Anunciar um alternativo que serve o
   * mesmo português é pior do que não anunciar: o Google trata como conteúdo
   * duplicado.
   */
  it('cobre só os idiomas pedidos', () => {
    expect(localeAlternates('/produtos', ['pt-BR', 'en-US'])).toEqual({
      'pt-BR': '/produtos',
      'en-US': '/en/produtos',
    })
  })

  it('normaliza a partir de um caminho já prefixado', () => {
    expect(localeAlternates('/en/produtos', ['pt-BR', 'es-419'])).toEqual({
      'pt-BR': '/produtos',
      'es-419': '/es/produtos',
    })
  })
})
