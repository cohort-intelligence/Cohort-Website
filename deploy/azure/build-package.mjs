import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertNoSymlinks, validateZipArchive } from './zip-check.mjs'

const RUNTIME_PACKAGE_JSON = {
  name: 'cohort-website-azure-runtime',
  private: true,
  type: 'module',
  engines: {
    node: '>=22.23.4',
  },
  scripts: {
    start: 'node server.mjs',
  },
}

function resolvePackageJsonPath(pkgName, fromFile) {
  let currentDir = path.dirname(fromFile)
  while (true) {
    const candidate = path.join(currentDir, 'node_modules', ...pkgName.split('/'), 'package.json')
    if (fs.existsSync(candidate)) {
      return fs.realpathSync(candidate)
    }
    const parent = path.dirname(currentDir)
    if (parent === currentDir) {
      throw new Error(`Unable to resolve runtime dependency "${pkgName}" from ${fromFile}.`)
    }
    currentDir = parent
  }
}

function collectRuntimePackages(rootPackageName, fromFile) {
  const collected = new Map()

  function visit(pkgName, resolverFile) {
    const pkgJsonPath = resolvePackageJsonPath(pkgName, resolverFile)
    const pkgDir = path.dirname(pkgJsonPath)
    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'))

    if (collected.has(pkgJson.name)) {
      const existing = collected.get(pkgJson.name)
      if (existing.version !== pkgJson.version) {
        throw new Error(
          `Conflicting runtime dependency versions for "${pkgJson.name}": ${existing.version} vs ${pkgJson.version}.`,
        )
      }
      return
    }

    collected.set(pkgJson.name, {
      name: pkgJson.name,
      version: pkgJson.version,
      dir: pkgDir,
    })

    for (const depName of Object.keys(pkgJson.dependencies ?? {})) {
      visit(depName, pkgJsonPath)
    }
  }

  visit(rootPackageName, fromFile)
  return collected
}

function copyRuntimeDependencies(stageDir) {
  const packages = collectRuntimePackages('sirv', fileURLToPath(import.meta.url))
  const targetNodeModules = path.join(stageDir, 'node_modules')
  fs.mkdirSync(targetNodeModules, { recursive: true })

  for (const pkg of packages.values()) {
    const destDir = path.join(targetNodeModules, ...pkg.name.split('/'))
    fs.mkdirSync(path.dirname(destDir), { recursive: true })
    fs.cpSync(pkg.dir, destDir, {
      recursive: true,
      dereference: true,
      filter: (src) => path.basename(src) !== '.DS_Store',
    })
  }

  return Array.from(packages.values()).map((p) => `${p.name}@${p.version}`)
}

export function sha256File(filePath) {
  const hash = crypto.createHash('sha256')
  hash.update(fs.readFileSync(filePath))
  return hash.digest('hex')
}

export function buildAzurePackage({
  repoRoot = process.cwd(),
  webDistDir = path.resolve(repoRoot, 'web/dist'),
  outZip = path.resolve(repoRoot, 'dist/azure/cohort-website.zip'),
} = {}) {
  const resolvedWebDist = path.resolve(webDistDir)
  const resolvedOutZip = path.resolve(outZip)
  const outDir = path.dirname(resolvedOutZip)

  if (!fs.existsSync(path.join(resolvedWebDist, 'index.html'))) {
    throw new Error(
      `Missing built Astro site at ${resolvedWebDist}. Run the production web build with BASE_PATH=/ first.`,
    )
  }

  assertNoSymlinks(resolvedWebDist)
  fs.mkdirSync(outDir, { recursive: true })
  fs.rmSync(resolvedOutZip, { force: true })
  const stageDir = fs.mkdtempSync(path.join(outDir, '.stage-'))

  try {
    fs.writeFileSync(
      path.join(stageDir, 'package.json'),
      `${JSON.stringify(RUNTIME_PACKAGE_JSON, null, 2)}\n`,
      'utf8',
    )

    const serverSource = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'server.mjs')
    fs.copyFileSync(serverSource, path.join(stageDir, 'server.mjs'))

    const bundledDeps = copyRuntimeDependencies(stageDir)

    const publicDir = path.join(stageDir, 'public')
    fs.cpSync(resolvedWebDist, publicDir, {
      recursive: true,
      filter: (src) => path.basename(src) !== '.DS_Store',
    })

    assertNoSymlinks(stageDir)
    fs.writeFileSync(path.join(publicDir, '_release.txt'), `${crypto.randomUUID()}\n`, {
      flag: 'wx',
    })

    execFileSync('zip', ['-q', '-r', '-X', resolvedOutZip, '.'], {
      cwd: stageDir,
      stdio: 'inherit',
    })

    const entries = validateZipArchive(resolvedOutZip)
    const sha256 = sha256File(resolvedOutZip)
    const shaPath = `${resolvedOutZip}.sha256`
    fs.writeFileSync(shaPath, `${sha256}  ${path.basename(resolvedOutZip)}\n`, 'utf8')

    return {
      zipPath: resolvedOutZip,
      shaPath,
      sha256,
      entryCount: entries.length,
      runtimeDeps: bundledDeps,
    }
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true })
  }
}

function parseArgs(argv) {
  const options = {}
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--web-dist') options.webDistDir = argv[++i]
    else if (argv[i] === '--out') options.outZip = argv[++i]
  }
  return options
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const result = buildAzurePackage(parseArgs(process.argv.slice(2)))
    process.stdout.write(
      `Packaged ${result.zipPath} (${result.entryCount} entries, sha256=${result.sha256}, deps=${result.runtimeDeps.join(', ')})\n`,
    )
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
