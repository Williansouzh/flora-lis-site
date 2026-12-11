import { describe, expect, it } from 'vitest'
import { makeMp4, makeWebm } from './testing/video-fixtures'
import { MAX_VIDEO_BYTES } from './upload-config'
import { InvalidVideoUploadError, validateVideoUpload } from './video-upload'

function reject(input: Buffer) {
  try {
    validateVideoUpload(input)
  } catch (error) {
    expect(error).toBeInstanceOf(InvalidVideoUploadError)
    return error as InvalidVideoUploadError
  }
  throw new Error('deveria ter recusado')
}

describe('validateVideoUpload: MP4', () => {
  it('lê a duração do mvhd (versão 0)', () => {
    expect(validateVideoUpload(makeMp4({ durationSec: 18.4 }))).toEqual({
      extension: 'mp4',
      mimeType: 'video/mp4',
      durationSec: 18.4,
    })
  })

  it('lê a duração do mvhd (versão 1, 64 bits)', () => {
    expect(validateVideoUpload(makeMp4({ durationSec: 25, version: 1, timescale: 90000 })).durationSec).toBe(25)
  })

  it('aceita exatamente 30 s e recusa mais que isso, com mensagem em português', () => {
    expect(validateVideoUpload(makeMp4({ durationSec: 30 })).durationSec).toBe(30)
    const error = reject(makeMp4({ durationSec: 31 }))
    expect(error.status).toBe(422)
    expect(error.message).toMatch(/31 segundos.*máximo é 30/)
  })

  it('recusa vídeo curto demais', () => {
    expect(reject(makeMp4({ durationSec: 0.2 })).status).toBe(422)
  })

  it('recusa arquivo acima de 8 MB com 413', () => {
    const error = reject(makeMp4({ payloadBytes: MAX_VIDEO_BYTES }))
    expect(error.status).toBe(413)
    expect(error.message).toMatch(/máximo 8 MB/)
  })

  it('recusa codec que não é H.264', () => {
    expect(reject(makeMp4({ codec: 'hvc1' })).message).toMatch(/H\.264/)
  })

  it('recusa arquivo sem moov, sem mvhd, sem mdat ou sem ftyp', () => {
    expect(reject(makeMp4({ omit: ['moov'] })).message).toMatch(/incompleto/)
    expect(reject(makeMp4({ omit: ['mvhd'] })).message).toMatch(/duração/)
    expect(reject(makeMp4({ omit: ['mdat'] })).message).toMatch(/incompleto/)
    expect(reject(makeMp4({ omit: ['ftyp'] })).message).toMatch(/Formato de vídeo não aceito/)
  })

  it('recusa marca de contêiner desconhecida (ex.: HEIC renomeado)', () => {
    expect(reject(makeMp4({ brand: 'heic', compatibleBrand: 'mif1' })).message).toMatch(/Formato de vídeo não aceito/)
  })

  it('recusa MP4 fragmentado/sem duração', () => {
    expect(reject(makeMp4({ durationSec: 0 })).message).toMatch(/fragmentado/)
  })

  it('recusa caixas truncadas sem estourar', () => {
    const mp4 = makeMp4()
    expect(() => validateVideoUpload(mp4.subarray(0, 40))).toThrow(InvalidVideoUploadError)
  })
})

describe('validateVideoUpload: WebM', () => {
  it('lê a duração (double) e aplica a escala de tempo', () => {
    expect(validateVideoUpload(makeWebm({ durationSec: 12.5 }))).toEqual({
      extension: 'webm',
      mimeType: 'video/webm',
      durationSec: 12.5,
    })
  })

  it('lê duração em float de 32 bits e com outra escala', () => {
    expect(validateVideoUpload(makeWebm({ durationSec: 8, precision: 4, timecodeScale: 1_000_000 })).durationSec).toBe(8)
    expect(validateVideoUpload(makeWebm({ durationSec: 8, timecodeScale: 500_000 })).durationSec).toBe(8)
  })

  it('recusa acima de 30 s', () => {
    expect(reject(makeWebm({ durationSec: 45 })).status).toBe(422)
  })

  it('recusa WebM sem duração (gravação ao vivo)', () => {
    expect(reject(makeWebm({ withDuration: false })).message).toMatch(/duração/)
  })
})

describe('validateVideoUpload: o que não é vídeo', () => {
  it.each([
    ['vazio', Buffer.alloc(0)],
    ['texto', Buffer.from('<?php system($_GET["c"]); ?>'.repeat(10))],
    ['imagem JPEG', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1])],
    ['AVI', Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('AVI LIST'), Buffer.alloc(20)])],
  ])('recusa %s', (_name, input) => {
    reject(input)
  })
})
