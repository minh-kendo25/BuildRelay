const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { accessState, changeAccess } = require('../access.cjs')
const first = randomUUID(),
  second = randomUUID()
const fresh = () => ({ shared: [], grants: {} })
test('new connection is writable in one step and disconnecting rotates the grant', () => {
  const start = fresh()
  const on = changeAccess(start, first, 'sharing', true)
  assert.deepEqual(accessState(on), {
    mcp: true,
    shared: [first],
    writable: [first],
    readOnly: [],
  })
  assert.ok(on.grants[first])
  const off = changeAccess(on, first, 'sharing', false)
  assert.deepEqual(off.grants, {})
  assert.equal(off.mcp, false)
  assert.notEqual(
    changeAccess(off, first, 'sharing', true).grants[first],
    on.grants[first],
  )
  assert.deepEqual(start, fresh())
})
test('read only persists across reconnects and does not revoke other projects', () => {
  const a = changeAccess(fresh(), first, 'sharing', true)
  const both = changeAccess(a, second, 'sharing', true)
  const locked = changeAccess(both, second, 'writing', false)
  assert.equal(locked.grants[first], a.grants[first])
  assert.deepEqual(accessState(locked).writable, [first])
  const off = changeAccess(locked, second, 'sharing', false)
  const again = changeAccess(
    JSON.parse(JSON.stringify(off)),
    second,
    'sharing',
    true,
  )
  assert.equal(again.grants[second], undefined)
  assert.equal(again.grants[first], a.grants[first])
  assert.deepEqual(accessState(again).readOnly, [second])
  assert.ok(changeAccess(again, second, 'writing', true).grants[second])
})
test('changing the default while offline never shares data or grants access', () => {
  const denied = changeAccess(fresh(), first, 'writing', false)
  assert.equal(denied.mcp, false)
  assert.equal(
    changeAccess(denied, first, 'sharing', true).grants[first],
    undefined,
  )
  const allowed = changeAccess(denied, first, 'writing', true)
  assert.deepEqual(allowed.grants, {})
  assert.deepEqual(allowed.shared, [])
  assert.ok(changeAccess(allowed, first, 'sharing', true).grants[first])
})
test('upgrade preserves existing grants and read-only projects without leaking keys', () => {
  const legacy = { shared: [first, second], grants: { [second]: randomUUID() } }
  assert.deepEqual(accessState(legacy), {
    shared: [first, second],
    writable: [second],
    readOnly: [first],
    mcp: true,
  })
  const off = changeAccess(legacy, first, 'sharing', false)
  const reconnected = changeAccess(off, first, 'sharing', true)
  assert.equal(reconnected.grants[first], undefined)
  assert.equal(reconnected.grants[second], legacy.grants[second])
  assert.throws(() => changeAccess(legacy, first, 'sharing', 'true'))
})
