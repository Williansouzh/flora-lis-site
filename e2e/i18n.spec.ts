import { expect, test } from '@playwright/test'
import { CONSENT_STORAGE_KEY } from '../lib/privacy-consent'

/**
 * As páginas que os gates de padrão NÃO conseguem cobrir.
 *
 * Três defeitos desta série passaram por typecheck, lint e testes de
 * componente e só apareceram no navegador: o painel respondendo 500 por falta
 * de provider, rótulos de webhook renderizando a chave crua, e um objeto de
 * labels com função derrubando `/cadastro`. O padrão comum é a FRONTEIRA —
 * server→client, edge→servidor, catálogo→runtime — e nenhum teste de unidade
 * a cruza.
 *
 * Este arquivo cruza. Não verifica tradução (isso é o `i18n:check`), verifica
 * que a página RESPONDE e que o idioma chega até o HTML.
 */
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(
    (key) => localStorage.setItem(key, 'rejected'),
    CONSENT_STORAGE_KEY,
  )
})

/*
 * O 500 não aparece no `expect` de conteúdo — a página de erro tem texto. Só
 * olhando o status. Foi assim que `/cadastro` ficou quebrado sem ninguém ver.
 */
const STOREFRONT = ['/', '/produtos', '/checkout', '/sobre', '/eventos']

/*
 * Cada rota é um segmento distinto do Next, e o runner sobe um servidor de
 * desenvolvimento: a PRIMEIRA visita a cada uma paga a compilação, que passa
 * folgado dos 45s padrão nesta máquina. Mesmo motivo do timeout ampliado em
 * `critical-flows.spec.ts`.
 */
const COLD_START = 180_000

for (const path of STOREFRONT) {
  test(`vitrine responde em ${path}`, async ({ page }) => {
    test.setTimeout(COLD_START)
    const response = await page.goto(path, {
      timeout: COLD_START,
      waitUntil: 'domcontentloaded',
    })
    expect(response?.status(), `${path} devolveu erro`).toBeLessThan(400)
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
  })
}

test('a loja monolíngue não mostra o seletor de idioma', async ({ page }) => {
  test.setTimeout(COLD_START)
  await page.goto('/', { timeout: COLD_START, waitUntil: 'domcontentloaded' })
  // O seletor some por desenho quando a loja fala um idioma só — e é o estado
  // de toda loja até alguém ativar um segundo em Configurações. O rótulo do
  // botão é "Idioma: <nome do idioma atual>" — ver `LocaleSwitcher`.
  await expect(page.getByRole('button', { name: /^Idioma:/ })).toHaveCount(0)
})

/*
 * O prefixo é reescrito no proxy. Se a reescrita quebrar, a rota devolve 404 e
 * nenhum teste de unidade percebe — `splitLocalePath` continua correto em
 * isolamento.
 */
test('o prefixo de idioma serve a mesma rota em inglês', async ({ page }) => {
  test.setTimeout(COLD_START)
  const response = await page.goto('/en/produtos', {
    timeout: COLD_START,
    waitUntil: 'domcontentloaded',
  })

  expect(response?.status(), '/en/produtos devolveu erro').toBeLessThan(400)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
  // O texto vem do catálogo — se a resolução falhar, sai a chave crua.
  await expect(page.locator('body')).not.toContainText('storefront.')
})

test('o painel não é prefixado por idioma', async ({ page }) => {
  test.setTimeout(COLD_START)
  const response = await page.goto('/en/admin/login', {
    timeout: COLD_START,
    waitUntil: 'domcontentloaded',
  })
  // 308 para a forma canônica; o Playwright segue e termina em /admin/login.
  expect(response?.status()).toBeLessThan(400)
  expect(new URL(page.url()).pathname).toBe('/admin/login')
})
