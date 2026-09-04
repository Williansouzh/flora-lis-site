import { expect, test } from '@playwright/test'
import { CONSENT_STORAGE_KEY } from '../lib/privacy-consent'
import { expectNoA11yViolations } from './accessibility'

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('home, consentimento, catálogo e login atendem WCAG A/AA', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await page.addInitScript((consentStorageKey) => {
    if (window.location.pathname === '/') {
      localStorage.removeItem(consentStorageKey)
    }
  }, CONSENT_STORAGE_KEY)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(
    page.getByRole('dialog', { name: 'Aviso de cookies' }),
  ).toBeVisible()
  await expectNoA11yViolations(page, 'home com aviso de cookies')
  await page.getByRole('button', { name: 'Recusar opcionais' }).click()

  await page.goto('/produtos', { waitUntil: 'domcontentloaded' })
  await expect(
    page.getByRole('heading', { name: 'Todos os produtos' }),
  ).toBeVisible()
  await expectNoA11yViolations(page, 'catálogo')

  await page.goto('/admin/login', { waitUntil: 'domcontentloaded' })
  await expect(
    page.getByRole('heading', { name: 'Área administrativa' }),
  ).toBeVisible()
  await expectNoA11yViolations(page, 'login administrativo')
})

test('checkout permanece acessível em viewport móvel', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript((consentStorageKey) => {
    localStorage.setItem(consentStorageKey, 'rejected')
    localStorage.setItem(
      'flora-lis-cart',
      JSON.stringify({
        state: {
          items: [
            {
              productId: 'fixture-accessibility',
              slug: 'fixture-accessibility',
              name: 'Produto de acessibilidade',
              image: '/images/products/mini-suculentas.png',
              variantLabel: null,
              unitPrice: 1000,
              stock: 2,
              quantity: 1,
            },
          ],
        },
        version: 0,
      }),
    )
  }, CONSENT_STORAGE_KEY)

  await page.goto('/checkout', { waitUntil: 'domcontentloaded' })
  await expect(
    page.getByRole('heading', { name: 'Finalizar pedido' }),
  ).toBeVisible()
  await expectNoA11yViolations(page, 'checkout móvel')
})
