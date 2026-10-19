import { expect, type Page, test } from '@playwright/test'
import { CONSENT_STORAGE_KEY } from '../lib/privacy-consent'
import { expectNoA11yViolations } from './accessibility'

/**
 * Tela Aparência: as alavancas de layout precisam chegar à VITRINE, não só ao
 * formulário. Este spec existe porque build e typecheck não dizem nada sobre
 * arrasto, postMessage e modal — só um navegador de verdade diz.
 *
 * A stack de e2e roda o Next em dev: cada rota admin compila a frio na primeira
 * visita, daí os timeouts generosos.
 */

interface SettingsPayload {
  theme: Record<string, unknown>
  homeSections: { key: string; enabled: boolean }[]
}

/** Fetch autenticado same-origin, resolvendo o CSRF como o `adminFetch` faz. */
async function adminApi(
  page: Page,
  url: string,
  method: string,
  body?: unknown,
): Promise<{ status: number; body: unknown }> {
  return page.evaluate(
    async ({ url, method, body }) => {
      const token = document.cookie
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith('flora_admin_csrf='))
        ?.split('=')[1]
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'x-flora-csrf': decodeURIComponent(token) } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      return { status: res.status, body: await res.json().catch(() => null) }
    },
    { url, method, body },
  )
}

async function readSettings(page: Page): Promise<SettingsPayload> {
  const { body } = await adminApi(page, '/api/admin/settings', 'GET')
  return (body as { settings: SettingsPayload }).settings
}

/**
 * Devolve a loja ao estado anterior. Os specs seguintes (campanha, fluxos
 * críticos) leem a mesma vitrine — deixar um hero "minimal" para trás faria
 * um deles falhar longe daqui, pelo motivo errado.
 */
async function restoreSettings(page: Page, saved: SettingsPayload): Promise<void> {
  await adminApi(page, '/api/admin/settings', 'PUT', {
    theme: saved.theme,
    homeSections: saved.homeSections,
  })
}

async function loginAsAdmin(page: Page): Promise<void> {
  await page.goto('/admin/login')
  await page.getByLabel('E-mail').fill('admin@floraelis.com.br')
  await page.getByLabel('Senha').fill('flora2026-e2e')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/admin\/dashboard$/, { timeout: 120_000 })
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((consentKey) => {
    localStorage.setItem(consentKey, 'rejected')
  }, CONSENT_STORAGE_KEY)
})

test('alavancas de layout chegam à vitrine e o indicador de não salvo funciona', async ({
  page,
}) => {
  test.setTimeout(300_000)
  await loginAsAdmin(page)
  await page.goto('/admin/aparencia')
  await expect(page.getByRole('heading', { name: 'Aparência', level: 1 })).toBeVisible({
    timeout: 120_000,
  })

  const original = await readSettings(page)
  try {
    // Abre sem pendência: o merge de defaults na carga não pode parecer edição.
    await expect(page.getByText('Tudo salvo')).toBeVisible()

    await page.getByRole('radio', { name: /^Minimal/ }).click()
    await page.getByRole('radio', { name: /^4 colunas/ }).click()
    await page.getByRole('radio', { name: /^Com moldura/ }).click()

    await expect(page.getByText('Alterações não salvas')).toBeVisible()

    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/admin/settings') && r.request().method() === 'PUT',
    )
    await page.getByRole('button', { name: 'Salvar aparência' }).click()
    expect((await saved).ok()).toBeTruthy()

    await expect(page.getByText('Aparência salva', { exact: false })).toBeVisible()
    await expect(page.getByText('Tudo salvo')).toBeVisible()

    /*
     * Confere a PERSISTÊNCIA antes de olhar a vitrine. Sem este passo, uma
     * falha adiante seria ambígua: não daria para saber se o campo não foi
     * gravado ou se a vitrine está servindo cache velho.
     */
    const persistido = await readSettings(page)
    expect(persistido.theme.productGridColumns).toBe('4')
    expect(persistido.theme.productCardStyle).toBe('border')
    expect(persistido.theme.heroStyle).toBe('minimal')

    /*
     * O que importa: a loja mudou de verdade. A vitrine é cacheada (TTL de 30s
     * com `revalidateTag` para propagação imediata), então o teste RECARREGA
     * até ver o novo valor — reexaminar o DOM de uma página já renderizada não
     * traria nada. O tempo até virar é medido de propósito: se só mudar depois
     * de ~30s, quem propagou foi o TTL e o `revalidateTag` não está surtindo
     * efeito — bug diferente do que este teste procura.
     */
    const começou = Date.now()
    await expect
      .poll(
        async () => {
          await page.goto('/', { waitUntil: 'domcontentloaded' })
          return page.locator('[data-grid-cols]').getAttribute('data-grid-cols')
        },
        { timeout: 45_000, intervals: [1000, 2000, 3000] },
      )
      .toBe('4')
    console.log(`[vitrine] refletiu a mudança em ${Date.now() - começou}ms`)

    const shell = page.locator('[data-grid-cols]')
    await expect(shell).toHaveAttribute('data-card-style', 'border')
    // O hero "minimal" não carrega foto — é a assinatura estrutural dele.
    await expect(page.locator('main').locator('section').first().locator('img')).toHaveCount(0)
  } finally {
    await page.goto('/admin/aparencia')
    await restoreSettings(page, original)
  }
})

test('a prévia reflete o rascunho ainda NÃO salvo', async ({ page }) => {
  test.setTimeout(300_000)
  await loginAsAdmin(page)
  await page.goto('/admin/aparencia')
  await expect(page.getByRole('heading', { name: 'Aparência', level: 1 })).toBeVisible({
    timeout: 120_000,
  })

  const frame = page.frameLocator('iframe[title="Prévia da sua loja"]')
  // A rota de prévia compila a frio na primeira visita.
  await expect(frame.locator('[data-grid-cols]')).toBeVisible({ timeout: 180_000 })

  const titulo = `Título de prévia ${Date.now()}`
  await page.getByLabel('Título', { exact: true }).fill(titulo)

  // Sem salvar: o rascunho viaja por postMessage (300ms de debounce).
  await expect(frame.locator('h1')).toContainText(titulo, { timeout: 30_000 })
  // E continua sendo rascunho — nada foi persistido.
  await expect(page.getByText('Alterações não salvas')).toBeVisible()
})

/*
 * FIXME(next 16.4): com o React canary que veio no Next 16.4, o arrasto por
 * teclado pega a seção mas a seta não a move ("Draggable item hero was moved
 * over droppable area hero") — falha 2 a cada 3 execuções; no Next 16.2.11
 * passava 3/3. Mouse e os botões ↑/↓ seguem funcionando. Já descartados:
 * MeasuringStrategy.Always, tirar o restrictToParentElement e scrollBehavior
 * 'instant' no KeyboardSensor.
 */
test.fixme('reordenar seções pela alça persiste após salvar', async ({ page }) => {
  test.setTimeout(300_000)
  await loginAsAdmin(page)
  await page.goto('/admin/aparencia')
  await expect(page.getByRole('heading', { name: 'Aparência', level: 1 })).toBeVisible({
    timeout: 120_000,
  })

  const original = await readSettings(page)
  const primeira = original.homeSections[0].key
  const segunda = original.homeSections[1].key

  try {
    /*
     * Arrasto por TECLADO: o dnd-kit expõe o mesmo reordenar pelo KeyboardSensor,
     * e no Playwright ele é determinístico — `mouse.move` depende de o sensor
     * captar passos intermediários e falha de forma intermitente.
     */
    const itens = page.getByRole('button', { name: /^Arrastar / })
    const nomeAntes = await itens.first().getAttribute('aria-label')

    /*
     * Cada passo espera o dnd-kit confirmar o anterior em vez de uma pausa
     * fixa: em runner lento o Space chega antes da hidratação (sem listener na
     * alça) ou a seta chega antes de o sensor medir os itens, e a tecla se
     * perde. Reenvia só enquanto o passo não pegou — um Space a mais com o
     * item na mão o soltaria no lugar, e uma seta a mais o levaria duas casas.
     */
    const alca = page.getByRole('button', { name: nomeAntes ?? '', exact: true })
    const item = page.locator('li').filter({ has: alca })

    await expect(async () => {
      if ((await alca.getAttribute('aria-pressed')) !== 'true') {
        await alca.focus()
        await page.keyboard.press('Space')
      }
      await expect(alca).toHaveAttribute('aria-pressed', 'true', { timeout: 1_000 })
    }).toPass({ timeout: 30_000 })

    // O item pego desce via `transform` até ser solto; a ordem do DOM só muda
    // no drop.
    const deslocado = () =>
      item.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42 > 0)
    await expect(async () => {
      if (!(await deslocado())) await page.keyboard.press('ArrowDown')
      await expect.poll(deslocado, { timeout: 1_000 }).toBe(true)
    }).toPass({ timeout: 30_000 })

    await page.keyboard.press('Space')

    // Localiza a falha: se a lista não reordenou no DOM, o problema é o
    // arrasto — e não o salvamento nem a persistência.
    await expect
      .poll(() => itens.first().getAttribute('aria-label'), { timeout: 10_000 })
      .not.toBe(nomeAntes)

    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/admin/settings') && r.request().method() === 'PUT',
    )
    await page.getByRole('button', { name: 'Salvar aparência' }).click()
    expect((await saved).ok()).toBeTruthy()

    const depois = await readSettings(page)
    expect(depois.homeSections[0].key).toBe(segunda)
    expect(depois.homeSections[1].key).toBe(primeira)
  } finally {
    await restoreSettings(page, original)
  }
})

test('aplicar template pede confirmação com o resumo do que muda', async ({ page }) => {
  test.setTimeout(300_000)
  await loginAsAdmin(page)
  await page.goto('/admin/aparencia')
  await expect(page.getByRole('heading', { name: 'Aparência', level: 1 })).toBeVisible({
    timeout: 120_000,
  })

  const original = await readSettings(page)
  try {
    await page
      .getByRole('listitem')
      .filter({ hasText: 'Botânico' })
      .getByRole('button', { name: 'Usar este template' })
      .click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('O que muda')
    // O resumo mostra valores concretos, não uma descrição abstrata.
    await expect(dialog).toContainText('#3f4a34')

    // Cancelar não aplica nada.
    await dialog.getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Tudo salvo')).toBeVisible()

    await page
      .getByRole('listitem')
      .filter({ hasText: 'Botânico' })
      .getByRole('button', { name: 'Usar este template' })
      .click()
    await page.getByRole('dialog').getByRole('button', { name: 'Aplicar template' }).click()

    await expect(page.getByText('aplicado', { exact: false })).toBeVisible()
    await expect(page.getByText('Alterações não salvas')).toBeVisible()
  } finally {
    await restoreSettings(page, original)
  }
})

test('tela Aparência não tem violações de acessibilidade', async ({ page }) => {
  test.setTimeout(300_000)
  await loginAsAdmin(page)
  await page.goto('/admin/aparencia')
  await expect(page.getByRole('heading', { name: 'Aparência', level: 1 })).toBeVisible({
    timeout: 120_000,
  })
  await expect(page.getByText('Tudo salvo')).toBeVisible()

  await expectNoA11yViolations(page, 'painel > Aparência (split-screen)')

  // Abaixo de 1280px a tela vira abas — outro arranjo, outra checagem.
  await page.setViewportSize({ width: 900, height: 900 })
  await expect(page.getByRole('button', { name: 'Prévia' })).toBeVisible()
  await expectNoA11yViolations(page, 'painel > Aparência (abas)')
})
