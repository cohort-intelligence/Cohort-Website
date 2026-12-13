// Copies product screenshots, brand files and vendor marks from a sibling
// checkout of the cohort desktop repository into src/assets/. The copies are
// committed, so CI never needs the desktop repository.
//
//   pnpm sync-assets            # reads ../cohort next to this repository
//   COHORT_REPO=/path pnpm sync-assets

import { copyFile, mkdir, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(process.env.COHORT_REPO ?? join(webRoot, '..', '..', 'cohort'))
const target = join(webRoot, 'src', 'assets')

const identity = 'design/brand-options/cohort/identity'
const vendorLogos = 'src/renderer/providers/vendor-logos'
const accountLogos = 'src/renderer/providers/account-logos'
const icons = 'docs/assets/icons'

/** [path in the cohort repository, path under src/assets] */
const files = [
  ['docs/assets/hero-dark.png', 'product/hero-dark.png'],
  ['docs/assets/demo-multi-agent-dark.gif', 'product/demo-multi-agent-dark.gif'],
  ['docs/assets/demo-providers-dark.gif', 'product/demo-providers-dark.gif'],
  ['docs/assets/demo-plugins-approvals-dark.gif', 'product/demo-plugins-approvals-dark.gif'],

  [`${identity}/geometry.json`, 'brand/geometry.json'],
  [`${identity}/logo-inverse.svg`, 'brand/logo-inverse.svg'],
  [`${identity}/wordmark-inverse.svg`, 'brand/wordmark-inverse.svg'],
  [`${identity}/app-icon.png`, 'brand/app-icon.png'],
  [`${identity}/icon-32.png`, 'brand/icon-32.png'],
  [`${identity}/icon-32-inverse.png`, 'brand/icon-32-inverse.png'],

  [`${icons}/codex-dark.png`, 'logos/codex.png'],
  [`${accountLogos}/claude-code.png`, 'logos/claude-code.png'],
  [`${accountLogos}/gemini.png`, 'logos/gemini.png'],
  [`${icons}/github-copilot-dark.svg`, 'logos/github-copilot.svg'],
  [`${icons}/ollama-dark.svg`, 'logos/ollama.svg'],
  [`${vendorLogos}/deepseek.svg`, 'logos/deepseek.svg'],
  [`${vendorLogos}/zhipu.svg`, 'logos/zhipu.svg'],
  [`${vendorLogos}/minimax.svg`, 'logos/minimax.svg'],
  [`${icons}/kimi-dark.svg`, 'logos/kimi.svg'],
  [`${vendorLogos}/bailian.svg`, 'logos/bailian.svg'],
]

try {
  await stat(join(source, identity))
} catch {
  console.error(`cohort repository not found at ${source}. Set COHORT_REPO to its path.`)
  process.exit(1)
}

for (const [from, to] of files) {
  const destination = join(target, to)
  await mkdir(dirname(destination), { recursive: true })
  await copyFile(join(source, from), destination)
  console.log(`${from} -> src/assets/${to}`)
}
console.log(`Synced ${files.length} files from ${source}`)
