import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { MongoMemoryReplSet } from 'mongodb-memory-server'

const children = new Set()
let replicaSet
let uploadsDirectory
let shuttingDown = false
const webPort = process.env.E2E_WEB_PORT ?? '3100'
const apiPort = process.env.E2E_API_PORT ?? '4100'
const webOrigin = `http://127.0.0.1:${webPort}`
const apiOrigin = `http://127.0.0.1:${apiPort}`
/*
 * A VITRINE mora num subdomínio — `127.0.0.1` é host de plataforma. O aquecimento
 * fala com o loopback e diz quem ele é pelo header `Host`, em vez de resolver
 * `flora-lis.localhost`: o Chromium resolve esse nome sozinho, o resolvedor do
 * Node não promete nada, e uma stack que não sobe por DNS é o tipo de falha que
 * não lembra em nada a causa.
 */
const storeHost = `${process.env.E2E_STORE_SLUG ?? 'flora-lis'}.localhost:${webPort}`

function start(name, command, args, env) {
  const child = spawn(command, args, {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  children.add(child)
  child.stdout.on('data', (chunk) => process.stdout.write(`[${name}] ${chunk}`))
  child.stderr.on('data', (chunk) => process.stderr.write(`[${name}] ${chunk}`))
  child.once('exit', (code, signal) => {
    children.delete(child)
    if (!shuttingDown && code !== 0) {
      console.error(`[${name}] encerrou inesperadamente (${code ?? signal}).`)
      void shutdown(1)
    }
  })
  return child
}

function run(name, command, args, env) {
  return new Promise((resolve, reject) => {
    const child = start(name, command, args, env)
    child.once('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${name} falhou com código ${code}.`))
    })
  })
}

function descendantPids(pid, seen = new Set()) {
  if (!pid || seen.has(pid)) return []
  seen.add(pid)
  try {
    const children = readFileSync(
      `/proc/${pid}/task/${pid}/children`,
      'utf8',
    )
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(Number)
    return children.flatMap((childPid) => [
      ...descendantPids(childPid, seen),
      childPid,
    ])
  } catch {
    return []
  }
}

function stopTree(child, signal) {
  for (const pid of descendantPids(child.pid)) {
    try {
      process.kill(pid, signal)
    } catch {
      // O descendente já encerrou.
    }
  }
  child.kill(signal)
}

async function waitFor(
  url,
  label,
  timeoutMs = 90_000,
  requestTimeoutMs = 2_000,
) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(requestTimeoutMs),
      })
      if (response.ok) return
    } catch {
      // O processo ainda está inicializando.
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`${label} não ficou disponível em ${timeoutMs}ms.`)
}

/**
 * Teto por rota no aquecimento. Como o Playwright libera a suíte assim que o
 * health check responde, este warm-up roda concorrendo com os primeiros testes.
 * Falha aqui não pode derrubar a stack: a rota usada por um teste ainda falha
 * no próprio teste, com contexto melhor que `ERR_CONNECTION_REFUSED`.
 */
const warmTimeoutMs = Number(process.env.E2E_WARM_TIMEOUT_MS ?? 90_000)

async function warmWebRoutes() {
  // O Next dev compila cada segmento no primeiro acesso. Faça isso fora do
  // timeout individual dos testes para que a duração deles reflita o fluxo,
  // não a velocidade do runner ao compilar webpack.
  // `host: null` = aquece no host de plataforma (a raiz do sistema); os demais
  // sobem os segmentos da vitrine, que é onde a suíte navega.
  const routes = [
    { path: '/', host: storeHost },
    { path: '/produtos', host: storeHost },
    { path: '/checkout', host: storeHost },
    { path: '/admin/login', host: null },
    { path: '/', host: null },
  ]
  for (const { path, host } of routes) {
    let response
    try {
      response = await fetch(`${webOrigin}${path}`, {
        headers: host ? { host } : undefined,
        // O 301 da raiz para o subdomínio da loja sairia do loopback e cairia
        // no resolvedor do Node. Aqui só interessa que o segmento compilou.
        redirect: 'manual',
        signal: AbortSignal.timeout(warmTimeoutMs),
      })
    } catch (error) {
      console.warn(
        `Warm-up da rota ${path} não respondeu em ${warmTimeoutMs}ms ` +
          `(${error.name}). Numa máquina lenta, suba E2E_WARM_TIMEOUT_MS.`,
      )
      continue
    }
    if (response.status >= 500) {
      console.warn(
        `Warm-up da rota ${path} falhou com HTTP ${response.status}.`,
      )
      continue
    }
    await response.arrayBuffer()
  }
}

async function shutdown(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  const activeChildren = [...children]
  for (const child of activeChildren) stopTree(child, 'SIGTERM')
  await Promise.allSettled(
    activeChildren.map(
      (child) =>
        new Promise((resolve) => {
          child.once('exit', resolve)
          setTimeout(() => {
            stopTree(child, 'SIGKILL')
            resolve()
          }, 5_000).unref()
        }),
    ),
  )
  if (replicaSet) {
    // Em terminal interativo, Ctrl+C também pode alcançar o mongod antes do
    // handler. A pilha já está encerrando; ECONNREFUSED nessa limpeza é inócuo.
    await replicaSet.stop().catch(() => {})
  }
  if (uploadsDirectory) {
    await rm(uploadsDirectory, { recursive: true, force: true }).catch(() => {})
  }
  process.exit(exitCode)
}

async function main() {
  uploadsDirectory = await mkdtemp(join(tmpdir(), 'flora-e2e-uploads-'))
  replicaSet = await MongoMemoryReplSet.create({
    binary: {
      version: process.env.MONGOMS_VERSION ?? '7.0.24',
    },
    replSet: {
      count: 1,
      storageEngine: 'wiredTiger',
    },
  })

  const authSecret = 'playwright-auth-secret-with-at-least-32-characters'
  const apiEnv = {
    NODE_ENV: 'test',
    PORT: apiPort,
    MONGODB_URI: replicaSet.getUri('flora-lis-e2e'),
    AUTH_SECRET: authSecret,
    CORS_ORIGIN: webOrigin,
    FRONTEND_URL: webOrigin,
    TWO_FACTOR_ENABLED: 'false',
    SEED_ADMIN_EMAIL: 'admin@floraelis.com.br',
    SEED_ADMIN_PASSWORD: 'flora2026-e2e',
  }

  await run('api-build', 'pnpm', ['--dir', 'api', 'build'], apiEnv)
  start('api', 'node', ['api/dist/main.js'], apiEnv)
  await waitFor(`${apiOrigin}/api/v1/health/ready`, 'API')
  await run(
    'seed',
    'pnpm',
    ['--dir', 'api', 'seed'],
    apiEnv,
  )

  const webEnv = {
    NODE_ENV: 'development',
    // O `next dev` reinicia o servidor ao atingir 80% do heap. A suíte aquece
    // e visita muitos segmentos do App Router num único processo; o limite
    // padrão do Node pode ser atingido mesmo sem vazamento, abrindo uma janela
    // de ECONNREFUSED no meio do Playwright. O runner hospedado comporta 5 GiB
    // para o web, mantendo folga para API, Chromium e Mongo em memória.
    NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --max-old-space-size=${process.env.E2E_WEB_MAX_OLD_SPACE_SIZE ?? '5120'}`.trim(),
    // Mesmo com 5 GiB o reinício preventivo ainda disparava no CI: ele mede o
    // heap usado, lixo incluso. Ver `experimental` no next.config.mjs.
    NEXT_DEV_MEMORY_RESTART: 'false',
    PORT: webPort,
    API_URL: `${apiOrigin}/api/v1`,
    AUTH_SECRET: authSecret,
    COOKIE_SECURE: 'false',
    CSP_MODE: 'report-only',
    NEXT_TELEMETRY_DISABLED: '1',
    UPLOADS_DIR: uploadsDirectory,
    WATCHPACK_POLLING: 'true',
  }
  start(
    'web',
    'node',
    /*
     * `-H ::` não é cosmético. A vitrine abre em `{slug}.localhost`, e o
     * resolvedor do sistema (nss-myhostname) mapeia `*.localhost` para `::1` —
     * só para `::1`, enquanto o `localhost` pelado vai para `127.0.0.1`. O
     * `next dev` escuta em IPv4 por padrão, então o navegador levava
     * ERR_CONNECTION_REFUSED em todo host de loja. Com `::` o processo aceita
     * as duas famílias (`net.ipv6.bindv6only=0`), e o health check no IP
     * continua valendo.
     */
    ['node_modules/next/dist/bin/next', 'dev', '--webpack', '-H', '::'],
    webEnv,
  )
  // Em runners frios o primeiro acesso também dispara a compilação do App
  // Router e da instrumentação. Não aborte essa primeira request em 2s.
  await waitFor(`${webOrigin}/api/version`, 'Web', 180_000, 90_000)
  await warmWebRoutes()
  console.log('[stack] API, web e replica set prontos para o Playwright.')
}

process.once('SIGINT', () => void shutdown())
process.once('SIGTERM', () => void shutdown())
process.once('SIGHUP', () => void shutdown())

const supervisorPid = process.ppid
setInterval(() => {
  if (process.ppid !== supervisorPid) void shutdown(1)
}, 1_000).unref()

void main().catch((error) => {
  console.error(error)
  void shutdown(1)
})
