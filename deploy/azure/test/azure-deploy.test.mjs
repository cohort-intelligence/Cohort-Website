import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildAzurePackage } from '../build-package.mjs'
import { CI_PLACEHOLDER_SITE_URL, validateSiteOrigin } from '../origin.mjs'
import { loadTargetConfig } from '../resolve-target.mjs'
import { startServer } from '../server.mjs'
import { runSmokeChecks } from '../smoke.mjs'
import { verifyAzurePackage } from '../verify-package.mjs'
import { validateZipEntries } from '../zip-check.mjs'

const TEST_ORIGIN = 'https://cohort.example.com'
const SCRATCH_ROOT = path.resolve(process.cwd(), 'dist/azure/.test-scratch-' + process.pid)

function renderFixtureHtml({ lang, routePath, origin }) {
  const enRoute = routePath.startsWith('/zh/') ? routePath.slice(3) : routePath
  const zhRoute = routePath.startsWith('/zh/') ? routePath : `/zh${routePath}`
  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="utf-8" />
    <title>Cohort Fixture (${routePath})</title>
    <link rel="canonical" href="${origin}${routePath}" />
    <link rel="alternate" hreflang="en" href="${origin}${enRoute}" />
    <link rel="alternate" hreflang="zh-Hans" href="${origin}${zhRoute}" />
    <link rel="alternate" hreflang="x-default" href="${origin}${enRoute}" />
    <link rel="stylesheet" href="/_astro/site.abc123.css" />
  </head>
  <body>
    <main><h1>Cohort ${routePath}</h1></main>
  </body>
</html>
`
}

function createSiteFixture(dir, origin) {
  const pages = [
    { file: 'index.html', routePath: '/', lang: 'en' },
    { file: 'zh/index.html', routePath: '/zh/', lang: 'zh-Hans' },
    {
      file: 'engineering/providers/index.html',
      routePath: '/engineering/providers/',
      lang: 'en',
    },
    {
      file: 'zh/engineering/providers/index.html',
      routePath: '/zh/engineering/providers/',
      lang: 'zh-Hans',
    },
  ]

  for (const page of pages) {
    const target = path.join(dir, page.file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(
      target,
      renderFixtureHtml({ lang: page.lang, routePath: page.routePath, origin }),
      'utf8',
    )
  }

  fs.mkdirSync(path.join(dir, '_astro'), { recursive: true })
  fs.writeFileSync(
    path.join(dir, '_astro/site.abc123.css'),
    'body { background: #0a0a0a; color: #f5f5f5; }\n',
    'utf8',
  )
}

describe('Azure SITE_URL origin validation', () => {
  it('accepts final HTTPS origins and normalizes bare trailing slash', () => {
    assert.equal(validateSiteOrigin('https://cohort.example.com'), 'https://cohort.example.com')
    assert.equal(validateSiteOrigin('https://cohort.example.com/'), 'https://cohort.example.com')
    assert.equal(
      validateSiteOrigin('  https://app.azurewebsites.net  '),
      'https://app.azurewebsites.net',
    )
  })

  it('rejects missing or placeholder origins on release builds', () => {
    assert.throws(() => validateSiteOrigin('', { allowPlaceholder: false }), /SITE_URL is required/)
    assert.throws(
      () => validateSiteOrigin(CI_PLACEHOLDER_SITE_URL, { allowPlaceholder: false }),
      /placeholder/i,
    )
  })

  it('permits placeholder origin only when allowPlaceholder is true', () => {
    assert.equal(validateSiteOrigin('', { allowPlaceholder: true }), CI_PLACEHOLDER_SITE_URL)
    assert.equal(
      validateSiteOrigin(CI_PLACEHOLDER_SITE_URL, { allowPlaceholder: true }),
      CI_PLACEHOLDER_SITE_URL,
    )
  })

  it('rejects HTTP, localhost, credentials, paths, queries, and fragments', () => {
    for (const invalid of [
      'http://cohort.example.com',
      'https://localhost',
      'https://127.0.0.1:4321',
      'https://site.local',
      'https://user:pass@cohort.example.com',
      'https://cohort.example.com/Cohort-Website',
      'https://cohort.example.com/?a=1',
      'https://cohort.example.com/#top',
      'not-a-url',
    ]) {
      assert.throws(() => validateSiteOrigin(invalid, { allowPlaceholder: true }), invalid)
    }
    assert.throws(() => validateSiteOrigin('https://user:example-password@cohort.example.com'), {
      message: 'SITE_URL must not contain credentials.',
    })
  })
})

describe('Azure regional target config resolution', () => {
  it('loads the eastasia regional target metadata cleanly', () => {
    const cfg = loadTargetConfig('eastasia')
    assert.equal(cfg.target, 'eastasia')
    assert.equal(cfg.location, 'eastasia')
    assert.equal(cfg.infraEnvironment, 'azure-infra-eastasia')
    assert.equal(cfg.concurrencyGroup, 'azure-target-eastasia')
  })

  it('uses the Azure location for the Web App name and the target alias for the RG variable', (t) => {
    const root = fs.mkdtempSync(path.join(tmpdir(), 'cohort-azure-target-'))
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))
    const targetsDir = path.join(root, 'infra/azure/targets')
    fs.mkdirSync(targetsDir, { recursive: true })
    const bicepparam = 'infra/azure/targets/europe-west.bicepparam'
    fs.writeFileSync(path.join(root, bicepparam), '')
    fs.writeFileSync(
      path.join(targetsDir, 'europe-west.json'),
      JSON.stringify({
        target: 'europe-west',
        location: 'westeurope',
        bicepparam,
        infraEnvironment: 'azure-infra-europe-west',
        concurrencyGroup: 'azure-target-europe-west',
        siteUrlVar: 'AZURE_SITE_URL_EUROPE_WEST',
      }),
    )

    const githubOutput = path.join(root, 'github-output')
    const resolver = fileURLToPath(new URL('../resolve-target.mjs', import.meta.url))
    execFileSync(process.execPath, [resolver, 'europe-west', '--github-output'], {
      cwd: root,
      env: { ...process.env, GITHUB_OUTPUT: githubOutput },
    })

    const outputs = fs.readFileSync(githubOutput, 'utf8').trimEnd().split('\n')
    assert.ok(outputs.includes('resource_group_var=AZURE_RESOURCE_GROUP_EUROPE_WEST'))
    assert.ok(outputs.includes('web_app_name=cohort-website-westeurope'))
  })

  it('rejects unknown or traversal target names', () => {
    assert.throws(() => loadTargetConfig('../main'), /Invalid target/)
    assert.throws(() => loadTargetConfig('nonexistent'), /Unknown Azure target/)
  })
})

describe('Azure ZIP entry validation', () => {
  const validEntries = [
    'package.json',
    'server.mjs',
    'node_modules/sirv/package.json',
    'public/_release.txt',
    'public/index.html',
    'public/zh/index.html',
    'public/engineering/providers/index.html',
    'public/zh/engineering/providers/index.html',
    'public/_astro/site.abc123.css',
  ]

  it('accepts a clean self-contained runtime archive layout', () => {
    assert.doesNotThrow(() => validateZipEntries(validEntries))
  })

  it('rejects forbidden sources, credentials, traversal, and dev dependencies', () => {
    for (const badEntry of [
      '.git/HEAD',
      '.env',
      'infra/azure/main.bicep',
      'node_modules/.pnpm/sirv@3.0.2/package.json',
      'node_modules/prettier/index.js',
      '../escape.txt',
      'public\\index.html',
      'certs/private.pem',
    ]) {
      assert.throws(() => validateZipEntries([...validEntries, badEntry]), badEntry)
    }
  })
})

describe('Azure ZIP packaging, unzipped runtime, and static server behavior', () => {
  let fixtureDir
  let zipPath
  let runningServer
  let baseUrl

  before(async () => {
    fixtureDir = path.join(SCRATCH_ROOT, 'web-dist')
    zipPath = path.join(SCRATCH_ROOT, 'cohort-website.zip')
    fs.rmSync(SCRATCH_ROOT, { recursive: true, force: true })
    createSiteFixture(fixtureDir, TEST_ORIGIN)
    const localizedDir = path.join(fixtureDir, '\u4e2d\u6587')
    fs.mkdirSync(localizedDir)
    fs.writeFileSync(path.join(localizedDir, 'index.html'), '<h1>Localized page</h1>')

    const started = await startServer({ host: '127.0.0.1', port: 0, publicDir: fixtureDir })
    runningServer = started.server
    baseUrl = `http://127.0.0.1:${started.port}`
  })

  after(async () => {
    if (runningServer) {
      runningServer.closeAllConnections()
      await new Promise((resolve) => runningServer.close(resolve))
    }
    fs.rmSync(SCRATCH_ROOT, { recursive: true, force: true })
  })

  it('packages and verifies the unzipped self-contained runtime end-to-end', async () => {
    const packaged = buildAzurePackage({ webDistDir: fixtureDir, outZip: zipPath })
    assert.ok(fs.existsSync(packaged.zipPath))
    assert.ok(fs.existsSync(packaged.shaPath))
    assert.ok(packaged.runtimeDeps.some((dep) => dep.startsWith('sirv@')))

    const verified = await verifyAzurePackage({
      zipPath: packaged.zipPath,
      expectedOrigin: TEST_ORIGIN,
    })
    assert.equal(verified.checkedAsset, '/_astro/site.abc123.css')
    assert.equal(verified.expectedOrigin, TEST_ORIGIN)
  })

  it('redirects directory routes preserving query strings and blocks protocol-relative traps', async () => {
    const zhRedirect = await fetch(`${baseUrl}/zh?utm_source=test`, { redirect: 'manual' })
    assert.equal(zhRedirect.status, 301)
    assert.equal(zhRedirect.headers.get('location'), '/zh/?utm_source=test')

    const articleRedirect = await fetch(`${baseUrl}/engineering/providers`, { redirect: 'manual' })
    assert.equal(articleRedirect.status, 301)
    assert.equal(articleRedirect.headers.get('location'), '/engineering/providers/')

    const localizedRoute = `/${encodeURIComponent('\u4e2d\u6587')}`
    const localizedRedirect = await fetch(`${baseUrl}${localizedRoute}`, { redirect: 'manual' })
    assert.equal(localizedRedirect.status, 301)
    assert.equal(localizedRedirect.headers.get('location'), `${localizedRoute}/`)

    const protocolRelative = await fetch(`${baseUrl}//evil.example`, { redirect: 'manual' })
    assert.equal(protocolRelative.status, 404)
  })

  it('returns genuine 404 (no SPA fallback), 405 on POST, 400 on bad encoding, and immutable asset caching', async () => {
    const missing = await fetch(`${baseUrl}/does-not-exist/`, { redirect: 'manual' })
    assert.equal(missing.status, 404)

    const headMissing = await fetch(`${baseUrl}/does-not-exist/`, {
      method: 'HEAD',
      redirect: 'manual',
    })
    assert.equal(headMissing.status, 404)
    assert.equal(await headMissing.text(), '')

    const badEncoding = await fetch(`${baseUrl}/%E0%A4%A`, { redirect: 'manual' })
    assert.equal(badEncoding.status, 400)

    const postRes = await fetch(`${baseUrl}/`, { method: 'POST', redirect: 'manual' })
    assert.equal(postRes.status, 405)
    assert.equal(postRes.headers.get('allow'), 'GET, HEAD')

    const assetRes = await fetch(`${baseUrl}/_astro/site.abc123.css`)
    assert.equal(assetRes.status, 200)
    assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable')

    const htmlRes = await fetch(`${baseUrl}/`)
    assert.equal(htmlRes.status, 200)
    assert.equal(htmlRes.headers.get('cache-control'), 'public, max-age=0, must-revalidate')
  })

  it('fails smoke checks loudly when expected origin mismatches built canonical URLs', async () => {
    await assert.rejects(
      () =>
        runSmokeChecks({
          baseUrl,
          expectedOrigin: 'https://wrong-origin.example.com',
        }),
      /expected canonical/,
    )
  })

  it('does not accept an otherwise healthy site without the expected release marker', async () => {
    await assert.rejects(
      () => runSmokeChecks({ baseUrl, expectedReleaseId: 'candidate-release' }),
      /last status: HTTP 404/,
    )
  })
})
