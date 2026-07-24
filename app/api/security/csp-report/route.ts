const MAX_REPORT_BYTES = 32 * 1024
const MAX_LOGS_PER_MINUTE = 100

let logWindowStartedAt = 0
let logsInWindow = 0

/**
 * Coleta report-to (array) e report-uri (objeto legado). Todo o payload é
 * controlado por terceiros: somente campos sanitizados entram no log.
 */
export async function POST(request: Request): Promise<Response> {
  const declaredLength = Number(request.headers.get('content-length'))
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_REPORT_BYTES
  ) {
    return new Response(null, { status: 413 })
  }

  const raw = await readLimitedText(request)
  if (raw == null) return new Response(null, { status: 413 })

  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return new Response(null, { status: 204 })
  }

  for (const report of extractReports(payload).slice(0, 10)) {
    if (!mayLog()) break
    console.warn(
      JSON.stringify({
        event: 'csp_violation',
        disposition: safeToken(report.disposition),
        directive: safeToken(report.effectiveDirective),
        blocked_origin: safeResource(report.blockedURL),
        document_path: safePath(report.documentURL),
        source_origin: safeResource(report.sourceFile),
        status_code:
          typeof report.statusCode === 'number' ? report.statusCode : undefined,
      }),
    )
  }
  return new Response(null, { status: 204 })
}

interface ReportBody {
  disposition?: unknown
  effectiveDirective?: unknown
  blockedURL?: unknown
  documentURL?: unknown
  sourceFile?: unknown
  statusCode?: unknown
}

function extractReports(payload: unknown): ReportBody[] {
  const candidates = Array.isArray(payload) ? payload : [payload]
  return candidates.flatMap((candidate) => {
    if (!isRecord(candidate)) return []
    if (isRecord(candidate.body)) return [candidate.body]
    const legacy = candidate['csp-report']
    if (!isRecord(legacy)) return []
    return [
      {
        disposition: legacy.disposition,
        effectiveDirective:
          legacy['effective-directive'] ?? legacy['violated-directive'],
        blockedURL: legacy['blocked-uri'],
        documentURL: legacy['document-uri'],
        sourceFile: legacy['source-file'],
        statusCode: legacy['status-code'],
      },
    ]
  })
}

async function readLimitedText(request: Request): Promise<string | null> {
  if (!request.body) return ''
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > MAX_REPORT_BYTES) {
      await reader.cancel()
      return null
    }
    text += decoder.decode(value, { stream: true })
  }
  return text + decoder.decode()
}

function mayLog(): boolean {
  const now = Date.now()
  if (now - logWindowStartedAt >= 60_000) {
    logWindowStartedAt = now
    logsInWindow = 0
  }
  if (logsInWindow >= MAX_LOGS_PER_MINUTE) return false
  logsInWindow += 1
  return true
}

function safeToken(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  return value.replace(/[^a-z0-9_-]/gi, '').slice(0, 80) || undefined
}

function safeResource(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  if (['inline', 'eval', 'data', 'blob'].includes(value)) return value
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.origin
      : url.protocol.slice(0, 20)
  } catch {
    return 'invalid'
  }
}

function safePath(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    return new URL(value).pathname.slice(0, 200)
  } catch {
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
