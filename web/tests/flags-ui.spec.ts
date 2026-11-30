import { test, expect } from '@playwright/test'
import { parseFeatures } from '../config/features'

/** Flag-dependent surfaces, checked in whichever flag mode the run uses (bun run test:e2e:flags) */
const flags = parseFeatures(process.env.FEATURES ?? process.env.NEXT_PUBLIC_FEATURES)

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once, not per viewport')
})

test('pwa: installable exactly when the flag is on', async ({ page, request }) => {
  const manifest = await request.get('/manifest.webmanifest')
  const worker = await request.get('/sw.js')
  if (!flags.pwa) {
    expect(manifest.status()).toBe(404)
    expect(worker.status()).toBe(404)
    await page.goto('/')
    await page.waitForLoadState('load')
    // Flag off removes any worker left from before (AC2)
    await expect
      .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), { timeout: 10_000 })
      .toBe(0)
    return
  }

  expect(manifest.status()).toBe(200)
  const m = await manifest.json()
  expect(m.display).toBe('standalone')
  const sizes = m.icons.map((i: { sizes: string }) => i.sizes)
  expect(sizes).toContain('192x192')
  expect(sizes).toContain('512x512')
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
  for (const icon of m.icons) expect((await request.get(icon.src)).status()).toBe(200)

  // AC3: the worker never serves API routes or other origins from cache
  expect(worker.status()).toBe(200)
  const src = await worker.text()
  expect(src).toContain("url.pathname.startsWith('/api/')")
  expect(src).toContain('url.origin !== self.location.origin')

  await page.goto('/')
  await page.waitForLoadState('load')
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), { timeout: 15_000 })
    .toBeGreaterThan(0)
  expect(await page.locator('link[rel="manifest"]').count()).toBe(1)
})

test('offline page and registrar page render', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/offline')
  await expect(page.getByRole('heading', { name: /line to the other side is down/i })).toBeVisible()
  await page.goto('/registrar?token=1')
  await page.waitForLoadState('load')
  // Signed out, the registrar page asks for sign-in instead of crashing
  await expect(page.getByText(/Registrars sign in to confirm a death/i)).toBeVisible()
  expect(errors).toEqual([])
})
