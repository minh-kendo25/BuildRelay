const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const fs = require('node:fs')
const path = require('node:path')
const repo = 'minh-kendo25/BuildRelay'
const endpoint = '/repos/' + repo + '/releases/latest'
const pattern = /^v?(\d{1,8})\.(\d{1,8})\.(\d{1,8})$/

function newer(tag, current) {
  const latest = pattern.exec(tag)
  const installed = pattern.exec(current)
  if (!latest || !installed) return false
  for (let index = 1; index <= 3; index++) {
    const diff = Number(latest[index]) - Number(installed[index])
    if (diff !== 0) return diff > 0
  }
  return false
}
function githubCLI() {
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(
            process.env.ProgramFiles || 'C:\\Program Files',
            'GitHub CLI',
            'gh.exe',
          ),
        ]
      : ['/opt/homebrew/bin/gh', '/usr/local/bin/gh', '/usr/bin/gh']
  const binary = candidates.find((file) => fs.existsSync(file)) || 'gh'
  return binary
}
async function privateRelease() {
  const binary = githubCLI()
  const { stdout } = await promisify(execFile)(
    binary,
    ['api', '--hostname', 'github.com', endpoint],
    {
      windowsHide: true,
      timeout: 12000,
      env: {
        ...process.env,
        GH_PROMPT_DISABLED: '1',
        GH_NO_UPDATE_NOTIFIER: '1',
      },
    },
  )
  return JSON.parse(stdout)
}

function selectAsset(assets, platform, arch) {
  const candidates =
    platform === 'darwin'
      ? ['dmg', 'zip'].map((ext) => 'BuildRelay-macOS-' + arch + '.' + ext)
      : ['BuildRelay-Windows-x64.exe']
  return candidates.find((name) =>
    assets?.some((asset) => asset.name === name && asset.state === 'uploaded'),
  )
}
const releases = 'https://github.com/' + repo + '/releases/'
const maxSize = 512 * 1024 * 1024
function validAsset(asset) {
  return (
    Number.isSafeInteger(asset?.size) &&
    asset.size > 0 &&
    asset.size <= maxSize &&
    /^sha256:[a-f0-9]{64}$/.test(asset.digest)
  )
}
function publicFile(response) {
  const url = new URL(response.url)
  return (
    response.status === 200 &&
    url.protocol === 'https:' &&
    [
      'github.com',
      'release-assets.githubusercontent.com',
      'objects.githubusercontent.com',
    ].includes(url.hostname)
  )
}

// The public release page has a separate quota from api.github.com. Resolve
// latest once, then pin both the checksum and the installer to that tag.
async function publicRelease(current, request, failure) {
  const signal = AbortSignal.timeout(15000)
  let tag
  try {
    const response = await request(releases + 'latest', {
      redirect: 'manual',
      signal,
    })
    const location = response.headers.get('location') || ''
    if (
      ![301, 302, 303, 307, 308].includes(response.status) ||
      !location.startsWith(releases + 'tag/')
    )
      return { error: failure }
    tag = location.slice((releases + 'tag/').length)
    if (!pattern.test(tag)) return { error: 'release' }
  } catch {
    return { error: failure }
  }
  if (!newer(tag, current)) return { current }
  const release = {
    current,
    tag,
    version: tag.replace(/^v/, ''),
    ready: false,
    restricted: false,
    url: releases + 'tag/' + tag,
  }
  const name =
    process.platform === 'darwin'
      ? 'BuildRelay-macOS-' + process.arch + '.dmg'
      : 'BuildRelay-Windows-x64.exe'
  const base = releases + 'download/' + tag + '/'
  try {
    const sums = await request(base + 'SHA256SUMS.txt', { signal })
    if (!publicFile(sums) || Number(sums.headers.get('content-length')) > 8192)
      return release
    let text = ''
    for await (const chunk of sums.body) {
      if (text.length + chunk.length > 8192) return release
      text += Buffer.from(chunk).toString('latin1')
    }
    const matches = text
      .split(/\r?\n/)
      .map((line) => /^([a-f0-9]{64}) [ *](\S+)$/.exec(line))
      .filter((m) => m?.[2] === name)
    if (matches.length !== 1) return release
    const url = base + name
    const head = await request(url, { method: 'HEAD', signal })
    const asset = {
      name,
      size: Number(head.headers.get('content-length')),
      digest: 'sha256:' + matches[0][1],
    }
    if (!publicFile(head) || !validAsset(asset)) return release
    return { ...release, ready: true, url, asset }
  } catch {
    // A browser link is still useful. Never enable staging without metadata.
    return release
  }
}

async function check(current, request = fetch) {
  let release,
    restricted = false
  try {
    const response = await request('https://api.github.com' + endpoint, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'BuildRelay/' + current,
      },
      signal: AbortSignal.timeout(8000),
    })
    if (response.ok) release = await response.json()
    else {
      const limited =
        response.status === 429 ||
        (response.status === 403 &&
          (response.headers.get('x-ratelimit-remaining') === '0' ||
            response.headers.has('retry-after')))
      const reason = limited
        ? 'rate'
        : response.status === 404
          ? 'missing'
          : response.status === 403
            ? 'access'
            : 'network'
      const fallback = await publicRelease(current, request, reason)
      if (!fallback.error || response.status !== 404) return fallback
      try {
        release = await privateRelease()
        restricted = true
      } catch {
        return fallback
      }
    }
  } catch {
    return publicRelease(current, request, 'network')
  }
  const tag = release?.tag_name
  if (
    release?.draft ||
    release?.prerelease ||
    typeof tag !== 'string' ||
    !pattern.test(tag) ||
    !Array.isArray(release.assets)
  )
    return { error: 'release' }
  if (!newer(tag, current)) return { current }
  const filename = selectAsset(release.assets, process.platform, process.arch)
  const asset = release.assets.find(
    (a) => a.name === filename && a.state === 'uploaded',
  )
  const ready = !!filename && !filename.endsWith('.zip') && validAsset(asset)
  return {
    current,
    version: tag.replace(/^v/, ''),
    ready,
    tag,
    restricted,
    url:
      releases + (filename ? 'download/' + tag + '/' + filename : 'tag/' + tag),
    asset: ready
      ? { name: asset.name, size: asset.size, digest: asset.digest }
      : undefined,
  }
}

function verify(file, asset) {
  if (
    !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
    !Number.isSafeInteger(asset.size) ||
    asset.size <= 0 ||
    asset.size > 512 * 1024 * 1024
  )
    return false
  const info = fs.lstatSync(file)
  if (!info.isFile() || info.size !== asset.size) return false
  const h = require('node:crypto').createHash('sha256')
  const fd = fs.openSync(file, 'r')
  const buffer = Buffer.alloc(1024 * 1024)
  try {
    let len
    while ((len = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0)
      h.update(buffer.subarray(0, len))
  } finally {
    fs.closeSync(fd)
  }
  return 'sha256:' + h.digest('hex') === asset.digest
}
async function stage(
  dir,
  release,
  { downloads, request = fetch, progress } = {},
) {
  const { asset, tag, url, restricted } = release
  if (
    !validAsset(asset) ||
    !pattern.test(tag) ||
    ![
      'BuildRelay-Windows-x64.exe',
      'BuildRelay-macOS-arm64.dmg',
      'BuildRelay-macOS-x64.dmg',
    ].includes(asset.name) ||
    url !==
      'https://github.com/' +
        repo +
        '/releases/download/' +
        tag +
        '/' +
        asset.name
  )
    throw Error('Unverified release')
  const root = path.join(dir, 'updates', tag)
  fs.mkdirSync(root, { recursive: true, mode: 0o700 })
  const file = path.join(root, asset.name)
  if (fs.existsSync(file) && verify(file, asset)) return { file, asset }
  const temporary = fs.mkdtempSync(path.join(root, 'stage-'))
  const part = path.join(temporary, asset.name)
  try {
    if (restricted)
      await promisify(execFile)(
        githubCLI(),
        [
          'release',
          'download',
          tag,
          '--repo',
          'github.com/' + repo,
          '--pattern',
          asset.name,
          '--dir',
          temporary,
        ],
        {
          windowsHide: true,
          timeout: 360000,
          env: {
            ...process.env,
            GH_PROMPT_DISABLED: '1',
            GH_NO_UPDATE_NOTIFIER: '1',
          },
        },
      )
    else {
      const { candidate, transfer } = require('./delta.cjs')
      const base = candidate(dir, downloads, release)
      let reconstructed = false
      if (base) {
        try {
          await transfer(url, asset, part, base, request, progress)
          reconstructed = verify(part, asset)
        } catch {}
        if (!reconstructed) fs.rmSync(part, { force: true })
      }
      if (!reconstructed)
        await transfer(url, asset, part, null, request, progress)
    }
    if (!verify(part, asset)) throw Error('Checksum mismatch')
    fs.renameSync(part, file)
    return { file, asset }
  } finally {
    if (fs.existsSync(part)) fs.unlinkSync(part)
    fs.rmdirSync(temporary)
  }
}
// The desktop may already be gone when setup exits. Read the helper's
// receipt on the next launch, with the running version as the final check.
function lastAttempt(dir, current, now = Date.now()) {
  try {
    const attempt = JSON.parse(
      fs.readFileSync(path.join(dir, 'updates', 'attempt.json'), 'utf8'),
    )
    const { tag, pid, started } = attempt
    if (!pattern.test(tag) || !newer(tag, current)) return null
    const root = path.join(dir, 'updates', tag)
    const result = path.join(root, 'result.txt')
    const version = tag.replace(/^v/, '')
    if (fs.existsSync(result)) {
      const reason = fs.readFileSync(result, 'utf8').trim()
      return {
        version,
        reason: reason === 'installed' ? 'unchanged' : reason || 'interrupted',
      }
    }
    if (
      Number.isInteger(pid) &&
      pid > 0 &&
      now >= started &&
      now - started < 600000
    ) {
      try {
        process.kill(pid, 0)
        return { version, pending: true, root }
      } catch {}
    }
    return { version, reason: 'interrupted' }
  } catch {
    return null
  }
}

// Only confirm a successful install once this exact version has launched.
function lastSuccess(dir, current) {
  try {
    const { tag, started } = JSON.parse(
      fs.readFileSync(path.join(dir, 'updates', 'attempt.json'), 'utf8'),
    )
    if (
      typeof tag !== 'string' ||
      !pattern.test(tag) ||
      tag.replace(/^v/, '') !== current ||
      !Number.isSafeInteger(started)
    )
      return null
    const status = fs
      .readFileSync(path.join(dir, 'updates', tag, 'result.txt'), 'utf8')
      .trim()
    return status === 'installed' ? { version: current, started } : null
  } catch {
    return null
  }
}

function deferLaunch(dir, current) {
  const attempt = lastAttempt(dir, current)
  if (!attempt?.pending) return false
  try {
    fs.writeFileSync(path.join(attempt.root, 'reopen'), '1')
    return !!lastAttempt(dir, current)?.pending
  } catch {
    return false
  }
}

function onQuit(
  staged,
  restart = false,
  exe = process.execPath,
  resources = process.resourcesPath,
) {
  if (!staged || process.platform !== 'win32') return false
  const { file, asset, tag } = staged
  const root = path.dirname(file)
  const result = path.join(root, 'result.txt')
  const record = (pid) =>
    fs.writeFileSync(
      path.join(root, '..', 'attempt.json'),
      JSON.stringify({ tag, pid, started: Date.now() }),
    )
  try {
    if (
      !pattern.test(tag) ||
      path.basename(root) !== tag ||
      path.basename(file) !== 'BuildRelay-Windows-x64.exe' ||
      asset.name !== path.basename(file)
    )
      return false
    fs.rmSync(result, { force: true })
    fs.rmSync(path.join(root, 'reopen'), { force: true })
    record(0)
    if (!verify(file, asset)) {
      fs.writeFileSync(result, 'checksum')
      return false
    }
    if (
      !fs.existsSync(path.join(path.dirname(exe), 'Uninstall BuildRelay.exe'))
    ) {
      fs.writeFileSync(result, 'portable')
      return false
    }
    const source = path.join(resources, 'ApplyUpdate.exe')
    const helper = path.join(root, 'ApplyUpdate.exe')
    fs.copyFileSync(source, helper)
    if (!fs.readFileSync(source).equals(fs.readFileSync(helper)))
      throw Error('Helper copy failed')
    const child = require('node:child_process').spawn(
      helper,
      [
        String(process.pid),
        exe,
        tag.replace(/^v/, ''),
        asset.digest.slice(7),
        restart ? 'restart' : 'quit',
      ],
      { detached: true, windowsHide: false, stdio: 'ignore', cwd: root,
        env: { ...process.env, BUILDRELAY_UPDATE_LANGUAGE: require('./locale.cjs').language() } },
    )
    child.on('error', () => {
      try {
        fs.writeFileSync(result, 'launch')
      } catch {}
    })
    child.unref()
    if (!child.pid) throw Error('Unable to start helper')
    record(child.pid)
    return true
  } catch {
    try {
      fs.writeFileSync(result, 'launch')
    } catch {}
    return false
  }
}
module.exports = {
  check,
  newer,
  selectAsset,
  verify,
  stage,
  onQuit,
  lastAttempt,
  lastSuccess,
  deferLaunch,
}
