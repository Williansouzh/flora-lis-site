import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GiftCardMessage } from './gift-card-message'

const template = {
  finish: 'printed' as const,
  textBox: { x: 10, y: 12, w: 80, h: 70 },
  inkColor: '#3b2a24',
}
const labels = { toLine: 'Para {name},', fromLine: '— {name}' }
const text = (container: HTMLElement) => container.textContent

describe('GiftCardMessage', () => {
  it('escreve para, mensagem e assinatura na ordem de leitura', () => {
    const { container } = render(
      <GiftCardMessage template={template} to="Ana" message="Feliz dia" from="Pedro" labels={labels} />,
    )
    expect(text(container)).toBe('Para Ana,Feliz dia— Pedro')
  })

  it('omite as linhas de para e de quando os nomes estão vazios', () => {
    const { container } = render(
      <GiftCardMessage template={template} to=" " message="Só a mensagem" from="" labels={labels} />,
    )
    expect(text(container)).toBe('Só a mensagem')
  })

  it('nada anima ao abrir: as letras iniciais não recebem a tinta', () => {
    const { container } = render(
      <GiftCardMessage template={template} to="Ana" message="Oi" from="" labels={labels} />,
    )
    expect(container.querySelector('[style*="animation-delay"]')).toBeNull()
    expect(container.innerHTML).not.toMatch(/ink/)
  })

  it('só a letra digitada depois recebe a tinta', () => {
    const { container, rerender } = render(
      <GiftCardMessage template={template} to="" message="Oi" from="" labels={labels} />,
    )
    rerender(<GiftCardMessage template={template} to="" message="Oi!" from="" labels={labels} />)
    const animated = Array.from(container.querySelectorAll('span span')).filter((el) =>
      el.className.includes('ink'),
    )
    expect(animated.map((el) => el.textContent)).toEqual(['!'])
  })

  it('reescrever anima todas as letras, em sequência', () => {
    const { container, rerender } = render(
      <GiftCardMessage template={template} to="" message="Oi" from="" labels={labels} />,
    )
    rerender(
      <GiftCardMessage template={template} to="" message="Oi" from="" labels={labels} replayToken={1} replayDelayMs={100} />,
    )
    const delays = Array.from(container.querySelectorAll<HTMLElement>('span span')).map(
      (el) => el.style.animationDelay,
    )
    expect(delays).toEqual(['100ms', '134ms'])
  })

  it('usa a cor e a área de texto do modelo', () => {
    render(<GiftCardMessage template={template} to="" message="Oi" from="" labels={labels} />)
    const box = screen.getByText('O').closest('div[style*="left"]') as HTMLElement
    expect(box.style.left).toBe('10%')
    expect(box.style.width).toBe('80%')
    expect(box.style.color).toBe('rgb(59, 42, 36)')
  })
})
