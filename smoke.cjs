const fs = require('node:fs')
const assert = require('node:assert/strict')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
module.exports = async (win, app) => {
  const run = (code) => win.webContents.executeJavaScript(code)
  const click = async (action) => {
    assert.ok(
      await run(`!!document.querySelector('[data-act="${action}"]')`),
      'Missing button: ' + action,
    )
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
  await click('nav:devices')
  await click('device:lan')
  await click('device:join')
  await run(
    "document.querySelector('dialog [name=value]').value='bad-code'; document.querySelector('dialog form').requestSubmit(); true",
  )
  await wait(300)
  assert.match(
    await run("document.querySelector('dialog .error').textContent"),
    /sai định dạng/,
  )
  assert.equal(await run("document.querySelector('#lanProgress').hidden"), true)
  await click('cancel')
  await click('device:name')
  await submit('Máy Windows')
  await click('device:filter:old')
  await click('device:filter:all')
  assert.match(await run('document.body.innerText'), /Máy Windows/)
  await wait(600)
  win.webContents.invalidate()
  await wait(750)
  await screenshot('devices')
  // Real, isolated TLS traffic. Only bind to this test machine.
  const lan = require('./dist/lan.cjs')
  const realAddresses = lan.addresses
  const realInterfaces = lan.interfaces
  lan.interfaces = () => [{ name: 'Loopback test', ip: '127.0.0.1' }]
  lan.addresses = () => ['127.0.0.1']
  await run("relay.lanSetup('create','127.0.0.1')").catch(() => {})
  await wait(1800)
  assert.equal(await run('relay.init().then(e=>e.mode)'), 'lan')
  const { safeStorage } = require('electron')
  const saved = JSON.parse(
    fs.readFileSync(
      require('node:path').join(app.getPath('userData'), 'settings.json'),
      'utf8',
    ),
  )
  const room = JSON.parse(
    safeStorage.decryptString(Buffer.from(saved.room, 'base64')),
  )
  const remote = lan.parse(lan.invite(room, '127.0.0.1'))
  await click('nav:devices')
  await click('device:address')
  await run("document.querySelector('dialog form').requestSubmit(); true")
  await wait(350)
  assert.equal(await run('relay.init().then(e=>e.lanAddress)'), '127.0.0.1')
  const mac = {
    id: require('node:crypto').randomUUID(),
    os: 'darwin',
    name: 'MacBook Pro',
    agents: ['Codex'],
    version: '0.9.0',
  }
  const mac2 = {
    ...mac,
    id: require('node:crypto').randomUUID(),
    name: 'Mac mini',
    agents: ['Claude Code'],
  }
  const project = {
    id: require('node:crypto').randomUUID(),
    type: 'project',
    revision: 1,
    name: 'BuildRelay',
    time: Date.now(),
  }
  await lan.exchange(remote, { device: mac, item: project })
  await lan.exchange(remote, { device: mac2 })
  await click('device:check')
  await wait(4300)
  win.webContents.invalidate()
  await wait(700)
  assert.equal(await run("document.querySelectorAll('.deviceBox').length"), 3)
  await screenshot('devices-many')
  await click('device:job:' + mac2.id)
  assert.equal(await run("document.querySelector('[name=os]').value"), mac2.id)
  await submit('Test Mac mini')
  await wait(400)
  const sync = await lan.exchange(remote, { device: mac })
  assert.equal(sync.result.find((r) => r.type === 'job')?.deviceId, mac2.id)
  await click('nav:devices')
  await click('device:chat:' + mac.id)
  assert.equal(await run("document.querySelector('#st-os').value"), mac.id)
  await run("document.querySelector('#st-input').value='Ping'")
  await click('studio:send')
  const chats = (await lan.exchange(remote, { device: mac })).result.filter(
    (r) => r.type === 'chat',
  )
  assert.equal(chats[0]?.deviceId, mac.id)
  assert.ok(chats[0].threadId)
  assert.equal(chats[0].receivedAt, undefined)
  const pc = await run('relay.init().then(e=>e.device)')
  const incoming = {
    ...chats[0],
    id: require('node:crypto').randomUUID(),
    threadId: require('node:crypto').randomUUID(),
    threadName: 'QA',
    senderId: mac.id,
    senderName: mac.name,
    deviceId: pc.id,
    deviceName: pc.name,
    os: pc.os,
    name: 'Hello from Mac',
  }
  await lan.exchange(remote, { device: mac, item: incoming })
  for (let j = 0; j < 30; j++) {
    if (
      (await lan.exchange(remote, { device: mac })).result.find(
        (r) => r.id === incoming.id,
      )?.receivedAt
    )
      break
    await wait(300)
  }
  assert.equal(
    (await lan.exchange(remote, { device: mac })).result.find(
      (r) => r.id === incoming.id,
    )?.revision,
    2,
  )
  await click('new:project')
  await submit('Relay QA')
  await click('nav:home')
  await click('nav:studio')
  await click('studio:inbox')
  assert.equal(await run('document.querySelectorAll(".st-letter").length'), 0)
  assert.equal(
    await run('document.querySelectorAll("#projectTabs .count").length'),
    0,
  )
  await click('cancel')
  await click('go:' + project.id)
  await click('nav:home')
  await click('nav:studio')
  await click('studio:inbox')
  await click('studio:letter:' + incoming.id)
  assert.equal(
    await run("document.querySelector('#st-thread').value"),
    incoming.threadId,
  )
  assert.match(await run('document.body.innerText'), /Hello from Mac/)
  await wait(4100)
  win.webContents.invalidate()
  await wait(550)
  await screenshot('incoming')
  await click('studio:manual:' + incoming.id)
  await run(
    "document.querySelector('textarea[name=answer]').value='Windows received';document.querySelector('dialog form').requestSubmit();true",
  )
  await wait(600)
  const answer = (await lan.exchange(remote, { device: mac })).result.find(
    (r) => r.id === incoming.id,
  )
  assert.equal(answer.answer, 'Windows received')
  assert.equal(answer.manual, true)
  {
    const legacy = {
      id: require('node:crypto').randomUUID(),
      type: 'chat',
      state: 'ready',
      agent: 'Codex',
      os: pc.os,
      platform: 'iOS',
      deviceId: pc.id,
      project: project.id,
      name: 'Old request',
      revision: 1,
      time: Date.now(),
      sent: Date.now(),
    }
    await lan.exchange(remote, { device: mac, item: legacy })
    await click('quickAI:' + project.id)
    await wait(4300)
    await click('studio:inbox')
    await click('studio:letter:' + legacy.id)
    assert.match(await run('document.body.innerText'), /Ghép tin cũ/)
    const clipboard = require('electron').clipboard
    const originalCopy = clipboard.writeText
    let prompt
    try {
      clipboard.writeText = (text) => {
        prompt = text
      }
      assert.notEqual(clipboard.writeText, originalCopy)
      await click('studio:prompt')
      await wait(600)
    } finally {
      clipboard.writeText = originalCopy
    }
    const pairing = JSON.parse(prompt.match(/connect_chat .*?({.*?})/)[1])
    assert.equal(pairing.sessionId, legacy.id)
    assert.equal(pairing.deviceId, pc.id)
    const snapshot = await run('relay.init().then(e=>e.args[1])')
    const { write, waitChat } = await import('./src/relay-client.mjs')
    assert.ok(
      (await write(snapshot, project.id, 'connect_chat', pairing)).saved,
    )
    const { label, deviceId, ...route } = pairing
    const { next } = await waitChat(snapshot, project.id, route)
    assert.equal(next.text, legacy.name)
    const claim = {
      ...route,
      messageId: next.messageId,
      revision: next.revision,
    }
    const claimedChat = await write(snapshot, project.id, 'claim_chat', claim)
    await write(snapshot, project.id, 'reply_chat', {
      ...claim,
      revision: claimedChat.revision,
      answer: 'Reply to old request',
    })
    assert.equal(
      (await lan.exchange(remote, { device: mac })).result.find(
        (r) => r.id === legacy.id,
      ).answer,
      'Reply to old request',
    )
    const { ipcMain } = require('electron')
    const autoRow = {
      ...incoming,
      id: require('node:crypto').randomUUID(),
      threadId: require('node:crypto').randomUUID(),
      sent: Date.now(),
      time: Date.now(),
    }
    for (const name of ['toggleReports', 'runReport'])
      ipcMain.removeHandler(name)
    const pickerDialog = require('electron').dialog
    const pickFolder = pickerDialog.showOpenDialog
    pickerDialog.showOpenDialog = async () => ({ filePaths: [process.cwd()] })
    ipcMain.handle('toggleReports', (_, key, on) => ({
      active: on ? { [key]: { since: autoRow.sent } } : {},
    }))
    ipcMain.handle('runReport', (_, key, r) => ({
      ok: true,
      answer:
        r.type === 'job'
          ? 'Windows đã nhận và phân tích.'
          : r.id === autoRow.id
            ? 'Automatic report'
            : 'Wrong request',
    }))
    await click('studio:reports')
    pickerDialog.showOpenDialog = pickFolder
    await lan.exchange(remote, { device: mac, item: autoRow })
    let received
    for (let i = 0; i < 40 && !received?.answer; i++) {
      await wait(350)
      received = (await lan.exchange(remote, { device: mac })).result.find(
        (r) => r.id === autoRow.id,
      )
    }
    assert.equal(received?.answer, 'Automatic report')
    assert.equal(received?.revision, 4)
    console.log('Auto receiver on LAN: receipt, claim and reply OK')
    await click('nav:reports')
    const { prepare } = await import('./src/actions.mjs')
    const { transition } = await import('./src/workflow.mjs')
    const cli = (cmd, ...opts) =>
      require('./dist/cli.cjs').run(snapshot, [
        cmd,
        '--project',
        project.id,
        ...opts,
      ])
    const input = {
      projectId: project.id,
      title: 'Kiểm tra tiến độ trên Windows',
    }
    const inbound = prepare(
      [project],
      project.id,
      'dispatch',
      input,
      require('node:crypto').randomUUID(),
      mac.os,
      mac.id,
      [{ ...pc, reports: [project.id + '/iOS'] }],
    ).item
    mac.reports = [project.id + '/Android']
    await lan.exchange(remote, {
      device: mac,
      item: { ...inbound, revision: 1, time: Date.now() },
    })
    const inboundStatus = await cli(
      'reports',
      '--id',
      inbound.id,
      '--seconds',
      '18',
    )
    assert.equal(inboundStatus.reports[0]?.state, 'done')
    assert.equal(
      inboundStatus.reports[0]?.result,
      'Windows đã nhận và phân tích.',
    )
    assert.equal(inboundStatus.targets[0].deviceId, mac.id)
    const sent = await cli('dispatch', '--title', 'Kiểm tra tiến độ trên Mac')
    assert.equal(sent.deviceId, mac.id)
    assert.equal(sent.state, 'ready')
    const job = (await lan.exchange(remote, { device: mac })).result.find(
      (r) => r.id === sent.id,
    )
    const worker = {
      agent: 'Codex',
      os: mac.os,
      sessionId: require('node:crypto').randomUUID(),
    }
    const claimedJob = transition(job, 'claim', {
      ...worker,
      revision: job.revision,
    })
    claimedJob.revision++
    await lan.exchange(remote, {
      device: mac,
      item: { ...claimedJob, time: Date.now() },
    })
    const completed = transition(claimedJob, 'finish', {
      ...worker,
      revision: claimedJob.revision,
      result: 'Mac đã kiểm tra lịch sử Git.',
    })
    await lan.exchange(remote, {
      device: mac,
      item: {
        ...completed,
        revision: completed.revision + 1,
        time: Date.now(),
      },
    })
    const response = (await cli('reports', '--id', sent.id, '--seconds', '12'))
      .reports[0]
    assert.equal(response.result, 'Mac đã kiểm tra lịch sử Git.')
    assert.equal(
      (
        await cli(
          'ack',
          '--id',
          sent.id,
          '--revision',
          String(response.revision),
        )
      ).acknowledged,
      true,
    )
    await wait(600)
    assert.match(
      await run('document.querySelector("main").innerText'),
      /Đã xác nhận/,
    )
    win.webContents.invalidate()
    await wait(450)
    await screenshot('reports')
    console.log(
      'LAN automatic dispatch, receive, shared report and sender confirmation OK',
    )
    await click('quickAI:' + project.id)
    console.log(
      'Legacy message paired via UI prompt, claimed and answered across LAN',
    )
  }
  console.log(
    'Directed delivery, inbox, manual response and acknowledgement OK',
  )
  await click('nav:devices')
  await click('device:leave')
  await run("document.querySelector('dialog form').requestSubmit();true")
  await wait(1500)
  assert.equal(await run('relay.init().then(e=>e.mode)'), 'local')
  assert.equal(
    await run("document.querySelectorAll('.projects button').length"),
    0,
  )
  lan.addresses = realAddresses
  lan.interfaces = realInterfaces
  console.log(
    'Three LAN devices, isolated workspace, directed job/chat and exit OK',
  )
  await click('new:project')
  await submit('BuildRelay')
  assert.ok(await run('!!document.querySelector(".reportPage")'))
  await click('nav:home')
  assert.equal(await run('document.querySelectorAll(".card").length'), 2)
  await click('new:task')
  await submit('Check')
  await click('build:Android')
  await run("document.querySelector('[name=detail]').value='42'")
  await submit('1.2.3')
  console.log(await run('document.body.innerText.slice(0,650)'))
  assert.match(await run('document.body.innerText'), /1.2.3/)
  const switchState = (selector) =>
    run(
      `document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-checked')`,
    )
  const quick = await run(
    'document.querySelector("header [role=switch]").dataset.act',
  )
  assert.equal(await switchState('header [role=switch]'), 'false')
  await click(quick)
  assert.equal(await switchState('header [role=switch]'), 'true')
  assert.equal(await run('document.querySelector("dialog").open'), false)
  assert.match(
    await run('document.querySelector(".aiSettings").innerText'),
    /AI · Đọc và ghi/,
  )
  assert.deepEqual(await run('relay.init().then(e=>e.writable)'), [
    quick.split(':')[1],
  ])
  await click(quick)
  assert.equal(await run('relay.init().then(e=>e.mcp)'), false)
  await click('mcp')
  assert.equal(await switchState('dialog [data-act=toggle]'), 'false')
  assert.equal(await switchState('dialog [data-act=writes]'), 'true')
  const { clipboard } = require('electron')
  const original = clipboard.writeText
  let copied
  try {
    clipboard.writeText = (text) => {
      copied = text
    }
    await click('prompt')
  } finally {
    clipboard.writeText = original
  }
  assert.match(copied, /record_build/)
  assert.match(copied, /request_job/)
  assert.match(copied, /Chỉ dùng tài nguyên miễn phí/)
  assert.equal(await run('typeof relay.armReceiver'), 'undefined')
  assert.equal(await run('typeof relay.runAnalysis'), 'undefined')
  assert.match(copied, /check_connection/)
  assert.match(copied, /--cli ping --project/)
  assert.match(
    await run('document.querySelector(".aiSignals").innerText'),
    /Chờ AI kết nối/,
  )
  assert.equal(await switchState('dialog [data-act=toggle]'), 'true')
  await click('writes')
  assert.match(
    await run('document.querySelector(".aiSettings").innerText'),
    /AI · Chỉ đọc/,
  )
  await click('toggle')
  assert.equal(await switchState('dialog [data-act=writes]'), 'false')
  await click('toggle')
  assert.deepEqual(await run('relay.init().then(e=>e.writable)'), [])
  assert.doesNotMatch(
    await run('document.querySelector("pre").textContent'),
    /record_build/,
  )
  await click('writes')
  assert.equal(await switchState('dialog [data-act=writes]'), 'true')
  await wait(1400)
  win.webContents.invalidate()
  await wait(550)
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
  for (const text of prompts) assert.match(text, /Không mua thêm lượt/)
  assert.match(prompts[0], /mcp_servers/)
  assert.match(prompts[4], /Check/)
  assert.doesNotMatch(prompts[4], /shared.json/)
  assert.doesNotMatch(prompts[4], /check_connection|--cli ping/)
  const config = await run('window.relay.init()')
  assert.equal(config.mcp, true)
  if (config.mcpCommand) {
    assert.ok(prompts[0].includes(JSON.stringify(config.mcpCommand)))
    assert.doesNotMatch(prompts[0], /ELECTRON_RUN_AS_NODE/)
    assert.equal(
      fs
        .readFileSync(config.args[0])
        .equals(fs.readFileSync('dist/bridge.cjs')),
      true,
    )
  } else assert.match(prompts[0], /ELECTRON_RUN_AS_NODE/)
  fs.writeFileSync('work/config.json', JSON.stringify(config))
  await click('cancel')
  const path = require('node:path')
  const { randomUUID } = require('node:crypto')
  const { dialog } = require('electron')
  const picker = dialog.showOpenDialog
  const folderKey = (owner, platform) =>
    JSON.stringify([owner, config.shared[0], platform])
  try {
    for (const platform of ['Android', 'iOS']) {
      dialog.showOpenDialog = async () => ({
        filePaths: [path.resolve('work', platform)],
      })
      await run(
        'relay.folder(' + JSON.stringify(folderKey('local', platform)) + ')',
      )
    }
  } finally {
    dialog.showOpenDialog = picker
  }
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
  await click('nav:hub')
  await wait(180)
  assert.equal(
    await run('document.querySelectorAll(".hub .session .s2").length'),
    2,
  )
  await click('hub:tab:memory')
  await click('hub:memory')
  await run(
    `document.querySelector('textarea').value='Giữ riêng hai thư mục';true`,
  )
  await submit('Quy ước')
  assert.match(
    await run('document.querySelector("main").innerText'),
    /Giữ riêng/,
  )
  await click('hub:tab:feature')
  await click('hub:feature')
  await run(`document.querySelector('[name=Android]').value='complete';true`)
  await submit('Đăng nhập')
  assert.match(await run('document.querySelector("main").innerText'), /Chưa rõ/)
  await click(
    await run(
      'document.querySelector("[data-act^=\'hub:assign:\']").dataset.act',
    ),
  )
  await run(
    `document.querySelector('[name=chain]').click(); document.querySelector('form').requestSubmit();true`,
  )
  await wait(400)
  assert.equal(await run('document.querySelectorAll(".jobRow").length'), 1)
  await click('hub:tab:live')
  await wait(4200)
  win.webContents.invalidate()
  await wait(850)
  await screenshot('control')
  await win.setContentSize(1000, 690)
  await wait(320)
  await screenshot('compact')
  assert.equal(
    await run(
      'document.querySelector(".aiLive").scrollWidth > document.querySelector(".aiLive").clientWidth',
    ),
    false,
  )
  assert.equal(
    await run(
      'document.querySelector("main").scrollWidth > document.querySelector("main").clientWidth',
    ),
    false,
  )
  win.setContentSize(1320, 865)
  const jobAction = await run('document.querySelector(".jobRow").dataset.act')
  await click(jobAction)
  await click(jobAction.replace(':open:', ':approve:'))
  assert.match(
    await run('document.querySelector(".jobRow").innerText'),
    /Chờ nhận/,
  )
  await click(jobAction)
  await click(jobAction.replace(':open:', ':answer:'))
  await run(
    `document.querySelector('textarea').value='Đã xác nhận trên máy'; document.querySelector('[name=outcome]').value='finish';document.querySelector('form').requestSubmit();true`,
  )
  await wait(400)
  const manual = await run(
    'relay.init().then(e=>e.local.find(r=>r.type==="job"))',
  )
  assert.equal(manual.steps[0].manual, true)
  assert.equal(manual.steps[0].result, 'Đã xác nhận trên máy')
  assert.equal(manual.index, 1)
  await click('hub:listen')
  assert.equal(
    await run(`document.querySelector('[data-act^="hub:arm:"]')`),
    null,
  )
  await click('cancel')
  await click('hub:phone')
  await wait(200)
  assert.ok(await run('document.querySelector(".phoneQr")?.naturalWidth'))
  await click('cancel')
  await click('nav:studio')
  await wait(3600)
  win.webContents.invalidate()
  await wait(950)
  await screenshot('studio')
  await require('./tests/rtc.cjs')(run)
  assert.ok(await run("!!document.querySelector('#st-input')"))
  await run(
    "let draft=document.querySelector('#st-input');draft.value='Kiểm tra phiên';draft.dispatchEvent(new Event('input'));true",
  )
  await click('studio:agent:Claude Code')
  assert.equal(await run("document.querySelector('#st-input').value"), '')
  await click('studio:agent:Codex')
  assert.equal(
    await run("document.querySelector('#st-input').value"),
    'Kiểm tra phiên',
  )
  await click('studio:send')
  assert.match(await run('document.body.innerText'), /Đang chờ phiên AI/)
  await click('studio:tab:skills')
  await click('studio:save')
  await click('studio:tab:stats')
  assert.match(await run('document.body.innerText'), /Đầu vào/)
  await click('studio:tab:build')
  await click('studio:allow')
  await click('cancel')
  await click('settings')
  await click('studio:notifications')
  assert.match(
    await run('document.querySelector("#notifications").innerText'),
    /mọi dự án/,
  )
  await click('cancel')
  await click('nav:home')
  await win.reload()
  await wait(1500)
  assert.equal(await switchState('header [role=switch]'), 'true')
  assert.deepEqual(await run('relay.init().then(e=>e.writable)'), config.shared)
  assert.ok(await run('!!document.querySelector(".reportPage")'))
  await click('nav:home')
  assert.match(await run('document.body.innerText'), /Check/)
  // Run the real loopback and renderer transitions with an isolated fake identity.
  const updates = require('./updates.cjs')
  updates.check = async (current) => ({
    current,
    version: '1.2.4',
    ready: true,
  })
  const authBridge = require('./sync.cjs')
  const login = authBridge.login
  let confirmation
  authBridge.login = (_, config, id) =>
    login(
      {
        async openExternal(address) {
          const callback = new URL(
            'http://127.0.0.1:' + new URL(address).hash.slice(1),
          )
          confirmation = fetch(callback, {
            method: 'POST',
            headers: { Origin: callback.origin },
            body: 'mock.google.token',
            signal: AbortSignal.timeout(15000),
          }).then((response) => response.status)
        },
      },
      config,
      id,
    )
  const user = {
    localId: 'testuser',
    email: 'test@example.invalid',
    emailVerified: true,
    providerUserInfo: [],
  }
  const now = Math.floor(Date.now() / 1000)
  const encode = (object) =>
    Buffer.from(JSON.stringify(object)).toString('base64url')
  const idToken =
    encode({ alg: 'none' }) +
    '.' +
    encode({ sub: user.localId, iat: now, exp: now + 3600, auth_time: now }) +
    '.test'
  win.webContents.session.protocol.handle('https', (request) => {
    const url = new URL(request.url)
    if (url.hostname !== 'identitytoolkit.googleapis.com')
      return new Response('', { status: 503 })
    const body = url.pathname.endsWith('accounts:lookup')
      ? { users: [user] }
      : { ...user, idToken, refreshToken: 'test', expiresIn: '3600' }
    return Response.json(body, {
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
  await click('settings')
  await click('checkUpdates')
  assert.match(
    await run('document.querySelector("dialog").innerText'),
    /1\.2\.4/,
  )
  assert.ok(await run(`!!document.querySelector('[data-act="install:1.2.4"]')`))
  await click('install:1.2.4')
  assert.match(
    await run('document.querySelector("#updateDetail").innerText'),
    /Tải thủ công/,
  )
  await click('later:1.2.4')
  console.log('Testing login')
  const originalLocal = await run('relay.init().then(env => env.local)')
  assert.equal(originalLocal.filter((row) => row.type === 'session').length, 2)
  await click('settings')
  await click('login')
  assert.ok(confirmation)
  const status = await confirmation
  console.log('Browser callback', status)
  assert.equal(status, 200)
  await wait(400)
  assert.equal(await run('document.querySelector("dialog").open'), false)
  assert.match(
    await run('document.querySelector(".account").innerText'),
    /test@example.invalid/,
  )
  assert.equal(
    await run('document.querySelectorAll(".projects button").length'),
    1,
  )
  await click('nav:home')
  assert.match(await run('document.body.innerText'), /Check/)
  assert.match(await run('document.body.innerText'), /1\.2\.3/)
  assert.doesNotMatch(
    await run('document.querySelector(".sync").innerText'),
    /Đã đồng bộ/,
  )
  assert.equal(await run('relay.init().then(env => env.mcp)'), false)
  const folders = await run('relay.init().then(env => env.folders)')
  for (const platform of ['Android', 'iOS']) {
    assert.equal(
      folders[folderKey('testuser', platform)],
      path.resolve('work', platform),
    )
  }
  assert.equal(
    await run(
      'relay.cloudReady("anotherUser").then(data => data.local.length)',
    ),
    0,
  )
  await click('settings')
  await click('retrySync')
  await wait(1500)
  await click('nav:home')
  assert.match(await run('document.body.innerText'), /Check/)
  assert.match(
    await run('document.querySelector(".account").innerText'),
    /test@example.invalid/,
  )
  await click('settings')
  await click('local')
  await wait(1400)
  await click('nav:home')
  assert.match(await run('document.body.innerText'), /Check/)
  assert.equal(await run('window.relay.init().then(env=>env.mode)'), 'local')
  assert.deepEqual(
    await run('relay.init().then(env => env.local)'),
    originalLocal,
  )
  assert.equal(fs.existsSync(config.args[1]), false)
  await click('mcp')
  await click('toggle')
  assert.ok(fs.existsSync(config.args[1]))
  await require('./tests/commands.cjs')({ config, click, run, screenshot })
  await click('cancel')
  await click('nav:home')
  const initial = await run(
    'document.querySelector(".projects .current").dataset.act',
  )
  await click('new:project')
  await submit('Nori Studio')
  await click('nav:home')
  await click('new:task')
  await submit('Thiết kế màn hình đăng nhập')
  await click('new:task')
  await submit('Kiểm tra đồng bộ trên hai máy')
  await click('build:Android')
  await run("document.querySelector('[name=detail]').value='42'")
  await submit('1.2.3')
  await click('new:note')
  await submit('Quy ước đặt tên nhánh')
  const other = await run(
    'document.querySelector(".projects .current").dataset.act',
  )
  assert.equal(await switchState('header [role=switch]'), 'false')
  await click('nav:hub')
  assert.equal(
    await run("document.querySelectorAll('.jobRow,.hub .session').length"),
    0,
  )
  await click('hub:tab:memory')
  assert.doesNotMatch(
    await run('document.querySelector("main").innerText'),
    /Giữ riêng/,
  )
  await click('nav:studio')
  await click('studio:tab:chat')
  assert.equal(await run("document.querySelector('#st-input').value"), '')
  await click('new:project')
  await submit('Atlas')
  await click('new:project')
  await submit('Orbit Labs')
  await click(other)
  await wait(4200)
  win.webContents.invalidate()
  await wait(1100)
  await screenshot('workspace')
  await win.setContentSize(1000, 690)
  await wait(350)
  await screenshot('small-home')
  for (const tab of ['home', 'task', 'note', 'build', 'hub', 'studio']) {
    await click('nav:' + tab)
    assert.equal(
      await run(`document.querySelector("header h1").innerText`),
      'Nori Studio',
    )
    assert.equal(
      await run(
        `document.querySelector("#projectTabs [aria-current]").dataset.act`,
      ),
      'nav:' + tab,
    )
    assert.equal(
      await run(
        `['main','header','#projectTabs'].some(s=>{const el=document.querySelector(s);return el.scrollWidth>el.clientWidth})`,
      ),
      false,
      tab,
    )
  }
  await click('nav:devices')
  assert.equal(
    await run('document.querySelector("#projectTabs").childElementCount'),
    0,
  )
  assert.equal(
    await run('document.querySelector("#deviceProject").value'),
    other.slice(3),
  )
  await click(initial)
  await click('nav:home')
  assert.doesNotMatch(
    await run('document.querySelector("main").innerText'),
    /Thiết kế màn hình/,
  )
  await click('nav:hub')
  await click('hub:tab:live')
  assert.ok(await run('document.querySelectorAll(".hub .session").length>=2'))
  console.log(
    'Project navigation, scoped AI, devices, draft and compact layout OK',
  )
  console.log(
    'Update prompt, Google callback, persisted session, logout and local project verified',
  )
  app.exit(0)
}
