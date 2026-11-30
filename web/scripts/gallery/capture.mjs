// Devpost image gallery: 3:2 screenshots (1200x800 at 2x = 2400x1600) of the running app.
// Usage: BASE=http://localhost:3001 node scripts/gallery/capture.mjs [only-name]
// Motion is reduced, so every effect shows its finished state (candles lit, lines written).
import { chromium } from '@playwright/test'
import { copyFileSync, mkdirSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '..', '..', 'public', 'brand', 'gallery')
mkdirSync(out, { recursive: true })
const BASE = process.env.BASE ?? 'http://localhost:3000'
const only = process.argv[2]

// [file, path, how to frame it]
const shots = [
  ['02-hero', '/', { top: true }],
  ['03-already-happening', '/', { section: '#already' }],
  ['04-story', '/', { section: '#story' }],
  ['05-stitched', '/', { section: '#how' }],
  ['06-for-ai-builders', '/', { section: '#builders' }],
  ['07-built-with', '/', { section: '#built-with' }],
  ['08-heartbeat-alive', '/consent/19', { top: true, wait: 'text=/still here|Every \\d+s/i' }],
  ['09-heirs-light-candles', '/consent/5', { top: true }],
  ['10-headstone', '/consent/18', { top: true }],
  ['11-private-rules-headstone', '/consent/16', { top: true }],
  ['12-demo-split', '/demo', { top: true, wait: 'text=/Estate|séance/i' }],
  ['13-book-of-the-dead', '/audit', { top: true, wait: 'text=/\\d+ events found/' }],
  ['14-verify-recording', '/verify-recording', { top: true }],
  ['15-pq-verify', '/verify/15', { top: true, wait: 'h1:has-text("holds")' }],
]

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'reduce', colorScheme: 'dark' })
const page = await ctx.newPage()

copyFileSync(join(here, '..', '..', 'public', 'brand', 'dnr-thumbnail.png'), join(out, '01-thumbnail.png'))

for (const [name, path, how] of shots) {
  if (only && !name.includes(only)) continue
  try {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 120_000 })
    await page.evaluate(() => document.fonts.ready)
    // Token pages read the chain first: wait for the content, not the loading line
    await page.waitForFunction(() => !/Reading the registry|Opening the record|Finding the latest/i.test(document.body.innerText), null, { timeout: 90_000 }).catch(() => console.warn(`  ${name}: still loading`))
    if (how.wait) await page.locator(how.wait).first().waitFor({ timeout: 90_000 }).catch(() => console.warn(`  ${name}: wait condition not met`))
    if (how.section) {
      await page.locator(how.section).first().scrollIntoViewIfNeeded()
      await page.evaluate((sel) => {
        const el = document.querySelector(sel)
        if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 64)
      }, how.section)
    } else {
      await page.evaluate(() => window.scrollTo(0, 0))
    }
    // Hide the ghost guide's speech and any cookie-style overlays so the screen reads clean
    await page.addStyleTag({ content: '[data-ghost-guide], .ghost-flier, .ghost-quip, [aria-label="The ghost"], [aria-label^="Talk to the ghost"], [aria-label^="Close the ghost"]{display:none!important}' })
    await page.waitForTimeout(2_500)
    await page.screenshot({ path: join(out, `${name}.png`) })
    console.log('ok', name)
  } catch (e) {
    console.warn('FAILED', name, e instanceof Error ? e.message.split('\n')[0] : e)
  }
}
await browser.close()
console.log(out)
