const { tr } = require('./locale.cjs')
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { randomUUID } = require('node:crypto')
const { stripVTControlCharacters } = require('node:util')
const { StringDecoder } = require('node:string_decoder')
const { toolchain } = require('./toolchain.cjs')
const kinds = { APK: 'Android', AAB: 'Android', IPA: 'iOS' }
function plan(kind, os, scheme, output) {
  if (!Object.hasOwn(kinds, kind)) throw Error('Unknown target')
  if (kind === 'IPA') {
    if (
      os !== 'darwin' ||
      !/^[\p{L}\p{N}_][\p{L}\p{N}_. -]{0,79}$/u.test(scheme || '')
    )
      throw Error('Check Xcode scheme')
    const archive = path.join(output, 'BuildRelay.xcarchive')
    return [
      [
        '/usr/bin/xcodebuild',
        [
          '-scheme',
          scheme,
          '-configuration',
          'Release',
          '-disableAutomaticPackageResolution',
          '-destination',
          'generic/platform=iOS',
          '-archivePath',
          archive,
          'archive',
        ],
      ],
      [
        '/usr/bin/xcodebuild',
        [
          '-exportArchive',
          '-archivePath',
          archive,
          '-exportPath',
          output,
          '-exportOptionsPlist',
          'ExportOptions.plist',
        ],
      ],
    ]
  }
  const args = [
    '--offline',
    '--no-daemon',
    '--console=plain',
    kind === 'APK' ? ':app:assembleDebug' : ':app:bundleRelease',
  ]
  return os === 'win32'
    ? [
        [
          path.join(
            process.env.SystemRoot || 'C:\\Windows',
            'System32',
            'cmd.exe',
          ),
          ['/d', '/s', '/c', '.\\gradlew.bat', ...args],
        ],
      ]
    : [['./gradlew', args]]
}
function redact(line) {
  const s = stripVTControlCharacters(line)
  if (
    /token|authorization|cookie|pass(word|phrase)?[=: ]|secret|api[-_]?key|private key|bearer|credentials|signing|[A-Za-z0-9+/_-]{45,}|https?:\/\/\S+[@?]/i.test(
      s,
    )
  )
    return tr('[đã ẩn]')
  return s
    .replace(/(?:[A-Z]:[\\/]Users[\\/]|\/Users\/|\/home\/)[^\\/\s]+/gi, '~')
    .slice(0, 400)
}
function createBuilder(dialog, settings) {
  const tickets = new Map()
  const finish = (t, state) => {
    t.state = state
    t.finished = Date.now()
    if (t.child?.pid && t.child.exitCode === null && t.child.signalCode === null)
      t.child.once('close', () => t.release?.())
    else t.release?.()
    clearTimeout(t.timer)
    clearInterval(t.tail)
    t.child = null
  }
  function stop(t) {
    if (!t || t.finished) return
    const pid = t.child?.pid
    finish(t, 'cancelled')
    if (!pid) return
    if (process.platform === 'win32')
      spawn(
        path.join(process.env.SystemRoot, 'System32', 'taskkill.exe'),
        ['/PID', String(pid), '/T', '/F'],
        { windowsHide: true, stdio: 'ignore' },
      ).on('error', () => {})
    else {
      try {
        process.kill(-pid, 'SIGTERM')
      } catch {}
    }
  }
  const append = (t, data) => {
    t.log = (t.log + data + '\n').slice(-7000)
  }
  function stream(t, source) {
    const decoder = new StringDecoder('utf8')
    let pending = '',
      secret = false
    function accept(text) {
      const lines = (pending + text).split(/[\r\n]/)
      pending = lines.pop().slice(0, 4096)
      for (const line of lines) {
        if (/-----BEGIN/.test(line)) secret = true
        if (!secret && line.trim()) append(t, redact(line))
        if (/-----END/.test(line)) secret = false
      }
    }
    source.on('data', (chunk) => accept(decoder.write(chunk)))
    source.on('end', () => accept(decoder.end() + '\n'))
  }
  async function arm(scope, project, kind, scheme, side) {
    const os = process.platform
    const platform = kind === 'LOG' ? side : kinds[kind]
    if (!['Android', 'iOS'].includes(platform) || !project || !scope)
      throw Error('Invalid target')
    const key = JSON.stringify([scope, project, platform]),
      folder = settings.folders[key]
    if (!folder || !fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory())
      throw Error(tr('Thư mục dự án không còn khả dụng. Hãy liên kết lại trên máy nhận.'))
    const id = randomUUID(),
      output = path.join(folder, 'build', 'BuildRelay', id)
    let steps, logFile
    if (kind === 'LOG') {
      const pick = await dialog.showOpenDialog({
        defaultPath: folder,
        properties: ['openFile'],
        filters: [{ name: 'Log', extensions: ['log', 'txt'] }],
      })
      if (pick.canceled) return
      logFile = fs.realpathSync(pick.filePaths[0])
      const rel = path.relative(fs.realpathSync(folder), logFile)
      if (
        !rel ||
        rel.startsWith('..') ||
        path.isAbsolute(rel) ||
        !/\.(txt|log)$/i.test(rel) ||
        !fs.statSync(logFile).isFile()
      )
        throw Error('Choose project log')
    } else {
      steps = plan(kind, os, scheme, output)
      const required =
        kind === 'IPA'
          ? 'ExportOptions.plist'
          : os === 'win32'
            ? 'gradlew.bat'
            : 'gradlew'
      if (!fs.existsSync(path.join(folder, required)))
        throw Error('Missing ' + required)
    }
    const prompt =
      kind === 'LOG'
        ? tr('Chia sẻ 30 phút các dòng mới trong tệp này với tài khoản đã đồng bộ?')
        : tr('Cho phép chạy một lần ') +
          kind +
          (kind === 'IPA' ? ' · ' + scheme : '') +
          tr(' trong 30 phút tới? Mã trong thư mục có thể chạy với quyền của bạn. Chỉ dùng dự án tin cậy.')
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      message: prompt,
      detail:
        (logFile || folder) +
        tr('\nLog có thể chứa dữ liệu nhạy cảm. Phần cuối được lưu vào dự án.'),
      buttons: [tr('Hủy'), tr('Cho phép')],
      defaultId: 0,
      cancelId: 0,
    })
    if (response !== 1) return
    const ticket = {
      id,
      project,
      kind,
      platform,
      os,
      expires: Date.now() + 1800000,
    }
    tickets.set(id, {
      ...ticket,
      scope,
      key,
      folder,
      steps,
      logFile,
      output,
      log: '',
      state: 'armed',
    })
    return ticket
  }
  async function start(id, scope) {
    const t = tickets.get(id)
    if (
      !t ||
      t.scope !== scope ||
      t.state !== 'armed' ||
      Date.now() >= t.expires ||
      settings.folders[t.key] !== t.folder
    )
      throw Error('Expired')
    if (!t.logFile) t.release = require('./iphone.cjs').acquire(t.folder)
    t.state = 'running'
    t.timer = setTimeout(() => stop(t), 1800000)
    if (t.logFile) {
      const { PassThrough } = require('node:stream'),
        pipe = new PassThrough()
      stream(t, pipe)
      let offset = fs.statSync(t.logFile).size
      t.tail = setInterval(() => {
        let fd
        try {
          if (fs.realpathSync(t.logFile) !== t.logFile) throw Error()
          fd = fs.openSync(t.logFile, 'r')
          const size = fs.fstatSync(fd).size
          if (size < offset) offset = 0
          if (size > offset) {
            offset = Math.max(offset, size - 16384)
            const buffer = Buffer.alloc(size - offset)
            offset += fs.readSync(fd, buffer, 0, buffer.length, offset)
            pipe.write(buffer)
          }
        } catch {
          finish(t, 'failed')
        } finally {
          if (fd !== undefined) fs.closeSync(fd)
        }
      }, 900)
      return
    }
    const run = async () => {
      try {
        const { vars, issue } = await toolchain(t.platform)
        if (t.finished) return
        if (issue) {
          append(t, issue)
          // Gradle may have a project-specific sdk.dir. Let it resolve that.
          if (t.kind === 'IPA') return finish(t, 'failed')
        }
        if (t.kind === 'IPA') fs.mkdirSync(t.output, { recursive: true })
        for (const [file, args] of t.steps) {
          if (t.finished) return
          append(
            t,
            '› ' +
              path.basename(file) +
              ' ' +
              (t.kind === 'IPA' ? args[0] : args.join(' ')),
          )
          const env = { ...process.env, ...vars }
          for (const k of Object.keys(env))
            if (/TOKEN|SECRET|API_KEY|ELECTRON_RUN_AS_NODE/i.test(k))
              delete env[k]
          const code = await new Promise((resolve, reject) => {
            const child = (t.child = spawn(file, args, {
              cwd: t.folder,
              env,
              windowsHide: true,
              detached: process.platform !== 'win32',
              stdio: ['ignore', 'pipe', 'pipe'],
            }))
            stream(t, child.stdout)
            stream(t, child.stderr)
            child.once('error', reject)
            child.once('close', resolve)
          })
          if (t.finished) return
          if (code !== 0) throw Error()
        }
        const dir =
          t.kind === 'IPA'
            ? t.output
            : path.join(
                t.folder,
                'app',
                'build',
                'outputs',
                t.kind === 'APK' ? 'apk/debug' : 'bundle/release',
              )
        if (
          !fs
            .readdirSync(dir, { withFileTypes: true })
            .some(
              (e) => e.isFile() && e.name.endsWith('.' + t.kind.toLowerCase()),
            )
        ) {
          append(t, tr('Chưa thấy tệp ') + t.kind + tr(' ở thư mục đầu ra chuẩn.'))
          throw Error()
        }
        finish(t, 'done')
      } catch {
        if (!t.finished) {
          append(t, tr('Không thể hoàn tất ') + t.kind)
          finish(t, 'failed')
        }
      }
    }
    void run()
  }
  function status(id) {
    const t = tickets.get(id)
    if (t && settings.folders[t.key] !== t.folder) stop(t)
    if (t) return { state: t.state, log: t.log }
  }
  return {
    arm,
    start,
    status,
    stop: (id) => stop(tickets.get(id)),
    forget: (id) => {
      stop(tickets.get(id))
      tickets.delete(id)
    },
    reset() {
      for (const t of tickets.values()) stop(t)
      tickets.clear()
    },
  }
}
module.exports = { createBuilder, plan, redact }
