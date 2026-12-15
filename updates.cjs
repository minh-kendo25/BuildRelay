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
async function privateRelease() {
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
  let release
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
    return { current, version: tag.replace(/^v/, ''), url, ready }
  } catch {
    return { error: 'network' }
  }
}
module.exports = { check, newer, selectAsset }
