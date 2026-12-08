import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { BASE_URL } from '../tests/e2e/redesign/lib/config.mjs'
import {
  cleanupAll,
  createSessionContext,
} from '../tests/e2e/redesign/lib/auth.mjs'

const OUT_DIR = path.resolve('docs/redesign/screenshots/safari-after')

async function runTheme(browser, theme) {
  const { context } = await createSessionContext(browser, 'ownerAdmin', {
    viewport: { width: 1440, height: 900 },
    colorScheme: theme,
  })
  const page = await context.newPage()

  try {
    await page.addInitScript((t) => {
      try {
        localStorage.setItem('theme', t)
        document.documentElement.classList.toggle('dark', t === 'dark')
      } catch {}
    }, theme)

    await page.goto(`${BASE_URL}/workspace/research`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    })

    // Ensure theme class is applied
    await page.evaluate((t) => {
      document.documentElement.classList.toggle('dark', t === 'dark')
    }, theme)

    const onlineSearchBtn = page.getByRole('button', { name: /Online Search/i })
    await onlineSearchBtn.waitFor({ state: 'visible', timeout: 15000 })
    await onlineSearchBtn.click()

    const addressBar = page.getByLabel('Browser address and search bar')
    await addressBar.waitFor({ state: 'visible', timeout: 15000 })
    await addressBar.fill('Shimla weather')
    await addressBar.press('Enter')

    // Wait for address bar URL to contain duckduckgo.com
    const deadline = Date.now() + 30000
    let addressValue = ''
    while (Date.now() < deadline) {
      addressValue = await addressBar.inputValue()
      if (addressValue.includes('duckduckgo.com')) break
      await page.waitForTimeout(250)
    }
    if (!addressValue.includes('duckduckgo.com')) {
      throw new Error(`Address bar did not navigate to duckduckgo.com; current value: ${JSON.stringify(addressValue)}`)
    }

    const canvas = page.locator('canvas').first()
    await canvas.waitFor({ state: 'visible', timeout: 30000 })

    // Wait for canvas to render non-blank pixels
    await page.waitForFunction(
      () => {
        const c = document.querySelector('canvas')
        if (!c || c.width === 0 || c.height === 0) return false
        const ctx = c.getContext('2d')
        if (!ctx) return false
        const { data } = ctx.getImageData(0, 0, Math.min(c.width, 400), Math.min(c.height, 400))
        let nonZero = 0
        for (let i = 0; i < data.length; i += 16) {
          if (data[i] !== 0 || data[i + 1] !== 0 || data[i + 2] !== 0) {
            nonZero++
            if (nonZero > 50) return true
          }
        }
        return false
      },
      { timeout: 45000 },
    )

    const outPath = path.join(OUT_DIR, `duckduckgo-shimla__1440x900__${theme}.png`)
    await page.screenshot({ path: outPath, fullPage: false })
    console.log(`[${theme}] PASS: url=${addressValue} -> ${outPath}`)
  } finally {
    await context.close()
  }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  try {
    await runTheme(browser, 'dark')
    await runTheme(browser, 'light')
  } finally {
    await browser.close()
    await cleanupAll()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
