import { expect, type Page, test } from '@playwright/test'
import { CONSENT_STORAGE_KEY } from '../lib/privacy-consent'

/** Fetch autenticado same-origin (cookie de sessão + token CSRF double-submit). */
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

test('campanha publicada veste a home e abre a landing', async ({ page }) => {
  test.setTimeout(180_000)

  // Login (loja padrão, já com onboarding concluído no seed).
  await page.goto('/admin/login')
  await page.getByLabel('E-mail').fill('admin@floraelis.com.br')
  await page.getByLabel('Senha').fill('flora2026-e2e')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/admin\/dashboard$/, { timeout: 120_000 })

  // Um produto do seed para curar na coleção da campanha.
  const productsRes = await adminApi(page, '/api/products?limit=1', 'GET')
  const productId = (productsRes.body as { products: { id: string }[] }).products[0]?.id
  expect(productId, 'seed deve ter ao menos um produto').toBeTruthy()

  const ANNOUNCE = 'Campanha Playwright no ar 🌸 aproveite'
  const HERO = 'Presentes Playwright para a data'
  const COLLECTION = 'Coleção Playwright da Campanha'

  const created = await adminApi(page, '/api/admin/campaigns', 'POST', {
    name: 'Campanha Playwright',
    published: true,
    startsAt: new Date(Date.now() - 86_400_000).toISOString(),
    endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    heroTitle: HERO,
    heroSubtitle: 'Subtítulo da campanha de teste automatizado.',
    accentColor: '#c67b6a',
    announcementText: ANNOUNCE,
    showCountdown: true,
    collectionTitle: COLLECTION,
    productIds: [productId],
  })
  expect(created.status, JSON.stringify(created.body)).toBe(201)
  const campaign = (created.body as { campaign: { id: string; slug: string } })
    .campaign

  try {
    /*
     * A home fica "vestida": faixa, hero e coleção da campanha. Mesma
     * ressalva de cache do bloco abaixo: um único `goto` pode chegar ANTES de
     * `revalidateTag` propagar, e como `toBeVisible` só reconsulta o DOM já
     * carregado (não navega de novo), ficaria esperando um texto que nunca
     * chegaria naquela carga específica. `toPass` recarrega a cada tentativa.
     */
    await expect(async () => {
      await page.goto('/')
      await expect(page.getByText(ANNOUNCE)).toBeVisible({ timeout: 5_000 })
    }).toPass({ timeout: 60_000 })
    await expect(
      page.getByRole('heading', { name: new RegExp(HERO) }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: new RegExp(COLLECTION) }),
    ).toBeVisible()

    // A landing dedicada resolve e mostra o hero da campanha.
    await page.goto(`/campanha/${campaign.slug}`)
    await expect(
      page.getByRole('heading', { name: new RegExp(HERO) }),
    ).toBeVisible({ timeout: 60_000 })
  } finally {
    // Não deixa a loja padrão vestida para os outros specs.
    await adminApi(page, `/api/admin/campaigns/${campaign.id}`, 'DELETE')
  }

  // Sem campanha ativa, a home volta ao normal (a faixa some). O storefront
  // cacheia as leituras por tenant (TTL 30s + revalidateTag), então recarrega
  // a home até o cache refletir a exclusão — `toHaveCount` sozinho não
  // recarrega a página, e o timeout acima do TTL cobre a consistência eventual.
  await expect(async () => {
    await page.goto('/')
    await expect(page.getByText(ANNOUNCE)).toHaveCount(0)
  }).toPass({ timeout: 45_000 })
})
