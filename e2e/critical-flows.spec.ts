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
  // Produtos e checkout são segmentos distintos do Next. No runner frio, a
  // navegação pode terminar antes de o formulário do checkout hidratar.
  test.setTimeout(180_000)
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

  await expect(page).toHaveURL(/\/checkout$/, { timeout: 90_000 })
  const customerName = page.getByLabel('Nome completo')
  await expect(customerName).toBeVisible({ timeout: 90_000 })
  await customerName.fill('Cliente Playwright')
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
  test.setTimeout(90_000)
  await page.goto('/admin/dashboard')
  await expect(page).toHaveURL(/\/admin\/login$/)

  await page.getByLabel('E-mail').fill('admin@floraelis.com.br')
  await page.getByLabel('Senha').fill('flora2026-e2e')
  await page.getByRole('button', { name: 'Entrar' }).click()

  // A primeira abertura do painel compila o segmento administrativo inteiro
  // no Next dev. Em runner frio isso pode exceder 30s mesmo com o login já
  // aceito pela API.
  await expect(page).toHaveURL(/\/admin\/dashboard$/, { timeout: 60_000 })
  await expect(
    page.getByRole('heading', { name: 'Visão geral' }),
  ).toBeVisible()
  await expectNoA11yViolations(page, 'dashboard administrativo')

  const csrfStatuses = await page.evaluate(async () => {
    const target = '/api/products/000000000000000000000000'
    const withoutToken = await fetch(target, { method: 'DELETE' })
    const token = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('flora_admin_csrf='))
      ?.split('=')[1]

    if (!token) throw new Error('Cookie CSRF administrativo não foi criado.')
    const withToken = await fetch(target, {
      method: 'DELETE',
      headers: { 'x-flora-csrf': decodeURIComponent(token) },
    })
    return { withoutToken: withoutToken.status, withToken: withToken.status }
  })

  expect(csrfStatuses.withoutToken).toBe(403)
  expect(csrfStatuses.withToken).not.toBe(403)

  const uploadResult = await page.evaluate(async () => {
    const token = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('flora_admin_csrf='))
      ?.split('=')[1]
    if (!token) throw new Error('Cookie CSRF administrativo não foi criado.')
    const headers = { 'x-flora-csrf': decodeURIComponent(token) }

    const invalidForm = new FormData()
    invalidForm.append(
      'file',
      new File(['<script>alert(1)</script>'], 'fake.png', {
        type: 'image/png',
      }),
    )
    const invalid = await fetch('/api/admin/upload', {
      method: 'POST',
      headers,
      body: invalidForm,
    })

    const png = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      ),
      (character) => character.charCodeAt(0),
    )
    const validForm = new FormData()
    // MIME deliberadamente errado: o servidor deve decidir pelos bytes.
    validForm.append(
      'file',
      new File([png], 'pixel.bin', { type: 'application/octet-stream' }),
    )
    const valid = await fetch('/api/admin/upload', {
      method: 'POST',
      headers,
      body: validForm,
    })
    const payload = await valid.json()
    const stored = await fetch(payload.url)
    return {
      invalidStatus: invalid.status,
      validStatus: valid.status,
      url: payload.url as string,
      contentType: stored.headers.get('content-type'),
      noSniff: stored.headers.get('x-content-type-options'),
    }
  })

  expect(uploadResult.invalidStatus).toBe(415)
  expect(uploadResult.validStatus).toBe(201)
  expect(uploadResult.url).toMatch(
    /^\/uploads\/[a-f\d]{24}\/[a-f\d-]{36}\.webp$/,
  )
  expect(uploadResult.contentType).toBe('image/webp')
  expect(uploadResult.noSniff).toBe('nosniff')

  const securityResponse = await page.request.get('/', {
    headers: {
      'x-nonce': 'attacker-controlled',
      'content-security-policy': "script-src 'nonce-attacker-controlled'",
    },
  })
  const reportOnly = securityResponse.headers()[
    'content-security-policy-report-only'
  ]
  expect(reportOnly).toContain("script-src 'self' 'nonce-")
  expect(reportOnly).not.toContain('attacker-controlled')
  expect(reportOnly).toContain("frame-ancestors 'none'")
  expect(securityResponse.headers()['x-frame-options']).toBe('DENY')
  expect(securityResponse.headers()['referrer-policy']).toBe(
    'strict-origin-when-cross-origin',
  )
  expect(securityResponse.headers()['permissions-policy']).toContain('camera=()')
  expect(securityResponse.headers()['reporting-endpoints']).toContain(
    '/api/security/csp-report',
  )

  const reportResponse = await page.request.post('/api/security/csp-report', {
    data: [
      {
        type: 'csp-violation',
        body: {
          disposition: 'report',
          effectiveDirective: 'script-src-elem',
          blockedURL: 'https://blocked.example/script.js?secret=hidden',
          documentURL: `${page.url()}?customer=hidden`,
          sourceFile: 'https://blocked.example/script.js',
          statusCode: 200,
        },
      },
    ],
  })
  expect(reportResponse.status()).toBe(204)
})
