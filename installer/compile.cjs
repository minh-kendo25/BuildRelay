const { execFileSync } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
// electron-builder normally runs the previous uninstaller, including its
// obsolete process checks. Generate a local include, leaving node_modules intact.
const templates = path.resolve('node_modules/app-builder-lib/templates/nsis')
const original = fs.readFileSync(
  path.join(templates, 'include/installUtil.nsh'),
  'utf8',
)
const copy =
  '!insertmacro copyFile "$uninstallerFileName" "$uninstallerFileNameTemp"'
if (original.split(copy).length !== 2)
  throw Error('Review NSIS uninstall template')
const select = fs.readFileSync(path.join(__dirname, 'upgrade.nsh'), 'utf8')
fs.mkdirSync('build/nsis', { recursive: true })
fs.writeFileSync(
  'build/nsis/installUtil.nsh',
  '!cd "' +
    templates +
    '"\n!define BR_UPGRADE_INCLUDED\n' +
    original.replace(copy, () => select),
)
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
    '/codepage:65001',
    '/reference:System.Windows.Forms.dll',
    '/reference:System.Drawing.dll',
    '/platform:x64',
    '/optimize+',
    '/out:' + path.resolve('build', 'ApplyUpdate.exe'),
    path.join(__dirname, 'ApplyUpdate.cs'),
  ],
  { stdio: 'inherit', windowsHide: true },
)
