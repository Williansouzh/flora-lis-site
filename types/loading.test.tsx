import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LOADER_TEXT,
  LOADER_SPEED_DURATION,
  loaderText,
  loadingValue,
  LOADING_DEFAULTS,
} from './loading'
import { brandTonePatch } from './brand-tone'
import { nicheThemeById, nicheThemePatch } from '@/lib/store-themes'
import { StoreThemeStyle } from '@/components/site/store-theme-style'
import { DEFAULT_THEME } from '@/components/admin/appearance/use-appearance'
import type { StoreTheme } from './settings'

const theme = (patch: Partial<StoreTheme> = {}): StoreTheme => ({
  ...DEFAULT_THEME,
  ...patch,
})

/** CSS emitido pelo `<style>` do tema — onde as vars de loader nascem. */
function cssFor(patch: Partial<StoreTheme>): string {
  const { container } = render(<StoreThemeStyle theme={theme(patch)} />)
  return container.querySelector('style')?.textContent ?? ''
}

describe('leitura da configuração', () => {
  it('tema vazio cai nos defaults', () => {
    expect(loadingValue(undefined, 'loaderStyle')).toBe(LOADING_DEFAULTS.loaderStyle)
    // Campo salvo antes de existir serializa '' — e '' não pode vencer o default.
    expect(loadingValue({ loaderStyle: '' as never }, 'loaderStyle')).toBe('petala')
  })

  it('respeita o que a loja escolheu', () => {
    expect(loadingValue({ loaderStyle: 'ponto' }, 'loaderStyle')).toBe('ponto')
    expect(loadingValue({ skeletonEnabled: 'off' }, 'skeletonEnabled')).toBe('off')
  })

  it('texto desligado é silêncio, não o texto padrão', () => {
    expect(loaderText({ loaderTextEnabled: 'off', loaderText: 'Oi' })).toBe('')
    expect(loaderText({ loaderText: '  ' })).toBe(DEFAULT_LOADER_TEXT)
    expect(loaderText({ loaderText: 'Colhendo…' })).toBe('Colhendo…')
  })
})

describe('vars emitidas para o CSS', () => {
  it('a cor do loader segue a fonte escolhida', () => {
    const base = { primaryColor: '#1f3a5f', accentColor: '#3f7d58' } as const
    expect(cssFor({ ...base, loaderColor: 'primary' })).toContain('--loader-color:#1f3a5f')
    expect(cssFor({ ...base, loaderColor: 'accent' })).toContain('--loader-color:#3f7d58')
    expect(
      cssFor({ ...base, loaderColor: 'custom', loaderColorCustom: '#aa0000' }),
    ).toContain('--loader-color:#aa0000')
  })

  it('cor personalizada inválida cai na principal em vez de sumir', () => {
    const css = cssFor({
      primaryColor: '#1f3a5f',
      loaderColor: 'custom',
      loaderColorCustom: 'vermelho',
    })
    expect(css).toContain('--loader-color:#1f3a5f')
  })

  it('a velocidade vira duração de animação', () => {
    expect(cssFor({ loaderSpeed: 'slow' })).toContain(
      `--loader-duration:${LOADER_SPEED_DURATION.slow}`,
    )
    expect(cssFor({ loaderSpeed: 'fast' })).toContain('--loader-duration:0.6s')
  })

  it('o esqueleto é derivado da paleta, nunca cinza genérico', () => {
    const css = cssFor({ backgroundColor: '#f3ede4', skeletonTint: 'background' })
    const base = /--skeleton-base:(#[0-9a-f]{6})/.exec(css)?.[1]
    expect(base).toBeDefined()
    expect(base).not.toBe('#f3ede4') // precisa destacar do fundo…
    expect(base).toMatch(/^#e[0-9a-f]/) // …mas continuar no mesmo tom.
  })

  it('em fundo escuro o brilho do esqueleto não some', () => {
    const claro = cssFor({ backgroundColor: '#f3ede4' })
    const escuro = cssFor({ backgroundColor: '#1a1a1a' })
    expect(claro).toContain('--skeleton-sheen:rgb(255 255 255 / 0.55)')
    expect(escuro).toContain('--skeleton-sheen:rgb(255 255 255 / 0.14)')
  })
})

describe('integração com as outras camadas de personalização', () => {
  it('o tom da marca leva o loader junto das animações', () => {
    const patch = brandTonePatch('sobrio', ['motion'])
    expect(patch.motion).toBe('off')
    expect(patch.loaderStyle).toBe('ponto')
    expect(patch.loaderSpeed).toBe('slow')
  })

  it('tom aplicado sem a parte "motion" não toca no loader', () => {
    const patch = brandTonePatch('sobrio', ['colors'])
    expect(patch).not.toHaveProperty('loaderStyle')
  })

  it('o tema por nicho traz o próprio comportamento de espera', () => {
    const patch = nicheThemePatch(nicheThemeById('serenidade')!)
    expect(patch.loaderStyle).toBe('ponto')
    expect(patch.skeletonEnabled).toBe('on')
  })
})
