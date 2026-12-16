const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { presence } = require('../presence.cjs')

const project = randomUUID()
const other = randomUUID()
const now = 100000
function fixture() {
  const tracker = presence()
  let keys
  const publish = (ids) =>
    tracker.publish(ids, (next) => {
      keys = next
    })
  publish([project, other])
  const event = (id = project) => ({
    project: id,
    key: keys[id],
    peer: randomUUID(),
    transport: 'MCP',
    agent: 'Codex',
    reported: now,
  })
  return { tracker, publish, event }
}

test('a shared project alone is not a connection, only fresh signals count', () => {
  const { tracker, event } = fixture()
  const one = event()
  assert.deepEqual(tracker.list(now), [])
  for (const bad of [
    { project: other },
    { key: '' },
    { reported: now + 1 },
    { reported: now - 10000 },
    { transport: 'web' },
    { agent: '<script>' },
    { peer: '' },
    { key: undefined },
  ])
    assert.equal(tracker.accept({ ...one, ...bad }, now), false)
  assert.deepEqual(tracker.list(now), [])
  assert.ok(tracker.accept(one, now))
  assert.equal(tracker.list(now)[0].state, 'online')
  assert.equal(tracker.list(now)[0].key, undefined)
  assert.equal(tracker.list(now + 45000)[0].state, 'stale')
  assert.ok(tracker.accept({ ...one, reported: now + 46000 }, now + 46000))
  assert.equal(tracker.list(now + 47000)[0].state, 'online')
  assert.deepEqual(tracker.list(now + 650000), [])
})

test('a disconnect only affects the original peer, even with events out of order', () => {
  const { tracker, event } = fixture()
  const a = event()
  const b = event()
  for (const item of [a, b, event(other)]) assert.ok(tracker.accept(item, now))
  assert.ok(tracker.accept({ ...a, reported: now + 1, closed: true }, now + 1))
  assert.equal(tracker.accept(a, now + 2), false)
  assert.deepEqual(
    tracker.list(now + 2).map((r) => r.state),
    ['closed', 'online', 'online'],
  )
  assert.equal(
    tracker.list(now + 2).filter((r) => r.project === other).length,
    1,
  )
})

test('revocation, account changes and restarts discard pending signals', () => {
  const { tracker, publish, event } = fixture()
  const old = event()
  const second = event(other)
  tracker.accept(old, now)
  tracker.accept(second, now)
  publish([other])
  assert.equal(tracker.list(now).length, 1)
  publish([project, other])
  assert.equal(tracker.accept(old, now), false)
  assert.equal(tracker.accept(second, now), true)
  assert.equal(tracker.accept(event(), now), true)
  publish([])
  assert.deepEqual(tracker.list(now), [])
  assert.equal(fixture().tracker.accept(second, now), false)
})

test('a failed snapshot save keeps the previous live connections', () => {
  const { tracker, event } = fixture()
  const old = event()
  tracker.accept(old, now)
  assert.throws(() =>
    tracker.publish([], () => {
      throw Error('disk')
    }),
  )
  assert.equal(tracker.list(now)[0].state, 'online')
  assert.equal(tracker.accept(old, now), true)
})

test('CLI records the last call per agent and never a live session', () => {
  const { tracker, event } = fixture()
  for (const agent of ['Codex', 'Claude Code', 'Codex'])
    tracker.accept({ ...event(), transport: 'CLI', agent }, now)
  assert.deepEqual(
    tracker.list(now).map((r) => r.state),
    ['cli', 'cli'],
  )
})
