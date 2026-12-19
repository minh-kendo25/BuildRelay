const { execFileSync } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const compiler = path.join(
  process.env.SystemRoot,
  'Microsoft.NET',
  'Framework64',
  'v4.0.30319',
  'csc.exe',
)
fs.mkdirSync('build', { recursive: true })
execFileSync(
  compiler,
  [
    '/nologo',
    '/target:exe',
    '/platform:x64',
    '/optimize+',
    '/reference:System.Management.dll',
    '/out:' + path.resolve('build', 'CheckBuildRelay.exe'),
    path.join(__dirname, 'CheckBuildRelay.cs'),
  ],
  { stdio: 'inherit', windowsHide: true },
)
execFileSync(
  compiler,
  [
    '/nologo',
    '/target:winexe',
    '/platform:x64',
    '/optimize+',
    '/out:' + path.resolve('build', 'ApplyUpdate.exe'),
    path.join(__dirname, 'ApplyUpdate.cs'),
  ],
  { stdio: 'inherit', windowsHide: true },
)
