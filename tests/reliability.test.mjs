import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID as uuid} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {prepare} from '../src/actions.mjs'
import {status} from '../src/relay-client.mjs'
import {inbox,transition,sessionInfo} from '../src/workflow.mjs'
import {receiverKey,scheduler,eligible} from '../src/auto.mjs'
import {card} from '../mobile/view.mjs'
import {acquire,pickPhone} from '../iphone.cjs'

const project = {type:'project',id:uuid()}, projectId=project.id
const receiver = {id:uuid(),os:'darwin',iphoneDebug:true,reports:[projectId+'/iOS'],codexProjects:[projectId+'/iOS'],receiverEpochs:{[projectId+'/iOS']:100}}
const sender = uuid()
const send = (rows,op,input,origin=sender) => prepare([project,...rows],projectId,op,{projectId,platform:'iOS',...input},uuid(),'win32',origin,[receiver])
const request = {title:'Check',agent:'Codex',os:'darwin'}
const job = {...send([],'request_job',request).item,revision:1,time:1}
const approved = {...transition(job,'approve',{revision:1}),revision:2}
const key=receiverKey('test',approved)
function dbFor(row) {
  return {scope:'test',env:{shared:[projectId],writable:[projectId],device:receiver,
    autoReports:{[key]:{since:90,projectSince:100}}},rows:[row],status:'Đã đồng bộ',
    async save(value){return this.rows[0]={...value,revision:value.revision+1}}}
}
test('same build, repeated outcome after a different result is a new event',()=>{
  const rows=[]
  for(const outcome of ['success','success','failed','success']){
    const r=send(rows,'record_build',{version:'1',buildNumber:'10',status:outcome})
    if(r.item) rows.unshift(r.item)
  }
  assert.equal(rows.length,3)
  assert.equal(status(rows,projectId,{projectId}).latest[0].state,'Thành công')
})
test('Unicode aliases, relative file names and feature pagination',()=>{
  const title='Cây thông'
  const feature={title,status:'partial',evidence:'test'}
  const a=send([],'report_feature',feature).item
  assert.throws(()=>send([a],'report_feature',{...feature,title:title.normalize('NFD')}),/Conflict/)
  const rows=Array.from({length:51},()=>({...a,id:uuid()}))
  assert.equal(status(rows,projectId,{projectId,offset:50}).features[0].id,rows[50].id)
  const s={id:uuid(),type:'session',project:projectId,state:'working',platform:'iOS',reported:Date.now(),files:[title],name:'A'}
  assert.ok(sessionInfo(s,[s,{...s,id:uuid(),name:'B',files:['./'+title.normalize('NFD')]}]).conflict)
})
test('receiver epoch tolerates skew but rejects old approvals after re-enable',()=>{
  const skewed={...approved,requestedAt:5,approvedAt:10}
  const db=dbFor(skewed)
  assert.ok(eligible(db,skewed))
  assert.ok(!eligible(db,{...skewed,receiverEpoch:undefined}))
  db.env.autoReports[key].projectSince=101
  assert.ok(!eligible(db,skewed))
})
test('different sender, retry, and device-specific review queue',()=>{
  assert.equal(send([job],'request_job',request).existing.id,job.id)
  assert.ok(send([job],'request_job',request,uuid()).item)
  assert.ok(send([{...job,state:'failed'}],'request_job',request).item)
  const r={...approved,index:1,steps:[...approved.steps,{role:'review',agent:'Codex'}]}
  const rows=[...Array.from({length:25},()=>({...r,id:uuid(),deviceId:uuid()})),r]
  assert.deepEqual(inbox(rows,projectId,'darwin','Codex','iOS',receiver.id),[r])
})
test('Debug operation cannot fall back to an unrelated manual job',()=>{
  const input={...request,operation:'iphone-debug'}
  assert.ok(send([job],'request_job',input).item.operation)
  const old = {...receiver,iphoneDebug:undefined}
  assert.throws(()=>prepare([project],projectId,'request_job',
    {projectId,platform:'iOS',...input},uuid(),'win32',sender,[old]), /iphoneDebug=true/)
  const expired = {...job,receiverEpoch:50}
  assert.equal(send([expired],'request_job',request).item.receiverEpoch,100)
  assert.throws(()=>send([],'request_job',{...input,os:'win32'}))
  assert.throws(()=>send([],'request_job',{...input,role:'inspect'}))
})
test('failed chat on mobile and missing phone both fail closed',()=>{
  assert.match(card({type:'chat',state:'done',autoFailed:true},[]),/Cần xử lý/)
  assert.throws(()=>pickPhone([]))
  assert.throws(()=>pickPhone([{hardwareProperties:{deviceType:'iPhone',reality:'simulated'}}]))
})
test('build mutex rejects duplicate starts and releases exactly once',()=>{
  const dir=mkdtempSync(join(tmpdir(),'br-tests-'))
  try {
    const release=acquire(dir)
    assert.throws(()=>acquire(dir))
    release()
    const next=acquire(dir)
    release()
    assert.throws(()=>acquire(dir))
    next()
  } finally {rmSync(dir,{recursive:true,force:true})}
})
test('lost result write survives receiver restart without rerunning Codex',async()=>{
  const db=dbFor(approved),save=db.save.bind(db)
  let runs=0
  const api={async runReport(){runs++;return {ok:true,answer:'tested'}}}
  const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem(k){return this[k]},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}}})
  try{
    db.save=async r=>{if(r.state==='done')throw Error('offline');return save(r)}
    await scheduler(db,api,()=>{}).tick()
    assert.equal(db.rows[0].state,'running')
    db.save=save
    await scheduler(db,api,()=>{}).tick()
    assert.equal(db.rows[0].state,'done')
    assert.equal(runs,1)
  }finally{if(prior)Object.defineProperty(globalThis,'localStorage',prior);else delete globalThis.localStorage}
})

test('one transient milestone failure retries only the write',async()=>{
  const db=dbFor(approved),save=db.save.bind(db)
  let emit, attempts=0, runs=0, stops=0
  db.save=async r=>{
    if(r.state==='running' && r.steps[0].progress?.length && ++attempts===1) throw Error('temporary')
    return save(r)
  }
  const api={onCodexProgress(f){emit=f},async stopReport(){stops++},async runReport(k,row){
    runs++
    emit({id:row.id,token:row.autoId,note:'progress'})
    return {ok:true,answer:'tested'}
  }}
  await scheduler(db,api,()=>{}).tick()
  assert.deepEqual([attempts,runs,stops,db.rows[0].state],[2,1,0,'done'])
})
