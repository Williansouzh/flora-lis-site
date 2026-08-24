import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const apiFetch = vi.fn()
vi.mock('@/lib/api/client', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}))

beforeEach(() => {
  apiFetch.mockReset()
  vi.resetModules()
})

async function load() {
  return import('./api-baseline')
}

describe('apiBaselineMessages', () => {
  it('prefixa as chaves com api.', async () => {
    apiFetch.mockResolvedValue({ messages: { 'otp.subject': 'Seu código' } })
    const { apiBaselineMessages } = await load()

    await expect(apiBaselineMessages()).resolves.toEqual({
      'api.otp.subject': 'Seu código',
    })
  })

  it('busca sempre o pt-BR, que é o texto original', async () => {
    apiFetch.mockResolvedValue({ messages: {} })
    const { apiBaselineMessages } = await load()
    await apiBaselineMessages()

    expect(apiFetch).toHaveBeenCalledWith(
      '/i18n/api-baseline?locale=pt-BR',
      expect.objectContaining({ auth: 'admin' }),
    )
  })

  it('não repete a busca depois do primeiro carregamento', async () => {
    apiFetch.mockResolvedValue({ messages: { 'otp.subject': 'Seu código' } })
    const { apiBaselineMessages } = await load()

    await apiBaselineMessages()
    await apiBaselineMessages()

    expect(apiFetch).toHaveBeenCalledTimes(1)
  })

  /*
   * A API fora do ar tira as chaves de e-mail da tela, não o painel inteiro:
   * quem precisa traduzir a interface continua conseguindo. E como nada é
   * cacheado no erro, a navegação seguinte tenta de novo.
   */
  it('falha em silêncio e volta a tentar', async () => {
    apiFetch.mockRejectedValueOnce(new Error('API fora'))
    const { apiBaselineMessages } = await load()

    await expect(apiBaselineMessages()).resolves.toEqual({})

    apiFetch.mockResolvedValueOnce({
      messages: { 'otp.subject': 'Seu código' },
    })
    await expect(apiBaselineMessages()).resolves.toEqual({
      'api.otp.subject': 'Seu código',
    })
  })
})
