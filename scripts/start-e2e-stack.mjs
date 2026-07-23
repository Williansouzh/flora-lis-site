import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { MongoMemoryReplSet } from 'mongodb-memory-server'

const children = new Set()
let replicaSet
let shuttingDown = false
const webPort = process.env.E2E_WEB_PORT ?? '3100'
const apiPort = process.env.E2E_API_PORT ?? '4100'
const webOrigin = `http://127.0.0.1:${webPort}`
const apiOrigin = `http://127.0.0.1:${apiPort}`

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

async function waitFor(url, label, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2_000) })
      if (response.ok) return
    } catch {
      // O processo ainda está inicializando.
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`${label} não ficou disponível em ${timeoutMs}ms.`)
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
  process.exit(exitCode)
}

async function main() {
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
    SEED_ADMIN_PASSWORD: 'flora2026',
  }

  await run('api-build', 'pnpm', ['--dir', 'api', 'build'], apiEnv)
  start('api', 'node', ['api/dist/main.js'], apiEnv)
  await waitFor(`${apiOrigin}/api/health/ready`, 'API')
  await run(
    'seed',
    'pnpm',
    ['--dir', 'api', 'seed'],
    apiEnv,
  )

  const webEnv = {
    NODE_ENV: 'development',
    PORT: webPort,
    API_URL: `${apiOrigin}/api`,
    AUTH_SECRET: authSecret,
    COOKIE_SECURE: 'false',
    NEXT_TELEMETRY_DISABLED: '1',
    WATCHPACK_POLLING: 'true',
  }
  start(
    'web',
    'node',
    ['node_modules/next/dist/bin/next', 'dev', '--webpack'],
    webEnv,
  )
  await waitFor(`${webOrigin}/api/version`, 'Web')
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
