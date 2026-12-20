const { tr } = require('./locale.cjs')
const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  shell,
  clipboard,
  Notification,
  safeStorage,
} = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const google = require('./sync.cjs')
const updates = require('./updates.cjs')
const { accessState, changeAccess } = require('./access.cjs')
let loginId, available, checking, staged, downloading, downloadedVersion
let installNow = false
const windowsUpdate = app.isPackaged && process.platform === 'win32'
function finishLogin(id, success) {
  if (!id || loginId !== id) return
  google.finish(id, success)
  loginId = undefined
  if (success && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
}
const config = require('./firebase-config.json')
const test = !app.isPackaged && process.argv.includes('--smoke')
if (test)
  app.setPath('userData', path.resolve('work/test-' + crypto.randomUUID()))
const data = (name) => path.join(app.getPath('userData'), name + '.json')
const read = (name, initial) =>
  fs.existsSync(data(name)) ? JSON.parse(fs.readFileSync(data(name))) : initial
function save(name, value) {
  fs.writeFileSync(data(name) + '.tmp', JSON.stringify(value), { mode: 0o600 })
  fs.renameSync(data(name) + '.tmp', data(name))
}
let win
let incomingNotification
const settings = read('settings', { mode: 'local', folders: {}, mcp: false })
const locale = require('./locale.cjs')
locale.setLanguage(settings.language)
const intro = require('./onboarding.cjs').onboarding(settings, save)
const builder = require('./builder.cjs').createBuilder(dialog, settings)
const pushes = require('./dist/push.cjs').sender(safeStorage, read, save)
let cloudUser
const reports = require('./runner.cjs').receiver({
  settings,
  debugPhone: options => require('./iphone.cjs').debugPhone({...options,dialog}),
  scope: () =>
    settings.mode === 'cloud'
      ? cloudUser
      : settings.mode === 'lan'
        ? 'lan:' + settings.roomId
        : settings.mode === 'host'
          ? settings.host
          : null,
  save: () => save('settings', settings),
  pickCLI:
    process.platform === 'darwin'
      ? async () => {
          const answer = await dialog.showMessageBox(win, {
            type: 'info',
            title: 'BuildRelay · Codex',
            message: tr('Chưa tìm thấy Codex CLI'),
            detail:
              tr('Chọn ChatGPT.app, Codex.app hoặc tệp codex do bạn cài từ OpenAI. Nếu chưa cài, mở hướng dẫn và đăng nhập bằng ChatGPT.'),
            buttons: [tr('Chọn ứng dụng hoặc CLI…'), tr('Hướng dẫn cài'), tr('Hủy')],
            defaultId: 0,
            cancelId: 2,
          })
          if (answer.response === 1)
            await shell.openExternal(
              'https://github.com/openai/codex#installing-and-running-codex-cli',
            )
          if (answer.response !== 0) return
          const pick = await dialog.showOpenDialog(win, {
            title: tr('Chọn ChatGPT.app, Codex.app hoặc codex'),
            message: tr('Chỉ chọn bản tin cậy từ OpenAI.'),
            defaultPath: '/Applications',
            properties: ['openFile', 'showHiddenFiles'],
          })
          if (!pick.canceled) return pick.filePaths[0]
        }
      : undefined,
  progress: (id, token, note) =>
    win?.webContents.send('codexProgress', { id, token, note }),
  ask: async (detail, projectMode = false) =>
    (
      await dialog.showMessageBox(win, {
        type: 'question',
        title: 'BuildRelay · Codex',
        message: projectMode
          ? tr('Chạy việc trong dự án Codex này?')
          : tr('Tự nhận báo cáo trên máy này?'),
        detail,
        buttons: [tr('Hủy'), projectMode ? tr('Cho phép chạy') : tr('Bật chỉ đọc')],
        defaultId: 0,
        cancelId: 0,
      })
    ).response === 1,
})
const snapshot = data('shared')
const connections = require('./presence.cjs').presence()
const forget = () =>
  connections.publish([], () => fs.rmSync(snapshot, { force: true }))

const inbox = path.join(app.getPath('userData'), 'relay-inbox')
const validId = (id) => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)
// Persist the owner before the renderer can send any local item to Firestore.
// Never infer identity from a project name, repository or platform.
function linkProjects(uid) {
  if (typeof uid !== 'string' || !uid || uid.length > 128)
    throw Error('Invalid account')
  const local = read('local', [])
  const owners = { ...settings.localOwners }
  const folders = { ...settings.folders }
  const ids = new Set()
  const preview = []
  let changed = false
  for (const project of local) {
    const { id } = project
    if (project.type !== 'project' || project.deleted || !validId(id)) continue
    if (!owners[id]) {
      owners[id] = { uid }
      changed = true
    }
    if (owners[id].uid !== uid) continue
    ids.add(id)
    if (!owners[id].confirmed) preview.push(id)
    for (const platform of ['Android', 'iOS']) {
      const from = JSON.stringify(['local', id, platform])
      const to = JSON.stringify([uid, id, platform])
      if (folders[from] && !folders[to]) {
        folders[to] = folders[from]
        changed = true
      }
    }
  }
  if (changed) {
    save('settings', { ...settings, localOwners: owners, folders })
    settings.localOwners = owners
    settings.folders = folders
  }
  return {
    folders,
    preview,
    local: local.filter(
      (item) =>
        !item.deleted &&
        validId(item.id) &&
        ids.has(item.type === 'project' ? item.id : item.project),
    ),
  }
}
if (!Array.isArray(settings.shared)) {
  settings.shared = []
  settings.mcp = false
  forget()
}
settings.grants ??= {}
settings.readOnly = accessState(settings).readOnly
function finishCommand(id, result) {
  const file = path.join(inbox, id)
  if (!fs.existsSync(file + '.json')) return
  fs.writeFileSync(file + '.tmp', JSON.stringify(result), { mode: 0o600 })
  fs.renameSync(file + '.tmp', file + '.reply')
  fs.rmSync(file + '.json', { force: true })
}
// A long-running MCP server must not keep the desktop executable or app.asar
// locked. Prefer a machine-installed Node. Retain Electron for machines without it.
let mcpCommand
let bridge = path.join(__dirname, 'dist', 'bridge.cjs')
async function prepareBridge() {
  if (process.platform !== 'win32' || !process.env.ProgramFiles) return
  const node = path.join(process.env.ProgramFiles, 'nodejs', 'node.exe')
  if (!fs.existsSync(node)) return
  try {
    const { stdout } = await promisify(execFile)(node, ['--version'], {
      windowsHide: true,
      timeout: 2000,
      env: { SystemRoot: process.env.SystemRoot },
    })
    const major = /^v(\d+)\./.exec(stdout)
    if (!major || Number(major[1]) < 20) return
    const target = path.join(app.getPath('userData'), 'mcp', 'bridge.cjs')
    const code = fs.readFileSync(bridge)
    if (!fs.existsSync(target) || !fs.readFileSync(target).equals(code)) {
      fs.mkdirSync(path.dirname(target), { recursive: true })
      const temp = target + '.' + crypto.randomUUID() + '.tmp'
      fs.writeFileSync(temp, code, { flag: 'wx', mode: 0o600 })
      fs.renameSync(temp, target)
    }
    bridge = target
    mcpCommand = node
  } catch {
    // Managed machines can disallow launching Node. Use the built-in runtime.
  }
}
function setProjectAccess(id, key, enabled, payload) {
  if (
    !validId(id) ||
    payload?.source !== settings.mode ||
    !payload.items.some(
      (p) => p.type === 'project' && p.id === id && !p.deleted,
    )
  )
    throw Error('Invalid project')
  const next = changeAccess(settings, id, key, enabled)
  const changed = { ...settings, ...next }
  save('settings', changed)
  try {
    if (next.mcp) publish(payload, changed)
    else forget()
  } catch (error) {
    save('settings', settings)
    throw error
  }
  Object.assign(settings, next)
  if (!next.grants[id] || !next.shared.includes(id)) {
    reports.revoke(id)
    save('settings', settings)
  }
  return accessState(settings)
}
function publish(payload, access) {
  if (!access.mcp) return
  const ids = new Set(access.shared)
  const roots = []
  for (const [key, folder] of Object.entries(access.folders)) {
    const [scope, id] = JSON.parse(key)
    if (scope === payload.scope && ids.has(id)) roots.push({ id, folder })
  }
  const items = payload.items.filter(
    (row) =>
      (!row.deviceId ||
        !['chat', 'job'].includes(row.type) ||
        row.deviceId === settings.deviceId ||
        (row.type === 'job' &&
          (row.relayReport || row.projectRun) &&
          row.senderId === settings.deviceId)) &&
      ![
        'channel',
        'device',
        'pipeline',
        'pushkey',
        'pushsub',
        'wire',
        'ability',
      ].includes(row.type) &&
      ids.has(row.type === 'project' ? row.id : row.project),
  )
  const visible = items.filter((i) => i.type === 'project').map((i) => i.id)
  connections.publish(visible, (keys) =>
    save('shared', {
      connections: keys,
      grants: access.grants,
      deviceId: settings.deviceId,
      devices: (payload.devices || [])
        .map(({ id, name, os, time, reports, codexProjects, receiverEpochs, iphoneDebug, version, downloadedVersion }) => ({
          version, downloadedVersion,
          iphoneDebug: os === 'darwin' && iphoneDebug === true,
          receiverEpochs: Object.fromEntries(
            Object.entries(receiverEpochs || {}).filter(([route, since]) =>
              Number.isSafeInteger(since) && since > 0 &&
              ids.has(route.split('/')[0]) &&
              Array.isArray(codexProjects) && codexProjects.includes(route),
            ),
          ),
          codexProjects: Array.isArray(codexProjects)
            ? codexProjects.filter(
                (v) => typeof v === 'string' && ids.has(v.split('/')[0]),
              )
            : [],
          id,
          name,
          os,
          time,
          reports: Array.isArray(reports)
            ? reports.filter(
                (v) => typeof v === 'string' && ids.has(v.split('/')[0]),
              )
            : [],
        }))
        .filter((d) => d.reports.length),
      items,
      roots,
      source: payload.source,
      syncedAt: payload.syncedAt,
      syncStatus: payload.syncStatus, publishedAt: payload.publishedAt,
    }),
  )
}
const lan = require('./dist/lan.cjs')
let roomServer, roomData, roomConfig, opening

function identity() {
  return {
    id: settings.deviceId,
    ...(downloadedVersion ? { downloadedVersion } : {}),
    iphoneDebug: process.platform === 'darwin',
    receiverEpochs: Object.fromEntries(Object.entries(reports.active())
      .filter(([, v]) => v.projectSince)
      .map(([k,v]) => [JSON.parse(k).slice(1).join('/'),v.projectSince])),
    codexProjects: Object.entries(reports.active())
      .filter(([, v]) => v.projectSince)
      .map(([k]) => JSON.parse(k).slice(1).join('/')),
    reports: Object.keys(reports.active()).map((k) =>
      JSON.parse(k).slice(1).join('/'),
    ),
    name:
      settings.deviceName ||
      (process.platform === 'darwin' ? 'Mac' : 'Windows') +
        ' · ' +
        settings.deviceId?.slice(0, 5),
    os: process.platform,
    version: app.getVersion(),
    agents: [
      ...new Set(
        connections
          .list()
          .filter((p) => p.state === 'online')
          .map((p) => p.agent),
      ),
    ].slice(0, 12),
  }
}
const protect = (r) =>
  safeStorage.encryptString(JSON.stringify(r)).toString('base64')
const unlock = (value) =>
  JSON.parse(safeStorage.decryptString(Buffer.from(value, 'base64')))
function stopRoom() {
  roomServer?.close()
  roomServer?.closeAllConnections()
  roomServer = roomData = roomConfig = undefined
}
async function openRoom() {
  if (settings.mode !== 'lan') throw Error('Not LAN')
  if (opening) return opening
  if (roomConfig) return roomConfig
  const encrypted = settings.room
  opening = (async () => {
    const room = unlock(encrypted)
    if (room.key) {
      const state = lan.roomState(read('lan-projects', []), (rows) =>
        save('lan-projects', rows),
      )
      const server = await lan.listen(room, room.ip, state)
      if (settings.mode !== 'lan' || encrypted !== settings.room) {
        server.close()
        throw Error('Changed mode')
      }
      roomServer = server
      roomData = state
    }
    roomConfig = room
    return room
  })()
  try {
    return await opening
  } finally {
    opening = null
  }
}
const handlers = {
  introState: intro.state,
  async finishIntro(input) {
    const first = !intro.accepted()
    const state = intro.finish(input)
    if (first) await prepareBridge()
    return state
  },
  setLanguage(value) {
    if (!['vi','en'].includes(value)) throw Error('Invalid language')
    save('settings', { ...settings, language: value })
    settings.language = value
    return locale.setLanguage(value)
  },
  deviceName(name) {
    if (typeof name !== 'string' || !name.trim() || name.length > 48)
      throw Error('Invalid name')
    settings.deviceName = name.trim()
    save('settings', settings)
    return identity()
  },
  deviceInfo() {
    return identity()
  },
  async lanSetup(action, value) {
    if (!safeStorage.isEncryptionAvailable())
      return {
        error: tr('Không lưu được mã mời trong kho bảo mật của hệ điều hành.'),
      }
    let room
    if (action === 'create') {
      if (!lan.addresses().includes(value)) throw Error('Invalid interface')
      room = { ...lan.create(), ip: value }
      const check = await lan.listen(room, value, () => ({}))
      await new Promise((resolve) => check.close(resolve))
    } else if (action === 'address') {
      if (
        settings.mode !== 'lan' ||
        !settings.lanHost ||
        !lan.addresses().includes(value)
      )
        return { error: tr('Chọn địa chỉ Wi-Fi hoặc Ethernet hiện có trên máy.') }
      const oldConfig = settings.room
      const oldRoom = unlock(oldConfig)
      if (value === oldRoom.ip) return { ip: value }
      const room = { ...oldRoom, ip: value }
      const encrypted = protect(room)
      const state =
        roomData ||
        lan.roomState(read('lan-projects', []), (rows) =>
          save('lan-projects', rows),
        )
      const server = await lan.listen(room, value, state)
      try {
        if (settings.mode !== 'lan' || settings.room !== oldConfig)
          throw Error('Changed mode')
        save('settings', { ...settings, room: encrypted })
      } catch (error) {
        server.close()
        throw error
      }
      stopRoom()
      settings.room = encrypted
      roomServer = server
      roomData = state
      roomConfig = room
      return { ip: value }
    } else if (action === 'join') {
      try {
        room = lan.parse(value.trim())
      } catch {
        return {
          error:
            tr('Mã mời chưa đủ hoặc sai định dạng. Hãy sao chép lại toàn bộ mã từ máy giữ phòng.'),
        }
      }
      try {
        const result = await lan.exchange(room, { device: identity() })
        if (!Array.isArray(result.devices)) throw Error('Invalid response')
      } catch (error) {
        return { error: lan.joinError(error, room.ip, process.platform, tr) }
      }
    } else throw Error('Invalid option')
    settings.room = protect(room)
    settings.lanHost = !!room.key
    settings.roomId = room.id
    handlers.switchMode('lan')
  },
  async copyRoom() {
    const room = await openRoom()
    if (!room.key) throw Error('Host only')
    clipboard.writeText(lan.invite(room, room.ip))
    return room.ip
  },
  async lanSync(item, known) {
    const room = await openRoom()
    const query = { device: identity(), item, known }
    return room.key ? roomData(query) : lan.exchange(room, query)
  },
  allowRun: builder.arm,
  async connectCodex(id, route) {
    const runner = require('./runner.cjs')
    if (test || !validId(id) || !settings.shared.includes(id))
      return { error: tr('Dự án chưa bật kết nối AI.') }
    const saved =
      reports.active()[route] &&
      JSON.parse(route)[1] === id &&
      settings.autoReports[route]
    try {
      const exe =
        (saved &&
          runner.executable({
            approved: saved.exe,
            selected: saved.selected,
          })) ||
        runner.executable() ||
        (await runner.windowsPackageCLI())
      if (!exe) return { error: runner.failures.missing }
      if (!settings.shared.includes(id)) return { error: tr('Kết nối AI đã tắt.') }
      return await runner.registerCodex({
        id,
        command: mcpCommand || process.execPath,
        bridge,
        snapshot,
        electron: !mcpCommand,
        exe,
      })
    } catch {
      return {
        error:
          tr('Chưa cấu hình được MCP. Kiểm tra Codex CLI và quyền ghi cấu hình.'),
      }
    }
  },
  reportSettings: reports.active,
  incomingAlert() {
    if (!win || win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    if (process.platform === 'darwin') app.focus({ steal: true })
    win.show()
    win.focus()
    if (test || win.isFocused() || !Notification.isSupported()) return
    incomingNotification?.close()
    const notification = new Notification({
      title: 'BuildRelay',
      body: tr('Máy này có việc chờ nhận.'),
    })
    incomingNotification = notification
    notification.once('close', () => {
      if (incomingNotification === notification)
        incomingNotification = undefined
    })
    notification.once('click', () => {
      if (!win || win.isDestroyed()) return
      win.show()
      win.focus()
    })
    notification.on('failed', () => {})
    notification.show()
  },
  toggleReports: reports.toggle,
  toggleProject: reports.toggleProject,
  async debugPhone(key) {
    const [scope,project,side] = JSON.parse(key)
    const folder = settings.folders[key]
    const valid = () => process.platform === 'darwin' && side === 'iOS' && folder &&
      settings.folders[key] === folder && scope === (settings.mode === 'cloud' ? cloudUser :
        settings.mode === 'lan' ? 'lan:' + settings.roomId : settings.mode === 'host' ? settings.host : 'local')
    if (!project || !valid()) throw Error(tr('Kiểm tra liên kết thư mục iOS.'))
    return require('./iphone.cjs').debugPhone({folder,dialog,valid})
  },
  runReport: reports.run,
  stopReport: reports.stop,
  startRun: builder.start,
  runStatus: builder.status,
  stopRun: builder.stop,
  forgetRun: builder.forget,
  pushKey(uid, enable) {
    if (settings.mode !== 'cloud' || uid !== cloudUser || !uid)
      throw Error('Sign in first')
    return pushes.key(uid, enable)
  },
  sendPush(uid, ...args) {
    if (settings.mode !== 'cloud' || uid !== cloudUser || !uid)
      throw Error('Sign in first')
    return pushes.send(uid, ...args)
  },
  init() {
    if (!settings.deviceId) {
      settings.deviceId = crypto.randomUUID()
      save('settings', settings)
    }
    return {
      version: app.getVersion(),
      language: locale.language(),
      device: identity(),
      addresses: lan.addresses(),
      interfaces: lan.interfaces(),
      lanHost: settings.lanHost,
      lanAddress:
        settings.lanHost && settings.room
          ? unlock(settings.room).ip
          : undefined,
      roomId: settings.roomId,
      autoUpdate: !!settings.autoUpdate,
      updateSuccess: windowsUpdate
        ? updates.lastSuccess(app.getPath('userData'), app.getVersion())
        : null,
      updateIssue: windowsUpdate
        ? updates.lastAttempt(app.getPath('userData'), app.getVersion())
        : null,
      mode: settings.mode,
      config,
      mac: process.platform === 'darwin',
      folders: settings.folders,
      local: settings.mode === 'local' ? read('local', []) : [],
      host: settings.host,
      ...accessState(settings),
      command: process.execPath,
      mcpCommand,
      dev: app.isPackaged ? null : app.getAppPath(),
      args: [bridge, snapshot],
    }
  },
  local(items) {
    if (settings.mode !== 'local') throw Error('Invalid mode')
    save('local', items)
  },
  switchMode(mode, id, uid) {
    if (mode === 'cloud' && (!id || loginId !== id)) throw Error('Cancelled')
    if (mode === 'cloud') linkProjects(uid)
    if (mode !== 'cloud') finishLogin(loginId, false)
    forget()
    settings.mcp = false
    settings.shared = []
    settings.grants = {}
    reports.revoke()
    builder.reset()
    cloudUser = undefined
    stopRoom()
    if (mode !== 'lan') {
      delete settings.room
      delete settings.roomId
      delete settings.lanHost
    }
    settings.mode = mode
    save('settings', settings)
    // Only the main process reloads the trusted application after a mode change.
    setImmediate(() => {
      if (!win.isDestroyed()) win.webContents.reload()
    })
  },
  async folder(key) {
    const pick = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
    })
    if (pick.canceled) return
    if (settings.folders[key] !== pick.filePaths[0])
      reports.revoke(JSON.parse(key)[1], key)
    settings.folders[key] = pick.filePaths[0]
    save('settings', settings)
    return pick.filePaths[0]
  },
  async openFolder(key) {
    const folder = settings.folders[key]
    if (!folder || !fs.statSync(folder).isDirectory())
      throw Error(tr('Không tìm thấy thư mục'))
    return shell.openPath(folder)
  },
  async branch(key) {
    const folder = settings.folders[key]
    if (!folder || !fs.existsSync(path.join(folder, '.git'))) return ''
    try {
      const { stdout } = await promisify(execFile)(
        'git',
        ['-C', folder, 'symbolic-ref', '--short', 'HEAD'],
        { windowsHide: true, timeout: 3000 },
      )
      return stdout.trim()
    } catch {
      return ''
    }
  },
  window(action) {
    if (action === 'close') win.close()
    if (action === 'min') win.minimize()
    if (action === 'max') win.isMaximized() ? win.unmaximize() : win.maximize()
  },
  copy(text) {
    clipboard.writeText(text)
  },
  login(id) {
    if (!validId(id)) throw Error('Invalid request')
    loginId = id
    return google.login(shell, config, id)
  },
  cancelLogin(id) {
    finishLogin(id, false)
  },
  cloudReady(uid) {
    if (settings.mode !== 'cloud') throw Error('Invalid mode')
    cloudUser = uid
    finishLogin(loginId, true)
    // Also handles upgrades with an already signed-in Google account.
    return linkProjects(uid)
  },
  confirmLocal(uid, ids) {
    if (settings.mode !== 'cloud') return
    const owners = { ...settings.localOwners }
    for (const id of ids) {
      if (validId(id) && owners[id]?.uid === uid)
        owners[id] = { uid, confirmed: true }
    }
    save('settings', { ...settings, localOwners: owners })
    settings.localOwners = owners
  },
  async checkUpdates() {
    if (!checking)
      checking = updates.check(app.getVersion()).finally(() => {
        checking = null
      })
    const result = await checking
    if (result.version) available = result
    return result
  },
  autoUpdate(enabled) {
    settings.autoUpdate = enabled === true
    if (!enabled) staged = null
    save('settings', settings)
  },
  async stageUpdate(version, restart = false) {
    const explicit =
      restart === true && (windowsUpdate || process.platform === 'darwin')
    if (
      !app.isPackaged ||
      (!settings.autoUpdate && !explicit) ||
      !available?.ready ||
      available.version !== version ||
      downloading ||
      installNow
    )
      return false
    const release = available
    try {
      downloading = true
      let last = 0
      const result = await updates.stage(app.getPath('userData'), release, {
        downloads: app.getPath('downloads'),
        progress(data) {
          if (Date.now() - last < 250 && data.received !== data.total) return
          last = Date.now()
          if (win && !win.isDestroyed())
            win.webContents.send('updateProgress', data)
        },
      })
      if ((!settings.autoUpdate && !explicit) || available?.version !== version)
        return false
      downloadedVersion = version
      if (process.platform === 'darwin')
        return !(await shell.openPath(result.file))
      staged = { ...result, tag: release.tag }
      if (explicit) {
        installNow = true
        setImmediate(() => app.quit())
      }
      return true
    } catch {
      return false
    } finally {
      downloading = false
    }
  },
  async openUpdate(version) {
    if (version === 'latest')
      return shell.openExternal(
        'https://github.com/minh-kendo25/BuildRelay/releases/latest',
      )
    if (!available || available.version !== version)
      throw Error('Check for updates first')
    await shell.openExternal(available.url)
  },

  mcp(id, enabled, payload) {
    return setProjectAccess(id, 'sharing', enabled, payload)
  },
  allowWrites(id, enabled, payload) {
    return setProjectAccess(id, 'writing', enabled, payload)
  },
  publish(payload) {
    publish(payload, settings)
  },
  sessions(signalsOnly = false) {
    if (!settings.mcp || !fs.existsSync(inbox))
      return { events: [], connections: [] }
    const pending = []
    for (const file of fs.readdirSync(inbox)) {
      if (/^[a-f0-9-]{36}\.reply$/.test(file)) {
        const reply = path.join(inbox, file)
        try {
          if (Date.now() - fs.statSync(reply).mtimeMs > 60000)
            fs.rmSync(reply, { force: true })
        } catch {}
        continue
      }
      if (!/^[a-f0-9-]{36}\.json$/.test(file)) continue
      try {
        const event = JSON.parse(fs.readFileSync(path.join(inbox, file)))
        if (file !== event.eventId + '.json') continue
        if (event.type === 'connection') {
          const ok =
            settings.shared.includes(event.project) && connections.accept(event)
          if (event.confirm)
            finishCommand(
              event.eventId,
              ok
                ? {
                    connected: true,
                    projectId: event.project,
                    agent: event.agent,
                    transport: event.transport,
                    writable: !!settings.grants[event.project],
                    confirmedAt: new Date().toISOString(),
                  }
                : { error: 'Connection expired or project no longer shared' },
            )
          else handlers.ack(event.eventId)
          continue
        }
        if (signalsOnly) continue
        if (event.type === 'command') {
          const age = Date.now() - event.reported
          if (
            !settings.shared.includes(event.project) ||
            !event.grant ||
            settings.grants[event.project] !== event.grant ||
            !(age >= 0 && age < 20000)
          ) {
            finishCommand(event.eventId, {
              error: 'Write permission revoked or request expired',
            })
          } else {
            const { eventId, project, action, input, type, reported } = event
            pending.push({ eventId, project, action, input, type, reported })
          }
          continue
        }
        if (
          settings.shared.includes(event.project) &&
          validId(event.id) &&
          event.type === 'session' &&
          file === event.eventId + '.json'
        )
          pending.push(event)
        else handlers.ack(event.eventId)
      } catch {}
    }
    return {
      events: pending.sort((a, b) => a.reported - b.reported),
      connections: connections.list(),
    }
  },
  ack(id, result) {
    if (validId(id) && result) return finishCommand(id, result)
    if (validId(id)) fs.rmSync(path.join(inbox, id + '.json'), { force: true })
  },
  async host(url, token) {
    const dest = new URL(url)
    if (
      dest.protocol !== 'https:' &&
      !(
        dest.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(dest.hostname)
      )
    )
      throw Error(tr('Cần HTTPS'))
    if (dest.username || dest.password || dest.search || dest.hash)
      throw Error(tr('URL không hợp lệ'))
    const host = dest.href.replace(/\/$/, '')
    const encrypted = safeStorage.encryptString(token).toString('base64')
    await request(host, token)
    settings.host = host
    settings.token = encrypted
    handlers.switchMode('host')
  },
  fetchHost(item, etag) {
    return request(
      settings.host,
      safeStorage.decryptString(Buffer.from(settings.token, 'base64')),
      item,
      etag,
    )
  },
}
async function request(url, token, item, etag) {
  const response = await fetch(url + '/items', {
    method: item ? 'PUT' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: 'Bearer ' + token,
      ...(etag ? { 'If-None-Match': etag } : {}),
    },
    body: item ? JSON.stringify(item) : undefined,
  })
  if (response.status === 304) return null
  if (!response.ok) throw Error('HTTP ' + response.status)
  const result = await response.json()
  if (!item && !Array.isArray(result)) throw Error(tr('Sai máy chủ'))
  return { result, etag: response.headers.get('etag') }
}
const cliIndex = app.isPackaged ? 1 : 2
if (process.argv[cliIndex] === '--cli') {
  // Handle CLI calls before the single-instance lock. Never focus the GUI.
  const print = (value, code) => {
    const line = typeof value === 'string' ? value : JSON.stringify(value)
    const stream = code ? process.stderr : process.stdout
    stream.write(line + '\n', () => app.exit(code))
  }
  if (!intro.accepted()) print({ error: 'Open BuildRelay to review the terms first.' }, 1)
  else require('./dist/cli.cjs')
    .run(snapshot, process.argv.slice(cliIndex + 1))
    .then(
      (result) => print(result, 0),
      (error) => print({ error: error.message }, 1),
    )
} else if (
  windowsUpdate &&
  updates.deferLaunch(app.getPath('userData'), app.getVersion())
)
  app.quit()
else if (!app.requestSingleInstanceLock()) app.quit()
else {
  if (process.platform === 'win32')
    app.setAppUserModelId('com.theoceandev.buildrelay')
  app.on('second-instance', () => {
    win?.restore()
    win?.focus()
  })
  app.whenReady().then(async () => {
    if (intro.accepted()) await prepareBridge()
    else forget() // Invalidate only the derived MCP snapshot before the first run.
    for (const [name, fn] of Object.entries(handlers))
      ipcMain.handle(name, (event, ...args) => {
        if (event.sender !== win?.webContents || !intro.allows(name))
          throw Error('Terms acceptance required')
        return fn(...args)
      })
    const mac = process.platform === 'darwin'
    win = new BrowserWindow({
      width: 1320,
      height: 865,
      minWidth: 1000,
      minHeight: 690,
      show: !test,
      title: 'BuildRelay',
      frame: mac,
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 16, y: 16 },
      backgroundColor: '#101115',
      icon: path.join(__dirname, 'dist', 'icon.png'),
      webPreferences: {
        backgroundThrottling: false,
        preload: path.join(__dirname, 'preload.cjs'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    })
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    win.webContents.on('render-process-gone', () => {
      reports.stop()
      builder.reset()
    })
    win.webContents.on('did-start-loading', () => {
      reports.stop()
      builder.reset()
    })
    win.on('close', (event) => {
      if (released) return
      if (!windowsUpdate || !downloading || !settings.autoUpdate || installNow)
        return
      const choice = dialog.showMessageBoxSync(win, {
        type: 'question',
        title: 'BuildRelay',
        message: tr('Bản cập nhật chưa tải xong.'),
        detail: tr('Nếu thoát bây giờ, BuildRelay sẽ thử tải lại lần sau.'),
        buttons: [tr('Chờ tải xong'), tr('Vẫn thoát')],
        defaultId: 0,
        cancelId: 0,
      })
      if (choice === 0) event.preventDefault()
    })
    // An offline notice is best effort. A network outage must not block exit or updates.
    let leaving = false,
      released = false
    win.on('close', (event) => {
      if (
        event.defaultPrevented ||
        released ||
        settings.mode !== 'cloud' ||
        !cloudUser ||
        win.webContents.isDestroyed()
      )
        return
      event.preventDefault()
      if (leaving) return
      leaving = true
      const release = () => {
        clearTimeout(timeout)
        ipcMain.removeListener('deviceClosed', ack)
        released = true
        if (!win.isDestroyed()) win.close()
      }
      const ack = (e) => {
        if (e.sender === win.webContents) release()
      }
      const timeout = setTimeout(release, 1200)
      ipcMain.on('deviceClosed', ack)
      win.webContents.send('deviceClosing')
    })
    win.on('closed', () => {
      reports.stop()
      builder.reset()
      finishLogin(loginId, false)
    })
    await win.loadFile('ui/index.html')
    if (test)
      require('./smoke.cjs')(win, app).catch((e) => {
        console.error(e)
        app.exit(1)
      })
  })
  app.once('will-quit', () => {
    stopRoom()
    if (
      windowsUpdate &&
      staged &&
      (settings.autoUpdate || installNow) &&
      !updates.onQuit(staged, installNow)
    )
      dialog.showErrorBox(
        'BuildRelay',
        tr('Không thể bắt đầu cập nhật. Hãy mở lại ứng dụng và chọn tải bộ cài thủ công.'),
      )
  })
  app.on('window-all-closed', () => app.quit())
}
