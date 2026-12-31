import { createServer } from 'node:http'
import { readdirSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { pathToFileURL } from 'node:url'

// Serve a fixed snapshot of the built game. Keep source, logs and project
// metadata outside the set of files a browser can request.
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
}

export function gameHandler() {
  const files = new Map()
  const root = new URL('../dist/', import.meta.url)
  for (const folder of ['', 'art/', 'assets/']) {
    for (const entry of readdirSync(new URL(folder, root), {withFileTypes:true})) {
      const type = contentTypes[extname(entry.name)]
      if (!type || !entry.isFile()) continue
      const path = folder + entry.name
      files.set('/' + path, {type, body: readFileSync(new URL(path, root))})
    }
  }
  if (!files.has('/index.html')) throw new Error('Run npm run build before starting the game.')
  files.set('/', files.get('/index.html'))
  return (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, {Allow:'GET, HEAD'}).end()
      return
    }
    const file = files.get(req.url.split('?')[0])
    if (!file) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, {
      'Content-Type': file.type,
      'Content-Length': file.body.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache'
    })
    res.end(req.method === 'HEAD' ? undefined : file.body)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createServer(gameHandler())
  server.on('error', error => {
    console.error('Raipur Rumble could not start.', error.message)
    process.exitCode = 1
  })
  server.listen(8001, '0.0.0.0', () => console.log('Raipur Rumble listening on port 8001'))
}
