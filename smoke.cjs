const fs = require('node:fs')
const assert = require('node:assert/strict')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
module.exports = async (win, app) => {
  const run = (code) => win.webContents.executeJavaScript(code)
  const click = async (action) => {
    await run(`document.querySelector('[data-act="${action}"]').click()`)
    await wait(170)
  }
  const submit = async (name) => {
    await run(
      `document.querySelector('input[name=name]').value='${name}'; document.querySelector('form').requestSubmit();true`,
    )
    await wait(240)
  }
  await wait(900)
  const screenshot = async (name) =>
    fs.writeFileSync(
      'work/' + name + '.png',
      (await win.webContents.capturePage()).toPNG(),
    )
  await screenshot('preview')
  assert.equal(await run('document.querySelectorAll(".card").length'), 0)
  assert.equal(
    await run('document.querySelectorAll(".projects button").length'),
    0,
  )
  assert.equal(
    await run('document.querySelectorAll(".welcome [data-act=login]").length'),
    1,
  )
  await click('new:project')
  await submit('BuildRelay')
  assert.equal(await run('document.querySelectorAll(".card").length'), 2)
  await click('new:task')
  await submit('Check')
  await click('build:Android')
  await run("document.querySelector('[name=detail]').value='42'")
  await submit('1.2.3')
  console.log(await run('document.body.innerText.slice(0,650)'))
  assert.match(await run('document.body.innerText'), /1.2.3/)
  await click('mcp')
  await click('toggle')
  await wait(1200)
  await screenshot('ai')
  const prompts = await run(`(async()=>{
    const out=[]
    for(const client of ['Codex','Claude Code','Antigravity','Claude Desktop','ChatGPT']){
      const select=document.querySelector('[name=client]')
      select.value=client
      select.dispatchEvent(new Event('change',{bubbles:true}))
      out.push(document.querySelector('pre').textContent)
    }
    return out
  })()`)
  assert.equal(new Set(prompts).size, 5)
  assert.match(prompts[0], /mcp_servers/)
  assert.match(prompts[4], /Check/)
  assert.doesNotMatch(prompts[4], /shared.json/)
  const config = await run('window.relay.init()')
  assert.equal(config.mcp, true)
  fs.writeFileSync('work/config.json', JSON.stringify(config))
  await click('cancel')
  const path = require('node:path')
  const { randomUUID } = require('node:crypto')
  const inbox = path.join(path.dirname(config.args[1]), 'relay-inbox')
  fs.mkdirSync(inbox, { recursive: true })
  for (const agent of ['Codex', 'Claude Code']) {
    const eventId = randomUUID()
    const event = {
      type: 'session',
      id: randomUUID(),
      eventId,
      agent,
      project: config.shared[0],
      state: 'working',
      name: 'Kiểm tra đăng nhập',
      files: ['src/login.js'],
      reported: Date.now(),
      platform: 'Android',
      os: 'win32',
    }
    fs.writeFileSync(path.join(inbox, eventId + '.json'), JSON.stringify(event))
  }
  await click('monitor')
  await wait(4700)
  assert.equal(await run('document.querySelectorAll(".session .s2").length'), 2)
  await screenshot('sessions')
  await click('cancel')
  await win.reload()
  await wait(1500)
  assert.match(await run('document.body.innerText'), /Check/)
  app.exit(0)
}
