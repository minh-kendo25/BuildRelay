const { contextBridge, ipcRenderer } = require('electron')
const methods = [
  'init',
  'armReceiver',
  'stopReceiver',
  'runAnalysis',
  'local',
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
  Object.fromEntries(
    methods.map((method) => [
      method,
      (...args) => ipcRenderer.invoke(method, ...args),
    ]),
  ),
)
