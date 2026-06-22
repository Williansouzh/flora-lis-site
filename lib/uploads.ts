import path from 'node:path'

/**
 * Diretório onde os arquivos enviados são gravados. Configurável via
 * `UPLOADS_DIR` (no Docker aponta para um volume persistente); por padrão usa
 * `<raiz>/uploads` em desenvolvimento.
 */
export const UPLOADS_DIR = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(process.cwd(), 'uploads')

/** Limite de tamanho do upload (5 MB). */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

/** MIME types de imagem aceitos → extensão usada ao salvar. */
export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
}

/** Extensão → Content-Type, usado ao servir o arquivo. */
export const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
}
