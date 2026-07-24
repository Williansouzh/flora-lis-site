/**
 * Entry point do container web. Valida invariantes de infraestrutura antes de
 * carregar o standalone do Next, para o health check nunca aprovar uma
 * instância que faria fallback de upload para disco efêmero.
 */
const bucket = process.env.S3_BUCKET?.trim()
const cdnBaseUrl = process.env.S3_BASE_URL?.trim()

if (!bucket) {
  throw new Error(
    'S3_BUCKET é obrigatório em produção; upload local não é permitido.',
  )
}
if (!cdnBaseUrl) {
  throw new Error('S3_BASE_URL (URL pública do CDN) é obrigatório em produção.')
}
try {
  if (new URL(cdnBaseUrl).protocol !== 'https:') throw new Error('not https')
} catch {
  throw new Error('S3_BASE_URL deve ser uma URL HTTPS válida.')
}

const hasAccessKey = Boolean(process.env.AWS_ACCESS_KEY_ID?.trim())
const hasSecretKey = Boolean(process.env.AWS_SECRET_ACCESS_KEY?.trim())
if (hasAccessKey !== hasSecretKey) {
  throw new Error(
    'AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY devem ser definidos juntos.',
  )
}

await import('./server.js')
