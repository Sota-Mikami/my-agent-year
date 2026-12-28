// 手元で見るためのサーバー。本番と同じ _headers を付ける
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const root = path.join(import.meta.dirname, 'web'), port = +process.argv[2] || 4317
const type = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' }
const head = Object.fromEntries(fs.readFileSync(path.join(root, '_headers'), 'utf8').split('\n').filter(l => l.startsWith('  ') && !l.includes('Strict-Transport')).map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] }))
http.createServer((q, s) => {
  console.log(q.method, q.url)
  const p = path.join(root, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'))
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || path.basename(p) === '_headers') { s.writeHead(404); return s.end() }
  s.writeHead(200, { ...head, 'Content-Type': type[p.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(s)
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
