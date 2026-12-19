const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {debugPhone} = require('../iphone.cjs')
const tmp = require('node:os').tmpdir()
for (const mode of ['success','cancel','changed','busy','locked','legacy','changed-after-install','invalid-pid','missing-id','conflicting-id','bad-install','crash','abort','sdk','denied','no-signing']) {
  test('local Debug flow with mocked Xcode · '+mode,async t=>{
    const folder=fs.mkdtempSync(path.join(tmp,'br-fixture-'))
    t.after(()=>fs.rmSync(folder,{recursive:true,force:true}))
    const dir=path.join(folder,'iosApp','Demo.xcodeproj','xcshareddata','xcschemes')
    fs.mkdirSync(dir,{recursive:true})
    fs.writeFileSync(path.join(dir,'Demo.xcscheme'),'<BuildableReference BuildableName="Demo.app"/>')
    const calls=[]
    let phones=0,valid=true
    const run=async(file,args)=>{
      let stdout=''
      if(args.includes('-version'))stdout='Xcode 27.3'
      if(args.includes('--show-sdk-version') && mode!=='sdk')stdout='27.3'
      if(file==='/bin/ps') {
        if(mode==='denied') throw Error('operation not permitted')
        stdout=mode==='busy'?'/usr/bin/xcodebuild':'/usr/bin/other'
      }
      if(file==='/usr/bin/security' && mode!=='no-signing')stdout='Apple Development: demo'
      if(file==='/usr/bin/plutil')stdout='org.example.app'
      if(args.includes('devicectl')){
        let result={}
        if(args.includes('devices')){
          phones++
          const udid=(phones>1 && mode==='changed') || (phones>3 && mode==='changed-after-install')?'second':'first'
          result.devices=[{identifier:'test',hardwareProperties:{udid,deviceType:'iPhone',marketingName:'test',reality:'physical'},deviceProperties:{developerModeStatus:'enabled',ddiServicesAvailable:true},connectionProperties:{transportType:'wired',pairingState:'paired'}}]
        }else if(args.includes('lockState'))result={passcodeRequired:mode==='locked',unlockedSinceBoot:true}
        else if(args.includes('install')){
          calls.push('install')
          const receipt = { bundleID: 'org.example.app' }
          if (mode === 'bad-install') receipt.bundleID = 'other'
          if (mode === 'missing-id' || mode === 'legacy') delete receipt.bundleID
          if (mode === 'legacy') receipt.bundleIdentifier = 'org.example.app'
          if (mode === 'conflicting-id') receipt.bundleIdentifier = 'other'
          result.installedApplications = [receipt]
        }else if(args.includes('launch')){
          calls.push('launch')
          result.process={processIdentifier:mode==='invalid-pid'?-1:54}
        }else if(args.includes('processes')) result.runningProcesses=mode==='crash'?[]:[{processIdentifier:54}]
        fs.writeFileSync(args.at(-1),JSON.stringify({info:{outcome:'success'},result}))
      }
      if(args.includes('build')){
        assert.ok(args.includes('platform=iOS,id=first') && args.includes('Debug'))
        assert.ok(!args.some(a=>/clean|simulator|allowProvisioning/i.test(a)))
        calls.push('build')
        const output=args.find(a=>a.startsWith('CONFIGURATION_BUILD_DIR=')).split('=')[1]
        fs.mkdirSync(path.join(output,'Demo.app'),{recursive:true})
        if(mode==='abort')valid=false
      }
      return {stdout}
    }
    const value=await debugPhone({folder,valid:()=>valid,dialog:{showMessageBox:async()=>({response:mode==='cancel'?0:1})}},run,async()=>({vars:{DEVELOPER_DIR:'/mock/Xcode.app/Contents/Developer'}}))
    assert.equal(value.ok,['success','legacy'].includes(mode),value.answer)
    assert.deepEqual(calls,mode==='abort'?['build']:['bad-install','missing-id','conflicting-id','changed-after-install'].includes(mode)?['build','install']:['success','legacy','crash','invalid-pid'].includes(mode)?['build','install','launch']:[])
  })
}
