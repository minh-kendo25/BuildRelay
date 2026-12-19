const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const lan = require('../lan.cjs')
const device = (name, os = 'darwin') => ({
  id: randomUUID(),
  name,
  os,
  agents: [],
  version: '0.9.0',
})
test('three LAN clients see each other, revisions, and independent device IDs over TLS', async (t) => {
  const a = device('PC', 'win32'),
    b = device('Mac'),
    c = device('Mac')
  const room = lan.create()
  const ip = '127.0.0.1'
  const invitation = lan.invite(room, ip)
  const client = lan.parse(invitation)
  assert.equal(client.key, undefined)
  assert.throws(() => lan.invite(room, '8.8.8.8'))
  assert.throws(() => lan.parse('bad code'))
  let stored
  const state = lan.roomState([], (rows) => {
    stored = rows
  })
  const server = await lan.listen(room, ip, state, 0)
  t.after(() => server.close())
  const send = (device, item, known, config = client) =>
    lan.exchange(config, { device, item, known }, server.address().port)
  const project = {
    id: randomUUID(),
    type: 'project',
    revision: 1,
    name: 'Không ghép',
  }
  await send(a, project)
  const { etag, result } = await send(b)
  assert.deepEqual(result, [project])
  const peers = await send(c, null, etag)
  assert.equal(peers.result, null)
  assert.equal(peers.devices.length, 3)
  assert.equal(new Set(peers.devices.map((d) => d.id)).size, 3)
  const chat = {
    id: randomUUID(),
    project: project.id,
    deviceId: b.id,
    revision: 1,
    type: 'chat',
    name: 'Hello',
  }
  await send(a, chat)
  assert.equal((await send(b, null, etag)).result[0].deviceId, b.id)
  await assert.rejects(send(c, chat), /409/)
  await assert.rejects(
    send(c, { ...chat, revision: 2, project: randomUUID() }),
    /409/,
  )
  await assert.rejects(
    send(c, null, null, { ...client, token: '0'.repeat(64) }),
    /403/,
  )
  await assert.rejects(
    send(c, null, null, { ...client, cert: lan.create().cert }),
  )
  assert.equal(stored.length, 2)
})
test('device compatibility and presence do not affect the selected Google workspace', async () => {
  const { build } = require('esbuild')
  const local = device('My PC', 'win32'),
    other = device('Mac')
  let changed,
    writes = 0
  const rows = new Map()
  const snapshot = () =>
    changed({
      metadata: {},
      docs: [...rows].map(([id, data]) => ({
        id,
        exists: () => true,
        data: () => data,
      })),
    })
  const refresh = async () =>
    new Promise((resolve) => setTimeout(resolve, 1600))
  globalThis.relay = {
    init: async () => ({ device: local, mode: 'cloud', config: {} }),
    deviceInfo: async () => local,
    cloudReady: async () => ({ folders: {}, local: [], preview: [] }),
  }
  globalThis.deviceTest = {
    listen: (g, opts, fn) => {
      changed = fn
    },
    save: (_, fn) =>
      fn({
        get: async (id) => ({
          id,
          exists: () => rows.has(id),
          data: () => rows.get(id),
        }),
        set: (id, data) => {
          rows.set(id, data)
          writes++
          snapshot()
        },
      }),
  }
  const result = await build({
    entryPoints: ['src/store.js'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
    plugins: [
      {
        name: 'offline',
        setup(b) {
          b.onResolve({ filter: /^firebase\// }, (args) => ({
            path: args.path,
            namespace: 'mock',
          }))
          b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
            contents: `
 export const initializeApp=()=>({}),getFirestore=()=>({}),collection=()=>({}),doc=(_,id)=>id,onSnapshot=globalThis.deviceTest.listen,runTransaction=globalThis.deviceTest.save,indexedDBLocalPersistence={},GoogleAuthProvider={},signInWithCredential=()=>{},signOut=()=>{},initializeAuth=()=>({authStateReady:async()=>{},currentUser:{uid:'a'}})
 `,
          }))
        },
      },
    ],
  })
  const db = await import(
    'data:text/javascript;base64,' +
      Buffer.from(result.outputFiles[0].contents).toString('base64')
  )
  await db.start(() => {})
  snapshot()
  await refresh()
  assert.equal(writes, 1)
  const probe = {
    ...other,
    type: 'device',
    time: Date.now(),
    probe: Date.now(),
  }
  rows.set(other.id, { revision: 1, payload: JSON.stringify(probe) })
  snapshot()
  await refresh()
  snapshot()
  await refresh()
  assert.equal(writes, 2)
  assert.equal(db.devices.length, 2)
  assert.equal(db.rows.length, 0)
  assert.ok(!db.addressed({ deviceId: other.id }))
  assert.ok(db.addressed({ deviceId: local.id }))
  assert.ok(db.addressed({}))
  await db.announce(true)
  assert.equal(await db.announce(true), 'cooldown')
  assert.equal(writes, 3)
  const clock = Date.now
  const interval = globalThis.setInterval
  let close
  try {
    globalThis.window = { addEventListener() {} }
    globalThis.setInterval = () => {}
    globalThis.relay.onDeviceClosing = (fn) => { close = fn }
    db.watchPresence()
    const now = clock()
    rows.set(other.id, {
      revision: 2,
      payload: JSON.stringify({ ...probe, presence: 1, probe: 0 }),
    })
    snapshot()
    Date.now = () => now + 600000
    await db.announce()
    await db.announce()
    assert.equal(writes, 4)
    assert.equal(JSON.parse(rows.get(local.id).payload).probe, 0)
    await close()
    await db.announce(true)
    assert.equal(writes, 5)
    assert.equal(JSON.parse(rows.get(local.id).payload).offline, true)
  } finally {
    Date.now = clock
    globalThis.setInterval = interval
    delete globalThis.window
  }
  delete globalThis.relay
  delete globalThis.deviceTest
})

test('physical Wi-Fi precedes virtual adapters and join failures identify their cause', () => {
  const entry = (address) => ({ family: 'IPv4', internal: false, address })
  const list = lan.interfaces({
    'vEthernet (WSL)': [entry('172.22.144.1')],
    'VMware Network Adapter': [entry('192.168.67.1')],
    'Wi-Fi': [entry('192.168.1.219')],
  })
  assert.equal(list[0].name, 'Wi-Fi')
  assert.match(lan.joinError(Error('HTTP 403'), list[0].ip, 'darwin'), /mã mới/)
  assert.match(
    lan.joinError({ code: 'EPERM' }, list[0].ip, 'darwin'),
    /Mạng cục bộ/,
  )
  assert.match(
    lan.joinError({ code: 'ABORT_ERR' }, list[0].ip, 'darwin'),
    /192.168.1.219:45861/,
  )
})

test('green dots survive idle cloud sessions, expire on loss and respect LAN timing', async () => {
  const { deviceOnline, heartbeatDue, heartbeat, expiry } = await import(
    '../src/device-state.mjs'
  )
  const now = 2000000,
    self = { id: 'self' },
    peer = { id: 'mac', time: now, presence: 1 }
  const db = { env: { mode: 'cloud', device: self }, status: 'Đã đồng bộ' }
  assert.equal(deviceOnline(db, peer, now + heartbeat), true)
  assert.equal(deviceOnline(db, peer, now + expiry), false)
  assert.equal(deviceOnline(db, { ...peer, offline: true }, now), false)
  assert.equal(
    deviceOnline(db, { ...peer, presence: undefined }, now + 61000),
    false,
  )
  assert.equal(heartbeatDue([self], self.id, now, now + heartbeat), false)
  assert.equal(
    heartbeatDue([self, peer], self.id, now, now + heartbeat - 1),
    false,
  )
  assert.equal(heartbeatDue([self, peer], self.id, now, now + heartbeat), true)
  assert.equal(heartbeatDue([self, peer], self.id, now, now + expiry), false)
  db.status = 'Chờ đồng bộ'
  assert.equal(deviceOnline(db, self, now), false)
  assert.equal(deviceOnline(db, peer, now), false)
  db.status = 'Đã đồng bộ'
  db.env.mode = 'lan'
  assert.equal(deviceOnline(db, peer, now + 10000), true)
  assert.equal(deviceOnline(db, peer, now + 10500), false)
})
