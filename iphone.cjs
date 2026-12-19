const { tr } = require('./locale.cjs')
// Native, locally confirmed Debug builds. No command or path from a remote job.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { promisify } = require('node:util')
const exec = promisify(require('node:child_process').execFile)
const { toolchain } = require('./toolchain.cjs')
const { createHash } = require('node:crypto')
const locks = new Map()

function acquire(folder) {
  const root = fs.realpathSync(folder)
  const key = createHash('sha256').update(root).digest('hex')
  const file = path.join(os.tmpdir(), 'BuildRelay-' + key + '.lock')
  if (locks.has(root)) throw Error(tr('Dự án đang build.'))
  try { fs.writeFileSync(file, String(process.pid), {flag:'wx',mode:0o600}) }
  catch { throw Error(tr('Đang có khóa build. Kiểm tra máy nhận trước khi chạy lại.')) }
  const release = () => {
    if (locks.get(root) !== release) return
    try { fs.unlinkSync(file) } catch {}
    locks.delete(root)
  }
  locks.set(root,release)
  return release
}

function projectAt(folder) {
  const root = fs.realpathSync(folder)
  const candidates = []
  for (const dir of [root, path.join(root,'iosApp')]) {
    if (!fs.existsSync(dir) || fs.realpathSync(dir) !== dir) continue
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      if (!entry.isDirectory() || !entry.name.endsWith('.xcodeproj')) continue
      const project = path.join(dir,entry.name)
      const shared = path.join(project,'xcshareddata','xcschemes')
      if (!fs.existsSync(shared) || fs.realpathSync(shared) !== shared) continue
      for (const f of fs.readdirSync(shared,{withFileTypes:true})) {
        if (!f.isFile() || !f.name.endsWith('.xcscheme')) continue
        const scheme = path.basename(f.name,'.xcscheme')
        if (!/^[\p{L}\p{N}_][\p{L}\p{N}_. -]{0,79}$/u.test(scheme)) continue
        const xml = fs.readFileSync(path.join(shared,f.name),'utf8')
        if (/BuildableName\s*=\s*"[^"]+\.app"/.test(xml)) candidates.push({project,scheme})
      }
    }
  }
  if (candidates.length !== 1) throw Error(tr('Cần đúng một scheme ứng dụng được chia sẻ ở thư mục gốc hoặc iosApp.'))
  return candidates[0]
}

function pickPhone(devices) {
  const matched = devices.filter(d => d.hardwareProperties?.reality === 'physical' &&
    d.hardwareProperties.deviceType === 'iPhone' && d.connectionProperties?.transportType === 'wired')
  if (matched.length !== 1) throw Error(tr('Cần đúng một iPhone cắm USB.'))
  const d = matched[0]
  if (d.connectionProperties.pairingState !== 'paired' || d.deviceProperties?.developerModeStatus !== 'enabled' ||
      !d.deviceProperties.ddiServicesAvailable || !d.hardwareProperties.udid || !d.identifier)
    throw Error(tr('Kiểm tra ghép đôi, Developer Mode và dịch vụ phát triển của iPhone.'))
  return d
}

async function debugPhone({folder,dialog,valid,signal,progress=()=>{},checkOnly=false}, execute=exec, resolveTools=toolchain) {
  let release, temp, stage = tr('kiểm tra dự án')
  try {
    const root = fs.realpathSync(folder)
    const {project,scheme} = projectAt(root)
    const {vars,issue} = await resolveTools('iOS', {signal})
    if (!vars?.DEVELOPER_DIR) throw Error(issue || tr('Cần Xcode trên Mac.'))
    const env = {...process.env,...vars}
    for (const k of Object.keys(env)) if (/TOKEN|SECRET|API_KEY|ELECTRON_RUN_AS_NODE/i.test(k)) delete env[k]
    const ensure = () => {
      if (!valid() || signal?.aborted || fs.realpathSync(folder) !== root) throw Error(tr('Quyền hoặc thư mục đã thay đổi.'))
    }
    const run = async (file,args,timeout=20000) => {
      ensure()
      try {
        const {stdout} = await execute(file,args,{cwd:root,env,signal,timeout,maxBuffer:32*1024*1024})
        return stdout.trim()
      } catch (e) {
        const clue = /provisioning|signing|certificate/i.test(e.stderr || '') ? tr(' Kiểm tra hồ sơ ký.') : ''
        throw Error(tr('Không thành công ở bước ') + stage + '.' + clue)
      }
    }
    temp = fs.mkdtempSync(path.join(os.tmpdir(),'br-phone-'))
    const device = async (...args) => {
      const out = path.join(temp, String(++serial)+'.json')
      await run('/usr/bin/xcrun',['devicectl',...args,'--timeout','60','--json-output',out],75000)
      const data=JSON.parse(fs.readFileSync(out,'utf8'))
      if (data.info?.outcome !== 'success' || !data.result) throw Error(tr('Chưa xác minh được bước ') + stage)
      return data.result
    }
    let serial=0
    stage=tr('kiểm tra Xcode và SDK')
    const sdk=await run('/usr/bin/xcrun',['--sdk','iphoneos','--show-sdk-version'])
    const version=(await run('/usr/bin/xcodebuild',['-version'])).split('\n')[0]
    if (!sdk || !version) throw Error(tr('Chưa xác nhận được Xcode và SDK iOS.'))
    const phone = async () => {
      stage=tr('nhận iPhone USB')
      const d=pickPhone((await device('list','devices')).devices)
      stage=tr('kiểm tra khóa màn hình')
      const info=await device('device','info','lockState','--device',d.identifier)
      if (info.passcodeRequired !== false || !info.unlockedSinceBoot) throw Error(tr('Hãy mở khóa iPhone.'))
      return d
    }
    const d=await phone()
    const checkIdle=async()=>{
      stage=tr('kiểm tra tiến trình')
      const ps=await run('/bin/ps',['-A','-o','comm='])
      if (!ps) throw Error(tr('Chưa xác nhận được trạng thái build trên Mac.'))
      if (/(^|\/)xcodebuild\s*$/m.test(ps)) throw Error(tr('Đã có xcodebuild đang chạy. Chờ build đó kết thúc.'))
    }
    await checkIdle()
    stage=tr('kiểm tra chứng chỉ ký')
    if (!(await run('/usr/bin/security',['find-identity','-v','-p','codesigning'])).includes('Apple Development:'))
      throw Error(tr('Không thấy chứng chỉ Apple Development hợp lệ.'))
    const description=version+' · SDK '+sdk+' · '+scheme+' · '+d.hardwareProperties.marketingName
    if (checkOnly) return {ok:true,answer:description}
    const {response}=await dialog.showMessageBox({
      type:'warning',message:tr('Build Debug, cài và mở trên iPhone này một lần?'),
      detail:description+' · …'+d.hardwareProperties.udid.slice(-5)+'\n'+project+
        tr('\nDự án có thể chạy script với quyền của bạn. Chỉ tiếp tục nếu bạn tin cậy mã hiện tại. Dùng cấu hình ký hiện có.'),
      buttons:[tr('Hủy'),tr('Build và cài')],defaultId:0,cancelId:0,
    })
    if (response!==1) return {ok:false,answer:tr('Đã hủy trên Mac trước khi build.')}
    ensure()
    release=acquire(root)
    const confirmed = projectAt(root)
    if (confirmed.project !== project || confirmed.scheme !== scheme) throw Error(tr('Dự án đã thay đổi sau khi duyệt.'))
    const samePhone=async()=>{
      const current = await phone()
      if (current.identifier !== d.identifier || current.hardwareProperties.udid !== d.hardwareProperties.udid) throw Error(tr('iPhone đích đã thay đổi.'))
    }
    await samePhone()
    await checkIdle()
    const derived=path.join(os.homedir(),'Library','Caches','BuildRelay','Debug',createHash('sha256').update(project).digest('hex'))
    const products=path.join(temp,'Products')
    stage='build Debug'
    progress(description+tr(' · Đang build Debug'))
    await run('/usr/bin/xcodebuild',['-quiet','-project',project,'-scheme',scheme,'-configuration','Debug',
      '-disableAutomaticPackageResolution','-destination','platform=iOS,id='+d.hardwareProperties.udid,
      '-derivedDataPath',derived,'CONFIGURATION_BUILD_DIR='+products,'build'],1800000)
    stage=tr('kiểm tra sản phẩm đã ký')
    const apps=fs.readdirSync(products,{withFileTypes:true}).filter(e=>e.isDirectory()&&e.name.endsWith('.app'))
    if (apps.length!==1) throw Error(tr('Cần đúng một ứng dụng vừa build.'))
    const app=path.join(products,apps[0].name)
    await run('/usr/bin/codesign',['--verify','--strict',app])
    const bundle=await run('/usr/bin/plutil',['-extract','CFBundleIdentifier','raw','-o','-',path.join(app,'Info.plist')])
    if (!/^[A-Za-z0-9][A-Za-z0-9.-]+$/.test(bundle)) throw Error(tr('Bundle ID không hợp lệ.'))
    await samePhone()
    stage=tr('cài lên iPhone')
    progress(tr('Đã build và xác minh chữ ký. Đang cài lên iPhone.'))
    const installed=await device('device','install','app','--device',d.identifier,app)
    // devicectl install uses bundleID. Some receipts use bundleIdentifier.
    // Never launch on a missing or contradictory identifier.
    const receipts = installed.installedApplications
    if (!Array.isArray(receipts) || !receipts.some(app => {
      const ids = [app?.bundleID, app?.bundleIdentifier].filter(id => id !== undefined)
      return ids.length > 0 && ids.every(id => id === bundle)
    })) throw Error(tr('Lệnh cài đã trả về thành công nhưng chưa xác nhận được mã ứng dụng. Chưa mở app.'))
    await samePhone()
    stage=tr('mở ứng dụng')
    progress(tr('Đã xác nhận cài đúng ứng dụng. Đang mở trên iPhone.'))
    const launched=await device('device','process','launch','--device',d.identifier,'--terminate-existing',bundle)
    const pid=launched.process?.processIdentifier
    if (!Number.isSafeInteger(pid) || pid < 1)
      throw Error(tr('Đã cài nhưng chưa nhận được mã tiến trình khi mở ứng dụng.'))
    await new Promise(resolve=>setTimeout(resolve,1500))
    stage=tr('xác minh tiến trình')
    const list=await device('device','info','processes','--device',d.identifier)
    ensure()
    if (!Array.isArray(list.runningProcesses) || !list.runningProcesses.some(p=>p?.processIdentifier===pid)) throw Error(tr('Đã cài nhưng chưa xác nhận app còn chạy.'))
    return {ok:true,answer:description+tr(' · Debug đã build, cài, mở và xác nhận tiến trình.')}
  } catch (e) {
    return {ok:false,answer:'iPhone · '+stage+' · '+(e.code || e instanceof SyntaxError ? tr('Kiểm tra công cụ và quyền trên Mac.') : e.message)}
  } finally {
    release?.()
    if (temp) { try { fs.rmSync(temp,{recursive:true,force:true}) } catch {} }
  }
}
module.exports={debugPhone,pickPhone,projectAt,acquire}
