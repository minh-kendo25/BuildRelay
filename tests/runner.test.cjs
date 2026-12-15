const { test } = require('node:test')
const assert = require('node:assert/strict')
const { PassThrough } = require('node:stream')
const { EventEmitter } = require('node:events')
const { command, execute, receiver } = require('../runner.cjs')
test('Codex receiver is off by default, scope checked and excludes editing and arbitrary shell commands', async () => {
  const worker = receiver({ settings: { folders: {}, shared: [], grants: {} } })
  await assert.rejects(worker.run('any', 'inspect', ''), /Not armed/)
  assert.throws(() => command('work', 'foo'))
  assert.throws(() => command('test', 'bar'))
  const input = 'untrusted & data'
  function fake(exe, argv, opts) {
    assert.ok(argv.includes('read-only'))
    assert.equal(opts.shell, false)
    assert.equal(opts.cwd, 'workspace')
    assert.ok(!argv.includes(input))
    const proc = new EventEmitter()
    proc.stdin = new PassThrough()
    proc.stdout = new PassThrough()
    proc.stdin.once('data', (data) => {
      assert.equal(data.toString(), input)
      proc.stdout.end(JSON.stringify({ ok: true, summary: 'verified' }))
      setImmediate(() => proc.emit('close', 0))
    })
    return proc
  }
  assert.deepEqual(
    await execute('codex', 'workspace', 'review', input, undefined, fake),
    { ok: true, summary: 'verified' },
  )
})
