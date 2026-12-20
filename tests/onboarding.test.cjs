const test = require('node:test')
const assert = require('node:assert/strict')
const { onboarding } = require('../onboarding.cjs')
const { version, vi, en } = require('../terms.json')

test('skipping onboarding is not acceptance, including after a terms change', () => {
  for (const terms of [undefined, {version:'old',acceptedAt:1}, {version,acceptedAt:null}]) {
    const settings = { terms, hideTour:true }
    const gate = onboarding(settings, () => assert.fail('unexpected write'))
    assert.equal(gate.accepted(),false)
    for (const method of ['init','login','publish','runReport','connectCodex','toggleProject','startRun','switchMode','allowWrites','lanSetup']) {
      assert.equal(gate.allows(method),false,method)
    }
    for (const input of [null, {version, hide:true}, {version,agree:1,hide:false}, {version:'old',agree:true,hide:true}])
      assert.throws(()=>gate.finish(input))
    assert.equal(gate.accepted(),false)
  }
})

test('acceptance survives restart, respects language and keeps permissions unchanged', () => {
  const original = {mode:'local', language:'en', folders:{}, mcp:false}
  let disk
  const save = (name, value) => {
    assert.equal(name,'settings')
    disk = structuredClone(value)
  }
  const gate = onboarding({...original},save)
  const receipt = gate.finish({version,agree:true,hide:true})
  assert.ok(receipt.accepted && receipt.hide)
  assert.deepEqual(disk,{...original,terms:{version,acceptedAt:receipt.acceptedAt,language:'en'},hideTour:true})
  const restored = onboarding(disk,save)
  assert.ok(restored.allows('init'))
  assert.equal(restored.finish({version,hide:false}).acceptedAt,receipt.acceptedAt)
  assert.equal(disk.hideTour,false)
  assert.equal(vi.length,en.length)
})
test('failed saves leave the app locked', () => {
  const gate = onboarding({},()=>{throw Error('Read only')})
  assert.throws(()=>gate.finish({version,agree:true,hide:true}),/Read only/)
  assert.equal(gate.allows('init'),false)
})
