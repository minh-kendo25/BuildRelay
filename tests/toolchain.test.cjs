const test = require('node:test')
const assert = require('node:assert/strict')
const { toolchain, needsTools } = require('../toolchain.cjs')
const mac = '/Applications/Xcode.app/Contents/Developer'
const check = async (file) => file.startsWith(mac + '/')
test('stale Xcode beta and stale system selection fall back without modifying the environment', async () => {
  const source = Object.freeze({ DEVELOPER_DIR: '/Deleted Beta.app', GH_TOKEN: 'private' })
  for (const selected of [async () => '/Library/Developer/CommandLineTools', async () => { throw Error() }]) {
    const result = await toolchain('iOS', { os: 'darwin', source, selected, check })
    assert.deepEqual(result.vars, { DEVELOPER_DIR: mac })
  }
})
test('valid user selection has priority and a missing iPhone SDK is not usable', async () => {
  let calls = 0
  const opts = { os: 'darwin', source: { DEVELOPER_DIR: '/Applications/Xcode.app' },
    selected: async () => { calls++; return mac }, check }
  assert.equal((await toolchain('iOS', opts)).vars.DEVELOPER_DIR, mac)
  assert.equal(calls, 0)
  const missing = await toolchain('iOS', { ...opts, check: async (_, type) => type === 'executable' })
  assert.match(missing.issue, /SDK iOS/)
  assert.equal(missing.vars, undefined)
  const custom = '/Volumes/Work/Xcode 2.app/Contents/Developer'
  const found = await toolchain('iOS', { ...opts, source: {}, selected: async () => custom, check: async () => true })
  assert.equal(found.vars.DEVELOPER_DIR, custom)
})
test('Android looks only for local SDK paths, and does not pass unrelated variables', async () => {
  for (const [os, source, root] of [
    ['win32', { LOCALAPPDATA: 'C:\\Local Data', ANDROID_HOME: '\\\\remote\\sdk' }, 'C:\\Local Data\\Android\\Sdk'],
    ['darwin', { HOME: '/Users/test' }, '/Users/test/Library/Android/sdk'],
    ['linux', { ANDROID_SDK_ROOT: '/sdk' }, '/sdk'],
  ]) {
    const files = []
    const found = await toolchain('Android', { os, source, check: async file => { files.push(file); return true } })
    assert.deepEqual(found.vars, { ANDROID_HOME: root, ANDROID_SDK_ROOT: root })
    assert.equal(files.length, 2)
  }
  assert.match((await toolchain('Android', { source: {}, os: 'win32' })).issue, /sdk.dir/)
})
test('UI-only jobs do not request tool probes, iPhone launch does', () => {
  assert.equal(needsTools('BuildRelay · Sửa tuyết thanh menu iOS'), false)
  for (const text of ['chạy trên iPhone thật', 'build IPA', 'BUILD', 'APK', 'đóng gói', 'xcodebuild'])
    assert.ok(needsTools(text))
})
