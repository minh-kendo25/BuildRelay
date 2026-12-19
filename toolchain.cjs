const { tr } = require('./locale.cjs')
const fs = require('node:fs')
const path = require('node:path')
const { promisify } = require('node:util')
const exec = promisify(require('node:child_process').execFile)

async function selectedXcode(signal) {
  const { stdout } = await exec('/usr/bin/xcode-select', ['-p'], {
    env: { PATH: '/usr/bin:/bin' },
    timeout: 2500, maxBuffer: 4096, signal,
  })
  return stdout.trim()
}

async function exists(file, kind) {
  try {
    const stat = await fs.promises.stat(file)
    if (kind === 'directory') return stat.isDirectory()
    if (!stat.isFile()) return false
    await fs.promises.access(file, fs.constants.X_OK)
    return true
  } catch {
    return false
  }
}

// Only probe fixed locations for the requested tool. Never source shell
// startup files, scan a home directory or execute a discovered binary here.
async function toolchain(platform, {
  os = process.platform, source = process.env, check = exists,
  selected = selectedXcode, signal,
} = {}) {
  const p = os === 'win32' ? path.win32 : path.posix
  const absolute = (s) => typeof s === 'string' && p.isAbsolute(s) &&
    !/[\x00-\x1f]/.test(s) && (os !== 'win32' || /^[A-Za-z]:[\\/]/.test(s))
  if (platform === 'iOS' && os === 'darwin') {
    const seen = new Set()
    async function valid(dir) {
      if (!absolute(dir) || seen.has(dir)) return false
      seen.add(dir)
      return await check(p.join(dir, 'usr/bin/xcodebuild'), 'executable') &&
        await check(p.join(dir, 'Platforms/iPhoneOS.platform/Developer/SDKs/iPhoneOS.sdk'), 'directory')
    }
    let dir = source.DEVELOPER_DIR
    if (absolute(dir) && /\.app\/?$/.test(dir)) dir = p.join(dir, 'Contents/Developer')
    if (!(await valid(dir))) {
      try { dir = await selected(signal) } catch { dir = null }
      if (!(await valid(dir))) {
        dir = '/Applications/Xcode.app/Contents/Developer'
        if (!(await valid(dir))) dir = null
      }
    }
    if (!dir) return { issue: tr('Chưa tìm thấy Xcode có SDK iOS. Kiểm tra Xcode và Command Line Tools trên Mac.') }
    return { vars: { DEVELOPER_DIR: dir } }
  }
  if (platform === 'Android') {
    const base = os === 'win32' ? source.LOCALAPPDATA : source.HOME
    const fallback = os === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk'
    const dirs = new Set([source.ANDROID_HOME, source.ANDROID_SDK_ROOT,
      absolute(base) && p.join(base, fallback)])
    for (const dir of dirs) {
      if (absolute(dir) && await check(p.join(dir, 'platforms'), 'directory') &&
        await check(p.join(dir, 'build-tools'), 'directory'))
        return { vars: { ANDROID_HOME: dir, ANDROID_SDK_ROOT: dir } }
    }
    return { issue: tr('Chưa tìm thấy Android SDK mặc định. Kiểm tra sdk.dir trong local.properties hoặc SDK Manager.') }
  }
  return {}
}

function needsTools(text) {
  return /\b(build|xcode|sdk|xcodebuild|xcrun|gradlew?|assembledebug|apk|aab|ipa|archive|iphone|ipad|simulator|adb|emulator|compile|install)\b|biên dịch|đóng gói|chạy (?:app|trên)|cài (?:đặt )?(?:app|ứng dụng)|máy thật/iu.test(text)
}

module.exports = { toolchain, needsTools }
