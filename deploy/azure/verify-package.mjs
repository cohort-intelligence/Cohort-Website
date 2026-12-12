import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { sha256File } from './build-package.mjs'
import { runSmokeChecks } from './smoke.mjs'
import { assertNoSymlinks, validateZipArchive } from './zip-check.mjs'

async function stopChild(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return

  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL')
      } catch {
        // Ignore already-exited child.
      }
      resolve()
    }, 5000)

    child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })

    try {
      child.kill('SIGTERM')
    } catch {
      clearTimeout(timer)
      resolve()
    }
  })
}

export async function verifyAzurePackage({
  zipPath = path.resolve(process.cwd(), 'dist/azure/cohort-website.zip'),
  expectedOrigin = process.env.SITE_URL || undefined,
} = {}) {
  const resolvedZip = path.resolve(zipPath)
  validateZipArchive(resolvedZip)

  const shaPath = `${resolvedZip}.sha256`
  if (fs.existsSync(shaPath)) {
    const expectedHash = fs.readFileSync(shaPath, 'utf8').trim().split(/\s+/)[0]
    const actualHash = sha256File(resolvedZip)
    if (expectedHash !== actualHash) {
      throw new Error(
        `SHA-256 mismatch for ${resolvedZip}: expected ${expectedHash}, got ${actualHash}.`,
      )
    }
  }

  const extractDir = fs.mkdtempSync(path.join(path.dirname(resolvedZip), '.verify-extract-'))

  let child
  let stdout
  let stderrOutput = ''

  try {
    execFileSync('unzip', ['-q', resolvedZip, '-d', extractDir], { stdio: 'inherit' })
    assertNoSymlinks(extractDir)
    const expectedReleaseId = fs
      .readFileSync(path.join(extractDir, 'public/_release.txt'), 'utf8')
      .trim()
    if (!expectedReleaseId) throw new Error('ZIP release ID is empty.')

    child = spawn(process.execPath, ['server.mjs'], {
      cwd: extractDir,
      env: {
        PATH: process.env.PATH ?? '',
        PORT: '0',
        NODE_ENV: 'production',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    child.stderr.on('data', (chunk) => {
      stderrOutput += chunk.toString('utf8')
    })

    const earlyExit = new Promise((_, reject) => {
      child.once('error', reject)
      child.once('exit', (code, signal) => {
        reject(
          new Error(
            `Unzipped server exited unexpectedly (code=${code}, signal=${signal}): ${stderrOutput.trim()}`,
          ),
        )
      })
    })

    stdout = createInterface({ input: child.stdout })
    const [startup] = await Promise.race([
      once(stdout, 'line', { signal: AbortSignal.timeout(10_000) }),
      earlyExit,
    ])
    const port = Number(/^Serving static site on http:\/\/0\.0\.0\.0:(\d+)$/.exec(startup)?.[1])
    if (!port) throw new Error(`Unexpected server startup output: ${startup}`)

    const smokeSummary = await Promise.race([
      runSmokeChecks({
        baseUrl: `http://127.0.0.1:${port}`,
        expectedOrigin,
        expectedReleaseId,
        waitSeconds: 15,
      }),
      earlyExit,
    ])

    return {
      zipPath: resolvedZip,
      port,
      ...smokeSummary,
    }
  } finally {
    stdout?.close()
    await stopChild(child)
    fs.rmSync(extractDir, { recursive: true, force: true })
  }
}

function parseArgs(argv) {
  const options = {}
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--zip') options.zipPath = argv[++i]
    else if (argv[i] === '--expected-origin') options.expectedOrigin = argv[++i]
  }
  return options
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  verifyAzurePackage(parseArgs(process.argv.slice(2)))
    .then((summary) => {
      process.stdout.write(
        `Verified unzipped Azure runtime from ${summary.zipPath} on 0.0.0.0:${summary.port} (asset=${summary.checkedAsset})\n`,
      )
    })
    .catch((error) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
      process.exit(1)
    })
}
