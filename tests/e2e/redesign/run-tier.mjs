import { existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { assertServerReachable, BASE_URL, resolveChromiumExecutable } from './lib/config.mjs'
import { cleanupAll } from './lib/auth.mjs'
import { TestReporter } from './lib/assertions.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))

function parseArgs(argv) {
  const opts = {
    tier: 'protected',
    filter: '',
    jsonPath: '',
    headed: false,
    strictGaps: false,
  }
  for (const arg of argv) {
    if (arg.startsWith('--tier=')) opts.tier = arg.slice('--tier='.length).trim().toLowerCase()
    else if (arg.startsWith('--filter=')) opts.filter = arg.slice('--filter='.length).trim()
    else if (arg.startsWith('--json=')) opts.jsonPath = arg.slice('--json='.length).trim()
    else if (arg === '--headed') opts.headed = true
    else if (arg === '--strict-gaps') opts.strictGaps = true
  }
  return opts
}

function discoverTierModules(tier) {
  const files = readdirSync(__dirname).filter((f) => f.endsWith('.mjs') && f !== 'run-tier.mjs')
  const matched = []

  const includeProtected = tier === 'protected' || tier === 'all'
  const includeT1 = tier === '1' || tier === 'tier1' || tier === 'all'
  const includeT2 = tier === '2' || tier === 'tier2' || tier === 'all'
  const includeT3 = tier === '3' || tier === 'tier3' || tier === 'all'
  const includeT4 = tier === '4' || tier === 'tier4' || tier === 'all'

  for (const f of files.sort()) {
    if (includeProtected && f === 'protected-regression.mjs') matched.push(f)
    else if (includeT1 && f.startsWith('tier1-')) matched.push(f)
    else if (includeT2 && f.startsWith('tier2-')) matched.push(f)
    else if (includeT3 && f.startsWith('tier3-')) matched.push(f)
    else if (includeT4 && f.startsWith('tier4-')) matched.push(f)
  }

  return matched.map((f) => join(__dirname, f)).filter((p) => existsSync(p))
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const modules = discoverTierModules(opts.tier)
  if (!modules.length) {
    console.error(`No test modules matched --tier=${opts.tier}`)
    process.exitCode = 1
    return
  }

  await assertServerReachable(BASE_URL)
  const executablePath = resolveChromiumExecutable()
  const browser = await chromium.launch({
    executablePath,
    headless: !opts.headed,
  })

  const reporter = new TestReporter({
    tier: opts.tier,
    baseUrl: BASE_URL,
    filter: opts.filter || null,
  })

  try {
    let filterRegex = null
    if (opts.filter) {
      filterRegex = new RegExp(opts.filter, 'i')
    }

    for (const modPath of modules) {
      const mod = await import(pathToFileURL(modPath).href)
      if (typeof mod.registerTests !== 'function') {
        throw new Error(`Module ${modPath} must export async function registerTests(ctx)`)
      }
      const cases = await mod.registerTests({ browser, baseUrl: BASE_URL })
      for (const testCase of cases) {
        if (
          filterRegex &&
          !filterRegex.test(`${testCase.id} ${testCase.feature} ${testCase.title}`)
        ) {
          continue
        }
        await reporter.runCase(testCase, () => testCase.run({ browser, baseUrl: BASE_URL }))
      }
    }
  } finally {
    await browser.close().catch(() => {})
    await cleanupAll().catch((err) => {
      console.error('Cleanup error:', err)
    })
  }

  const summary = reporter.printSummary()
  if (opts.jsonPath) {
    reporter.writeJson(opts.jsonPath)
  }

  const hasFailures = summary.counts.FAIL > 0
  const hasStrictGaps = opts.strictGaps && summary.counts.EXPECTED_BASELINE_GAP > 0
  if (hasFailures || hasStrictGaps) {
    process.exitCode = 1
  }
}

main().catch(async (err) => {
  console.error(err)
  await cleanupAll().catch(() => {})
  process.exit(1)
})
