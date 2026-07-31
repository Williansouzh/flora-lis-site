import { expect, type Page, test } from '@playwright/test'
import { CONSENT_STORAGE_KEY } from '../lib/privacy-consent'

/**
 * Fetch autenticado same-origin de dentro da página: reaproveita o cookie de
 * sessão e resolve o token CSRF double-submit como o `adminFetch` do app faz.
 */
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

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((consentKey) => {
    localStorage.setItem(consentKey, 'rejected')
  }, CONSENT_STORAGE_KEY)
})

test('primeiro acesso: wizard de onboarding aplica o preset e diferencia a loja', async ({
  page,
}) => {
  // O Next roda em dev na stack de e2e; cada rota admin nova compila a frio na
  // primeira visita (login/comecar/settings levam dezenas de segundos), então o
  // fluxo inteiro precisa de uma folga generosa.
  // O runner compartilhado do CI pode levar mais de quatro minutos quando
  // login, wizard, settings e dashboard compilam a frio na mesma execução.
  test.setTimeout(360_000)

  // Login (a loja padrão nasce com onboarding concluído no seed).
  await page.goto('/admin/login')
  await page.getByLabel('E-mail').fill('admin@floraelis.com.br')
  await page.getByLabel('Senha').fill('flora2026-e2e')
  await page.getByRole('button', { name: 'Entrar' }).click()
  // No retry, a primeira tentativa pode já ter persistido
  // onboardingCompleted=false antes de o servidor web reiniciar. Aceite os
  // dois estados válidos e normalize somente quando ainda está no dashboard.
  await expect(page).toHaveURL(/\/admin\/(?:dashboard|comecar)$/, {
    timeout: 120_000,
  })
  if (new URL(page.url()).pathname === '/admin/dashboard') {
    // Reabre o onboarding para simular o primeiro acesso de uma loja nova.
    const reset = await adminApi(page, '/api/admin/tenant', 'PATCH', {
      onboardingCompleted: false,
    })
    expect(reset.status).toBe(200)

    // O guard do painel agora empurra o master para o wizard.
    await page.goto('/admin/dashboard')
    await expect(page).toHaveURL(/\/admin\/comecar$/, { timeout: 90_000 })
  }

  // Fase 1 — Descoberta.
  await expect(
    page.getByRole('heading', { name: 'A personalidade da sua loja' }),
  ).toBeVisible()
  // "Continuar" fica bloqueado enquanto nenhuma personalidade é escolhida.
  const continuar = page.getByRole('button', { name: 'Continuar' })
  await expect(continuar).toBeDisabled()
  await page.getByRole('radio', { name: 'Moderna' }).click()
  await expect(continuar).toBeEnabled()
  await continuar.click()

  // Ocasiões (opcional) — marca uma e segue.
  await page.getByRole('checkbox', { name: /Casamentos e eventos/ }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()

  // Objetivo.
  await page.getByRole('radio', { name: /Vender e entregar online/ }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()

  // Atendimento.
  await page.getByLabel('Região de atendimento').fill('São Paulo — Zona Sul')
  await page.getByRole('button', { name: 'Continuar' }).click()

  // Fase 2 — o preset sugerido pela personalidade "Moderna" já vem marcado.
  await expect(
    page.getByRole('heading', { name: 'Escolha o visual' }),
  ).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Moderno' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await page.getByRole('button', { name: 'Continuar' }).click()

  // Ajuste fino (último passo) — mantém as cores do preset e conclui.
  await expect(
    page.getByRole('heading', { name: 'Ajuste os detalhes' }),
  ).toBeVisible()
  const settingsSaved = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/admin/settings') &&
      r.request().method() === 'PUT',
  )
  await page.getByRole('button', { name: /Concluir/ }).click()
  const savedResponse = await settingsSaved
  expect(
    savedResponse.ok(),
    `PUT /api/admin/settings respondeu ${savedResponse.status()}`,
  ).toBeTruthy()

  await expect(page).toHaveURL(/\/admin\/dashboard$/, { timeout: 120_000 })

  // A loja foi diferenciada: o tema persistido é o do preset "Moderno"
  // (#2b2b2f) e não o default editorial (#5c1a2a), e o onboarding foi concluído.
  const settings = (await adminApi(page, '/api/admin/settings', 'GET')).body as {
    settings: { theme: { primaryColor: string; fontPreset: string } }
  }
  expect(settings.settings.theme.primaryColor.toLowerCase()).toBe('#2b2b2f')
  expect(settings.settings.theme.fontPreset).toBe('moderno')

  const tenant = (await adminApi(page, '/api/admin/tenant', 'GET')).body as {
    onboardingCompleted: boolean
    profile: { personality: string; region: string }
  }
  expect(tenant.onboardingCompleted).toBe(true)
  expect(tenant.profile.personality).toBe('moderna')
  expect(tenant.profile.region).toBe('São Paulo — Zona Sul')
})
