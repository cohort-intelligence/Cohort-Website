import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const ENABLED_REGIONS = Object.freeze(['eastasia'])

export function loadTargetConfig(target) {
  if (typeof target !== 'string' || !ENABLED_REGIONS.includes(target)) {
    throw new Error(
      `Unknown Azure target "${String(target)}". Enabled regions: ${ENABLED_REGIONS.join(', ')}.`,
    )
  }

  return {
    target,
    resource_group: `rg-corhort-website-${target}`,
    web_app_name: `cohort-website-${target}`,
    infra_environment: `azure-infra-${target}`,
    concurrency_group: `azure-target-${target}`,
  }
}

function runCli(argv) {
  const target = argv.find((arg) => !arg.startsWith('--'))
  const outputs = loadTargetConfig(target)

  if (argv.includes('--github-output')) {
    const outputPath = process.env.GITHUB_OUTPUT
    if (!outputPath) {
      throw new Error('--github-output requires GITHUB_OUTPUT to be set.')
    }
    const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`)
    fs.appendFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8')
    return
  }

  process.stdout.write(`${JSON.stringify(outputs, null, 2)}\n`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    runCli(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
