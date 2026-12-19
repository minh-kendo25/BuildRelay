const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  receiver,
  report,
  command,
  environment,
  checkLimit,
  failures,
} = require('../runner.cjs')
const project = 'p',
  scope = 'cloud',
  device = { id: 'mac', os: process.platform },
  key = JSON.stringify([scope, project, 'iOS'])
const row = {
  type: 'chat',
  project,
  agent: 'Codex',
  platform: 'iOS',
  os: device.os,
  deviceId: device.id,
  id: 'question',
  threadId: 'thread',
  senderId: 'win',
  receivedAt: 13,
  sent: 12,
  time: 12,
  revision: 2,
  name: 'Report',
  state: 'ready',
}
function store(r = row) {
  return {
    scope,
    env: {
      device,
      shared: [project],
      writable: [project],
      autoReports: { [key]: { since: 11 } },
    },
    rows: [r],
    status: 'Đã đồng bộ',
    async save(item) {
      assert.equal(item.revision, this.rows[0].revision)
      return (this.rows[0] = { ...item, revision: item.revision + 1 })
    },
  }
}
test('targeted unpaired messages and approved inspection only', async () => {
  const { eligible } = await import('../src/auto.mjs'),
    db = store()
  assert.ok(eligible(db, row))
  for (const p of [
    { sent: 1 },
    { deviceId: 'x' },
    { deviceId: null },
    { agent: 'Claude Code' },
    { platform: 'Android' },
    { project: 'x' },
    { senderId: 'mac' },
    { threadId: null },
    { receivedAt: null },
  ])
    assert.ok(!eligible(db, { ...row, ...p }))
  const job = {
    ...row,
    type: 'job',
    approvedAt: 12,
    index: 0,
    steps: [{ agent: 'Codex', role: 'inspect' }],
  }
  assert.ok(eligible(db, job))
  for (const p of [
    { approvedAt: 0 },
    { state: 'pending' },
    { steps: [{ agent: 'Codex', role: 'work' }] },
  ])
    assert.ok(!eligible(db, { ...job, ...p }))
  db.rows.push({ ...row, type: 'channel' })
  assert.ok(!eligible(db, row))
  db.env.writable = []
  assert.ok(!eligible(db, job))
})
test('claim once, do not leak another project or overwrite cancellation', async () => {
  const { scheduler } = await import('../src/auto.mjs')
  for (const cancel of [false, true]) {
    const db = store()
    db.rows.push({ ...row, type: 'task', name: 'private', project: 'other' })
    let calls = 0
    const worker = scheduler(
      db,
      {
        runReport: async (k, r, input) => {
          calls++
          assert.equal(k, key)
          assert.doesNotMatch(input, /private/)
          assert.equal(r.state, 'running')
          if (cancel) await db.save({ ...r, state: 'cancelled' })
          return { ok: true, answer: 'OK' }
        },
      },
      () => {},
    )
    await Promise.all([worker.tick(), worker.tick()])
    await worker.tick()
    assert.equal(calls, 1)
    assert.equal(db.rows[0].answer, cancel ? undefined : 'OK')
    assert.equal(db.rows[0].state, cancel ? 'cancelled' : 'done')
  }
})
test('approved analysis fails visibly and is not retried on quota refusal', async () => {
  const { scheduler } = await import('../src/auto.mjs')
  const db = store({
    ...row,
    type: 'job',
    approvedAt: 12,
    index: 0,
    steps: [{ agent: 'Codex', role: 'inspect' }],
  })
  const worker = scheduler(
    db,
    { runReport: async () => ({ ok: false, answer: failures.limit }) },
    () => {},
  )
  await worker.tick()
  await worker.tick()
  assert.equal(db.rows[0].state, 'failed')
  assert.equal(db.rows[0].steps[0].result, failures.limit)
})
test('local opt-in bound to Git folder, project and device, revocable', async () => {
  const settings = {
    folders: { [key]: process.cwd() },
    deviceId: 'mac',
    grants: { p: true },
    shared: ['p'],
  }
  let consent = false,
    n = 0
  const worker = receiver({
    settings,
    scope: () => scope,
    ask: async () => consent,
    save() {},
    find: () => '/test/codex',
    invoke: async (exe, folder, request, opts) => {
      assert.equal(opts.shell, false)
      n++
      return { ok: true, answer: 'OK' }
    },
  })
  const msg = { ...row, state: 'running' }
  await worker.toggle(key, true, 'Test', row.id)
  assert.deepEqual(worker.active(), {})
  consent = true
  await worker.toggle(key, true, 'Test', row.id)
  assert.ok((await worker.run(key, msg, '')).ok)
  for (const patch of [
    { deviceId: 'other' },
    { id: 'old' },
    { project: 'wrong' },
    { platform: 'Android' },
  ])
    assert.ok(!(await worker.run(key, { ...msg, ...patch }, '')).ok)
  worker.revoke(project)
  assert.ok(!(await worker.run(key, msg, '')).ok)
  assert.equal(n, 1)
})
test('read only, no API credentials or inference with unknown quota', async () => {
  const env = environment({
    OPENAI_API_KEY: 'x',
    CODEX_API_KEY: 'x',
    GH_TOKEN: 'x',
  })
  assert.ok(!env.OPENAI_API_KEY && !env.CODEX_API_KEY && !env.GH_TOKEN)
  for (const flag of [
    'read-only',
    'shell_tool',
    'forced_login_method="chatgpt"',
  ])
    assert.ok(command().includes(flag))
  assert.equal(checkLimit({}), 'unknown')
  assert.equal(
    checkLimit({
      rateLimits: {
        primary: { usedPercent: 5 },
        secondary: { usedPercent: 95 },
      },
    }),
    'limit',
  )
  for (const reason of ['limit', 'unknown', 'login'])
    assert.deepEqual(
      await report(
        'fake',
        'folder',
        {},
        {},
        () => assert.fail('unexpected inference'),
        async () => reason,
      ),
      { ok: false, answer: failures[reason] },
    )
})
test('fixed Git queries and redacted answer', async () => {
  let seen = ''
  const exec = (exe, args) => {
    if (exe === 'git') {
      assert.ok(args.includes('repo'))
      return Promise.resolve({ stdout: 'main' })
    }
    assert.ok(!args.includes('untrusted'))
    const p = Promise.resolve({ stdout: 'Check token=supersecret' })
    p.child = {
      stdin: {
        on() {},
        end(v) {
          seen = v
        },
      },
    }
    return p
  }
  const result = await report(
    'codex',
    'repo',
    { question: 'untrusted' },
    {},
    exec,
    async () => 'ok',
  )
  assert.match(seen, /untrusted/)
  assert.doesNotMatch(result.answer, /supersecret/)
})
