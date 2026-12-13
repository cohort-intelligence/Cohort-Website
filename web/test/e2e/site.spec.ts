import { expect, test, type Page } from '@playwright/test'

// Paths are relative to the configured baseURL, which includes the GitHub
// Pages sub-path.
const BASE_PATH = '/cohort-Website/'
const NOTES = ['architecture', 'providers', 'security']
const PAGES = [
  { path: './', lang: 'en' },
  { path: './zh/', lang: 'zh-Hans' },
  { path: './engineering/', lang: 'en' },
  { path: './zh/engineering/', lang: 'zh-Hans' },
  ...NOTES.map((slug) => ({ path: `./engineering/${slug}/`, lang: 'en' })),
  ...NOTES.map((slug) => ({ path: `./zh/engineering/${slug}/`, lang: 'zh-Hans' })),
]

/** Collects console errors, page errors and failed or 4xx/5xx requests. */
function watchForProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`)
  })
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`))
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`)
  })
  return problems
}

/** Scrolls through the page so lazily loaded images are requested. */
async function loadEverything(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (const image of document.querySelectorAll('img')) image.loading = 'eager'
    await Promise.all(
      [...document.images].map((image) =>
        image.complete
          ? undefined
          : new Promise((resolve) => {
              image.addEventListener('load', resolve, { once: true })
              image.addEventListener('error', resolve, { once: true })
            }),
      ),
    )
  })
}

for (const { path, lang } of PAGES) {
  test(`${path} renders without errors under the sub-path`, async ({ page }) => {
    const problems = watchForProblems(page)
    const response = await page.goto(path)
    expect(response?.status()).toBe(200)
    await loadEverything(page)

    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('h1')).toBeVisible()

    const broken = await page.evaluate(() =>
      [...document.images].filter((image) => image.naturalWidth === 0).map((image) => image.src),
    )
    expect(broken).toEqual([])

    // Every root-relative link and asset must sit under the deployment sub-path.
    const outside = await page.evaluate(
      (base) =>
        [...document.querySelectorAll<HTMLElement>('[href], [src]')]
          .map((element) => element.getAttribute('href') ?? element.getAttribute('src') ?? '')
          .filter((url) => url.startsWith('/') && !url.startsWith(base)),
      BASE_PATH,
    )
    expect(outside).toEqual([])

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    expect(problems).toEqual([])
  })
}

test('home page shows every planned section in both languages', async ({ page }) => {
  for (const path of ['./', './zh/']) {
    await page.goto(path)
    for (const id of ['why', 'features', 'providers', 'start', 'engineering', 'team'])
      await expect(page.locator(`section#${id}`)).toBeVisible()
    await expect(page.locator('#why li')).toHaveCount(5)
    await expect(page.locator('#features article')).toHaveCount(3)
    await expect(page.locator('#features article img')).toHaveCount(3)
    await expect(page.locator('#providers li')).toHaveCount(10)
    await expect(page.locator('#start pre')).toContainText('npm run dev')
    await expect(page.locator('#engineering li')).toHaveCount(3)
    await expect(page.locator('#team li')).toHaveCount(2)
    for (const github of ['Wixee', 'zhaopeng10123-cyber']) {
      const link = page.locator('#team').getByRole('link', { name: new RegExp(`@${github}`) })
      await expect(link).toHaveAttribute('href', `https://github.com/${github}`)
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }
  }
  await page.goto('./')
  await expect(page.locator('h1')).toHaveText('One desktop workspace for multi-agent teams.')
  await page.goto('./zh/')
  await expect(page.locator('h1')).toHaveText('面向多 Agent 团队的桌面工作区。')
})

test('navigation reaches the engineering notes and back', async ({ page }) => {
  await page.goto('./')
  await page
    .getByRole('navigation', { name: 'Primary' })
    .getByRole('link', { name: 'Engineering' })
    .click()
  await expect(page).toHaveURL(new RegExp(`${BASE_PATH}engineering/$`))
  await expect(page.locator('h1')).toHaveText('Engineering notes')

  await page.getByRole('link', { name: /Providers, harnesses/ }).click()
  await expect(page).toHaveURL(new RegExp(`${BASE_PATH}engineering/providers/$`))
  await expect(page.locator('h1')).toHaveText('Providers, harnesses, and no silent fallback')
  await expect(page.locator('figure svg[role="img"]')).toBeVisible()

  await page.getByRole('link', { name: /Next/ }).click()
  await expect(page).toHaveURL(new RegExp(`${BASE_PATH}engineering/security/$`))
  await page.getByRole('link', { name: 'cohort home' }).click()
  await expect(page).toHaveURL(new RegExp(`${BASE_PATH}$`))
})

test('language switch keeps the visitor on the same page', async ({ page }) => {
  await page.goto('./engineering/security/')
  await page.getByRole('link', { name: 'Switch to Chinese' }).click()
  await expect(page).toHaveURL(new RegExp(`${BASE_PATH}zh/engineering/security/$`))
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await expect(page.locator('h1')).toHaveText('让 API 密钥只待在一个地方')

  await page.getByRole('link', { name: '切换到英文' }).click()
  await expect(page).toHaveURL(new RegExp(`${BASE_PATH}engineering/security/$`))

  await page.goto('./')
  await page.getByRole('link', { name: 'Switch to Chinese' }).click()
  await expect(page).toHaveURL(new RegExp(`${BASE_PATH}zh/$`))
})

test('pages declare their canonical URL and language alternates', async ({ page }) => {
  await page.goto('./zh/engineering/providers/')
  const origin = new URL(page.url()).origin
  const english = `${origin}${BASE_PATH}engineering/providers/`
  const chinese = `${origin}${BASE_PATH}zh/engineering/providers/`
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', chinese)
  await expect(page.locator('link[hreflang="en"]')).toHaveAttribute('href', english)
  await expect(page.locator('link[hreflang="zh-Hans"]')).toHaveAttribute('href', chinese)
  await expect(page.locator('link[hreflang="x-default"]')).toHaveAttribute('href', english)
})

test('navigation bar stays on screen and is translucent', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => window.scrollTo(0, 1200))
  const bar = page.locator('header.site-nav')
  await expect(bar).toBeInViewport()
  const style = await bar.evaluate((element) => {
    const computed = getComputedStyle(element)
    return { background: computed.backgroundColor, blur: computed.backdropFilter }
  })
  expect(style.blur).toBe('blur(24px)')
  expect(style.background).toMatch(/rgba\(10, 10, 10, 0\.58\)/)
})

test.describe('logo', () => {
  const FINAL_SPEC = ['r 244 / 152', 'sweep 284°', 'joint 12']

  async function logoState(page: Page) {
    return page.locator('.logo-draw').evaluate((root) => {
      const svg = root.querySelector('svg')
      const groups = [...(svg?.querySelectorAll(':scope > g') ?? [])]
      return {
        visibility: getComputedStyle(root).visibility,
        pending: document.documentElement.hasAttribute('data-logo-pending'),
        playing: root.hasAttribute('data-playing'),
        guides: root.querySelectorAll('.logo-draw-guides').length,
        cTransform: groups[0]?.getAttribute('transform'),
        cOpacity: groups[0]?.querySelector(':scope > path')?.getAttribute('opacity'),
        jointCuts: svg?.querySelectorAll('mask path').length,
        glyphs: groups.slice(1).map((group) => ({
          opacity: group.getAttribute('opacity'),
          transform: group.getAttribute('transform'),
        })),
        spec: [...root.querySelectorAll('.logo-draw-spec span')].map((span) => span.textContent),
      }
    })
  }

  const finished = {
    visibility: 'visible',
    pending: false,
    playing: false,
    guides: 0,
    cOpacity: '1',
    jointCuts: 1,
    glyphs: Array.from({ length: 5 }, () => ({ opacity: '1', transform: 'translate(0.00 0)' })),
    spec: FINAL_SPEC,
  }

  test('animates from an empty canvas to the finished wordmark', async ({ page }) => {
    // Time is frozen before the page loads, so the test decides when frames run.
    const epoch = new Date('2026-01-01T00:00:00Z')
    await page.clock.install({ time: epoch })
    await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
    await page.goto('./')
    await expect(page.locator('astro-island:not([ssr])')).toHaveCount(1)

    // Until the first frame the finished server markup stays hidden.
    const waiting = await logoState(page)
    expect(waiting).toMatchObject({ visibility: 'hidden', pending: true, playing: false })

    await page.clock.runFor(600)
    await expect(page.locator('.logo-draw[data-playing]')).toBeVisible()
    const early = await logoState(page)
    expect(early).toMatchObject({ visibility: 'visible', pending: false, guides: 1, jointCuts: 0 })
    expect(early.cOpacity).toBe('0')
    expect(early.glyphs.every((glyph) => glyph.opacity === '0')).toBe(true)
    const sweep = Number(early.spec[1]?.match(/\d+/)?.[0])
    expect(sweep).toBeGreaterThan(0)
    expect(sweep).toBeLessThan(284)

    await page.clock.runFor(4000)
    await expect(page.locator('.logo-draw[data-playing]')).toHaveCount(0)
    const { cTransform, ...late } = await logoState(page)
    expect(late).toEqual(finished)
    expect(cTransform).not.toBe(early.cTransform)

    // The last animated frame is the markup the server rendered.
    const served = await (await page.request.get('./')).text()
    expect(served).toContain(`<g transform="${cTransform}">`)
  })

  test('is already finished and never moves with reduced motion', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto('./')
    await expect(page.locator('astro-island:not([ssr])')).toHaveCount(1)
    const { cTransform: before, ...state } = await logoState(page)
    expect(state).toEqual(finished)
    await page.waitForTimeout(500)
    expect(await logoState(page)).toEqual({ ...finished, cTransform: before })
    await context.close()
  })

  test('is the finished wordmark without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto('./')
    const logo = page.locator('.logo-draw')
    await expect(logo).toBeVisible()
    await expect(logo.getByRole('img', { name: 'cohort' })).toBeVisible()
    await expect(logo.locator('svg > g')).toHaveCount(6)
    await expect(logo.locator('.logo-draw-guides')).toHaveCount(0)
    await expect(logo.locator('.logo-draw-spec span')).toHaveText(FINAL_SPEC)
    await context.close()
  })
})
