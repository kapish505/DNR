#!/usr/bin/env node

/**
 * Lighthouse Audit Script
 * 
 * Runs Lighthouse audits on all major pages and reports:
 * - Accessibility score (target: 95+)
 * - Performance score (target: 90+)
 * - Best Practices
 * - SEO
 * 
 * Usage:
 *   node scripts/lighthouse-audit.js
 * 
 * Requires:
 *   npm install -D lighthouse chrome-launcher
 */

const lighthouse = require('lighthouse')
const chromeLauncher = require('chrome-launcher')
const fs = require('fs')
const path = require('path')

const BASE_URL = process.env.LIGHTHOUSE_URL || 'http://localhost:3000'

const PAGES_TO_AUDIT = [
  { url: '/', name: 'Homepage' },
  { url: '/consent/new', name: 'Create Consent' },
  { url: '/audit', name: 'Audit Log' },
  { url: '/demo', name: 'Demo Page' },
  // Dynamic pages would need actual IDs from test data
  // { url: '/consent/1', name: 'Consent Detail' },
  // { url: '/estate/1', name: 'Estate' },
  // { url: '/seance/1', name: 'Seance' },
]

const TARGET_SCORES = {
  accessibility: 95,
  performance: 90,
  'best-practices': 80,
  seo: 90,
}

async function launchChromeAndRunLighthouse(url, opts) {
  const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless'] })
  const options = {
    logLevel: 'error',
    output: 'json',
    onlyCategories: ['accessibility', 'performance', 'best-practices', 'seo'],
    port: chrome.port,
    ...opts,
  }

  const runnerResult = await lighthouse(url, options)

  await chrome.kill()

  return runnerResult
}

async function auditPage(url, name) {
  console.log(`\n🔍 Auditing: ${name}`)
  console.log(`   URL: ${url}`)

  const result = await launchChromeAndRunLighthouse(url)
  const { lhr } = result

  const scores = {
    accessibility: lhr.categories.accessibility.score * 100,
    performance: lhr.categories.performance.score * 100,
    'best-practices': lhr.categories['best-practices'].score * 100,
    seo: lhr.categories.seo.score * 100,
  }

  console.log(`\n   📊 Scores:`)
  for (const [category, score] of Object.entries(scores)) {
    const target = TARGET_SCORES[category]
    const status = score >= target ? '✅' : '❌'
    const rounded = Math.round(score)
    console.log(`   ${status} ${category.padEnd(18)}: ${rounded}/100 (target: ${target})`)
  }

  // Check for critical accessibility issues
  const a11yAudits = Object.entries(lhr.audits).filter(
    ([_, audit]) =>
      audit.score !== null &&
      audit.score < 1 &&
      (audit.id.includes('aria') ||
        audit.id.includes('contrast') ||
        audit.id.includes('heading') ||
        audit.id.includes('label'))
  )

  if (a11yAudits.length > 0) {
    console.log(`\n   ⚠️  Accessibility Issues:`)
    a11yAudits.slice(0, 5).forEach(([id, audit]) => {
      console.log(`      • ${audit.title}`)
    })
  }

  return { name, url, scores, passed: Object.entries(scores).every(([cat, score]) => score >= TARGET_SCORES[cat]) }
}

async function main() {
  console.log('╔════════════════════════════════════════════════════════════╗')
  console.log('║           DNR Lighthouse Audit Report                     ║')
  console.log('╚════════════════════════════════════════════════════════════╝')
  console.log(`\nBase URL: ${BASE_URL}`)
  console.log(`Targets: a11y ${TARGET_SCORES.accessibility}+, perf ${TARGET_SCORES.performance}+\n`)

  const results = []

  for (const page of PAGES_TO_AUDIT) {
    const fullUrl = `${BASE_URL}${page.url}`
    try {
      const result = await auditPage(fullUrl, page.name)
      results.push(result)
    } catch (error) {
      console.error(`\n   ❌ Error auditing ${page.name}:`, error.message)
      results.push({
        name: page.name,
        url: page.url,
        scores: {},
        passed: false,
        error: error.message,
      })
    }
  }

  // Summary
  console.log('\n\n╔════════════════════════════════════════════════════════════╗')
  console.log('║                      Summary                               ║')
  console.log('╚════════════════════════════════════════════════════════════╝\n')

  const passed = results.filter((r) => r.passed).length
  const total = results.length

  results.forEach((result) => {
    const status = result.passed ? '✅' : '❌'
    const a11y = Math.round(result.scores?.accessibility || 0)
    const perf = Math.round(result.scores?.performance || 0)
    console.log(`${status} ${result.name.padEnd(25)} a11y: ${a11y}  perf: ${perf}`)
  })

  console.log(`\n${passed}/${total} pages passed all targets`)

  // Save detailed report
  const reportDir = path.join(__dirname, '../lighthouse-reports')
  if (!fs.existsSync(reportDir)) {
    fs.mkdirSync(reportDir, { recursive: true })
  }

  const timestamp = new Date().toISOString().replace(/:/g, '-').split('.')[0]
  const reportPath = path.join(reportDir, `report-${timestamp}.json`)
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2))
  console.log(`\n📄 Detailed report saved: ${reportPath}`)

  // Exit with error if any page failed
  process.exit(passed === total ? 0 : 1)
}

main().catch((error) => {
  console.error('Fatal error:', error)
  process.exit(1)
})
