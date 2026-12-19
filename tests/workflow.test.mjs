import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  makeJob,
  transition,
  brief,
  sessionInfo,
  inbox,
  current,
} from '../src/workflow.mjs'
import { prepare } from '../src/actions.mjs'
import { analysisFeatures } from '../src/workflow.mjs'
import { visible, card } from '../mobile/view.mjs'
const project = randomUUID(),
  other = randomUUID()
test('dispatch routes an inspect-only job and only its sender can confirm the completed report', async () => {
  const { eligible, receiverKey } = await import('../src/auto.mjs')
  const sender = randomUUID(),
    mac = randomUUID(),
    route = {
      id: mac,
      os: 'darwin',
      name: 'Mac',
      reports: [project + '/Android', other + '/iOS'],
    }
  const rows = [{ type: 'project', id: project }]
  const send = (fields = {}, targets = [route]) =>
    prepare(
      rows,
      project,
      'dispatch',
      { projectId: project, title: 'Report', ...fields },
      randomUUID(),
      'win32',
      sender,
      targets,
    )
  for (const opts of [
    { platform: 'iOS' },
    { os: 'win32' },
    { deviceId: sender },
    { role: 'work' },
    { agent: 'Codex' },
    { projectId: other },
  ])
    assert.throws(() => send(opts))
  assert.throws(() => send({}, [{ ...route, id: sender }]))
  const two = [route, { ...route, id: randomUUID() }]
  assert.throws(() => send({}, two), /Multiple receivers/)
  assert.throws(
    () =>
      send({}, [
        { ...route, reports: [project + '/Android', project + '/iOS'] },
      ]),
    /Multiple receivers/,
  )
  const job = { ...send({ deviceId: mac }, two).item, revision: 1 }
  rows.push(job)
  assert.equal(job.deviceId, mac)
  assert.equal(job.state, 'ready')
  assert.deepEqual(job.steps, [{ agent: 'Codex', role: 'inspect' }])
  assert.equal(send().existing, job)
  assert.equal(inbox(rows, project, 'darwin', 'Codex').length, 0)
  const env = {
    autoReports: { [receiverKey('s', job)]: { since: job.approvedAt } },
    device: route,
    shared: [project],
    writable: [project],
  }
  assert.equal(eligible({ env, scope: 's', rows }, job), true)
  assert.equal(eligible({ env, scope: 'other', rows }, job), false)
  const ack = (id, revision = 3) =>
    prepare(
      rows,
      project,
      'acknowledge_report',
      { projectId: project, jobId: job.id, revision },
      randomUUID(),
      'win32',
      id,
    )
  assert.throws(() => ack(sender, 1))
  const worker = { agent: 'Codex', os: 'darwin', sessionId: randomUUID() }
  const running = {
    ...transition(job, 'claim', { ...worker, revision: 1 }),
    revision: 2,
  }
  rows[1] = {
    ...transition(running, 'finish', {
      ...worker,
      result: 'verified',
      revision: 2,
    }),
    revision: 3,
  }
  assert.throws(() => ack(mac))
  assert.throws(() => ack(sender, 1))
  rows[1] = ack(sender).item
  assert.ok(rows[1].acknowledgedAt)
  assert.equal(rows[1].steps[0].result, 'verified')
  assert.equal(ack(sender).existing, rows[1])
  rows[1] = { ...transition(running, 'fail', {
    ...worker, result: 'install blocked', revision: 2,
  }), revision: 3 }
  assert.throws(() => ack(mac))
  assert.throws(() => ack(sender, 2))
  const failed = ack(sender).item
  assert.equal(failed.state, 'failed')
  assert.ok(failed.acknowledgedAt)
  assert.equal(failed.steps[0].result, 'install blocked')
  assert.equal(transition(failed, 'retry', {revision: 3}).acknowledgedAt, undefined)
})
test('feature analysis is opt-in, uses only the audited side and filters unrelated or invalid output', () => {
  const checked = { ...newJob(), audit: true, featureId: randomUUID() }
  checked.steps[0].role = 'inspect'
  const f = {
    type: 'feature',
    id: checked.featureId,
    name: 'Login',
    project,
    revision: 3,
    Android: { status: 'complete' },
  }
  const input = [
    null,
    { title: 'Other', status: 'missing', evidence: 'no' },
    { title: 'Login', status: 'partial', evidence: 'iOS verified' },
    { title: 'Login', status: 'missing', evidence: 'duplicate' },
  ]
  assert.equal(
    analysisFeatures({ ...checked, audit: false }, [f], input).length,
    0,
  )
  const updates = analysisFeatures(checked, [f], input)
  assert.equal(updates.length, 1)
  assert.equal(updates[0].iOS.status, 'partial')
  assert.deepEqual(updates[0].Android, f.Android)
  assert.equal(updates[0].revision, 3)
})
const parent = { type: 'project', id: project, name: '<test>' }
const base = { os: 'darwin', agent: 'Codex', platform: 'iOS', project }
const newJob = () => ({
  ...makeJob({
    ...base,
    name: '<title>',
    reviewer: 'Claude Code',
    tester: 'Antigravity',
  }),
  id: randomUUID(),
  revision: 1,
})
const next = (j, action, args = {}) => ({
  ...transition(j, action, { revision: j.revision, ...args }),
  revision: j.revision + 1,
})
test('only the intended platform, project, approved OS and worker can receive, claim and finish', () => {
  const j = newJob()
  const w = { agent: 'Codex', os: 'darwin', sessionId: randomUUID() }
  assert.throws(() => next(j, 'claim', w))
  const ready = next(j, 'approve')
  for (const args of [
    [other, 'darwin', 'Codex'],
    [project, 'win32', 'Codex'],
    [project, 'darwin', 'Codex', 'Android'],
  ])
    assert.equal(inbox([ready], ...args).length, 0)
  assert.equal(inbox([ready], project, 'darwin', 'Codex', 'iOS')[0], ready)
  assert.throws(() => next(ready, 'claim', { ...w, agent: 'Claude Code' }))
  assert.throws(() => next(ready, 'claim', { ...w, os: 'win32' }))
  const claimed = next(ready, 'claim', w)
  assert.throws(() =>
    next(claimed, 'finish', { ...w, result: 'false', sessionId: randomUUID() }),
  )
  assert.throws(() =>
    next(claimed, 'finish', { ...w, result: 'old', revision: 2 }),
  )
  assert.throws(() => next(claimed, 'claim', w))
  assert.throws(() =>
    next(next(claimed, 'cancel'), 'finish', { ...w, result: 'late' }),
  )
})
test('three-step workflow stops on failures, preserves prior reports, and retries require fresh approval', () => {
  let j = next(newJob(), 'approve')
  for (const agent of ['Codex', 'Claude Code', 'Antigravity']) {
    const w = {
      agent,
      os: 'darwin',
      sessionId: randomUUID(),
      result: 'OK ' + agent,
    }
    assert.equal(current(j).agent, agent)
    if (agent === 'Claude Code') {
      const bad = next(next(j, 'claim', w), 'fail', w)
      assert.equal(bad.state, 'failed')
      assert.equal(bad.index, 1)
      const retry = next(bad, 'retry')
      assert.equal(retry.state, 'pending')
      assert.equal(retry.steps[0].result, 'OK Codex')
      assert.throws(() => next(retry, 'claim', w))
      j = next(retry, 'approve')
    }
    j = next(next(j, 'claim', w), 'finish', w)
  }
  assert.equal(j.state, 'done')
  assert.equal(j.steps[2].result, 'OK Antigravity')
  assert.throws(() => next(j, 'approve'))
})
test('agent actions never grant approval or change another project', () => {
  const j = next(newJob(), 'approve')
  const req = {
    projectId: project,
    agent: 'Codex',
    sessionId: randomUUID(),
    jobId: j.id,
    revision: 2,
  }
  assert.throws(() =>
    prepare([parent, j], project, 'claim_job', req, randomUUID(), 'win32'),
  )
  assert.throws(() =>
    prepare([parent, j], project, 'approve', req, randomUUID(), 'darwin'),
  )
  assert.throws(() =>
    prepare(
      [parent, { ...j, project: other }],
      project,
      'claim_job',
      req,
      randomUUID(),
      'darwin',
    ),
  )
  const created = prepare(
    [parent],
    project,
    'request_job',
    {
      projectId: project,
      os: 'darwin',
      platform: 'iOS',
      agent: 'Codex',
      title: 'Task',
    },
    randomUUID(),
  )
  assert.equal(created.item.state, 'pending')
})
test('evidence is independent and conflict-checked. Memory stays in the correct project and scope', () => {
  const report = (rows, args) =>
    prepare(
      [parent, ...rows],
      project,
      'report_feature',
      {
        projectId: project,
        title: 'A',
        status: 'complete',
        evidence: 'QA',
        platform: 'Android',
        ...args,
      },
      randomUUID(),
    ).item
  const a = { ...report([], {}), revision: 1 }
  assert.equal(a.iOS, undefined)
  assert.throws(() => report([a], { platform: 'iOS' }))
  const b = report([a], {
    platform: 'iOS',
    featureId: a.id,
    revision: 1,
    status: 'partial',
  })
  assert.equal(b.Android.status, 'complete')
  assert.equal(b.iOS.status, 'partial')
  const mem = {
    type: 'memory',
    platform: 'Chung',
    name: 'Safe',
    detail: 'Only this',
    project,
  }
  assert.deepEqual(
    JSON.parse(
      brief(newJob(), [
        mem,
        { ...mem, project: other },
        { ...mem, platform: 'Android' },
      ]),
    ).memory,
    [{ name: mem.name, detail: mem.detail }],
  )
})
test('session conflicts distinguish platforms, projects and stale signals', () => {
  const s = {
    type: 'session',
    reported: Date.now(),
    state: 'working',
    id: randomUUID(),
    name: 'UI',
    platform: 'Android',
    project,
  }
  const second = { ...s, id: randomUUID() }
  assert.ok(sessionInfo(s, [s, second]).conflict)
  for (const change of [
    { project: other },
    { platform: 'iOS' },
    { reported: 1 },
    { state: 'done' },
  ])
    assert.ok(!sessionInfo(s, [s, { ...second, ...change }]).conflict)
})
test('phone ignores orphaned jobs, escapes project content and only offers approval on pending requests', () => {
  const j = newJob()
  assert.equal(visible([j, { ...parent, deleted: true }]).length, 0)
  const html = card(j, [parent, j])
  assert.match(html, /data-op="approve"/)
  assert.doesNotMatch(html, /<title>|<test>/)
  assert.doesNotMatch(card(next(j, 'approve'), [parent]), /data-op="approve"/)
})

test('quiet jobs and chats leave live counts and can be closed only while unchanged', async () => {
  const { reportState, closeQuiet } = await import('../src/report-state.mjs')
  const time = 1000,
    now = time + 30 * 60000
  for (const type of ['job', 'chat']) {
    for (const state of ['ready', 'running']) {
      const row = {
        type,
        state,
        revision: 2,
        time,
        index: 0,
        steps: [{ agent: 'Codex' }],
      }
      assert.equal(reportState(row, now - 1), state)
      assert.equal(reportState(row, now), 'quiet')
      assert.throws(() => closeQuiet(row, 2, now - 1), /409/)
      const closed = closeQuiet(row, 2, now)
      assert.equal(closed.state, 'cancelled')
      assert.equal(reportState(closed, now), 'history')
      assert.equal(row.state, state)
      const updated = { ...row, time: now, revision: 3 }
      assert.equal(reportState(updated, now), state)
      assert.throws(() => closeQuiet(updated, 2, now + 3600000), /409/)
      assert.throws(() => closeQuiet({ ...row, deleted: true }, 2, now), /409/)
    }
  }
})
test('history groups old results and errors but keeps pending approvals', async () => {
  const { reportState } = await import('../src/report-state.mjs')
  const hour = 3600000
  for (const row of [
    { state: 'failed' },
    { state: 'done', autoFailed: true },
  ]) {
    assert.equal(reportState({ ...row, time: 0 }, hour - 1), 'failed')
    assert.equal(reportState({ ...row, time: 0 }, hour), 'history')
  }
  assert.equal(reportState({ state: 'done', time: 0 }, 24 * hour - 1), 'done')
  assert.equal(reportState({ state: 'done', time: 0 }, 24 * hour), 'history')
  assert.equal(reportState({ state: 'pending', time: 0 }, 24 * hour), 'pending')
  assert.equal(reportState({ state: 'cancelled', time: 0 }, 1), 'history')
})

test('closed report groups defer history and keep device and project counts isolated', async () => {
  const { reportPage } = await import('../src/reports.js')
  const project = { id: 'p', name: 'Current' }
  const old = Array.from({ length: 3000 }, (_, i) => ({
    id: String(i),
    type: 'chat',
    project: 'p',
    time: 1,
    state: 'done',
    answer: 'historical answer',
  }))
  const db = {
    env: { device: { id: 'win', os: 'win32' } },
    scope: 'test',
    devices: [],
    rows: [
      ...old,
      {
        ...old[0],
        id: 'now',
        state: 'running',
        time: Date.now(),
        deviceId: 'win',
        answer: 'new answer',
      },
      { ...old[1], id: 'other', project: 'q', answer: 'other project' },
    ],
  }
  const deferred = new Map()
  const input = {
    db,
    project,
    projects: [project],
    open: new Set(),
    deferred,
    esc: String,
    time: String,
    icon: String,
  }
  const html = reportPage(input)
  assert.match(html, /1 đang làm/)
  assert.match(html, /new answer/)
  assert.doesNotMatch(html, /historical answer|other project/)
  assert.equal(deferred.size, 1)
  const [[id, render]] = deferred
  const history = render()
  assert.equal(history.match(/historical answer/g).length, 3000)
  assert.doesNotMatch(history, /other project/)
  input.open.add(id)
  assert.ok(reportPage(input).includes(history))
})
