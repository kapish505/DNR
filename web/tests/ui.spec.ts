import { test, expect, type Page } from '@playwright/test'

/**
 * UI checks that need no login. Pages behind Privy show a setup notice until
 * NEXT_PUBLIC_PRIVY_APP_ID is set; those tests then skip with a clear reason.
 */

const IGNORED_CONSOLE = [
  /Download the React DevTools/,
  /async-storage/, // optional MetaMask SDK dependency
  /Critical dependency/,
  /privy/i, // Privy logs auth state noise when logged out
  /status of 429/, // free public RPCs rate-limit repeated test runs; use a keyed RPC in production
]

async function privyConfigured(page: Page) {
  return !(await page.getByRole('heading', { name: 'Privy is not configured' }).isVisible())
}

test('without Privy, the app explains how to configure it instead of crashing', async ({ page }) => {
  await page.goto('/')
  test.skip(await privyConfigured(page), 'Privy is configured')
  await expect(page.getByRole('heading', { name: 'Privy is not configured' })).toBeVisible()
  await expect(page.getByText('NEXT_PUBLIC_PRIVY_APP_ID')).toBeVisible()
})

test('landing page renders with no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !IGNORED_CONSOLE.some((re) => re.test(msg.text()))) {
      errors.push(msg.text())
    }
  })
  page.on('pageerror', (err) => errors.push(err.message))

  await page.goto('/')
  test.skip(!(await privyConfigured(page)), 'Set NEXT_PUBLIC_PRIVY_APP_ID to run UI tests')
  await expect(page.getByRole('heading', { name: /who decides if AI/i, level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(errors).toEqual([])
})

test('Book of the Dead reads the deployed contracts', async ({ page }) => {
  await page.goto('/audit')
  test.skip(!(await privyConfigured(page)), 'Set NEXT_PUBLIC_PRIVY_APP_ID to run UI tests')
  await expect(page.getByRole('heading', { name: 'Book of the Dead' })).toBeVisible()
  // Loading finishes with a count, whether or not any events exist yet
  await expect(page.getByText(/\d+ events found/)).toBeVisible({ timeout: 45_000 })
})

for (const path of ['/', '/audit', '/consent/create']) {
  test(`no horizontal scroll on ${path}`, async ({ page }) => {
    await page.goto(path)
    test.skip(!(await privyConfigured(page)), 'Set NEXT_PUBLIC_PRIVY_APP_ID to run UI tests')
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(overflow).toBeLessThanOrEqual(1)
  })
}

test('keyboard focus is visible', async ({ page }) => {
  await page.goto('/')
  test.skip(!(await privyConfigured(page)), 'Set NEXT_PUBLIC_PRIVY_APP_ID to run UI tests')
  await page.keyboard.press('Tab')
  const outline = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return null
    const style = getComputedStyle(el)
    return { outline: style.outlineStyle, shadow: style.boxShadow }
  })
  expect(outline).not.toBeNull()
  expect(outline!.outline !== 'none' || outline!.shadow !== 'none').toBe(true)
})
