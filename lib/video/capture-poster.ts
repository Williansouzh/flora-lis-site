/**
 * Lê a duração e captura um quadro de um vídeo no NAVEGADOR (o servidor não
 * tem ffmpeg). O quadro vira o pôster; o servidor reconfere a duração.
 */
export interface CapturedVideo {
  durationSec: number
  poster: Blob
}

export class VideoCaptureError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'VideoCaptureError'
  }
}

/** Instante do pôster: depois do primeiro fade-in, sem passar do meio. */
export function posterTime(durationSec: number): number {
  return Math.min(Math.max(durationSec * 0.2, 0.3), durationSec / 2)
}

export async function captureVideo(file: File): Promise<CapturedVideo> {
  const objectUrl = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = objectUrl
  try {
    await waitFor(video, 'loadedmetadata')
    const durationSec = video.duration
    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      throw new VideoCaptureError('Não foi possível ler este vídeo. Tente outro arquivo (MP4).')
    }
    video.currentTime = posterTime(durationSec)
    await waitFor(video, 'seeked')

    const width = video.videoWidth
    const height = video.videoHeight
    if (!width || !height) {
      throw new VideoCaptureError('Não foi possível ler este vídeo. Tente outro arquivo (MP4).')
    }
    const scale = Math.min(1, 1280 / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
    const poster = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88),
    )
    if (!poster) {
      throw new VideoCaptureError('Não foi possível gerar a capa do vídeo.')
    }
    return { durationSec: Math.round(durationSec * 100) / 100, poster }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(objectUrl)
  }
}

function waitFor(video: HTMLVideoElement, event: 'loadedmetadata' | 'seeked'): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new VideoCaptureError('O vídeo demorou demais para abrir. Tente outro arquivo.')),
      15_000,
    )
    video.addEventListener(
      event,
      () => {
        window.clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
    video.addEventListener(
      'error',
      () => {
        window.clearTimeout(timer)
        reject(new VideoCaptureError('Este navegador não consegue abrir o vídeo. Use um MP4 (H.264).'))
      },
      { once: true },
    )
  })
}
