import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sirv from 'sirv'

const DEFAULT_HOST = '0.0.0.0'
const DEFAULT_PORT = 8080
const FALLBACK_404_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>404 — Not Found</title>
  </head>
  <body>
    <h1>404 — Not Found</h1>
  </body>
</html>
`

function collectDirectoryIndexRoutes(rootDir, currentDir = rootDir, routes = new Set()) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const fullPath = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      if (fs.existsSync(path.join(fullPath, 'index.html'))) {
        const rel = path.relative(rootDir, fullPath).split(path.sep).join('/')
        routes.add(`/${rel}`)
      }
      collectDirectoryIndexRoutes(rootDir, fullPath, routes)
    }
  }
  return routes
}

function parseRequestTarget(rawUrl = '/') {
  const queryIndex = rawUrl.indexOf('?')
  const rawPathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex)
  const rawQuery = queryIndex === -1 ? '' : rawUrl.slice(queryIndex)

  let pathname
  try {
    pathname = decodeURIComponent(rawPathname)
  } catch {
    return { error: 400 }
  }

  if (!pathname.startsWith('/') || pathname.includes('\0') || pathname.includes('\\')) {
    return { error: 400 }
  }

  return { pathname, rawPathname, rawQuery }
}

function hasUnsafePathSegments(pathname) {
  if (pathname.startsWith('//')) return true
  for (const segment of pathname.split('/')) {
    if (segment === '..' || segment === '.') return true
    if (segment.startsWith('.') && segment !== '.well-known') return true
  }
  return false
}

function cacheControlFor(pathname) {
  if (pathname === '/_release.txt') {
    return 'no-store'
  }
  if (pathname.startsWith('/_astro/')) {
    return 'public, max-age=31536000, immutable'
  }
  if (pathname.endsWith('/') || pathname.endsWith('.html')) {
    return 'public, max-age=0, must-revalidate'
  }
  return 'public, max-age=3600'
}

export function createStaticServer({
  publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public'),
} = {}) {
  const resolvedPublicDir = path.resolve(publicDir)
  const indexHtmlPath = path.join(resolvedPublicDir, 'index.html')

  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error(`Missing built site entrypoint at ${indexHtmlPath}.`)
  }

  const directoryRoutes = collectDirectoryIndexRoutes(resolvedPublicDir)
  const custom404Path = path.join(resolvedPublicDir, '404.html')
  const notFoundBody = fs.existsSync(custom404Path)
    ? fs.readFileSync(custom404Path)
    : Buffer.from(FALLBACK_404_HTML, 'utf8')

  const sendNotFound = (req, res) => {
    res.writeHead(404, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': String(notFoundBody.length),
      'Cache-Control': 'no-store',
    })
    res.end(req.method === 'HEAD' ? undefined : notFoundBody)
  }

  const assets = sirv(resolvedPublicDir, {
    dev: false,
    etag: true,
    dotfiles: false,
    single: false,
    extensions: ['html'],
    setHeaders(res, pathname) {
      res.setHeader('Cache-Control', cacheControlFor(pathname))
    },
    onNoMatch: sendNotFound,
  })

  return http.createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, {
        Allow: 'GET, HEAD',
        'Content-Type': 'text/plain; charset=utf-8',
      })
      res.end('Method Not Allowed\n')
      return
    }

    const parsed = parseRequestTarget(req.url)
    if (parsed.error) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end(req.method === 'HEAD' ? undefined : 'Bad Request\n')
      return
    }

    const { pathname, rawPathname, rawQuery } = parsed
    if (hasUnsafePathSegments(pathname)) {
      sendNotFound(req, res)
      return
    }

    if (pathname.length > 1 && !pathname.endsWith('/') && directoryRoutes.has(pathname)) {
      res.writeHead(301, {
        Location: `${rawPathname}/${rawQuery}`,
        'Cache-Control': 'public, max-age=3600',
      })
      res.end()
      return
    }

    assets(req, res, () => sendNotFound(req, res))
  })
}

export function resolveListenPort(env = process.env) {
  const raw = env.PORT
  if (raw === undefined || raw === '') return DEFAULT_PORT
  const parsed = Number(raw)
  if (!/^\d+$/.test(raw) || !Number.isInteger(parsed) || parsed > 65535) {
    throw new Error(`Invalid PORT value "${raw}".`)
  }
  return parsed
}

export function startServer({
  host = DEFAULT_HOST,
  port = resolveListenPort(process.env),
  publicDir,
} = {}) {
  const server = createStaticServer({ publicDir })

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      server.off('error', reject)
      const address = server.address()
      const boundPort = typeof address === 'object' && address ? address.port : port
      resolve({ server, host, port: boundPort })
    })
  })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startServer()
    .then(({ server, host, port }) => {
      process.stdout.write(`Serving static site on http://${host}:${port}\n`)
      const shutdown = () => {
        server.close(() => process.exit(0))
      }
      process.once('SIGTERM', shutdown)
      process.once('SIGINT', shutdown)
    })
    .catch((error) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
      process.exit(1)
    })
}
