// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/services/auth.service', () => ({
  requireAdminSession: async () => ({ sub: 'u1' }),
  requirePosSession: async () => null,
  requireSuperAdminSession: async () => null,
}))

import { ApiError } from './client'
import { withAdminSession } from './route-helpers'

async function responder(error: ApiError) {
  const rota = withAdminSession(() => {
    throw error
  })
  const response = await rota(new Request('http://loja.test/api/admin/fiscal'), { params: Promise.resolve({}) })
  return { status: response.status, body: await response.json() }
}

const validacao = (issues?: unknown) => new ApiError(400, 'VALIDATION_ERROR', 'Dados inválidos.', undefined, issues)

describe('withAdminSession: erro da API', () => {
  it('mostra o motivo da recusa em vez de só "Dados inválidos."', async () => {
    expect(await responder(validacao(['zipCode deve ter 8 dígitos.', 'cnpj deve ter 14 dígitos.']))).toEqual({
      status: 400,
      body: { error: 'zipCode deve ter 8 dígitos. cnpj deve ter 14 dígitos.' },
    })
  })

  it('mostra no máximo três motivos', async () => {
    expect((await responder(validacao(['a.', 'b.', 'c.', 'd.']))).body).toEqual({ error: 'a. b. c.' })
  })

  it.each([
    ['sem motivos', undefined],
    ['formato desconhecido', { fieldErrors: {} }],
    ['só erro interno de JSON', ['The JSON value could not be converted to System.Int32. Path: $.stock']],
  ])('mantém a mensagem original: %s', async (_caso, issues) => {
    expect((await responder(validacao(issues))).body).toEqual({ error: 'Dados inválidos.' })
  })

  it('não troca a mensagem de erro de negócio', async () => {
    const error = new ApiError(409, 'CONFLICT', 'Nota já cancelada.', undefined, ['detalhe interno'])
    expect(await responder(error)).toEqual({ status: 409, body: { error: 'Nota já cancelada.' } })
  })
})
