import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const TARGET_PATTERN = /^[a-z][a-z0-9-]{1,31}$/
const REQUIRED_STRING_FIELDS = [
  'target',
  'location',
  'bicepparam',
  'infraEnvironment',
  'concurrencyGroup',
  'siteUrlVar',
]

export function loadTargetConfig(target, { repoRoot = process.cwd() } = {}) {
  if (typeof target !== 'string' || !TARGET_PATTERN.test(target)) {
    throw new Error(
      `Invalid target "${String(target)}". Expected lowercase alphanumeric/hyphen target name (for example, eastasia).`,
    )
  }

  const configPath = path.resolve(repoRoot, 'infra/azure/targets', `${target}.json`)
  if (!fs.existsSync(configPath)) {
    throw new Error(
      `Unknown Azure target "${target}": missing ${path.relative(repoRoot, configPath)}.`,
    )
  }

  const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'))

  for (const field of REQUIRED_STRING_FIELDS) {
    if (typeof parsed[field] !== 'string' || parsed[field].trim() === '') {
      throw new Error(`Target config ${configPath} is missing required string field "${field}".`)
    }
  }

  if (parsed.target !== target) {
    throw new Error(
      `Target config ${configPath} declares target "${parsed.target}", expected "${target}".`,
    )
  }

  const bicepparamPath = path.resolve(repoRoot, parsed.bicepparam)
  if (!fs.existsSync(bicepparamPath)) {
    throw new Error(
      `Target config ${configPath} references missing bicepparam file "${parsed.bicepparam}".`,
    )
  }

  return parsed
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
  const varSuffix = config.target.toUpperCase().replaceAll('-', '_')
  const outputs = {
    target: config.target,
    location: config.location,
    bicepparam: config.bicepparam,
    infra_environment: config.infraEnvironment,
    concurrency_group: config.concurrencyGroup,
    site_url_var: config.siteUrlVar,
    resource_group_var: `AZURE_RESOURCE_GROUP_${varSuffix}`,
    web_app_name_var: `AZURE_WEBAPP_NAME_${varSuffix}`,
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
