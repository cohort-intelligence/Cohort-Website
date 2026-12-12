import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const REGION_PATTERN = /^[a-z][a-z0-9]{1,31}$/
const ENABLED_REGIONS = Object.freeze(['eastasia'])

function isRegionCode(value) {
  return typeof value === 'string' && REGION_PATTERN.test(value)
}

export function loadTargetConfig(target) {
  if (!isRegionCode(target)) {
    throw new Error(
      `Invalid target "${String(target)}". Enter an Azure region code such as eastasia.`,
    )
  }

  if (!ENABLED_REGIONS.includes(target)) {
    throw new Error(
      `Unknown Azure target "${target}". Enabled regions: ${ENABLED_REGIONS.join(', ')}.`,
    )
  }

  return {
    target,
    resourceGroup: `rg-corhort-website-${target}`,
    webAppName: `cohort-website-${target}`,
    infraEnvironment: `azure-infra-${target}`,
    concurrencyGroup: `azure-target-${target}`,
  }
}

function writeGithubOutputs(entries) {
  const outputPath = process.env.GITHUB_OUTPUT
  if (!outputPath) {
    throw new Error('--github-output requires GITHUB_OUTPUT to be set.')
  }

  const lines = Object.entries(entries).map(([key, value]) => {
    const str = String(value)
    if (str.includes('\n') || str.includes('\r')) {
      throw new Error(`GitHub output "${key}" must not contain newlines.`)
    }
    return `${key}=${str}`
  })
  fs.appendFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8')
}

function runCli(argv) {
  const target = argv.find((arg) => !arg.startsWith('--'))
  const toGithubOutput = argv.includes('--github-output')

  const config = loadTargetConfig(target)
  const outputs = {
    target: config.target,
    resource_group: config.resourceGroup,
    web_app_name: config.webAppName,
    infra_environment: config.infraEnvironment,
    concurrency_group: config.concurrencyGroup,
  }

  if (toGithubOutput) {
    writeGithubOutputs(outputs)
  } else {
    process.stdout.write(`${JSON.stringify(outputs, null, 2)}\n`)
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    runCli(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
