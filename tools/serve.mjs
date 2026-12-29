import { createServer } from 'node:http'
import { lstatSync, realpathSync } from 'node:fs'
import { readFile, realpath } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { networkInterfaces } from 'node:os'
import { parseArgs } from 'node:util'
import { terminalCode } from './qr.mjs'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const files = new Set([
  '/index.html', '/manifest.webmanifest', '/icon.svg', '/sw.js',
  '/assets/card.jpg', '/assets/trap.webp', '/assets/sans.woff2',
  '/assets/serif.woff2', '/assets/pencil.woff2',
  '/assets/LICENSE-Caveat.txt', '/assets/LICENSE-DM-Sans.txt',
  '/assets/LICENSE-Instrument-Serif.txt', '/assets/LICENSE-dataset.txt',
  '/archive/Scoutleaf.html', '/archive/pilot.html', '/archive/rounds.html',
  '/offline/Scoutleaf.html'
])
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml',
  '.jpg':'image/jpeg', '.webp':'image/webp', '.woff2':'font/woff2',
  '.txt':'text/plain; charset=utf-8'
}

export function preview(root = dist) {
  if (!lstatSync(root).isDirectory()) throw Error('Expected a build directory.')
  const base = realpathSync(root)
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.writeHead(405, {Allow:'GET, HEAD'}).end()
    }
    const route = req.url.split('?')[0]
    const path = route === '/' ? '/index.html' : route
    const missing = () => res.writeHead(404).end('File unavailable.')
    // Match the raw path before any filesystem operation. Never follow links outside dist.
    if (!files.has(path)) return missing()
    const file = join(base, path)
    try {
      if (await realpath(file) !== file) return missing()
      const data = await readFile(file)
      res.writeHead(200, {'Content-Type':types[extname(path)], 'Content-Length':data.length})
      res.end(req.method === 'HEAD' ? undefined : data)
    } catch {
      missing()
    }
  })
}

export function settings(args, interfaces = networkInterfaces) {
  const {values} = parseArgs({args, options:{
    lan:{type:'boolean'}, port:{type:'string', default:'4173'}
  }})
  const port = Number(values.port)
  if (!/^\d+$/.test(values.port) || port < 1 || port > 65535) throw Error('Choose a port from 1 to 65535.')
  if (!values.lan) return {host:'127.0.0.1', port}
  // Bind a single private address instead of exposing the preview on all interfaces.
  const local = Object.values(interfaces()).flat().find(item =>
    item.family === 'IPv4' && !item.internal &&
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address))
  if (!local) throw Error('Connect to a trusted Wi-Fi network with a private IPv4 address and try again.')
  return {host:local.address, port}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = settings(process.argv.slice(2))
    const url = `http://${options.host}:${options.port}/`
    const server = preview()
    server.on('error', err => {
      console.error(err.code === 'EADDRINUSE' ? 'Port in use. Choose another with --port 4174.' : err.message)
      process.exitCode = 1
    })
    server.listen(options, () => {
      if (options.host === '127.0.0.1') {
        console.log('Open on this computer', url)
        console.log('For phone access, restart with --lan on trusted Wi-Fi.')
      } else {
        console.log('Anyone on this network can open the preview over HTTP.')
        console.log('On a phone connected to the same Wi-Fi, open', url)
        console.log('Scan with your phone camera or type the address above.')
        console.log(terminalCode(url))
      }
      console.log('The preview accepts no uploads. Journals stay in each browser at this address.')
      console.log('Press Ctrl+C to stop sharing.')
    })
  } catch (err) {
    console.error(err.code === 'ENOENT' ? 'Run node build.mjs first.' : err.message)
    process.exitCode = 1
  }
}
