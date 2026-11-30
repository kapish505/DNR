// Renders the Devpost thumbnail (3:2) from thumbnail.html with Playwright's Chromium.
// Usage: node scripts/thumbnail/render.mjs  ->  web/public/brand/dnr-thumbnail.png (2400x1600)
import { chromium } from '@playwright/test'
import { mkdirSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '..', '..', 'public', 'brand', 'dnr-thumbnail.png')
mkdirSync(dirname(out), { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 })
await page.goto(pathToFileURL(join(here, 'thumbnail.html')).href)
await page.evaluate(() => document.fonts.ready)
await page.locator('#frame').screenshot({ path: out })
await browser.close()
console.log(out)
