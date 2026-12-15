// Windows-only integration test. The two mock EXEs live under a unique
// temporary directory, never in the user's installed application folder.
const { execFileSync, spawn, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { setTimeout: wait } = require('node:timers/promises')
if (process.platform !== 'win32') process.exit(0)
fs.mkdirSync('work', { recursive: true })
const root = fs.mkdtempSync(path.resolve('work', 'upgrade test '))
const local = path.join(root, 'BuildRelay.exe')
const other = path.join(root, 'other', 'BuildRelay.exe')
const source = path.join(root, 'Stub.cs')
const helper = path.resolve('build', 'CheckBuildRelay.exe')
const compiler = path.join(
  process.env.SystemRoot,
  'Microsoft.NET',
  'Framework64',
  'v4.0.30319',
  'csc.exe',
)
fs.writeFileSync(
  source,
  'class Stub { static void Main() { System.Threading.Thread.Sleep(45000); } }',
)
execFileSync(compiler, ['/nologo', '/out:' + local, source], {
  windowsHide: true,
})
fs.mkdirSync(path.dirname(other))
fs.copyFileSync(local, other)
const children = []
function start(exe, args) {
  const child = spawn(exe, args, { windowsHide: true, stdio: 'ignore' })
  children.push(child)
  return child
}
function check(action, expected) {
  const result = spawnSync(helper, [local, action], {
    timeout: 12000,
    windowsHide: true,
  })
  assert.equal(
    result.status,
    expected,
    action + ' expected ' + expected + ', got ' + result.status,
  )
}
const legacy = (exe) => [
  path.join(path.dirname(exe), 'resources', 'app.asar', 'dist', 'bridge.cjs'),
  path.join(root, 'shared.json'),
]
async function run() {
  try {
    const separate = start(other, legacy(other))
    await wait(300)
    check('check', 0)
    const cli = start(local, ['--cli', 'status'])
    await wait(300)
    check('check', 10)
    check('disconnect', 10)
    assert.equal(cli.exitCode, null)
    cli.kill()
    await wait(400)
    const bridge = start(local, legacy(local))
    const scoped = start(local, [...legacy(local), randomUUID()])
    await wait(500)
    check('check', 11)
    assert.equal(bridge.exitCode, null)
    check('disconnect', 0)
    await wait(300)
    assert.notEqual(bridge.exitCode, null)
    assert.notEqual(scoped.exitCode, null)
    assert.equal(separate.exitCode, null)
    check('check', 0)
    console.log(
      'Installer process checks passed: target folder, CLI preserved, both MCP formats, other copy untouched',
    )
  } finally {
    for (const child of children) if (child.exitCode === null) child.kill()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
