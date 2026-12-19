const https = require('node:https')
const os = require('node:os')
const { isIPv4 } = require('node:net')
const crypto = require('node:crypto')
const selfsigned = require('selfsigned')
const port = 45861
const allowed = (ip) =>
  isIPv4(ip) &&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.0\.0\.1$)/.test(ip)
function interfaces(source = os.networkInterfaces()) {
  const virtual =
    /vpn|virtual|vmware|vbox|hyper-v|vethernet|wsl|tunnel|loopback|tailscale|zerotier/i
  return Object.entries(source)
    .flatMap(([name, entries]) =>
      entries
        .filter(
          (entry) =>
            entry.family === 'IPv4' &&
            !entry.internal &&
            allowed(entry.address),
        )
        .map((entry) => ({
          name,
          ip: entry.address,
          virtual: virtual.test(name),
        })),
    )
    .sort((a, b) => Number(a.virtual) - Number(b.virtual))
}
const addresses = () => interfaces().map((entry) => entry.ip)
function joinError(error, ip, platform, tr = (value) => value) {
  const machine = ip + ':' + port
  if (error.message === 'HTTP 403')
    return tr('Mã mời đã hết hiệu lực. Hãy sao chép mã mới từ máy giữ phòng.')
  if (['EACCES', 'EPERM'].includes(error.code) && platform === 'darwin')
    return tr('macOS chưa cho BuildRelay truy cập mạng nội bộ. Vào Cài đặt hệ thống → Quyền riêng tư & Bảo mật → Mạng cục bộ.')
  if (/CERT|SELF_SIGNED|VERIFY_LEAF|ALTNAME/.test(error.code || ''))
    return tr('Không xác thực được máy giữ phòng. Hãy sao chép mã mời mới từ đúng máy.')
  if (error.code === 'ECONNREFUSED')
    return (
      tr('Máy giữ phòng không nhận kết nối tại ') +
      machine +
      tr('. Mở BuildRelay và kiểm tra phòng đang hoạt động.')
    )
  return (
    tr('Không kết nối được đến ') +
    machine +
    tr('. Kiểm tra hai máy cùng mạng, quyền Mạng cục bộ trên Mac và tường lửa máy giữ phòng.')
  )
}
function create() {
  const keys = selfsigned.generate(
    [{ name: 'commonName', value: 'buildrelay.local' }],
    {
      keySize: 2048,
      algorithm: 'sha256',
      days: 730,
      extensions: [
        { name: 'basicConstraints', cA: true },
        {
          name: 'subjectAltName',
          altNames: [{ type: 2, value: 'buildrelay.local' }],
        },
      ],
    },
  )
  return {
    id: crypto.randomUUID(),
    token: crypto.randomBytes(32).toString('hex'),
    cert: keys.cert,
    key: keys.private,
  }
}
function invite(room, ip) {
  if (!allowed(ip)) throw Error('LAN IPv4 only')
  return (
    'BR1.' +
    Buffer.from(JSON.stringify([ip, room.id, room.token, room.cert])).toString(
      'base64url',
    )
  )
}
function parse(code) {
  if (!code.startsWith('BR1.') || code.length > 5000)
    throw Error('Invalid code')
  const [ip, id, token, cert] = JSON.parse(
    Buffer.from(code.slice(4), 'base64url'),
  )
  if (
    !allowed(ip) ||
    !/^[a-f0-9-]{36}$/.test(id) ||
    !/^[a-f0-9]{64}$/.test(token) ||
    typeof cert !== 'string' ||
    !cert.startsWith('-----BEGIN CERTIFICATE-----')
  )
    throw Error('Invalid code')
  return { ip, id, token, cert }
}
const types = [
  'project',
  'task',
  'note',
  'build',
  'job',
  'chat',
  'channel',
  'ability',
  'pipeline',
  'wire',
  'feature',
  'memory',
  'session',
]
function roomState(initial, save) {
  let rows = initial,
    etag = crypto.randomUUID()
  const peers = new Map()
  return ({ device, item, known }) => {
    if (
      !device ||
      !valid(device.id) ||
      !['darwin', 'win32'].includes(device.os) ||
      typeof device.name !== 'string' ||
      !Array.isArray(device.agents)
    )
      throw Error('Invalid device')
    if (item) {
      const prev = rows.find((r) => r.id === item.id)
      if (
        !valid(item.id) ||
        !types.includes(item.type) ||
        JSON.stringify(item).length >= 16000 ||
        (item.type !== 'project' &&
          !rows.some(
            (p) => p.type === 'project' && p.id === item.project && !p.deleted,
          )) ||
        (prev &&
          (prev.type !== item.type ||
            prev.project !== item.project ||
            prev.deleted)) ||
        (prev?.revision || 0) + 1 !== item.revision
      )
        throw Error('409')
      const next = [item, ...rows.filter((r) => r.id !== item.id)]
      save(next)
      rows = next
      etag = crypto.randomUUID()
    }
    peers.set(device.id, {
      id: device.id,
      os: device.os,
      name: device.name.slice(0, 48),
      iphoneDebug: device.os === 'darwin' && device.iphoneDebug === true,
      version: String(device.version).slice(0, 20),
      ...(typeof device.downloadedVersion === 'string'
        ? { downloadedVersion: device.downloadedVersion.slice(0,20) } : {}),
      receiverEpochs: Object.fromEntries(Object.entries(device.receiverEpochs || {})
        .filter(([k,v]) => k.length <= 48 && Number.isSafeInteger(v) && v > 0)
        .slice(0,100)),
      codexProjects: Array.isArray(device.codexProjects)
        ? device.codexProjects
            .filter((v) => typeof v === 'string' && v.length <= 48)
            .slice(0, 100)
        : [],
      reports: Array.isArray(device.reports)
        ? device.reports
            .filter((v) => typeof v === 'string' && v.length <= 48)
            .slice(0, 100)
        : [],
      agents: device.agents
        .filter((a) => typeof a === 'string')
        .slice(0, 12)
        .map((a) => a.slice(0, 48)),
      time: Date.now(),
    })
    for (const [id, p] of peers)
      if (Date.now() - p.time > 86400000) peers.delete(id)
    return {
      devices: [...peers.values()].map((p) => ({
        ...p,
        age: Date.now() - p.time,
      })),
      etag,
      result: known === etag ? null : rows,
    }
  }
}
const valid = (id) => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)
async function listen(room, ip, state, number = port) {
  if (!allowed(ip)) throw Error('Invalid interface')
  const server = https.createServer(
    {
      key: room.key,
      cert: room.cert,
      minVersion: 'TLSv1.2',
      requestTimeout: 8000,
      headersTimeout: 6000,
    },
    async (req, res) => {
      const auth = Buffer.from(req.headers.authorization || '')
      const expected = Buffer.from('Bearer ' + room.token)
      if (
        req.method !== 'POST' ||
        req.url !== '/sync' ||
        !allowed(req.socket.remoteAddress) ||
        auth.length !== expected.length ||
        !crypto.timingSafeEqual(auth, expected)
      ) {
        res.writeHead(403)
        res.end()
        return
      }
      try {
        let data = ''
        req.setEncoding('utf8')
        for await (const part of req) {
          data += part
          if (data.length > 20000) throw Error()
        }
        const result = state(JSON.parse(data))
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(result))
      } catch (e) {
        res.writeHead(e.message === '409' ? 409 : 400)
        res.end()
      }
    },
  )
  server.maxConnections = 64
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(number, ip, resolve)
  })
  return server
}
function exchange(room, query, number = port, deadline = 5500) {
  if (!allowed(room.ip)) throw Error('Forbidden IP')
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        host: room.ip,
        port: number,
        method: 'POST',
        path: '/sync',
        agent: false,
        servername: 'buildrelay.local',
        ca: room.cert,
        rejectUnauthorized: true,
        headers: { authorization: 'Bearer ' + room.token },
        signal: AbortSignal.timeout(deadline),
      },
      (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (s) => {
          body += s
          if (body.length > 32000000) res.destroy(Error('Too large'))
        })
        res.on('error', reject)
        res.on('aborted', () => reject(Error('Response interrupted')))
        res.on('end', () => {
          try {
            if (res.statusCode !== 200) throw Error('HTTP ' + res.statusCode)
            resolve(JSON.parse(body))
          } catch (e) {
            reject(e)
          }
        })
      },
    )
    req.on('error', reject)
    req.end(JSON.stringify(query))
  })
}
module.exports = {
  create,
  addresses,
  interfaces,
  joinError,
  invite,
  parse,
  roomState,
  listen,
  exchange,
}
