import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * `server-only` lança quando importado fora de um Server Component, e o
 * ambiente do vitest é jsdom. O stub troca o guarda por um módulo vazio — o
 * que ele protege (não vazar segredo para o bundle do cliente) é verificado
 * pelo build do Next, não aqui.
 */
vi.mock('server-only', () => ({}))

const apiFetch = vi.fn()
vi.mock('@/lib/api/client', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/api/client')>('@/lib/api/client')
  return { ...actual, apiFetch: (...args: unknown[]) => apiFetch(...args) }
})

import { assertTranslatable } from './validate-override'

/*
 * O baseline da API chega por HTTP, então o mock precisa devolver algo que se
 * pareça com o catálogo real — inclusive uma mensagem COM ênfase, que é o caso
 * em que a regra da tag importa.
 */
beforeEach(() => {
  apiFetch.mockReset()
  apiFetch.mockResolvedValue({
    messages: {
      'otp.subject': 'Seu código de acesso — {store}',
      'otp.expiry': 'O código expira em <b>10 minutos</b>.',
    },
  })
})

describe('assertTranslatable', () => {
  it('aceita uma tradução de e-mail com os mesmos placeholders', async () => {
    await expect(
      assertTranslatable('api.otp.subject', 'Your access code — {store}'),
    ).resolves.toContain('{store}')
  })

  it('recusa uma chave de e-mail que não existe no baseline da API', async () => {
    await expect(
      assertTranslatable('api.otp.inventada', 'Whatever'),
    ).rejects.toMatchObject({ code: 'I18N_UNKNOWN_KEY' })
  })

  it('recusa placeholder divergente numa chave de e-mail', async () => {
    await expect(
      assertTranslatable('api.otp.subject', 'Your access code — {shop}'),
    ).rejects.toMatchObject({ code: 'I18N_PLACEHOLDER_MISMATCH' })
  })

  it('aceita <b> nas mensagens de e-mail', async () => {
    await expect(
      assertTranslatable('api.otp.expiry', 'Expires in <b>10 minutes</b>.'),
    ).resolves.toBeTruthy()
  })

  /*
   * A regra que fecha o buraco por onde o painel escapava do gate de CI: uma
   * tag sem handler faz o formatjs recusar a mensagem, e o e-mail sai com os
   * `{placeholders}` literais no corpo.
   */
  it('recusa qualquer outra tag nas mensagens de e-mail', async () => {
    await expect(
      assertTranslatable('api.otp.expiry', 'Expires in <i>10 minutes</i>.'),
    ).rejects.toMatchObject({ code: 'I18N_TAG_NOT_SUPPORTED' })
  })

  /* No frontend a tag nua vira componente React — lá qualquer nome vale. */
  it('não aplica a regra da tag ao catálogo da interface', async () => {
    const key = 'admin.platform.translations.title'
    await expect(assertTranslatable(key, 'Translations')).resolves.toBe(
      'Traduções',
    )
    expect(apiFetch).not.toHaveBeenCalled()
  })
})
