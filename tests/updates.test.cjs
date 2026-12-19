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

test('an interrupted or failed upgrade is visible until the target is running', (t) => {
  const fs = require('node:fs'),
    path = require('node:path')
  const dir = fs.mkdtempSync(
    path.join(require('node:os').tmpdir(), 'br-state-'),
  )
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const root = path.join(dir, 'updates', 'v2.0.0')
  fs.mkdirSync(root, { recursive: true })
  const u = require('../updates.cjs')
  const attempt = path.join(dir, 'updates', 'attempt.json')
  fs.writeFileSync(
    attempt,
    JSON.stringify({ tag: 'v2.0.0', pid: process.pid, started: Date.now() }),
  )
  assert.equal(u.deferLaunch(dir, '1.0.0'), true)
  assert.equal(
    u.lastAttempt(dir, '1.0.0', Date.now() + 610000).reason,
    'interrupted',
  )
  fs.writeFileSync(path.join(root, 'result.txt'), 'setup:2')
  assert.equal(u.deferLaunch(dir, '1.0.0'), false)
  assert.deepEqual(u.lastAttempt(dir, '1.0.0'), {
    version: '2.0.0',
    reason: 'setup:2',
  })
  assert.equal(u.lastAttempt(dir, '2.0.0'), null)
})

test(
  'Windows helper waits for exit, checks bytes, verifies the installed version and handles early reopen',
  { skip: process.platform !== 'win32', timeout: 50000 },
  async (t) => {
    const fs = require('node:fs'),
      path = require('node:path'),
      cp = require('node:child_process')
    const wait = require('node:timers/promises').setTimeout
    const dir = fs.mkdtempSync(
      path.join(require('node:os').tmpdir(), 'BuildRelay update test '),
    )
    t.after(() =>
      fs.rmSync(dir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 200,
      }),
    )
    const compile = (name, source) => {
      const src = path.join(dir, name + '.cs')
      fs.writeFileSync(src, source)
      cp.execFileSync(
        path.join(
          process.env.SystemRoot,
          'Microsoft.NET',
          'Framework64',
          'v4.0.30319',
          'csc.exe',
        ),
        [
          '/nologo',
          '/target:winexe',
          '/out:' + path.join(dir, name + '.exe'),
          src,
        ],
        { windowsHide: true },
      )
    }
    compile(
      'ApplyUpdate',
      fs.readFileSync(path.resolve('installer/ApplyUpdate.cs'), 'utf8'),
    )
    compile(
      'Next',
      'using System;using System.IO;[assembly:System.Reflection.AssemblyFileVersion("2.0.0.0")]class App{static void Main(){File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"started"),"yes");}}',
    )
    // This fixture touches only files in its own temp tree. It never runs a real installer.
    compile(
      'Fixture',
      'using System;using System.IO;class Setup{static int Main(string[] args){var dir=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"../.."));File.WriteAllText(Path.Combine(dir,"invoked"),string.Join(" ",args));var mode=File.ReadAllText(Path.Combine(dir,"mode"));if(mode=="error")return 2;if(mode=="replace")File.Copy(Path.Combine(dir,"Next.exe"),Path.Combine(dir,"BuildRelay.exe"),true);return 0;}}',
    )
    const root = path.join(dir, 'updates', 'v2.0.0'),
      name = 'BuildRelay-Windows-x64.exe'
    fs.mkdirSync(root, { recursive: true })
    const file = path.join(root, name),
      exe = path.join(dir, 'BuildRelay.exe')
    fs.writeFileSync(path.join(dir, 'Uninstall BuildRelay.exe'), 'fixture')
    fs.writeFileSync(exe, 'original')
    const bytes = fs.readFileSync(path.join(dir, 'Fixture.exe'))
    const staged = {
      file,
      tag: 'v2.0.0',
      asset: {
        name,
        size: bytes.length,
        digest:
          'sha256:' +
          require('node:crypto')
            .createHash('sha256')
            .update(bytes)
            .digest('hex'),
      },
    }
    const updates = require('../updates.cjs')
    const until = async (fn) => {
      for (let i = 0; i < 100; i++) {
        if (fn()) return
        await wait(80)
      }
      assert.fail('Updater timeout')
    }
    for (const [mode, result] of [
      ['tamper', 'checksum'],
      ['error', 'setup:2'],
      ['unchanged', 'unchanged'],
      ['replace', 'installed'],
    ]) {
      fs.writeFileSync(file, bytes)
      fs.writeFileSync(path.join(dir, 'mode'), mode)
      const child = cp.spawn(
        process.execPath,
        [
          '-e',
          "const [moduleName,staged,exe,dir,mode]=process.argv.slice(1);if(!require(moduleName).onQuit(JSON.parse(staged),false,exe,dir))process.exit(1);if(mode==='tamper')require('fs').appendFileSync(JSON.parse(staged).file,'changed');setTimeout(()=>{},600)",
          require.resolve('../updates.cjs'),
          JSON.stringify(staged),
          exe,
          dir,
          mode,
        ],
        { windowsHide: true, stdio: 'ignore' },
      )
      const exited = new Promise((resolve) => child.once('exit', resolve))
      if (mode === 'replace') {
        await until(() => updates.lastAttempt(dir, '1.0.0')?.pending)
        assert.equal(updates.deferLaunch(dir, '1.0.0'), true)
      }
      assert.equal(await exited, 0)
      const receipt = path.join(root, 'result.txt')
      await until(
        () => fs.existsSync(receipt) && fs.readFileSync(receipt, 'utf8'),
      )
      assert.equal(fs.readFileSync(receipt, 'utf8'), result)
      if (mode === 'tamper')
        assert.ok(!fs.existsSync(path.join(dir, 'invoked')))
      await wait(250)
    }
    await until(() => fs.existsSync(path.join(dir, 'started')))
    assert.equal(
      fs.readFileSync(path.join(dir, 'invoked'), 'utf8'),
      '/S --updated /D=' + dir,
    )
    assert.equal(updates.lastAttempt(dir, '2.0.0'), null)
  },
)
