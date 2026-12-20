const { contextBridge, ipcRenderer } = require('electron')
const methods = [
  'introState',
  'finishIntro',
  'init',
  'setLanguage',
  'deviceInfo',
  'connectCodex',
  'reportSettings',
  'incomingAlert',
  'toggleReports',
  'toggleProject',
  'runReport',
  'debugPhone',
  'stopReport',
  'deviceName',
  'lanSetup',
  'lanSync',
  'copyRoom',
  'local',
  'allowRun',
  'startRun',
  'runStatus',
  'stopRun',
  'forgetRun',
  'pushKey',
  'sendPush',
  'folder',
  'openFolder',
  'branch',
  'window',
  'login',
  'cancelLogin',
  'cloudReady',
  'confirmLocal',
  'checkUpdates',
  'openUpdate',
  'stageUpdate',
  'autoUpdate',
  'copy',
  'host',
  'fetchHost',
  'publish',
  'mcp',
  'allowWrites',
  'sessions',
  'ack',
  'switchMode',
]
contextBridge.exposeInMainWorld(
  'relay',
  Object.fromEntries([
    [
      'onDeviceClosing',
      (fn) => {
        ipcRenderer.once('deviceClosing', async () => {
          try {
            await fn()
          } catch {
          } finally {
            ipcRenderer.send('deviceClosed')
          }
        })
      },
    ],
    [
      'onUpdateProgress',
      (fn) => {
        ipcRenderer.on('updateProgress', (_, data) => fn(data))
      },
    ],
    [
      'onCodexProgress',
      (fn) => {
        ipcRenderer.on('codexProgress', (_, data) => fn(data))
      },
    ],
    ...methods.map((method) => [
      method,
      (...args) => ipcRenderer.invoke(method, ...args),
    ]),
  ]),
)
