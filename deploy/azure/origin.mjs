import { fileURLToPath } from 'node:url'

export const CI_PLACEHOLDER_SITE_URL = 'https://ci-placeholder.cohort.invalid'

const DISALLOWED_EXACT_HOSTS = new Set(['localhost', '0.0.0.0', '::', '::1', '[::]', '[::1]'])

function isDisallowedLocalHost(hostname) {
  const lower = hostname.toLowerCase()
  if (DISALLOWED_EXACT_HOSTS.has(lower)) return true
  if (lower.endsWith('.localhost') || lower.endsWith('.local')) return true
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(lower)) return true
  return false
}

/**
 * Validates and normalizes an HTTPS site origin (e.g. `https://cohort.example.com`).
 * Placeholders (`*.invalid` / missing value) are permitted only when `allowPlaceholder` is true.
 */
export function validateSiteOrigin(rawValue, { allowPlaceholder = false } = {}) {
  const trimmed = typeof rawValue === 'string' ? rawValue.trim() : ''

  if (!trimmed) {
    if (allowPlaceholder) return CI_PLACEHOLDER_SITE_URL
    throw new Error(
      'SITE_URL is required for release builds and must be a final HTTPS origin (for example, https://cohort.example.com).',
    )
  }

  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('SITE_URL must be a valid absolute HTTPS origin.')
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('SITE_URL must use https://.')
  }

  if (parsed.username || parsed.password) {
    throw new Error('SITE_URL must not contain credentials.')
  }

  if (!parsed.hostname || isDisallowedLocalHost(parsed.hostname)) {
    throw new Error('SITE_URL must use a routable public hostname.')
  }

  if (parsed.pathname !== '/' || parsed.search !== '' || parsed.hash !== '') {
    throw new Error(
      'SITE_URL must be an origin without path, query, or fragment (BASE_PATH is always /).',
    )
  }

  const lowerHost = parsed.hostname.toLowerCase()
  if (lowerHost.endsWith('.invalid') || lowerHost === 'invalid') {
    if (!allowPlaceholder) {
      throw new Error('The SITE_URL CI placeholder origin cannot be used for release builds.')
    }
  }

  return parsed.origin
}

function runCli(argv) {
  const allowPlaceholder = argv.includes('--allow-placeholder')
  const flagIndex = argv.indexOf('--validate')
  const rawValue = flagIndex !== -1 ? (argv[flagIndex + 1] ?? '') : (process.env.SITE_URL ?? '')

  const normalized = validateSiteOrigin(rawValue, { allowPlaceholder })
  process.stdout.write(`${normalized}\n`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    runCli(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
