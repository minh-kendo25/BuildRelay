// One private workspace per server. Terminate TLS at the reverse proxy.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const token = process.env.RELAY_TOKEN
if (!token || token.length < 32) throw Error('Set RELAY_TOKEN (32+ characters)')
const folder = process.env.RELAY_DIR || 'relay-data'
fs.mkdirSync(folder, { recursive: true, mode: 0o700 })
const file = path.join(folder, 'items.json')
let items = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {}
let etag = crypto.randomUUID()
http
  .createServer(async (req, res) => {
    const send = (code, data) => {
      res.writeHead(code, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        ETag: '"' + etag + '"',
      })
      res.end(JSON.stringify(data))
    }
    const auth = Buffer.from(req.headers.authorization || '')
    const expected = Buffer.from('Bearer ' + token)
    if (
      auth.length !== expected.length ||
      !crypto.timingSafeEqual(auth, expected)
    )
      return send(401)
    if (req.url !== '/items') return send(404)
    if (req.method === 'GET')
      return req.headers['if-none-match'] === '"' + etag + '"'
        ? send(304)
        : send(200, Object.values(items))
    if (req.method !== 'PUT') return send(405)
    try {
      let data = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        data += chunk
        if (data.length > 16000) return send(413)
      }
      const item = JSON.parse(data)
      if (
        !/^[a-f0-9-]{36}$/.test(item.id) ||
        ![
          'project',
          'task',
          'build',
          'note',
          'session',
          'job',
          'feature',
          'memory',
          'chat',
          'channel',
          'pipeline',
          'ability',
          'wire',
        ].includes(item.type)
      )
        return send(400)
      if (item.revision !== (items[item.id]?.revision || 0) + 1)
        return send(409)
      if (
        [
          'job',
          'memory',
          'feature',
          'chat',
          'channel',
          'pipeline',
          'ability',
          'wire',
        ].includes(item.type) &&
        (items[item.project]?.type !== 'project' || items[item.project].deleted)
      )
        return send(409)
      const next = { ...items, [item.id]: item }
      fs.writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 })
      fs.renameSync(file + '.tmp', file)
      items = next
      etag = crypto.randomUUID()
      send(200, item)
    } catch {
      send(400)
    }
  })
  .listen(
    Number(process.env.PORT || 8787),
    process.env.RELAY_BIND || '127.0.0.1',
  )
