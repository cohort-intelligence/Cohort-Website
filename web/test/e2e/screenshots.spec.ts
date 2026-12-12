import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test, type Page } from '@playwright/test'

// Review screenshots, not assertions. Run with:
//   SCREENSHOTS=1 pnpm test:e2e screenshots
// Files are written to web/screenshots/<project>/ (git-ignored).
test.skip(!process.env['SCREENSHOTS'], 'set SCREENSHOTS=1 to capture review screenshots')

const PAGES = [
  ['home-en', './'],
  ['home-zh', './zh/'],
  ['engineering-en', './engineering/'],
  ['note-architecture-en', './engineering/architecture/'],
  ['note-providers-zh', './zh/engineering/providers/'],
  ['note-security-en', './engineering/security/'],
] as const

/** Milliseconds into the logo animation: one frame inside each of its four phases, then the end. */
const LOGO_FRAMES = [
  ['1-outline', 700],
  ['2-fill', 1350],
  ['3-joint', 1950],
  ['4-wordmark', 3050],
  ['5-finished', 3650],
] as const

async function directory(project: string): Promise<string> {
  const path = join('screenshots', project)
  await mkdir(path, { recursive: true })
  return path
}

async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (const image of document.querySelectorAll('img')) image.loading = 'eager'
    await Promise.all([...document.images].map((image) => image.decode().catch(() => undefined)))
    await document.fonts.ready
  })
}

for (const [name, path] of PAGES) {
  test(`full page: ${name}`, async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(path)
    await settle(page)
    await page.screenshot({
      path: join(await directory(testInfo.project.name), `${name}.png`),
      fullPage: true,
    })
  })
}

for (const [locale, path] of [
  ['en', './'],
  ['zh', './zh/'],
] as const) {
  test(`home sections at viewport size: ${locale}`, async ({ page }, testInfo) => {
    const output = await directory(testInfo.project.name)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(path)
    await settle(page)
    await page.screenshot({ path: join(output, `section-${locale}-0-hero.png`) })
    const sections = await page.locator('main section[id]').all()
    for (const [index, section] of sections.entries()) {
      const id = await section.getAttribute('id')
      const top = await section.evaluate(
        (element) => element.getBoundingClientRect().top + window.scrollY,
      )
      await page.evaluate((y) => window.scrollTo({ top: y - 56, behavior: 'instant' }), top)
      await page.screenshot({ path: join(output, `section-${locale}-${index + 1}-${id}.png`) })
    }
  })
}

test('engineering diagrams', async ({ page }, testInfo) => {
  const output = await directory(testInfo.project.name)
  for (const slug of ['architecture', 'providers', 'security']) {
    await page.goto(`./engineering/${slug}/`)
    await settle(page)
    await page.locator('.note-figure').screenshot({ path: join(output, `diagram-${slug}.png`) })
  }
})

test('navigation bar over content', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await settle(page)
  const shot = page.locator('.hero-shot')
  const top = await shot.evaluate((element) => element.getBoundingClientRect().top + window.scrollY)
  await page.evaluate((y) => window.scrollTo({ top: y + 120, behavior: 'instant' }), top)
  await page.screenshot({ path: join(await directory(testInfo.project.name), 'nav-acrylic.png') })
})

test('logo animation phases', async ({ page }, testInfo) => {
  const output = await directory(testInfo.project.name)
  // Time is frozen before the page loads, so each frame is reached exactly.
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.goto('./')
  await page.locator('astro-island:not([ssr])').waitFor({ state: 'attached' })
  await settle(page)
  // One frame starts the animation at zero.
  await page.clock.runFor(20)
  await page.locator('.logo-draw[data-playing]').waitFor()
  const started = await page.evaluate(() => performance.now())

  for (const [name, at] of LOGO_FRAMES) {
    const now = await page.evaluate(() => performance.now())
    await page.clock.runFor(Math.max(0, started + at - now))
    await page.screenshot({
      path: join(output, `logo-${name}.png`),
      clip: { x: 0, y: 0, width: page.viewportSize()?.width ?? 1440, height: 420 },
    })
  }
})
