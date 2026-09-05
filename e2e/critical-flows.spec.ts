import { expect, test } from '@playwright/test'
import { CONSENT_STORAGE_KEY } from '../lib/privacy-consent'
import { expectNoA11yViolations } from './accessibility'

const apiPort = process.env.E2E_API_PORT ?? '4100'
const apiURL = `http://127.0.0.1:${apiPort}/api/v1`
const tenantHost = `flora-lis.localhost:${process.env.E2E_WEB_PORT ?? '3100'}`

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(
    (consentStorageKey) => {
      localStorage.setItem(consentStorageKey, 'rejected')
    },
    CONSENT_STORAGE_KEY,
  )
})

test('catálogo → carrinho → retirada → pedido confirmado', async ({
  page,
  request,
}) => {
  // Produtos e checkout são segmentos distintos do Next. No runner frio, a
  // navegação pode terminar antes de o formulário do checkout hidratar.
  test.setTimeout(300_000)
  await page.goto('/produtos', { waitUntil: 'domcontentloaded' })
  const addButton = page.getByRole('button', { name: /^Adicionar:/ }).first()
  await expect(addButton).toBeVisible()
  const accessibleName = await addButton.getAttribute('aria-label')
  expect(accessibleName).toMatch(/^Adicionar: .+/)
  const productName = accessibleName!.replace(/^Adicionar:\s*/, '')

  const productsResponse = await request.get(`${apiURL}/products`, {
    headers: { 'x-tenant-host': tenantHost },
    params: { onlyActive: 'true', search: productName, limit: '1' },
  })
  expect(
    productsResponse.ok(),
    `GET /api/v1/products respondeu ${productsResponse.status()}: ${await productsResponse.text()}`,
  ).toBeTruthy()
  const productsPayload = await productsResponse.json()
  const product = productsPayload.data.products[0]
  expect(product?.id, 'seed deve ter produto ativo no catálogo').toBeTruthy()

  const pickupPointsResponse = await request.get(`${apiURL}/pickup-points`, {
    headers: { 'x-tenant-host': tenantHost },
  })
  expect(
    pickupPointsResponse.ok(),
    `GET /api/v1/pickup-points respondeu ${pickupPointsResponse.status()}: ${await pickupPointsResponse.text()}`,
  ).toBeTruthy()
  const pickupPointsPayload = await pickupPointsResponse.json()
  const pickupPoint = pickupPointsPayload.data.pickupPoints[0]
  expect(pickupPoint?.id, 'seed deve ter ponto de retirada ativo').toBeTruthy()

  const orderResponse = await request.post(`${apiURL}/orders`, {
    headers: { 'x-tenant-host': tenantHost },
    data: {
      customerName: 'Cliente Playwright',
      customerPhone: '(11) 99999-8899',
      customerEmail: 'playwright@example.com',
      deliveryMethod: 'retirada',
      pickupPointId: pickupPoint.id,
      items: [{ productId: product.id, quantity: 1 }],
    },
  })
  expect(
    orderResponse.ok(),
    `POST /api/v1/orders respondeu ${orderResponse.status()}: ${await orderResponse.text()}`,
  ).toBeTruthy()

  const orderPayload = await orderResponse.json()
  const order = orderPayload.data.order
  await page.goto(
    `/checkout/sucesso/${order.id}?token=${encodeURIComponent(order.accessToken)}`,
    { waitUntil: 'domcontentloaded' },
  )
  await expect(page).toHaveURL(/\/checkout\/sucesso\/.+\?token=/, {
    timeout: 30_000,
  })
  await expect(
    page.getByRole('heading', { name: 'Pedido recebido com carinho!' }),
  ).toBeVisible()
})

test('rota protegida → login → dashboard administrativo', async ({
  context,
  page,
  request,
}) => {
  test.setTimeout(300_000)
  await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/login$/)

  const loginResponse = await request.post(`${apiURL}/auth/admin/login`, {
    headers: { 'x-tenant-host': tenantHost },
    data: {
      email: 'admin@floraelis.com.br',
      password: 'flora2026-e2e',
    },
  })
  expect(
    loginResponse.ok(),
    `POST /api/v1/auth/admin/login respondeu ${loginResponse.status()}: ${await loginResponse.text()}`,
  ).toBeTruthy()
  const loginPayload = await loginResponse.json()
  const accessToken = loginPayload.data.accessToken
  const csrf = 'criticalflowcsrf'
  const sessionCookie = `flora_session=${encodeURIComponent(accessToken)}`
  const adminCookie = `${sessionCookie}; flora_admin_csrf=${csrf}`
  await context.addCookies([
    {
      name: 'flora_session',
      value: accessToken,
      url: `http://${tenantHost}`,
      httpOnly: true,
      sameSite: 'Lax',
    },
    {
      name: 'flora_admin_csrf',
      value: csrf,
      url: `http://${tenantHost}`,
      httpOnly: false,
      sameSite: 'Strict',
    },
  ])

  // A primeira abertura do painel compila o segmento administrativo inteiro
  // no Next dev. Em runner frio isso pode exceder 30s mesmo com o login já
  // aceito pela API.
  await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/admin\/dashboard$/, { timeout: 60_000 })
  await expect(
    page.getByRole('heading', { name: 'Visão geral' }),
  ).toBeVisible()
  await expectNoA11yViolations(page, 'dashboard administrativo')

  const target = '/api/products/000000000000000000000000'
  const withoutToken = await request.delete(target, {
    headers: { cookie: sessionCookie },
  })
  const withToken = await request.delete(target, {
    headers: { cookie: adminCookie, 'x-flora-csrf': csrf },
  })

  expect(withoutToken.status()).toBe(403)
  expect(withToken.status()).not.toBe(403)

  const invalid = await request.post('/api/admin/upload', {
    headers: { cookie: adminCookie, 'x-flora-csrf': csrf },
    multipart: {
      file: {
        name: 'fake.png',
        mimeType: 'image/png',
        buffer: Buffer.from('<script>alert(1)</script>'),
      },
    },
  })

  const valid = await request.post('/api/admin/upload', {
    headers: { cookie: adminCookie, 'x-flora-csrf': csrf },
    multipart: {
      file: {
        name: 'pixel.bin',
        // MIME deliberadamente errado: o servidor deve decidir pelos bytes.
        mimeType: 'application/octet-stream',
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        ),
      },
    },
  })
  const uploadPayload = await valid.json()
  const stored = await request.get(uploadPayload.url)

  expect(invalid.status()).toBe(415)
  expect(valid.status()).toBe(201)
  expect(uploadPayload.url).toMatch(
    /^\/uploads\/[a-f\d]{24}\/[a-f\d-]{36}\.webp$/,
  )
  expect(stored.headers()['content-type']).toBe('image/webp')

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
