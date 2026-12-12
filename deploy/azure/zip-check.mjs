import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const REQUIRED_ENTRIES = [
  'package.json',
  'server.mjs',
  'node_modules/sirv/package.json',
  'public/_release.txt',
  'public/index.html',
  'public/zh/index.html',
  'public/engineering/providers/index.html',
  'public/zh/engineering/providers/index.html',
]

const FORBIDDEN_PREFIXES = [
  '.git/',
  '.github/',
  'infra/',
  'docs/',
  'deploy/',
  'web/',
  'src/',
  'node_modules/.pnpm/',
  'node_modules/prettier/',
  'node_modules/prettier-plugin-astro/',
  'node_modules/astro/',
  'node_modules/@playwright/',
]

const FORBIDDEN_BASENAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.npmrc',
  '.DS_Store',
])

const FORBIDDEN_EXTENSIONS = ['.pem', '.key', '.pfx', '.p12', '.bicep', '.bicepparam', '.astro']

export function listZipEntries(zipPath) {
  const output = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

export function validateZipEntries(entries) {
  const errors = []
  const fileSet = new Set(entries)

  for (const required of REQUIRED_ENTRIES) {
    if (!fileSet.has(required)) {
      errors.push(`Missing required ZIP entry: ${required}`)
    }
  }

  let hasPublicAsset = false

  for (const entry of entries) {
    if (entry.startsWith('/') || entry.includes('\\')) {
      errors.push(`Non-portable or absolute ZIP entry path: ${entry}`)
      continue
    }

    const segments = entry.split('/').filter(Boolean)
    if (segments.includes('..')) {
      errors.push(`Path traversal segment in ZIP entry: ${entry}`)
      continue
    }

    for (const prefix of FORBIDDEN_PREFIXES) {
      if (entry === prefix.slice(0, -1) || entry.startsWith(prefix)) {
        errors.push(`Forbidden source/dev entry in ZIP: ${entry}`)
      }
    }

    const base = path.posix.basename(entry)
    if (FORBIDDEN_BASENAMES.has(base) || base.startsWith('.env.')) {
      errors.push(`Forbidden file in ZIP: ${entry}`)
    }

    for (const ext of FORBIDDEN_EXTENSIONS) {
      if (base.toLowerCase().endsWith(ext)) {
        errors.push(`Forbidden file extension (${ext}) in ZIP: ${entry}`)
      }
    }

    if (entry.startsWith('public/_astro/') && !entry.endsWith('/')) {
      hasPublicAsset = true
    }
  }

  if (!hasPublicAsset) {
    errors.push('Missing built static assets under public/_astro/.')
  }

  if (errors.length > 0) {
    throw new Error(`Azure deployment ZIP validation failed:\n- ${errors.join('\n- ')}`)
  }
}

export function assertNoSymlinks(rootDir) {
  if (fs.lstatSync(rootDir).isSymbolicLink()) {
    throw new Error(`Package root must not be a symlink: ${rootDir}`)
  }
  const stack = [rootDir]
  while (stack.length > 0) {
    const current = stack.pop()
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name)
      const stats = fs.lstatSync(fullPath)
      if (stats.isSymbolicLink()) {
        throw new Error(
          `Forbidden symlink found in package tree: ${path.relative(rootDir, fullPath)}`,
        )
      }
      if (stats.isDirectory()) {
        stack.push(fullPath)
      }
    }
  }
}

export function validateZipArchive(zipPath) {
  if (!fs.existsSync(zipPath)) {
    throw new Error(`ZIP archive does not exist: ${zipPath}`)
  }

  const listing = execFileSync('unzip', ['-Z', '-l', zipPath], { encoding: 'utf8' })
  if (/^l/m.test(listing)) {
    throw new Error(`ZIP archive contains symbolic links: ${zipPath}`)
  }

  const entries = listZipEntries(zipPath)
  validateZipEntries(entries)
  return entries
}
