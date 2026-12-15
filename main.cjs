const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  shell,
  clipboard,
  safeStorage,
} = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const google = require('./sync.cjs')
const updates = require('./updates.cjs')
let loginId, available, checking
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
const settings = read('settings', { mode: 'local', folders: {}, mcp: false })
const snapshot = data('shared')
const forget = () => fs.rmSync(snapshot, { force: true })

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
const handlers = {
  init() {
    return {
      version: app.getVersion(),
      mode: settings.mode,
      config,
      mac: process.platform === 'darwin',
      folders: settings.folders,
      local: settings.mode === 'local' ? read('local', []) : [],
      host: settings.host,
      mcp: settings.mcp,
      shared: settings.shared,
      command: process.execPath,
      args: [path.join(__dirname, 'dist', 'bridge.cjs'), snapshot],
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
    settings.folders[key] = pick.filePaths[0]
    save('settings', settings)
    return pick.filePaths[0]
  },
  async openFolder(key) {
    const folder = settings.folders[key]
    if (!folder || !fs.statSync(folder).isDirectory())
      throw Error('Không tìm thấy thư mục')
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
  async openUpdate(version) {
    if (!available || available.version !== version)
      throw Error('Check for updates first')
    await shell.openExternal(available.url)
  },

  mcp(id, enabled) {
    if (!validId(id)) throw Error('Invalid project')
    forget()
    settings.shared = settings.shared.filter((x) => x !== id)
    if (enabled) settings.shared.push(id)
    settings.mcp = !!settings.shared.length
    save('settings', settings)
    return settings.shared
  },
  publish(payload) {
    if (!settings.mcp) return
    const ids = new Set(settings.shared)
    const roots = []
    for (const [key, folder] of Object.entries(settings.folders)) {
      const [scope, id] = JSON.parse(key)
      if (scope === payload.scope && ids.has(id)) roots.push({ id, folder })
    }
    const items = payload.items.filter((row) =>
      ids.has(row.type === 'project' ? row.id : row.project),
    )
    save('shared', {
      items,
      roots,
      source: payload.source,
      syncedAt: payload.syncedAt,
    })
  },
  sessions() {
    if (!settings.mcp || !fs.existsSync(inbox)) return []
    const pending = []
    for (const file of fs.readdirSync(inbox)) {
      if (!/^[a-f0-9-]{36}\.json$/.test(file)) continue
      try {
        const event = JSON.parse(fs.readFileSync(path.join(inbox, file)))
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
    return pending.sort((a, b) => a.reported - b.reported)
  },
  ack(id) {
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
      throw Error('Cần HTTPS')
    if (dest.username || dest.password || dest.search || dest.hash)
      throw Error('URL không hợp lệ')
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
  if (!item && !Array.isArray(result)) throw Error('Sai máy chủ')
  return { result, etag: response.headers.get('etag') }
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    win?.restore()
    win?.focus()
  })
  app.whenReady().then(async () => {
    for (const [name, fn] of Object.entries(handlers))
      ipcMain.handle(name, (_, ...args) => fn(...args))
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
    win.on('closed', () => finishLogin(loginId, false))
    await win.loadFile('ui/index.html')
    if (test)
      require('./smoke.cjs')(win, app).catch((e) => {
        console.error(e)
        app.exit(1)
      })
  })
  app.on('window-all-closed', () => app.quit())
}
