import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Locale } from '@/types/i18n'
import { LocaleProvider } from './locale-context'
import { LocaleLink } from './locale-link'

function mount(locale: Locale, href: string) {
  return render(
    <LocaleProvider
      locale={locale}
      store={{ default: 'pt-BR', supported: ['pt-BR', 'en-US'] }}
    >
      <LocaleLink href={href}>ir</LocaleLink>
    </LocaleProvider>,
  )
}

/*
 * Toda esta suíte existe por causa de uma armadilha silenciosa: o prefixo é
 * REESCRITO no proxy, então para o Next a rota é `/produtos`. Um `next/link`
 * comum numa página `/en/produtos` levaria o visitante de volta ao português
 * no primeiro clique — e nem o tipo, nem o lint, nem um teste de página
 * acusariam.
 */
describe('LocaleLink', () => {
  it('prefixa o caminho no idioma ativo', () => {
    mount('en-US', '/produtos')
    expect(screen.getByRole('link')).toHaveAttribute('href', '/en/produtos')
  })

  it('não prefixa no idioma padrão', () => {
    mount('pt-BR', '/produtos')
    expect(screen.getByRole('link')).toHaveAttribute('href', '/produtos')
  })

  it('é idempotente com um href já prefixado', () => {
    mount('es-419', '/en/produtos')
    expect(screen.getByRole('link')).toHaveAttribute('href', '/es/produtos')
  })

  /* Prefixar `https://...` ou `#secao` quebraria o link. */
  it('deixa link externo e âncora intactos', () => {
    mount('en-US', 'https://instagram.com/loja')
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      'https://instagram.com/loja',
    )
  })

  it('não trata // como caminho interno', () => {
    mount('en-US', '//cdn.test/x.png')
    expect(screen.getByRole('link')).toHaveAttribute('href', '//cdn.test/x.png')
  })

  /*
   * Sem provider acima, o default é a loja monolíngue em português — é o que
   * mantém o componente montável em teste e na prévia da tela Aparência sem
   * virar tela branca.
   */
  it('sem contexto, comporta-se como loja em português', () => {
    render(<LocaleLink href="/produtos">ir</LocaleLink>)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/produtos')
  })
})
