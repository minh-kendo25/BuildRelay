const { test } = require('node:test')
const assert = require('node:assert/strict')
const { selectAsset } = require('../updates.cjs')
test('delta reuses unchanged bytes, verifies the result and falls back on corrupt ranges or maps', async (t) => {
  const fs = require('node:fs'),
    path = require('node:path'),
    crypto = require('node:crypto')
  const root = fs.mkdtempSync(
    path.join(require('node:os').tmpdir(), 'br-delta-'),
  )
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const name = 'BuildRelay-Windows-x64.exe'
  const old = path.join(root, name)
  const file = path.join(root, 'new')
  const bytes = crypto.randomBytes(3200000)
  fs.writeFileSync(old, bytes)
  bytes[1550000] ^= 1
  fs.writeFileSync(file, bytes)
  const map = await require('../delta.cjs').scan(file)
  const digest =
    'sha256:' + crypto.createHash('sha256').update(bytes).digest('hex')
  const url =
    'https://github.com/minh-kendo25/BuildRelay/releases/download/v2.0.0/' +
    name
  const release = {
    current: '1.0.0',
    asset: { name, size: bytes.length, digest },
    url,
    tag: 'v2.0.0',
  }
  const stage = require('../updates.cjs').stage
  for (const mode of [
    'delta',
    'badMap',
    'badRange',
    'badHash',
    'resume',
    'fresh',
    'reject',
  ]) {
    let full = 0,
      ranges = 0,
      downloaded = 0
    const request = async (link, opts) => {
      let res
      if (link.endsWith('.brmap'))
        res = new Response(JSON.stringify(mode === 'badMap' ? [] : map))
      else if (opts.headers.Range) {
        const [, a, b] = /^bytes=(\d+)-(\d+)$/
          .exec(opts.headers.Range)
          .map(Number)
        ranges++
        const data = Buffer.from(bytes.subarray(a, b + 1))
        if (mode === 'badHash') data[0] ^= 1
        downloaded += data.length
        res = new Response(data, {
          status: 206,
          headers: {
            'content-range':
              mode === 'badRange'
                ? 'invalid'
                : 'bytes ' + a + '-' + b + '/' + bytes.length,
          },
        })
      } else {
        full++
        const data =
          mode === 'resume'
            ? bytes.subarray(0, 400)
            : mode === 'reject'
              ? Buffer.alloc(bytes.length)
              : bytes
        downloaded += data.length
        res = new Response(data)
      }
      Object.defineProperty(res, 'url', { value: link })
      return res
    }
    const options = {
      request,
      downloads: ['resume', 'fresh', 'reject'].includes(mode)
        ? undefined
        : root,
    }
    const dir = path.join(root, mode)
    if (mode === 'reject') {
      await assert.rejects(stage(dir, release, options), /Checksum/)
      continue
    }
    const result = await stage(dir, release, options)
    assert.ok(fs.readFileSync(result.file).equals(bytes))
    assert.equal(full, mode === 'delta' ? 0 : 1)
    if (mode === 'delta')
      assert.ok(downloaded > 0 && downloaded < bytes.length / 2)
    if (mode === 'resume') {
      assert.equal(ranges, 1)
      assert.equal(downloaded, bytes.length)
    }
    await stage(dir, release, {
      request: () => assert.fail('should reuse verified installer'),
    })
  }
})

function mockRelease(code, options = {}) {
  const base = 'https://github.com/minh-kendo25/BuildRelay/releases/'
  const name =
    process.platform === 'darwin'
      ? 'BuildRelay-macOS-' + process.arch + '.dmg'
      : 'BuildRelay-Windows-x64.exe'
  const digest = 'a'.repeat(64)
  const download = base + 'download/v2.0.0/'
  const calls = []
  const request = async (url, opts) => {
    calls.push([url, opts.method])
    if (url.startsWith('https://api.github.com/')) {
      if (!code) throw Error('offline')
      return new Response(null, {
        status: code,
        headers: { 'x-ratelimit-remaining': '0' },
      })
    }
    if (url === base + 'latest')
      return new Response(null, {
        status: 302,
        headers: { location: options.location ?? base + 'tag/v2.0.0' },
      })
    const response =
      url === download + 'SHA256SUMS.txt'
        ? new Response(options.sums ?? digest + '  ' + name + '\r\n')
        : new Response(null, {
            headers: { 'Content-Length': options.size ?? '12345' },
          })
    Object.defineProperty(response, 'url', {
      value:
        options.host ?? 'https://release-assets.githubusercontent.com/test',
    })
    return response
  }
  return { request, calls, download, digest, name }
}

test('public release fallback pins one tag for the checksum and installer without GitHub CLI', async () => {
  const u = require('../updates.cjs')
  for (const code of [403, 429, 404, 502, 0]) {
    const { request, calls, download, digest, name } = mockRelease(code)
    const result = await u.check('1.0.0', request)
    assert.equal(result.ready, true)
    assert.equal(result.restricted, false)
    assert.equal(result.url, download + name)
    assert.deepEqual(result.asset, {
      name,
      size: 12345,
      digest: 'sha256:' + digest,
    })
    assert.deepEqual(calls.slice(2), [
      [download + 'SHA256SUMS.txt', undefined],
      [download + name, 'HEAD'],
    ])
  }
})
test('no download metadata needed when current, malformed redirects never select another repository', async () => {
  const { check } = require('../updates.cjs')
  const { request, calls } = mockRelease(403)
  assert.deepEqual(await check('2.0.0', request), { current: '2.0.0' })
  assert.equal(calls.length, 2)
  const bad = mockRelease(429, {
    location: 'https://github.com/other/repo/releases/tag/v3.0.0',
  })
  assert.deepEqual(await check('1.0.0', bad.request), { error: 'rate' })
  assert.equal(bad.calls.length, 2)
})
test('missing, oversized, ambiguous or untrusted metadata allows only the release page', async () => {
  const { check, stage } = require('../updates.cjs')
  const { digest, name } = mockRelease(403)
  for (const options of [
    { sums: 'invalid' },
    { sums: digest + '  wrong.exe' },
    { sums: (digest + '  ' + name + '\n').repeat(2) },
    { size: '0' },
    { size: '536870913' },
    { host: 'https://example.org/download' },
  ]) {
    const result = await check('1.0.0', mockRelease(403, options).request)
    assert.equal(result.ready, false)
    assert.equal(
      result.url,
      'https://github.com/minh-kendo25/BuildRelay/releases/tag/v2.0.0',
    )
    await assert.rejects(stage('', result), /Unverified release/)
  }
})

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
  assert.equal(u.lastSuccess(dir, '2.0.0'), null)
  fs.writeFileSync(path.join(root, 'result.txt'), 'installed')
  assert.equal(u.lastSuccess(dir, '1.0.0'), null)
  assert.equal(u.lastSuccess(dir, '2.0.1'), null)
  assert.deepEqual(u.lastSuccess(dir, '2.0.0'), {
    version: '2.0.0',
    started: JSON.parse(fs.readFileSync(attempt, 'utf8')).started,
  })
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
          '/codepage:65001',
          '/define:UPDATE_TEST',
          '/reference:System.Management.dll',
          '/out:' + path.join(dir, name + '.exe'),
          src,
        ],
        { windowsHide: true },
      )
    }
    compile('CheckBuildRelay', fs.readFileSync('installer/CheckBuildRelay.cs', 'utf8'))
    compile('BuildRelay', 'class Dummy { static void Main(){System.Threading.Thread.Sleep(1400);} }')
    const fixture = path.join(dir, 'BuildRelay.exe')
    const check = path.join(dir, 'CheckBuildRelay.exe')
    const closing = cp.spawn(fixture, [], { windowsHide: true, stdio: 'ignore' })
    const closed = new Promise(resolve => closing.once('exit', resolve))
    const checked = cp.spawnSync(check, [fixture, 'check'], { windowsHide: true, timeout: 10000 })
    assert.equal(await closed, 0)
    assert.equal(checked.status, 0)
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
      'using System;using System.IO;class Setup{static int Main(string[] args){var dir=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"../.."));File.WriteAllText(Path.Combine(dir,"invoked"),string.Join(" ",args));var mode=File.ReadAllText(Path.Combine(dir,"mode"));if(mode=="error")return 2;if(mode=="bridge")return 11;if(mode=="check")return 12;if(mode=="replace")File.Copy(Path.Combine(dir,"Next.exe"),Path.Combine(dir,"BuildRelay.exe"),true);return 0;}}',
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
      ['newer', 'newer'],
      ['error', 'setup:2'],
      ['bridge', 'setup:11'],
      ['check', 'setup:12'],
      ['unchanged', 'unchanged'],
      ['replace', 'installed'],
      ['quit', 'installed'],
      ['restart', 'installed'],
    ]) {
      fs.writeFileSync(file, bytes)
      for (const f of [
        path.join(dir, 'started'),
        path.join(root, 'preview.png'),
      ])
        fs.rmSync(f, { force: true })
      if (mode === 'newer') fs.copyFileSync(process.execPath, exe)
      else fs.writeFileSync(exe, 'original')
      fs.writeFileSync(
        path.join(dir, 'mode'),
        ['quit', 'restart'].includes(mode) ? 'replace' : mode,
      )
      const child = cp.spawn(
        process.execPath,
        [
          '-e',
          "const [moduleName,staged,exe,dir,mode]=process.argv.slice(1);if(!require(moduleName).onQuit(JSON.parse(staged),mode==='restart',exe,dir))process.exit(1);if(mode==='tamper')require('fs').appendFileSync(JSON.parse(staged).file,'changed');setTimeout(()=>{},600)",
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
      if (mode === 'tamper' || mode === 'newer')
        assert.ok(!fs.existsSync(path.join(dir, 'invoked')))
      const preview = path.join(root, 'preview.png')
      await until(
        () => fs.existsSync(preview) && fs.statSync(preview).size > 1000,
      )
      await wait(240)
      if (process.env.BR_UPDATE_PREVIEW === '1')
        fs.copyFileSync(preview, path.join('work', 'update-' + mode + '.png'))
      if (mode === 'replace' || mode === 'restart')
        await until(() => fs.existsSync(path.join(dir, 'started')))
      else assert.equal(fs.existsSync(path.join(dir, 'started')), false)
    }
    await until(() => fs.existsSync(path.join(dir, 'started')))
    assert.equal(
      fs.readFileSync(path.join(dir, 'invoked'), 'utf8'),
      '/S --updated /D=' + dir,
    )
    assert.equal(updates.lastAttempt(dir, '2.0.0'), null)
  },
)
