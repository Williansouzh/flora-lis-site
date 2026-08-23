import {fireEvent, screen} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { describe, expect, it, vi } from 'vitest'
import {
  DiscoveryStep,
  OptionCard,
  ThemeDetailsStep,
  ThemePresetStep,
} from './onboarding-steps'

const discoveryProps = {
  personality: null,
  occasions: new Set<'presentes'>(),
  goal: null,
  region: '',
  whatsapp: '',
  choosePersonality: vi.fn(),
  toggleOccasion: vi.fn(),
  setGoal: vi.fn(),
  setRegion: vi.fn(),
  setWhatsapp: vi.fn(),
} as const

describe('onboarding steps', () => {
  it('dispatches selections from every discovery choice step', () => {
    const { rerender } = renderWithIntl(<DiscoveryStep step={0} {...discoveryProps} />)
    fireEvent.click(screen.getByRole('radio', { name: /Natural/ }))
    expect(discoveryProps.choosePersonality).toHaveBeenCalledWith('natural')

    rerender(<DiscoveryStep step={1} {...discoveryProps} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Presentes/ }))
    expect(discoveryProps.toggleOccasion).toHaveBeenCalledWith('presentes')

    rerender(<DiscoveryStep step={2} {...discoveryProps} />)
    fireEvent.click(screen.getByRole('radio', { name: /Vender e entregar/ }))
    expect(discoveryProps.setGoal).toHaveBeenCalledWith('venderEntregar')
  })

  it('edits service region and WhatsApp in the contact step', () => {
    renderWithIntl(<DiscoveryStep step={3} {...discoveryProps} />)
    fireEvent.change(screen.getByLabelText('Região de atendimento'), { target: { value: 'Fortaleza' } })
    fireEvent.change(screen.getByLabelText('WhatsApp da loja'), { target: { value: '8599' } })
    expect(discoveryProps.setRegion).toHaveBeenCalledWith('Fortaleza')
    expect(discoveryProps.setWhatsapp).toHaveBeenCalledWith('8599')
  })

  it('exposes accessible selection state and switches theme presets', () => {
    const choosePreset = vi.fn()
    const { rerender } = renderWithIntl(
      <OptionCard title="Opção" hint="Descrição" selected={false} onClick={vi.fn()} multi />,
    )
    expect(screen.getByRole('checkbox')).toHaveAttribute('aria-checked', 'false')

    rerender(<ThemePresetStep preset="editorial" choosePreset={choosePreset} />)
    fireEvent.click(screen.getByRole('radio', { name: /Moderno/ }))
    expect(choosePreset).toHaveBeenCalledWith('moderno')
  })

  it('edits theme copy, triggers AI and renders logo preview geometry', () => {
    const patchTheme = vi.fn()
    const generateCopy = vi.fn()
    renderWithIntl(
      <ThemeDetailsStep
        theme={{
          primaryColor: '#112233', accentColor: '#445566', backgroundColor: '#ffffff',
          logoUrl: '/logo.png', heroTitle: 'Flores únicas', heroSubtitle: 'Com afeto',
          cornerStyle: 'suave',
        }}
        storeName="Flora Teste" aiCopyEnabled generatingCopy={false}
        patchTheme={patchTheme} generateCopy={generateCopy}
      />,
    )

    fireEvent.change(screen.getByLabelText('Frase da marca'), { target: { value: 'Minha marca' } })
    fireEvent.click(screen.getByRole('button', { name: /Gerar textos com IA/ }))
    expect(patchTheme).toHaveBeenCalledWith({ tagline: 'Minha marca' })
    expect(generateCopy).toHaveBeenCalled()
    expect(screen.getByAltText('Flora Teste')).toHaveAttribute('src', '/logo.png')
    expect(screen.getByText('Flores únicas')).toBeInTheDocument()
  })
})
