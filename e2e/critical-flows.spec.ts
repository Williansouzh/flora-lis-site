import { expect, test } from '@playwright/test'
import { CONSENT_STORAGE_KEY } from '../lib/privacy-consent'
import { expectNoA11yViolations } from './accessibility'

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(
    (consentStorageKey) => {
      localStorage.setItem(consentStorageKey, 'rejected')
    },
    CONSENT_STORAGE_KEY,
  )
})

test('catálogo → carrinho → retirada → pedido confirmado', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/produtos')
  const addButton = page.getByRole('button', { name: /^Adicionar:/ }).first()
  await expect(addButton).toBeVisible()
  const accessibleName = await addButton.getAttribute('aria-label')
  expect(accessibleName).toMatch(/^Adicionar: .+/)
  const productName = accessibleName!.replace(/^Adicionar:\s*/, '')
  await addButton.click()

  const cart = page.getByRole('dialog', { name: 'Carrinho de compras' })
  await expect(cart).toBeVisible()
  await expect(cart).toContainText(productName)

  await page.keyboard.press('Escape')
  await expect(cart).toBeHidden()
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click()
  await cart.getByRole('link', { name: 'Finalizar pedido' }).click()

  await expect(page).toHaveURL(/\/checkout$/)
  await page.getByLabel('Nome completo').fill('Cliente Playwright')
  await page.getByLabel('WhatsApp / Telefone').fill('(11) 99999-8899')
  await page.getByLabel('E-mail (opcional)').fill('playwright@example.com')
  await page.getByRole('radio', { name: /Retirar em um ponto/ }).check()
  await page
    .getByLabel('Escolha o local')
    .selectOption({ index: 1 })
  const orderResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/orders') &&
      response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Revisar e gerar Pix' }).first().click()
  const orderResponse = await orderResponsePromise
  expect(
    orderResponse.ok(),
    `POST /api/orders respondeu ${orderResponse.status()}: ${await orderResponse.text()}`,
  ).toBeTruthy()

  await expect(page).toHaveURL(/\/checkout\/sucesso\/.+\?token=/, {
    timeout: 30_000,
  })
  await expect(
    page.getByRole('heading', { name: 'Pedido recebido com carinho!' }),
  ).toBeVisible()
})

test('rota protegida → login → dashboard administrativo', async ({ page }) => {
  await page.goto('/admin/dashboard')
  await expect(page).toHaveURL(/\/admin\/login$/)

  await page.getByLabel('E-mail').fill('admin@floraelis.com.br')
  await page.getByLabel('Senha').fill('flora2026')
  await page.getByRole('button', { name: 'Entrar' }).click()

  await expect(page).toHaveURL(/\/admin\/dashboard$/)
  await expect(
    page.getByRole('heading', { name: 'Visão geral' }),
  ).toBeVisible()
  await expectNoA11yViolations(page, 'dashboard administrativo')
})
