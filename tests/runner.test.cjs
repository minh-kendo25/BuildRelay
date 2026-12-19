const { test } = require('node:test')
test('Codex setup scopes one MCP, reuses it and preserves other configs', async () => {
  const { registerCodex } = require('../runner.cjs')
  const servers = []
  const cfg = {
    id: require('node:crypto').randomUUID(),
    exe: 'codex',
    command: 'Build Relay.exe',
    bridge: 'bridge',
    snapshot: 'shared',
    electron: true,
  }
  let writes = 0
  const exec = async (exe, args, opts) => {
    assert.equal(exe, cfg.exe)
    assert.equal(opts.env.OPENAI_API_KEY, undefined)
    if (args[1] === 'list') return { stdout: JSON.stringify(servers) }
    writes++
    assert.deepEqual(args.slice(3), [
      '--env',
      'ELECTRON_RUN_AS_NODE=1',
      '--',
      cfg.command,
      'bridge',
      'shared',
      cfg.id,
    ])
    servers.push({
      name: args[2],
      enabled: true,
      transport: {
        type: 'stdio',
        command: cfg.command,
        args: args.slice(7),
        env: { ELECTRON_RUN_AS_NODE: '1' },
      },
    })
    return { stdout: '' }
  }
  assert.ok((await registerCodex(cfg, exec)).ok)
  assert.ok((await registerCodex(cfg, exec)).ok)
  servers[0].enabled = false
  assert.ok((await registerCodex(cfg, exec)).error)
  assert.equal(writes, 1)
})
const assert = require('node:assert/strict')
const {
  receiver,
  report,
  command,
  compatibleCommand,
  environment,
  checkLimit,
  failures,
  macExecutable,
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
test('macOS resolves bundled ChatGPT and Codex CLIs even without Terminal PATH', () => {
  const home = '/Users/Test User'
  const nested =
    'Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex'
  const paths = new Set()
  const lookup = (options = {}) =>
    macExecutable({
      home,
      envPath: '',
      usable: (file) => paths.has(file),
      ...options,
    })
  for (const dir of ['/Applications', home + '/Applications']) {
    for (const name of ['ChatGPT.app', 'Codex.app']) {
      const app = dir + '/' + name
      const wrapped = app + '/Contents/Resources/codex'
      const binary = app + '/' + nested
      paths.clear()
      paths.add(app + '/Contents/MacOS/ChatGPT')
      assert.equal(lookup(), undefined)
      paths.add(wrapped)
      assert.equal(lookup(), wrapped)
      paths.add(binary)
      assert.equal(lookup(), binary)
      assert.equal(lookup({ approved: wrapped }), wrapped)
      paths.delete(wrapped)
      assert.equal(lookup({ approved: wrapped }), undefined)
    }
  }
  paths.clear()
  paths.add(home + '/.local/bin/codex')
  assert.equal(lookup(), home + '/.local/bin/codex')
  assert.equal(lookup({ selected: 'relative/codex' }), undefined)
  assert.equal(lookup({ selected: '/bin/sh' }), undefined)
  assert.equal(
    lookup({ selected: home + '/.local/bin/codex' }),
    home + '/.local/bin/codex',
  )
})
test('manual Mac selection requires consent and never redirects after approval', async () => {
  const bundle = '/Other Apps/ChatGPT.app'
  const cli = bundle + '/Contents/Resources/codex'
  const files = new Set([cli])
  const settings = {
    folders: { [key]: process.cwd() },
    deviceId: 'mac',
    grants: { p: true },
    shared: ['p'],
  }
  let choice,
    consent = false,
    runs = 0
  const worker = receiver({
    settings,
    scope: () => scope,
    save() {},
    find: (options) =>
      macExecutable({
        home: '/Users/test',
        envPath: '',
        usable: (file) => files.has(file),
        ...options,
      }),
    pickCLI: async () => choice,
    ask: async (detail) => {
      assert.ok(detail.includes(cli))
      return consent
    },
    invoke: async (exe) => {
      assert.equal(exe, cli)
      runs++
      return { ok: true }
    },
  })
  const enable = () => worker.toggle(key, true, 'Test', row.id)
  await enable()
  assert.deepEqual(worker.active(), {})
  choice = '/bin/sh'
  assert.equal((await enable()).error, failures.invalidCLI)
  choice = bundle
  await enable()
  assert.deepEqual(worker.active(), {})
  consent = true
  await enable()
  assert.equal(worker.active()[key].include, row.id)
  const msg = { ...row, state: 'running' }
  assert.ok((await worker.run(key, msg, '')).ok)
  files.delete(cli)
  files.add('/Applications/ChatGPT.app/Contents/Resources/codex')
  assert.equal((await worker.run(key, msg, '')).answer, failures.missing)
  assert.equal(runs, 1)
})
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
test('BR-111 checks older CLI flags without submitting a prompt or retrying inference', async () => {
  const calls = []
  const legacy = async (exe, args) => {
    calls.push(args)
    assert.ok(!args.includes('-'))
    if (args.includes('--no-subagents'))
      throw Object.assign(new Error('unsupported'), {
        stderr: "unexpected argument '--no-subagents'",
      })
    if (args[0] === 'features')
      return { stdout: 'multi_agent stable false\nshell_tool stable false\n' }
    return { stdout: 'usage' }
  }
  const result = await compatibleCommand('codex', {}, legacy)
  assert.deepEqual(result, command(true))
  assert.equal(calls.length, 3)
  assert.deepEqual(calls[1].slice(-1), ['--help'])
  assert.ok(
    result.includes('multi_agent') &&
      result.includes('shell_tool') &&
      result.includes('read-only'),
  )
  assert.ok(!result.includes('--no-subagents'))
  const modern = await compatibleCommand('codex', {}, async (exe, args) => {
    assert.equal(args.at(-1), '--help')
    return { stdout: 'usage' }
  })
  assert.deepEqual(modern, command())
  for (const stdout of [
    '',
    'multi_agent stable true\nshell_tool stable false',
    'multi_agent stable false\nshell_tool stable true',
    'multi_agent stable false\nshell_tool stable false\nmulti_agent_v2 experimental true',
  ]) {
    const blocked = await report(
      'codex',
      'folder',
      {},
      {},
      async (exe, args) =>
        args[0] === 'features' ? { stdout } : legacy(exe, args),
      async () => 'ok',
    )
    assert.deepEqual(blocked, { ok: false, answer: failures.incompatible })
  }
  assert.equal(
    await compatibleCommand('codex', {}, async () => {
      throw new Error('timeout')
    }),
    undefined,
  )
})
test('fixed Git queries and redacted answer', async () => {
  let seen = ''
  const exec = (exe, args) => {
    if (args.at(-1) === '--help') return Promise.resolve({ stdout: 'usage' })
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

test('Codex matches only the exact local root, including paged or ambiguous project lists', async () => {
  const { lookup } = require('../project-codex.cjs')
  const { randomUUID } = require('node:crypto')
  const folder = require('fs').realpathSync(process.cwd())
  const item = { id: randomUUID(), name: 'same', roots: [{ path: folder }] }
  const api = {
    call: async (_, p) =>
      p.cursor
        ? { data: [item] }
        : {
            data: [
              {
                ...item,
                id: randomUUID(),
                roots: [{ path: require('node:path').dirname(folder) }],
              },
            ],
            nextCursor: 'p2',
          },
  }
  assert.equal((await lookup(api, folder)).id, item.id)
  assert.equal(
    await lookup(
      { call: async () => ({ data: [item, { ...item, id: randomUUID() }] }) },
      folder,
    ),
    null,
  )
})
test('only the approved device runs a Codex project prompt, reports progress, and returns one result', async () => {
  const { prepare } = await import('../src/actions.mjs')
  const { transition, inbox } = await import('../src/workflow.mjs')
  const { eligible, scheduler, receiverKey } = await import('../src/auto.mjs')
  const { randomUUID } = require('node:crypto')
  const pid = randomUUID(),
    deviceId = randomUUID(),
    sender = randomUUID()
  const dest = {
    id: deviceId,
    os: process.platform,
    reports: [pid + '/iOS'],
    codexProjects: [pid + '/iOS'],
  }
  const source = { id: pid, type: 'project' }
  const send = (targets, extra = {}) =>
    prepare(
      [source],
      pid,
      'request_job',
      {
        title: 'Change the theme',
        details: 'Only iOS',
        projectId: pid,
        platform: 'iOS',
        os: dest.os,
        agent: 'Codex',
        ...extra,
      },
      randomUUID(),
      'win32',
      sender,
      targets,
    ).item
  assert.throws(() => send([dest, { ...dest, id: randomUUID() }]), /Multiple/)
  assert.throws(() => send([dest], { deviceId: randomUUID() }), /No matching/)
  assert.throws(
    () => send([dest], { deviceId, platform: 'Android' }),
    /No matching/,
  )
  assert.equal(send([]).projectRun, undefined)
  const pending = { ...send([dest]), revision: 1, time: Date.now() }
  assert.equal(pending.deviceId, deviceId)
  assert.equal(pending.senderId, sender)
  const db = store(pending)
  const route = receiverKey(scope, pending)
  const settings = {
    folders: { [route]: process.cwd() },
    deviceId,
    grants: { [pid]: true },
    shared: [pid],
  }
  const linked = randomUUID()
  let notify,
    called = 0
  const runner = receiver({
    settings,
    scope: () => scope,
    save() {},
    ask: async () => true,
    find: () => '/trusted/codex',
    resolveProject: async () => ({ name: 'Codex project', id: linked }),
    progress: (id, token, note) => notify({ id, token, note }),
    executeProject: async (opts) => {
      called++
      assert.equal(opts.projectId, linked)
      assert.equal(opts.write, true)
      assert.match(opts.prompt, /Change the theme/)
      assert.match(opts.prompt, /Only iOS/)
      assert.equal(opts.options.shell, false)
      opts.progress('started')
      opts.progress('edited')
      return { ok: true, answer: 'Verified' }
    },
  })
  await runner.toggle(route, true, 'Name')
  const { active } = await runner.toggleProject(route, true)
  pending.requestedAt = Date.now()
  Object.assign(db.env, {
    shared: [pid],
    writable: [pid],
    device: dest,
    autoReports: active,
  })
  assert.equal(eligible(db, pending), false)
  const job = {
    ...transition(pending, 'approve', { revision: 1 }),
    revision: 2,
  }
  assert.equal(eligible(db, job), true)
  assert.equal(inbox([job], pid, dest.os, 'Codex', 'iOS').length, 0)
  for (const patch of [
    { deviceId: sender },
    { senderId: deviceId },
    { projectRun: false },
    { requestedAt: 1 },
    { approvedAt: 1 },
    { relayReport: true },
  ])
    assert.equal(eligible(db, { ...job, ...patch }), false)
  db.rows = [job]
  const w = scheduler(
    db,
    {
      onCodexProgress: (fn) => (notify = fn),
      runReport: runner.run,
      stopReport: async () => {},
    },
    () => {},
  )
  await Promise.all([w.tick(), w.tick()])
  const done = db.rows[0]
  assert.equal(called, 1)
  assert.equal(done.state, 'done')
  assert.equal(done.steps[0].result, 'Verified')
  assert.deepEqual(
    done.steps[0].progress.map((p) => p.note),
    ['started', 'edited'],
  )
  const ack = prepare(
    [source, done],
    pid,
    'acknowledge_report',
    { projectId: pid, jobId: done.id, revision: done.revision },
    randomUUID(),
    'win32',
    sender,
  ).item
  assert.ok(ack.acknowledgedAt)
  db.env.autoReports = (await runner.toggleProject(route, false)).active
  assert.equal(eligible(db, job), false)
})
test('Codex project API validates thread, model, scope and turn before reporting results', async () => {
  const { runProject } = require('../project-codex.cjs')
  const { randomUUID } = require('node:crypto')
  const folder = require('fs').realpathSync(process.cwd())
  const projectId = randomUUID(),
    threadId = randomUUID(),
    turnId = randomUUID()
  for (const mode of [
    'quota',
    'wrong',
    'root',
    'policy',
    'ok',
    'failed',
    'persistent',
    'unconfirmed',
    'approvedEdit',
  ]) {
    let sent = 0,
      shown = 0,
      closed = 0
    const api = {
      close() {
        closed++
      },
      async call(method, p) {
        if (method === 'project/list')
          return { data: [{ id: projectId, roots: [{ path: folder }] }] }
        if (method === 'account/read') return { account: { type: 'chatgpt' } }
        if (method === 'config/read')
          return { config: { mcp_servers: { example: {} } } }
        if (method === 'thread/start') {
          assert.equal(p.projectId, projectId)
          assert.equal(p.ephemeral, true)
          assert.equal(p.config.features.shell_tool, mode === 'approvedEdit')
          assert.equal(p.config.mcp_servers.example.enabled, false)
          assert.deepEqual(p.runtimeWorkspaceRoots, [folder])
          return {
            thread: {
              id: threadId,
              ephemeral:
                mode === 'unconfirmed' ? undefined : mode !== 'persistent',
              projectId: mode === 'wrong' ? randomUUID() : projectId,
              cwd: folder,
            },
            modelProvider: 'openai',
            approvalPolicy: 'never',
            cwd: folder,
            runtimeWorkspaceRoots: mode === 'root' ? [] : [folder],
            sandbox: {
              type: mode === 'approvedEdit' ? 'workspaceWrite' : 'readOnly',
              writableRoots: [],
              networkAccess: mode === 'policy',
            },
          }
        }
        assert.equal(method, 'turn/start')
        assert.equal(p.threadId, threadId)
        assert.equal(p.input[0].text, 'Test')
        sent++
        const event = {
          threadId,
          turnId,
          item: {
            type: 'agentMessage',
            text: JSON.stringify({ ok: true, answer: 'Report' }),
          },
        }
        this.event('item/completed', event)
        this.event('item/completed', {
          ...event,
          threadId: randomUUID(),
          item: { ...event.item, text: 'wrong' },
        })
        this.event('turn/completed', {
          threadId,
          turn: {
            id: turnId,
            status: mode === 'failed' ? 'failed' : 'completed',
          },
        })
        return { turn: { id: turnId } }
      },
    }
    const result = await runProject({
      folder,
      projectId,
      write: mode === 'approvedEdit',
      valid: () => true,
      failures,
      verify: async () => (mode === 'quota' ? 'limit' : 'ok'),
      dial: async () => api,
      prompt: 'Test',
      progress: () => {},
      open: async () => {
        shown++
      },
    })
    assert.equal(sent, ['failed', 'ok', 'approvedEdit'].includes(mode) ? 1 : 0)
    assert.equal(shown, 0)
    assert.equal(closed, mode === 'quota' ? 0 : 1)
    assert.equal(result.ok, ['ok', 'approvedEdit'].includes(mode))
    if (result.ok) assert.match(result.answer, /Report$/)
  }
})
