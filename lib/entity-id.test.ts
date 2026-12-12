import { describe, expect, it } from 'vitest'
import { isEntityId } from './entity-id'
import { tenantUploadSegment } from './upload-config'

describe('isEntityId', () => {
  it.each([
    ['ObjectId do Nest', '6b1b5449c14141b41a69af98'],
    ['UUID da API .NET', '3f2b8c1e-7a4d-4f3e-9c1a-2d5b8e6f7a10'],
  ])('aceita %s', (_label, id) => {
    expect(isEntityId(id)).toBe(true)
  })

  it.each([
    ['vazio', ''],
    ['caminho', '../etc'],
    ['UUID sem hífen', '3f2b8c1e7a4d4f3e9c1a2d5b8e6f7a10'],
    ['ObjectId curto', '6b1b5449c14141b41a69af9'],
  ])('recusa %s', (_label, id) => {
    expect(isEntityId(id)).toBe(false)
  })
})

describe('tenantUploadSegment', () => {
  it('loja migrada para o .NET (UUID) também envia arquivos', () => {
    expect(tenantUploadSegment('3F2B8C1E-7A4D-4F3E-9C1A-2D5B8E6F7A10')).toBe(
      '3f2b8c1e-7a4d-4f3e-9c1a-2d5b8e6f7a10',
    )
  })

  it('recusa tenant inválido', () => {
    expect(() => tenantUploadSegment('../x')).toThrow()
  })
})
