import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AdminNav } from './admin-nav'
import { renderWithIntl } from '@/lib/i18n/test-utils'

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/pedidos',
}))

vi.mock('@/app/admin/actions', () => ({
  logoutAction: vi.fn(),
}))

/**
 * A navegação é o primeiro domínio extraído para o catálogo, e serve de
 * referência para os demais. O que estes testes travam não é o texto em si —
 * é o CONTRATO entre componente e catálogo: toda chave que o componente pede
 * existe, e o recorte de mensagens entregue ao provider é suficiente.
 *
 * Sem isto, uma chave renomeada no JSON só apareceria como o nome da chave na
 * tela de um lojista, em produção.
 */
function renderNav(props: Partial<Parameters<typeof AdminNav>[0]> = {}) {
  return renderWithIntl(<AdminNav userName="Ana Souza" {...props} />)
}

describe('AdminNav', () => {
  it('renderiza os rótulos vindos do catálogo', () => {
    renderNav()

    expect(screen.getByRole('navigation')).toHaveAccessibleName(
      'Navegação do painel',
    )
    expect(screen.getByRole('link', { name: 'Pedidos' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Produtos' })).toBeInTheDocument()
    expect(screen.getByText('Dia a dia')).toBeInTheDocument()
  })

  /*
   * O fallback renderiza a CHAVE COMPLETA quando falta tradução. Se alguma
   * chave do catálogo não bater com o que o componente pede, aparece um
   * `admin.nav.…` na tela — e é isso que este teste procura.
   */
  it('não deixa nenhuma chave sem tradução na navegação', () => {
    const { container } = renderNav({ isMaster: true, isSuperAdmin: true })

    expect(container.textContent).not.toMatch(/admin\.nav\./)
    expect(container.textContent).not.toMatch(/common\./)
  })

  it('mostra o nome da LOJA no topo', () => {
    // Uma marca fixa aqui mostraria a mesma loja para todos os lojistas.
    renderNav({ storeName: 'Jardim Secreto' })

    expect(screen.getByText('Jardim Secreto')).toBeInTheDocument()
  })

  it('reduz o nome da loja a iniciais quando a barra está recolhida', () => {
    renderNav({ storeName: 'Jardim Secreto', collapsed: true })

    expect(screen.getByText('JS')).toBeInTheDocument()
  })

  it('mantém o rótulo acessível quando a barra está recolhida', () => {
    renderNav({ collapsed: true })

    // O texto some visualmente, mas o link continua nomeado para leitor de tela.
    expect(screen.getByRole('link', { name: 'Pedidos' })).toBeInTheDocument()
  })

  it('marca a rota atual com aria-current', () => {
    renderNav()

    expect(screen.getByRole('link', { name: 'Pedidos' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('respeita os limites de plano ao esconder itens', () => {
    renderNav({
      planLimits: {
        allowPdv: false,
        allowFinance: false,
        allowCrm: true,
        allowCommercial: true,
        allowFiscal: true,
        allowIntegrations: true,
      } as Parameters<typeof AdminNav>[0]['planLimits'],
    })

    expect(screen.queryByRole('link', { name: 'Caixa' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Financeiro' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CRM e lembretes' })).toBeInTheDocument()
  })
})
