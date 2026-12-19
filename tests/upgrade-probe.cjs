// Compile a silent NSIS probe against a synthetic installation.
// Both "uninstallers" are read-only process probes, never the real uninstaller.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { execFileSync, spawnSync } = require('node:child_process')
if (process.platform !== 'win32') process.exit(0)
const makensis = process.argv[2]
const root = fs.mkdtempSync(path.resolve('work', 'upgrade-probe-'))
const dir = path.join(root, 'BuildRelay')
fs.mkdirSync(path.join(dir, 'resources'), { recursive: true })
const old = path.join(dir, 'Uninstall BuildRelay.exe')
const probe = path.resolve('build', 'CheckBuildRelay.exe')
const stub = path.join(root, 'old.cs')
fs.writeFileSync(stub, 'class Old {static int Main(){return 12;}}')
execFileSync(
  path.join(
    process.env.SystemRoot,
    'Microsoft.NET/Framework64/v4.0.30319/csc.exe',
  ),
  ['/nologo', '/out:' + old, stub],
  { windowsHide: true },
)
fs.writeFileSync(path.join(dir, 'resources', 'app.asar'), 'test')
fs.writeFileSync(path.join(dir, 'BuildRelay.exe'), 'test')
const nsi = path.join(root, 'probe.nsi')
const exe = path.join(root, 'probe.exe')
fs.writeFileSync(
  nsi,
  `Unicode true
SilentInstall silent
RequestExecutionLevel user
OutFile "${exe}"
!include LogicLib.nsh
!include FileFunc.nsh
!define UNINSTALL_FILENAME "Uninstall BuildRelay.exe"
!define UNINSTALLER_OUT_FILE "${probe}"
!macro copyFile FROM TO
  CopyFiles /SILENT "\${FROM}" "\${TO}"
!macroend
Var installationDir
Var uninstallerFileName
Var uninstallerFileNameTemp
Var rootKey
Section
  InitPluginsDir
  StrCpy $INSTDIR "${dir}"
  StrCpy $installationDir $INSTDIR
  StrCpy $uninstallerFileName "${old}"
  StrCpy $uninstallerFileNameTemp "$PLUGINSDIR\\old-uninstaller.exe"
  StrCpy $rootKey "SHELL_CONTEXT"
  \${If} $CMDLINE != ""
    \${GetParameters} $0
    StrCmp $0 "other" 0 +2
    StrCpy $rootKey "HKEY_CURRENT_USER"
  \${EndIf}
  !include "${path.resolve('installer/upgrade.nsh')}"
  ExecWait '"$uninstallerFileNameTemp" "$INSTDIR\\BuildRelay.exe" check' $1
  SetErrorLevel $1
SectionEnd
`,
)
execFileSync(makensis, ['/V2', nsi], { windowsHide: true })
const run = (args, expected) =>
  assert.equal(
    spawnSync(exe, args, { windowsHide: true, timeout: 10000 }).status,
    expected,
  )
run([], 0)
run(['other'], 12)
fs.renameSync(
  path.join(dir, 'resources', 'app.asar'),
  path.join(dir, 'resources', 'backup'),
)
run([], 12)
console.log(
  'NSIS same install uses new checks. Cross-user and missing app use original checks.',
)
