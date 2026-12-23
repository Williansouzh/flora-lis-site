import { describe, expect, it, vi } from 'vitest'
import { GET } from './route'

const consultar = (payload: unknown) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(payload) }))
  return GET(new Request('http://loja.test/api/address/cep?cep=99999-999'))
}

describe('GET /api/address/cep', () => {
  it.each([true, 'true'])('CEP inexistente (erro: %j) responde 404', async (erro) => {
    const response = await consultar({ erro })
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'CEP não encontrado.' })
  })

  it('CEP único de cidade devolve cidade e UF', async () => {
    const response = await consultar({ logradouro: '', bairro: '', localidade: 'Lambari', uf: 'MG' })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ street: '', neighborhood: '', city: 'Lambari', state: 'MG' })
  })
})
