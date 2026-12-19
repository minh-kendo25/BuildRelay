import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  readFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { prepare } from '../src/actions.mjs'
import {
  queueChat,
  chatInbox,
  totals,
  assign,
  runnable,
} from '../src/studio-model.mjs'
import { plan, redact, createBuilder } from '../builder.cjs'
import { verify, stage } from '../updates.cjs'
import { allowed, sender } from '../push.cjs'
const id = randomUUID(),
  sessionId = randomUUID(),
  messageId = randomUUID()
const item = {
  ...queueChat(id, 'Codex', 'win32', 'Android', ' Tiến độ? '),
  revision: 1,
  id: messageId,
}
const project = { id, type: 'project' }
test('two named conversations on one Mac isolate history, receipt and claims', () => {
  const mac = randomUUID(),
    senderId = randomUUID()
  const row = {
    ...item,
    deviceId: mac,
    senderId,
    os: 'darwin',
    platform: 'iOS',
    threadId: sessionId,
  }
  const read = (records, session, device = mac) =>
    chatInbox(records, id, 'darwin', 'Codex', 'iOS', session, device)
  assert.equal(read([row], sessionId).next, null)
  const delivered = { ...row, revision: 2, receivedAt: Date.now() }
  const past = {
    ...delivered,
    id: randomUUID(),
    state: 'done',
    answer: 'ok',
    sent: row.sent - 1,
  }
  const records = [
    delivered,
    past,
    { ...past, threadId: randomUUID() },
    { ...past, senderId: randomUUID() },
  ]
  assert.equal(read(records).next, null)
  assert.equal(read(records, randomUUID()).next, null)
  assert.equal(read(records, sessionId, randomUUID()).next, null)
  assert.equal(read(records, sessionId).history.length, 1)
  assert.equal(read(records, sessionId).next.messageId, messageId)
  const claim = (session) =>
    prepare(
      [project, delivered],
      id,
      'claim_chat',
      { ...data, platform: 'iOS', revision: 2, sessionId: session },
      randomUUID(),
      'darwin',
      mac,
    ).item
  assert.throws(() => claim(randomUUID()))
  assert.equal(claim(sessionId).state, 'running')
})
const data = {
  projectId: id,
  sessionId,
  messageId,
  revision: 1,
  agent: 'Codex',
  platform: 'Android',
}
test('chat isolation, cancellation, competing claims, reply and actual usage', () => {
  const next = (p = id, os = 'win32', agent = 'Codex', platform = 'Android') =>
    chatInbox([item], p, os, agent, platform).next
  assert.equal(next().text, 'Tiến độ?')
  assert.equal(next('other'), null)
  assert.equal(next(id, 'darwin'), null)
  assert.equal(next(id, 'win32', 'Claude Code'), null)
  assert.equal(next(id, 'win32', 'Codex', 'iOS'), null)
  const apply = (row, action, input) =>
    prepare([project, row], id, action, input, randomUUID(), 'win32').item
  const claim = { ...apply(item, 'claim_chat', data), revision: 2 }
  assert.throws(() => apply(claim, 'claim_chat', data))
  const reply = {
    ...data,
    revision: 2,
    answer: 'OK',
    usage: { input: 108, output: 40, usd: 0.003 },
  }
  for (const patch of [
    { sessionId: randomUUID() },
    { platform: 'iOS' },
    { revision: 1 },
    { usage: { input: -1, output: 0 } },
    { projectId: randomUUID() },
  ])
    assert.throws(() => apply(claim, 'reply_chat', { ...reply, ...patch }))
  assert.throws(() =>
    apply({ ...claim, state: 'cancelled' }, 'reply_chat', reply),
  )
  const done = apply(claim, 'reply_chat', reply)
  assert.deepEqual(
    totals(
      [done, { ...done, usage: undefined }, { ...done, project: 'x' }],
      id,
    )[0],
    {
      agent: 'Codex',
      turns: 2,
      input: 108,
      output: 40,
      missing: 1,
      cost: 0.003,
      unpriced: 1,
    },
  )
})
test('automatic assignment respects capabilities and active sessions', () => {
  assert.deepEqual(
    assign([], id, 'Android', 'win32', ['work', 'review', 'test']),
    ['Codex', 'Claude Code', 'Antigravity'],
  )
  const session = {
    project: id,
    os: 'win32',
    type: 'session',
    agent: 'Codex',
    state: 'working',
    reported: Date.now(),
  }
  assert.notEqual(
    assign([session], id, 'Android', 'win32', ['work'])[0],
    'Codex',
  )
  assert.deepEqual(
    assign([session], id, 'Android', 'win32', ['work'], { Codex: ['work'] }),
    ['Codex'],
  )
  assert.throws(() => assign([], id, 'Android', 'win32', ['test'], {}))
})
test('single use ticket bound to project, OS, platform and output', () => {
  const ticket = {
    id: randomUUID(),
    project: id,
    platform: 'Android',
    kind: 'APK',
    os: 'win32',
    expires: 200,
  }
  const run = { ...ticket, type: 'pipeline', state: 'ready' }
  assert.ok(runnable(ticket, run, 199))
  assert.ok(!runnable(ticket, run, 200))
  for (const change of [
    { project: 'other' },
    { kind: 'IPA' },
    { os: 'darwin' },
    { id: 'x' },
    { state: 'running' },
    { deleted: true },
  ])
    assert.ok(!runnable(ticket, { ...run, ...change }, 100))
  assert.deepEqual(plan('APK', 'win32')[0][1].slice(-4), [
    '--offline',
    '--no-daemon',
    '--console=plain',
    ':app:assembleDebug',
  ])
  assert.equal(plan('AAB', 'darwin')[0][1].at(-1), ':app:bundleRelease')
  assert.throws(() => plan('IPA', 'win32', 'App', 'out'))
  assert.throws(() => plan('IPA', 'darwin', '-bad', 'out'))
  assert.equal(
    plan('IPA', 'darwin', 'Mobile App', 'out')[1][1][0],
    '-exportArchive',
  )
  assert.throws(() => plan('shell', 'darwin'))
  assert.equal(redact('Authorization: Bearer hidden'), '[đã ẩn]')
  assert.equal(redact('API_KEY=whatever'), '[đã ẩn]')
})
test('local fixture produces a verified artifact and streams only new log entries', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'relay-fixture-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const log = path.join(dir, 'test.log')
  writeFileSync(log, 'before\n')
  const key = JSON.stringify(['local', id, 'Android'])
  const builder = createBuilder(
    {
      showMessageBox: async () => ({ response: 1 }),
      showOpenDialog: async () => ({ filePaths: [log] }),
    },
    { folders: { [key]: dir } },
  )
  t.after(() => builder.reset())
  const ticket = await builder.arm('local', id, 'LOG', '', 'Android')
  await assert.rejects(builder.start(ticket.id, 'other'))
  await builder.start(ticket.id, 'local')
  await assert.rejects(builder.start(ticket.id, 'local'))
  writeFileSync(log, 'line 2\npassword=hidden\n', { flag: 'a' })
  await wait(1300)
  assert.equal(builder.status(ticket.id).log, 'line 2\n[đã ẩn]\n')
  builder.stop(ticket.id)
  assert.equal(builder.status(ticket.id).state, 'cancelled')
  const android = path.join(dir, 'app', 'build', 'outputs', 'apk', 'debug')
  mkdirSync(android, { recursive: true })
  const windows = process.platform === 'win32'
  writeFileSync(
    path.join(dir, windows ? 'gradlew.bat' : 'gradlew'),
    windows
      ? '@echo off\r\necho OK>app\\build\\outputs\\apk\\debug\\test.apk\r\n'
      : '#!/bin/sh\necho OK > app/build/outputs/apk/debug/test.apk\n',
    { mode: 0o700 },
  )
  const job = await builder.arm('local', id, 'APK')
  await builder.start(job.id, 'local')
  for (let i = 0; i < 60 && builder.status(job.id).state === 'running'; i++)
    await wait(100)
  assert.equal(builder.status(job.id).state, 'done', builder.status(job.id).log)
  assert.equal(
    readFileSync(path.join(android, 'test.apk'), 'utf8').trim(),
    'OK',
  )
})
test('VAPID stays local and delivery rejects unrelated hosts', async () => {
  const data = {}
  const s = sender(
    {
      isEncryptionAvailable: () => true,
      encryptString: (text) => Buffer.from(text),
    },
    (key) => data[key],
    (k, v) => (data[k] = v),
  )
  const publicKey = s.key(id, true)
  assert.equal(publicKey.length, 87)
  assert.equal(s.key(id), publicKey)
  assert.equal(s.key('other'), null)
  assert.ok(allowed('https://web.push.apple.com/a'))
  for (const site of [
    'https://fcm.googleapis.com.evil.invalid/a',
    'http://web.push.apple.com/',
    'https://localhost/',
    'https://fcm.googleapis.com@127.0.0.1',
  ])
    assert.ok(!allowed(site))
  s.key(id, false)
  assert.equal(s.key(id), null)
})
test('updater rejects modified files and a substituted repository before downloading', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'relay-update-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = path.join(dir, 'example.exe')
  writeFileSync(file, 'test')
  const asset = {
    name: 'BuildRelay-Windows-x64.exe',
    size: 4,
    digest: 'sha256:' + createHash('sha256').update('test').digest('hex'),
  }
  assert.ok(verify(file, asset))
  writeFileSync(file, 'edit')
  assert.ok(!verify(file, asset))
  await assert.rejects(
    stage(dir, { asset, tag: 'v1.0.0', url: 'https://example.org/' }),
  )
})

test('staging verifies real bytes and reuses the matching download without running it', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'relay-download-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const bytes = Buffer.from('Offline release fixture')
  const asset = {
    name: 'BuildRelay-Windows-x64.exe',
    size: bytes.length,
    digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'),
  }
  const tag = 'v1.2.3'
  const release = {
    asset,
    tag,
    url:
      'https://github.com/minh-kendo25/BuildRelay/releases/download/' +
      tag +
      '/' +
      asset.name,
  }
  let downloads = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    downloads++
    return { url, ok: true, status: 200, body: [bytes.subarray(0, 4), bytes.subarray(4)] }
  })
  const { file } = await stage(dir, release)
  assert.equal(readFileSync(file).toString(), bytes.toString())
  await stage(dir, release)
  assert.equal(downloads, 1)
  await assert.rejects(
    stage(dir, {
      ...release,
      asset: { ...asset, digest: 'sha256:' + '0'.repeat(64) },
    }),
  )
  assert.ok(verify(file, asset))
})
test('phone subscription can be created and revoked against an isolated user, no push is sent', async (t) => {
  const { build } = await import('esbuild')
  const uid = randomUUID()
  const memory = new Map()
  const key = {
    type: 'pushkey',
    id: randomUUID(),
    publicKey: 'B'.repeat(87),
    project: id,
  }
  const context = () => ({ owner: uid, online: true, rows: [key] })
  memory.set(key.id, { revision: 1, payload: JSON.stringify(key) })
  const button = {}
  const subscription = {
    toJSON: () => ({ endpoint: 'https://example.invalid' }),
    unsubscribe: t.mock.fn(async () => true),
  }
  const registration = {
    pushManager: {
      subscribe: async (opts) => {
        assert.equal(opts.applicationServerKey.length, 65)
        return subscription
      },
      getSubscription: async () => null,
    },
  }
  const store = {}
  const bundle = await build({
    entryPoints: ['mobile/phone.js'],
    bundle: true,
    format: 'iife',
    globalName: 'Phone',
    write: false,
    plugins: [
      {
        name: 'mock-firestore',
        setup(b) {
          b.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
            path: 'fake',
            namespace: 'mock',
          }))
          b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
            contents:
              'export const doc=(db,users,owner,items,id)=>db.path(owner,id),runTransaction=(db,fn)=>fn(db)',
          }))
        },
      },
    ],
  })
  const sandbox = {
    window: { PushManager: {}, Notification: {} },
    document: { querySelector: () => button },
    navigator: {
      serviceWorker: {
        register: async () => registration,
        ready: Promise.resolve(registration),
      },
    },
    localStorage: store,
    Notification: { requestPermission: async () => 'granted' },
    atob,
    crypto: globalThis.crypto,
  }
  const { runInNewContext } = await import('node:vm')
  runInNewContext(bundle.outputFiles[0].text, sandbox)
  const db = {
    path: (owner, id) => {
      assert.equal(owner, uid)
      return id
    },
    get: async (id) => ({
      id,
      exists: () => memory.has(id),
      data: () => memory.get(id),
    }),
    set: (id, data) => memory.set(id, data),
  }
  const stop = sandbox.Phone.enablePhone(db, context, () => {})
  await button.onclick()
  const subId = store.pushId
  assert.ok(subId)
  assert.equal(JSON.parse(memory.get(subId).payload).project, id)
  registration.pushManager.getSubscription = async () => subscription
  await stop()
  assert.equal(subscription.unsubscribe.mock.callCount(), 1)
  assert.equal(JSON.parse(memory.get(subId).payload).subscription, null)
  assert.equal(memory.get(subId).revision, 2)
  assert.equal(store.pushId, undefined)
})
