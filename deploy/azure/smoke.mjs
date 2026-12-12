import { fileURLToPath } from 'node:url'

const DEFAULT_TIMEOUT_MS = 10_000
const MAX_RETRY_INTERVAL_MS = 3_000

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function parseLinkTags(html) {
  const links = []
  const tagRegex = /<link\b([^>]*)>/gi
  let match
  while ((match = tagRegex.exec(html)) !== null) {
    const attrs = {}
    const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
    let attrMatch
    while ((attrMatch = attrRegex.exec(match[1])) !== null) {
      attrs[attrMatch[1].toLowerCase()] = attrMatch[2] ?? attrMatch[3] ?? ''
    }
    links.push(attrs)
  }
  return links
}

export function extractReferencedAssetPath(html) {
  const candidates = []
  const attrRegex = /\b(?:href|src)\s*=\s*(?:"([^"]+)"|'([^']+)')/gi
  let match
  while ((match = attrRegex.exec(html)) !== null) {
    const ref = match[1] ?? match[2] ?? ''
    if (ref.startsWith('/_astro/')) {
      candidates.unshift(ref)
    } else if (
      ref.startsWith('/') &&
      !ref.startsWith('//') &&
      /\.(?:css|js|mjs|png|svg|webp|woff2?|ico)$/i.test(ref.split('?')[0])
    ) {
      candidates.push(ref)
    }
  }
  return candidates[0] ?? null
}

function assertPageMetadata(html, { routePath, localeLang, expectedOrigin }) {
  const langMatch = html.match(/<html\b[^>]*\blang=["']([^"']+)["']/i)
  if (!langMatch || langMatch[1] !== localeLang) {
    throw new Error(
      `Route ${routePath}: expected <html lang="${localeLang}">, got ${langMatch ? langMatch[1] : 'none'}.`,
    )
  }

  if (!expectedOrigin) return

  const origin = expectedOrigin.replace(/\/+$/, '')
  const links = parseLinkTags(html)

  const canonical = links.find((l) => l.rel === 'canonical')?.href
  const expectedCanonical = `${origin}${routePath}`
  if (canonical !== expectedCanonical) {
    throw new Error(
      `Route ${routePath}: expected canonical "${expectedCanonical}", got "${canonical ?? 'missing'}".`,
    )
  }

  const enRoute = routePath.startsWith('/zh/') ? routePath.slice(3) : routePath
  const zhRoute = routePath.startsWith('/zh/') ? routePath : `/zh${routePath}`

  const expectedAlternates = {
    en: `${origin}${enRoute}`,
    'zh-Hans': `${origin}${zhRoute}`,
    'x-default': `${origin}${enRoute}`,
  }

  for (const [hreflang, expectedHref] of Object.entries(expectedAlternates)) {
    const actualHref = links.find((l) => l.rel === 'alternate' && l.hreflang === hreflang)?.href
    if (actualHref !== expectedHref) {
      throw new Error(
        `Route ${routePath}: expected hreflang="${hreflang}" href="${expectedHref}", got "${actualHref ?? 'missing'}".`,
      )
    }
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeoutMs),
  })
}

async function waitUntilReady(baseUrl, waitSeconds, timeoutMs, expectedReleaseId) {
  if (waitSeconds <= 0 && !expectedReleaseId) return

  const deadline = Date.now() + waitSeconds * 1000
  const target = new URL(expectedReleaseId ? '/_release.txt' : '/', baseUrl).href
  let lastReason = 'no response'
  let intervalMs = 250

  do {
    try {
      const requestTimeout =
        waitSeconds > 0 ? Math.min(timeoutMs, Math.max(1, deadline - Date.now())) : timeoutMs
      const response = await fetchWithTimeout(
        target,
        { redirect: 'manual', cache: 'no-store' },
        requestTimeout,
      )
      if (response.status === 200) {
        const body = await response.text()
        if (!expectedReleaseId || body.trim() === expectedReleaseId) return
        lastReason = 'a different release is serving'
      } else {
        await response.body?.cancel()
        lastReason = `HTTP ${response.status}`
      }
    } catch (error) {
      lastReason = error instanceof Error ? error.message : String(error)
    }

    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    await sleep(Math.min(intervalMs, remaining))
    intervalMs = Math.min(intervalMs * 2, MAX_RETRY_INTERVAL_MS)
  } while (Date.now() < deadline)

  throw new Error(
    `Target ${baseUrl} did not become ready within ${waitSeconds}s (last status: ${lastReason}).`,
  )
}

export async function runSmokeChecks({
  baseUrl,
  expectedOrigin,
  expectedReleaseId,
  waitSeconds = 0,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  if (!baseUrl) {
    throw new Error('Smoke check requires a target baseUrl (--url).')
  }

  const normalizedBase = baseUrl.replace(/\/+$/, '')
  await waitUntilReady(normalizedBase, waitSeconds, timeoutMs, expectedReleaseId)

  const pageChecks = [
    { path: '/', lang: 'en' },
    { path: '/zh/', lang: 'zh-Hans' },
    { path: '/engineering/providers/', lang: 'en' },
    { path: '/zh/engineering/providers/', lang: 'zh-Hans' },
  ]

  let homeHtml = ''

  for (const page of pageChecks) {
    const url = `${normalizedBase}${page.path}`
    const response = await fetchWithTimeout(url, { redirect: 'manual' }, timeoutMs)
    if (response.status !== 200) {
      throw new Error(`GET ${url} returned ${response.status}, expected 200.`)
    }

    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.toLowerCase().includes('text/html')) {
      throw new Error(`GET ${url} returned Content-Type "${contentType}", expected text/html.`)
    }

    const nosniff = response.headers.get('x-content-type-options')
    if (nosniff !== 'nosniff') {
      throw new Error(`GET ${url} missing X-Content-Type-Options: nosniff header.`)
    }

    const html = await response.text()
    if (html.trim().length < 50) {
      throw new Error(`GET ${url} returned unexpectedly short HTML body.`)
    }

    assertPageMetadata(html, {
      routePath: page.path,
      localeLang: page.lang,
      expectedOrigin,
    })

    if (page.path === '/') {
      homeHtml = html
    }
  }

  const headRes = await fetchWithTimeout(
    `${normalizedBase}/`,
    { method: 'HEAD', redirect: 'manual' },
    timeoutMs,
  )
  if (headRes.status !== 200) {
    throw new Error(`HEAD ${normalizedBase}/ returned ${headRes.status}, expected 200.`)
  }

  const redirectRes = await fetchWithTimeout(
    `${normalizedBase}/zh`,
    { redirect: 'manual' },
    timeoutMs,
  )
  const redirectLocation = redirectRes.headers.get('location')
  if (redirectRes.status !== 301 || redirectLocation !== '/zh/') {
    throw new Error(
      `GET ${normalizedBase}/zh returned ${redirectRes.status} (Location: ${redirectLocation ?? 'none'}), expected 301 -> /zh/.`,
    )
  }

  const assetPath = extractReferencedAssetPath(homeHtml)
  if (!assetPath) {
    throw new Error('Could not find a page-referenced static asset on /.')
  }

  const assetRes = await fetchWithTimeout(
    `${normalizedBase}${assetPath}`,
    { redirect: 'manual' },
    timeoutMs,
  )
  if (assetRes.status !== 200) {
    throw new Error(`GET ${normalizedBase}${assetPath} returned ${assetRes.status}, expected 200.`)
  }
  const assetContentType = (assetRes.headers.get('content-type') ?? '').toLowerCase()
  if (assetContentType.includes('text/html')) {
    throw new Error(
      `GET ${normalizedBase}${assetPath} unexpectedly returned HTML (${assetContentType}).`,
    )
  }
  const assetBytes = new Uint8Array(await assetRes.arrayBuffer())
  if (assetBytes.byteLength === 0) {
    throw new Error(`GET ${normalizedBase}${assetPath} returned an empty asset body.`)
  }

  for (const missingPath of ['/__cohort-missing-route__/', '/server.mjs', '/.env']) {
    const missingRes = await fetchWithTimeout(
      `${normalizedBase}${missingPath}`,
      { redirect: 'manual' },
      timeoutMs,
    )
    if (missingRes.status !== 404) {
      throw new Error(
        `GET ${normalizedBase}${missingPath} returned ${missingRes.status}, expected genuine 404.`,
      )
    }
  }

  return {
    baseUrl: normalizedBase,
    checkedPages: pageChecks.map((p) => p.path),
    checkedAsset: assetPath,
    expectedOrigin: expectedOrigin ?? null,
  }
}

function parseArgs(argv) {
  const options = {}
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--url') options.baseUrl = argv[++i]
    else if (argv[i] === '--expected-origin') options.expectedOrigin = argv[++i]
    else if (argv[i] === '--expected-release-id') options.expectedReleaseId = argv[++i]
    else if (argv[i] === '--wait-seconds') options.waitSeconds = Number.parseInt(argv[++i], 10)
    else if (argv[i] === '--timeout-ms') options.timeoutMs = Number.parseInt(argv[++i], 10)
  }
  return options
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runSmokeChecks(parseArgs(process.argv.slice(2)))
    .then((summary) => {
      process.stdout.write(
        `Smoke checks passed for ${summary.baseUrl} (pages=${summary.checkedPages.join(',')}, asset=${summary.checkedAsset})\n`,
      )
    })
    .catch((error) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
      process.exit(1)
    })
}
