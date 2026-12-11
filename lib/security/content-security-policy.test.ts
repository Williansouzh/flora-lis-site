import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildContentSecurityPolicy } from './content-security-policy'

const directive = (policy: string, name: string) =>
  policy.split('; ').find((part) => part.startsWith(`${name} `))

afterEach(() => vi.unstubAllEnvs())

describe('CSP media-src (vídeo do produto)', () => {
  it('sem CDN configurado, só a própria origem e blob:', () => {
    vi.stubEnv('S3_BASE_URL', '')
    expect(directive(buildContentSecurityPolicy('n'), 'media-src')).toBe("media-src 'self' blob:")
  })

  it('libera a origem do CDN, onde /uploads redireciona o vídeo', () => {
    vi.stubEnv('S3_BASE_URL', 'https://cdn.example.com/bucket/')
    expect(directive(buildContentSecurityPolicy('n'), 'media-src')).toBe(
      "media-src 'self' blob: https://cdn.example.com",
    )
  })

  it('ignora CDN que não é HTTPS', () => {
    vi.stubEnv('S3_BASE_URL', 'http://cdn.example.com')
    expect(directive(buildContentSecurityPolicy('n'), 'media-src')).toBe("media-src 'self' blob:")
  })
})
