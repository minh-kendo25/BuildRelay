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
async function check(current) {
  let release,
    restricted = false
  try {
    const response = await fetch('https://api.github.com' + endpoint, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'BuildRelay/' + current,
      },
      signal: AbortSignal.timeout(10000),
    })
    if (response.ok) release = await response.json()
    else if ([403, 404, 429].includes(response.status)) {
      try {
        release = await privateRelease()
        restricted = true
      } catch {
        return { error: 'access' }
      }
    } else return { error: 'network' }
    const tag = release.tag_name
    if (release.draft || release.prerelease || !pattern.test(tag))
      return { error: 'release' }
    if (!newer(tag, current)) return { current }
    const filename = selectAsset(release.assets, process.platform, process.arch)
    const ready = Boolean(filename)
    const url =
      'https://github.com/' +
      repo +
      '/releases/' +
      (ready ? 'download/' + tag + '/' + filename : 'tag/' + tag)
    const asset = release.assets?.find(
      (a) => a.name === filename && a.state === 'uploaded',
    )
    return {
      current,
      version: tag.replace(/^v/, ''),
      url,
      ready,
      tag,
      restricted,
      asset: asset && {
        name: asset.name,
        size: asset.size,
        digest: asset.digest,
      },
    }
  } catch {
    return { error: 'network' }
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
async function stage(dir, release) {
  const { asset, tag, url, restricted } = release
  if (
    !asset ||
    !pattern.test(tag) ||
    !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
    asset.size > 512 * 1024 * 1024 ||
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
      const res = await fetch(url, { signal: AbortSignal.timeout(360000) })
      if (!res.ok || new URL(res.url).protocol !== 'https:')
        throw Error('Download failed')
      const out = await fs.promises.open(part, 'wx', 0o600)
      let length = 0
      try {
        for await (const chunk of res.body) {
          if ((length += chunk.length) > asset.size) throw Error('Oversize')
          await out.writeFile(chunk)
        }
      } finally {
        await out.close()
      }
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
      { detached: true, windowsHide: true, stdio: 'ignore', cwd: root },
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
  deferLaunch,
}
