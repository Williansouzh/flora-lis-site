import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { ProductForm } from './product-form'

/**
 * O resumo de validação.
 *
 * O formulário é longo e vive num modal com rolagem própria: quando o schema
 * recusa um campo, o `handleSubmit` não chama o `onSubmit` e o erro aparece só
 * ao lado do campo — que pode estar quatro telas abaixo. Da perspectiva de
 * quem clicou em "Criar produto", nada aconteceu.
 */
function submitVazio(onSubmit = vi.fn()) {
  renderWithIntl(<ProductForm onSubmit={onSubmit} submitting={false} maxImages={3} />)
  fireEvent.click(screen.getByRole('button', { name: /criar produto/i }))
  return onSubmit
}

describe('ProductForm — resumo de validação', () => {
  it('não aparece antes da primeira tentativa de salvar', () => {
    renderWithIntl(<ProductForm onSubmit={vi.fn()} submitting={false} maxImages={3} />)
    expect(screen.queryByRole('alert', { name: /Revise os campos/ })).toBeNull()
  })

  it('lista os campos inválidos ao tentar salvar', async () => {
    submitVazio()

    const resumo = await screen.findByRole('alert', { name: /Revise os campos/ })
    expect(resumo).toHaveTextContent('Revise os campos abaixo antes de salvar')
  })

  /*
   * O ponto do resumo: dizer QUAL campo. "Informe o nome do produto." sozinho
   * já aparecia; o que faltava era o rótulo que existe na tela, para quem lê
   * saber onde procurar.
   */
  it('nomeia o campo, e não só a mensagem', async () => {
    submitVazio()

    const resumo = await screen.findByRole('alert', { name: /Revise os campos/ })
    expect(resumo).toHaveTextContent('Nome:')
    expect(resumo).toHaveTextContent('Informe o nome do produto.')
    expect(resumo).toHaveTextContent('Preço:')
    expect(resumo).toHaveTextContent('Imagens:')
  })

  it('não deixa passar o formulário inválido', async () => {
    const onSubmit = submitVazio()
    await screen.findByRole('alert', { name: /Revise os campos/ })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  /*
   * Cada item leva ao campo. Sem isso o resumo apenas repete o problema num
   * formulário onde o campo continua fora de vista.
   */
  it('leva o foco ao campo ao clicar no item', async () => {
    submitVazio()
    await screen.findByRole('alert', { name: /Revise os campos/ })

    fireEvent.click(screen.getByRole('button', { name: /Nome:/ }))

    await waitFor(() =>
      expect(document.activeElement).toBe(document.getElementById('name')),
    )
  })

  /*
   * Um campo sem input único (as imagens são uma galeria, as variações uma
   * lista) não vira botão — não há para onde mandar o foco —, mas continua no
   * resumo, que é onde a informação importa.
   */
  it('mostra sem link o campo que não tem um input só', async () => {
    submitVazio()
    const resumo = await screen.findByRole('alert', { name: /Revise os campos/ })

    expect(resumo).toHaveTextContent('Imagens:')
    expect(screen.queryByRole('button', { name: /Imagens:/ })).toBeNull()
  })
})

describe('ProductForm — campos opcionais e fiscais', () => {
  it('não mostra a seção fiscal quando a loja não usa nota fiscal', () => {
    renderWithIntl(<ProductForm onSubmit={vi.fn()} submitting={false} maxImages={3} />)
    expect(document.getElementById('ncm')).toBeNull()
    expect(document.getElementById('cfop')).toBeNull()
  })

  it('mostra a seção fiscal quando a loja usa nota fiscal', () => {
    renderWithIntl(<ProductForm onSubmit={vi.fn()} submitting={false} maxImages={3} showFiscal />)
    expect(document.getElementById('ncm')).not.toBeNull()
  })

  it('recolhe SKU, código de barras, custo e estoque mínimo em "Mais opções"', () => {
    renderWithIntl(<ProductForm onSubmit={vi.fn()} submitting={false} maxImages={3} />)
    const bloco = screen.getByText('Mais opções').closest('details')
    expect(bloco).not.toBeNull()
    expect(bloco).not.toHaveAttribute('open')
    expect(bloco?.querySelector('#sku')).not.toBeNull()
    expect(bloco?.querySelector('#lowStockThreshold')).not.toBeNull()
  })
})

