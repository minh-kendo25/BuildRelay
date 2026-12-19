const assert = require('node:assert/strict')
const fs = require('node:fs')
module.exports = async (run) => {
  // Execute the same data-channel code on two peers. No STUN, database or external network.
  const source = fs
    .readFileSync('src/live.js', 'utf8')
    .replace(/import .*\n/g, '')
    .replaceAll('export ', '')
    .replace(/iceServers:[\s\S]*?19302'[\s\S]*?\]/, 'iceServers:[]')
  const result = await run(`(async()=>{
 const db={env:{device:{id:'sender'},mode:'lan'},rows:[{deviceId:'sender',type:'pipeline',id:'test-run',project:'isolated',state:'running',wire:'test-wire'}],scope:'test',async save(r){this.rows[1]=r;this.rows[1].time=Date.now();return r}}
 const relay={runStatus:async()=>({state:'running',log:'BuildRelay RTC OK'})}
 function init(){
 const i18n={tr:s=>s}
 ${source}
 return {tick,watch,close,logOf,running}
 }
 const sender=init(),receiver=init(),run=db.rows[0]
 sender.running.set(run.id,{ticket:{project:run.project},started:1,scope:'test'})
 await receiver.watch(run)
 for(let i=0;i<135;i++){
 await sender.tick();await receiver.tick()
 if(receiver.logOf(run)==='BuildRelay RTC OK')break
 await new Promise(r=>setTimeout(r,100))
 }
 sender.close(run.id);receiver.close(run.id)
 return receiver.logOf(run)
 })()`)
  assert.equal(result, 'BuildRelay RTC OK')
  console.log('WebRTC loopback log received in the renderer')
}
