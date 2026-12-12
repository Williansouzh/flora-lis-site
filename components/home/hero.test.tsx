import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HERO_STYLES } from '@/types/settings'
import ptBR from '@/messages/pt-BR/storefront.json'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { Hero } from './hero'

const BASE = {
  title: 'Flores que contam boas histórias',
  subtitle: 'Arranjos autorais para os seus momentos.',
  storeName: 'Loja Teste',
}

describe('Hero — o que a loja controla', () => {
  it('não inventa uma linha de abertura quando a loja não escreveu nenhuma', () => {
    renderWithIntl(<Hero {...BASE} />)
    // O texto fixo "Floricultura artesanal" aparecia em TODA loja da
    // plataforma, de qualquer segmento, sempre que não havia campanha ativa.
    expect(
      screen.queryByText(/floricultura artesanal/i),
    ).not.toBeInTheDocument()
  })

  it('usa a linha de abertura da loja quando ela existe', () => {
    renderWithIntl(<Hero {...BASE} eyebrow="Ótica · Desde 1998" />)
    expect(screen.getByText('Ótica · Desde 1998')).toBeInTheDocument()
  })

  it('deixa a loja renomear e redirecionar os dois botões', () => {
    renderWithIntl(
      <Hero
        {...BASE}
        ctaLabel="Ver o catálogo"
        ctaHref="/catalogo"
        secondaryCtaLabel="Fale conosco"
        secondaryCtaHref="/contato"
      />,
    )
    expect(
      screen.getByRole('link', { name: /ver o catálogo/i }),
    ).toHaveAttribute('href', '/catalogo')
    expect(screen.getByRole('link', { name: 'Fale conosco' })).toHaveAttribute(
      'href',
      '/contato',
    )
  })

  it('cai nos textos de fábrica quando os campos estão vazios', () => {
    renderWithIntl(<Hero {...BASE} ctaLabel="" secondaryCtaLabel="" />)
    expect(
      screen.getByRole('link', {
        name: new RegExp(ptBR.home.hero.cta, 'i'),
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: ptBR.home.hero.secondaryCta }),
    ).toBeInTheDocument()
  })

  it('oculta o segundo botão sem derrubar o principal', () => {
    renderWithIntl(<Hero {...BASE} secondaryCta="off" />)
    expect(
      screen.queryByRole('link', { name: ptBR.home.hero.secondaryCta }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', {
        name: new RegExp(ptBR.home.hero.cta, 'i'),
      }),
    ).toBeInTheDocument()
  })
})

describe('Hero — tipografia e alinhamento', () => {
  it('grifa as duas últimas palavras por padrão e para de grifar quando desligado', () => {
    const { container, rerender } = renderWithIntl(<Hero {...BASE} />)
    expect(container.querySelector('h1 em')?.textContent).toBe('boas histórias')

    rerender(<Hero {...BASE} titleAccent="off" />)
    expect(container.querySelector('h1 em')).toBeNull()
    expect(container.querySelector('h1')?.textContent).toContain(
      'Flores que contam boas histórias',
    )
  })

  it('título curto não é grifado: sobrariam duas palavras em itálico e nada em texto', () => {
    const { container } = renderWithIntl(
      <Hero {...BASE} title="Flores frescas" />,
    )
    expect(container.querySelector('h1 em')).toBeNull()
  })

  it('`auto` preserva o alinhamento natural de cada layout', () => {
    const padrao = renderWithIntl(<Hero {...BASE} style="padrao" />)
    expect(padrao.container.querySelector('.text-left')).not.toBeNull()
    padrao.unmount()

    const imersivo = renderWithIntl(<Hero {...BASE} style="imersivo" />)
    expect(imersivo.container.querySelector('.text-center')).not.toBeNull()
  })

  it('alinhamento explícito vence o natural do layout', () => {
    const { container } = renderWithIntl(
      <Hero {...BASE} style="imersivo" align="direita" />,
    )
    expect(container.querySelector('.text-right')).not.toBeNull()
    expect(container.querySelector('.text-center')).toBeNull()
  })
})

describe('Hero — layouts', () => {
  it.each(HERO_STYLES)('renderiza título e botão no layout %s', (style) => {
    const { container } = renderWithIntl(<Hero {...BASE} style={style} />)
    expect(container.querySelector('h1')?.textContent).toContain(
      'Flores que contam',
    )
    expect(
      screen.getByRole('link', {
        name: new RegExp(ptBR.home.hero.cta, 'i'),
      }),
    ).toBeInTheDocument()
  })

  it('minimal é o único layout sem foto', () => {
    const semFoto = renderWithIntl(<Hero {...BASE} style="minimal" />)
    expect(semFoto.container.querySelector('img')).toBeNull()
    semFoto.unmount()

    for (const style of HERO_STYLES.filter((item) => item !== 'minimal')) {
      const comFoto = renderWithIntl(<Hero {...BASE} style={style} />)
      expect(comFoto.container.querySelector('img')).not.toBeNull()
      comFoto.unmount()
    }
  })

  it('a altura escolhida sobrepõe a natural do layout', () => {
    const { container } = renderWithIntl(
      <Hero {...BASE} style="imersivo" height="compacto" />,
    )
    const section = container.querySelector('section')
    expect(section?.className).toContain('min-h-[60vh]')
    expect(section?.className).not.toContain('min-h-dvh')
  })
})

describe('Hero — estilo "em flor"', () => {
  it('mostra o mesmo título e os mesmos botões dos outros estilos', () => {
    renderWithIntl(
      <Hero {...BASE} style="em_flor" flowerAccent="#a3235f" ctaLabel="Ver presentes" ctaHref="/produtos" />,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/flores que contam/i)
    expect(screen.getByRole('link', { name: /ver presentes/i })).toHaveAttribute('href', '/produtos')
  })

  it('cor escura vira palco profundo; cor clara vira palco suave', () => {
    const { container, rerender } = renderWithIntl(
      <Hero {...BASE} style="em_flor" flowerAccent="#a3235f" />,
    )
    expect(container.querySelector('[data-flower-mode]')).toHaveAttribute('data-flower-mode', 'deep')
    rerender(<Hero {...BASE} style="em_flor" flowerAccent="#f4a3b5" />)
    expect(container.querySelector('[data-flower-mode]')).toHaveAttribute('data-flower-mode', 'soft')
  })

  it('sem cor definida ainda desenha um palco válido', () => {
    const { container } = renderWithIntl(<Hero {...BASE} style="em_flor" />)
    expect(container.querySelector('[data-flower-mode]')).not.toBeNull()
  })

  it('o buquê tem texto alternativo com o nome da loja', () => {
    renderWithIntl(<Hero {...BASE} style="em_flor" flowerAccent="#a3235f" image="/uploads/x/y.webp" />)
    expect(screen.getAllByRole('img').some((img) => /loja teste/i.test(img.getAttribute('alt') ?? ''))).toBe(true)
  })
})

