const { test } = require('node:test')
const assert = require('node:assert/strict')
const { selectAsset } = require('../updates.cjs')

const assets = [
  'BuildRelay-macOS-arm64.zip',
  'BuildRelay-macOS-x64.dmg',
  'BuildRelay-macOS-arm64.dmg',
  'BuildRelay-Windows-x64.exe',
].map((name) => ({ name, state: 'uploaded' }))
test('Intel and Apple Silicon each get their own DMG and Windows keeps EXE', () => {
  for (const arch of ['arm64', 'x64']) {
    assert.equal(
      selectAsset(assets, 'darwin', arch),
      'BuildRelay-macOS-' + arch + '.dmg',
    )
  }
  assert.equal(
    selectAsset(assets, 'win32', 'x64'),
    'BuildRelay-Windows-x64.exe',
  )
})
test('ignore unfinished uploads, allow a matching older ZIP and never switch architecture', () => {
  const old = [...assets.slice(0, 2), { ...assets[2], state: 'open' }]
  assert.equal(selectAsset(old, 'darwin', 'arm64'), assets[0].name)
  assert.equal(selectAsset(old.slice(1), 'darwin', 'arm64'), undefined)
  assert.equal(selectAsset(undefined, 'darwin', 'arm64'), undefined)
})
