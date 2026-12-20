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
  const screenshot = async (name) => {
    // A resized or occluded Windows surface may not have a frame yet.
    for (let attempt = 0; ; attempt++) {
      try {
        const image = await win.webContents.capturePage()
        assert.ok(!image.isEmpty(), 'Empty screenshot: ' + name)
        fs.writeFileSync('work/' + name + '.png', image.toPNG())
        return
      } catch (error) {
        if (error.message !== 'UnknownVizError' || attempt >= 2) throw error
        console.warn('Retrying capture', name)
        win.webContents.invalidate()
        await wait(300)
      }
    }
  }
  const guide = async action => {
    assert.ok(await run(`!!document.querySelector('[data-tour="${action}"]')`),action)
    await run(`document.querySelector('[data-tour="${action}"]').click()`)
    await wait(280)
  }
  const blocked = () => run("relay.init().then(()=>false,()=>true)")
  assert.ok(await blocked())
  assert.equal(await run("document.querySelector('.brTour').dataset.step"), '0')
  await run("document.querySelector('#brHide').click()")
  await guide('skip')
  await guide('next')
  assert.ok(await blocked())
  assert.equal(await run('document.querySelector(".brTour").open'), true)
  await guide('back')
  await guide('lang')
  await guide('copy')
  assert.equal(await run("document.querySelector('[data-tour=copy]').textContent"),'Copied')
  await guide('lang')
  for (let i=0;i<4;i++) await guide('back')
  await wait(1800)
  await screenshot('guide-welcome')
  for (let i=0;i<4;i++) await guide('next')
  await wait(1050)
  await run("document.querySelectorAll('.brTour #brTitle').forEach(h=>{if(h.scrollWidth>h.clientWidth) throw Error('Tour clipping')});document.getAnimations().forEach(a=>a.finish());true")
  await wait(550)
  await screenshot('guide-report')
  await guide('next')
  await wait(800)
  await screenshot('guide-terms')
  await run("document.querySelector('#brAgree').click()")
  await guide('next')
  await wait(950)
  const receipt = await run("relay.introState()")
  assert.ok(receipt.accepted && receipt.hide)
  assert.equal(await run("!!document.querySelector('.brTour')"), false)
  await click('settings')
  await click('terms')
  assert.equal(await run("!!document.querySelector('#brAgree')"),false)
  await guide('next')
  await click('guide')
  await guide('skip')
  await click('cancel')
  assert.equal((await run("relay.introState()")).acceptedAt,receipt.acceptedAt)
  console.log('Terms gate, skip, two languages, replay and receipt OK')
  await screenshot('preview')
  async function switchLanguage(code) {
    await click('settings')
    await run(`(() => {
      const select = document.querySelector('#language')
      select.value = '${code}'
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await wait(450)
    assert.equal(await run("document.documentElement.lang"), code)
    assert.equal(await run("document.querySelector('dialog h2').innerText"), code === 'en' ? 'Settings' : 'Cài đặt')
    if (code === 'en') await screenshot('settings-en')
    await click('cancel')
  }
  await switchLanguage('en')
  assert.match(await run('document.body.innerText'), /All projects/)
  await switchLanguage('vi')

  assert.equal(await run('document.querySelectorAll(".card").length'), 0)
  assert.equal(
    await run('document.querySelectorAll(".projects button").length'),
    0,
  )
  assert.equal(
    await run('document.querySelectorAll(".welcome button").length'),
    0,
  )
  const settingsPage = async (target) => {
    await click('settings')
    if (target === 'mcp') await click('setup')
    await click(target)
  }
  const observe = async () => {
    assert.ok(await run('!!document.querySelector(".reportPage")'))
    assert.equal(
      await run(
        `document.querySelectorAll('main button:not(.reportItem[data-state="pending"] button[data-act^="approve-job:"]), main input, main select, header [role=switch]').length`,
      ),
      0,
    )
    assert.doesNotMatch(
      await run('document.body.innerText'),
      /Công cụ dự án|Giao việc|Nhập kết quả|Sao chép prompt|Trạm AI/,
    )
  }
  await settingsPage('studio:notifications')
  await click('studio:phone')
  assert.ok(
    await run(
      "document.querySelector('.phoneQr')?.naturalWidth > 0 && !!document.querySelector('[data-act=\"studio:url\"]')",
    ),
  )
  await click('cancel')
  await settingsPage('nav:devices')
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
  await submit('Windows PC')
  await click('device:filter:old')
  await click('device:filter:all')
  assert.match(await run('document.body.innerText'), /Windows PC/)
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
  await settingsPage('nav:devices')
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
  assert.equal(
    await run(
      "document.querySelectorAll(\"[data-act^='device:job'],[data-act^='device:chat']\").length",
    ),
    0,
  )
  await click('go:' + project.id)
  await observe()
  {
    const { makeJob } = await import('./src/workflow.mjs')
    const id = require('node:crypto').randomUUID()
    const request = {
      ...makeJob({
        project: project.id,
        platform: 'iOS',
        os: process.platform === 'darwin' ? 'win32' : 'darwin',
        agent: 'Codex',
        role: 'work',
        name: 'Kanji Kachi iOS: giao diện Giáng sinh',
        detail: 'Chỉ sửa giao diện.',
      }),
      id,
      revision: 1,
      time: Date.now(),
    }
    await lan.exchange(remote, { device: mac, item: request })
    await wait(4300)
    await click('approve-job:' + id)
    assert.match(
      await run('document.querySelector("dialog").innerText'),
      /Chỉ sửa giao diện/,
    )
    await click('cancel')
    await click('approve-job:' + id)
    await run('document.querySelector("dialog form").requestSubmit()')
    await wait(500)
    const saved = (await lan.exchange(remote, { device: mac })).result.find(
      (r) => r.id === id,
    )
    assert.equal(saved.state, 'ready')
    assert.ok(saved.approvedAt)
    assert.equal(saved.revision, 2)
    await observe()
    console.log('Desktop approval confirms a pending job exactly once')
  }
  await settingsPage('mcp')
  await click('toggle')
  await click('cancel')
  const pc = await run('relay.init().then(e=>e.device)')
  const snapshot = await run('relay.init().then(e=>e.args[1])')
  {
    const { makeJob, transition } = await import('./src/workflow.mjs')
    const job = makeJob({
      project: project.id,
      platform: 'Android',
      os: pc.os,
      agent: 'Codex',
      name: 'Review the dashboard layout',
    })
    const request = {
      ...transition(job, 'approve'),
      id: require('node:crypto').randomUUID(),
      revision: 1,
      time: Date.now(),
      senderId: mac.id,
      deviceId: pc.id,
    }
    win.minimize()
    await lan.exchange(remote, { device: mac, item: request })
    let saved
    for (let i = 0; i < 20 && !saved?.steps[0].delivery; i++) {
      await wait(350)
      saved = (await lan.exchange(remote, { device: mac })).result.find(
        (r) => r.id === request.id,
      )
    }
    assert.equal(saved?.steps[0].delivery.deviceId, pc.id)
    assert.equal(saved.state, 'ready')
    assert.equal(saved.revision, 2)
    assert.equal(win.isMinimized(), false)
    assert.equal(
      await run('document.querySelector(".reportFocused").id'),
      'report-' + request.id,
    )
    assert.match(
      await run(
        'document.querySelector(".reportFocused .jobProgress").innerText',
      ),
      /Tới máy nhận/,
    )
    await click('incoming-job:' + request.id)
    assert.match(
      await run('document.querySelector("#incoming").innerText'),
      /Máy này có việc mới/,
    )
    await wait(1300)
    const unchanged = (await lan.exchange(remote, { device: mac })).result.find(
      (r) => r.id === request.id,
    )
    assert.equal(unchanged.revision, 2)
    const workerSession = require('node:crypto').randomUUID()
    const workerCli = (cmd, revision, ...args) =>
      require('./dist/cli.cjs').run(snapshot, [
        cmd,
        '--project',
        project.id,
        '--id',
        request.id,
        '--revision',
        String(revision),
        '--agent',
        'Codex',
        '--session',
        workerSession,
        ...args,
      ])
    const claimed = await workerCli('claim', 2)
    assert.equal(claimed.revision, 3)
    const milestone = await workerCli(
      'progress',
      3,
      '--note',
      'Đã hoàn tất phối màu',
    )
    assert.equal(milestone.revision, 4)
    assert.match(
      await run(
        'document.querySelector(".reportFocused .jobProgress").innerText',
      ),
      /Đã hoàn tất phối màu/,
    )
    assert.equal(
      await run('document.querySelector(".reportFocused progress").value'),
      3,
    )
    await wait(350)
    await screenshot('progress-wide')
    win.setContentSize(1000, 690)
    await wait(350)
    await screenshot('progress-compact')
    assert.ok(
      await run(
        `[...document.querySelectorAll('.reportFocused .jobMilestones li, .jobUpdates li')].every(el => el.scrollWidth <= el.clientWidth)`,
      ),
    )
    win.setContentSize(1320, 865)
    const finished = await workerCli(
      'finish',
      4,
      '--status',
      'done',
      '--result',
      'Sent test results.',
    )
    assert.equal(finished.revision, 5)
    assert.ok(
      await run(
        'document.querySelector(".reportFocused progress").value === document.querySelector(".reportFocused progress").max',
      ),
    )
    assert.ok(await run('document.querySelector("#incoming").hidden'))
    assert.equal(
      await run(
        'document.querySelectorAll("[data-act^=\\"incoming-job:\\"]").length',
      ),
      0,
    )
    console.log(
      'Incoming job restores the window, shows live milestones and completes after a report',
    )
  }
  {
    const incoming = {
      name: 'Check project status',
      agent: 'Codex',
      os: pc.os,
      deviceId: pc.id,
      senderId: mac.id,
      platform: 'iOS',
      project: project.id,
      revision: 1,
      type: 'chat',
      state: 'ready',
    }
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
          ? 'Windows received and analyzed the request.'
          : r.id === autoRow.id
            ? 'Automatic report'
            : 'Wrong request',
    }))
    ipcMain.removeHandler('connectCodex')
    let paired
    ipcMain.handle('connectCodex', (_, id, route) => {
      paired = [id, JSON.parse(route).slice(1)]
      return { ok: true }
    })
    await settingsPage('nav:devices')
    await run(
      "const sel=document.querySelector('#quickSide');sel.value='iOS';sel.dispatchEvent(new Event('change',{bubbles:true}))",
    )
    await click('quick:iOS:' + project.id)
    await wait(360)
    assert.deepEqual(paired, [project.id, [project.id, 'iOS']])
    assert.match(
      await run('document.querySelector("output").innerText'),
      /Tự nhận iOS đã bật/,
    )
    assert.equal(await run('document.querySelector("dialog").open'), false)
    await click('go:' + project.id)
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
    await click('nav:all')
    await observe()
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
      title: 'Check the Windows build',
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
    assert.equal(inboundStatus.reports[0]?.delivery.deviceId, pc.id)
    assert.equal(
      inboundStatus.reports[0]?.result,
      'Windows received and analyzed the request.',
    )
    assert.equal(inboundStatus.targets[0].deviceId, mac.id)
    const sent = await cli('dispatch', '--title', 'Review recent commits on Mac')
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
      result: 'Reviewed the Git history on Mac.',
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
    assert.equal(response.result, 'Reviewed the Git history on Mac.')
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
    await switchLanguage('en')
    assert.match(await run("document.querySelector('main').innerText"), /Acknowledged/)
    await run("document.querySelectorAll('main, main *').forEach(el => { el.scrollTop = 0 })")
    await wait(500)
    await screenshot('reports-en')
    await switchLanguage('vi')
    console.log(
      'LAN automatic dispatch, receive, shared report and sender confirmation OK',
    )
    await observe()
    await win.setContentSize(1000, 690)
    await wait(400)
    assert.equal(
      await run(
        'document.querySelector("main").scrollWidth>document.querySelector("main").clientWidth',
      ),
      false,
    )
    await screenshot('compact-dashboard')
    assert.ok(
      await run(
        `[...document.querySelectorAll('.reportItem + .reportItem')].some(el => el.getBoundingClientRect().top - el.previousElementSibling.getBoundingClientRect().bottom >= 16)`,
      ),
    )
    const old = {
      type: 'chat',
      agent: 'Codex',
      project: project.id,
      revision: 1,
      os: pc.os,
      deviceId: pc.id,
      senderId: mac.id,
      id: require('node:crypto').randomUUID(),
      name: 'Kiểm tra tiến trình trước đó',
      state: 'running',
      platform: 'Android',
      time: Date.now() - 3600000,
    }
    await lan.exchange(remote, { device: mac, item: old })
    for (
      let i = 0;
      i < 16 &&
      !(await run(
        '!!document.querySelector(".reportGroup[data-id^=quiet] summary")',
      ));
      i++
    )
      await wait(350)
    assert.equal(
      await run(
        "document.querySelector('.reportMetrics [data-state=running] strong').innerText",
      ),
      '0',
    )
    assert.equal(
      await run("document.querySelectorAll('.reportGroup .reportItem').length"),
      0,
    )
    await run("document.querySelector('.reportGroup > summary').click()")
    await wait(150)
    await click('close-quiet:' + old.id)
    await run("document.querySelector('dialog form').requestSubmit();true")
    await wait(550)
    assert.equal(
      (await lan.exchange(remote, { device: mac })).result.find(
        (r) => r.id === old.id,
      )?.state,
      'cancelled',
    )
    console.log(
      'Quiet LAN task excluded from dashboard counts and closed on both devices',
    )
    // Use the connected LAN peer and a mock model, never spend account quota.
    ipcMain.removeHandler('toggleProject')
    ipcMain.handle('toggleProject', (_, key, on) => ({
      active: {
        [key]: {
          since: autoRow.sent,
          ...(on
            ? { projectSince: autoRow.sent, projectName: 'BuildRelay' }
            : {}),
        },
      },
    }))
    await settingsPage('setup')
    await click('project-mode:iOS')
    assert.equal(
      await run(
        `document.querySelector('[data-act="project-mode:iOS"]').getAttribute('aria-checked')`,
      ),
      'true',
    )
    await screenshot('codex-setup')
    await click('cancel')
    mac.codexProjects = [project.id + '/Android']
    mac.version = '0.12.16'
    mac.downloadedVersion = '0.12.17'
    const epoch = Date.now() - 5000
    mac.receiverEpochs = { [project.id + '/Android']: epoch }
    await lan.exchange(remote, { device: mac })
    let routes
    for (let i = 0; i < 22; i++) {
      await wait(350)
      routes = await cli('reports')
      if (routes.targets.some((t) => t.deviceId === mac.id && t.projectMode))
        break
    }
    assert.ok(
      routes.targets.some((t) => t.deviceId === mac.id && t.projectMode),
    )
    assert.equal(routes.targets.find(t => t.deviceId === mac.id && t.projectMode).receiverEpoch, epoch)
    const peer = routes.targets.find(t => t.deviceId === mac.id && t.projectMode)
    assert.equal(peer.version, mac.version)
    assert.equal(peer.downloadedVersion, mac.downloadedVersion)
    const handed = await cli(
      'handoff',
      '--device',
      mac.id,
      '--agent',
      'Codex',
      '--os',
      mac.os,
      '--platform',
      'Android',
      '--title',
      'Kiểm tra chat Codex',
    )
    assert.ok(handed.projectRun)
    assert.equal(handed.state, 'pending')
    await click('approve-job:' + handed.id)
    await run("document.querySelector('dialog form').requestSubmit();true")
    await wait(650)
    const outgoing = (await lan.exchange(remote, { device: mac })).result.find(
      (r) => r.id === handed.id,
    )
    assert.ok(
      outgoing.approvedAt && outgoing.receiverEpoch === epoch &&
        outgoing.deviceId === mac.id &&
        outgoing.senderId === pc.id,
    )
    const prompt = prepare(
      [project],
      project.id,
      'request_job',
      {
        projectId: project.id,
        title: 'Việc đã duyệt trên máy kia',
        os: pc.os,
        platform: 'iOS',
        agent: 'Codex',
      },
      require('node:crypto').randomUUID(),
      mac.os,
      mac.id,
      [
        {
          ...pc,
          reports: [project.id + '/iOS'],
          codexProjects: [project.id + '/iOS'],
        },
      ],
    ).item
    await lan.exchange(remote, {
      device: mac,
      item: { ...transition(prompt, 'approve'), time: Date.now(), revision: 1 },
    })
    const finalJob = (
      await cli('reports', '--id', prompt.id, '--seconds', '12')
    ).reports[0]
    assert.equal(finalJob?.state, 'done')
    assert.equal(finalJob?.projectRun, true)
    console.log(
      'Project switch + LAN Codex route + CLI handoff + approval + simulated Codex result OK',
    )
    await win.setContentSize(1320, 865)
    await settingsPage('mcp')
    await click('toggle')
    await click('cancel')
  }
  await settingsPage('nav:devices')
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
  await settingsPage('new:project')
  await submit('BuildRelay')
  assert.ok(await run('!!document.querySelector(".reportPage")'))
  await observe()
  // Upgrade fixture. Historical rows must remain visible without editors.
  await run(`(async()=>{
    const {local,device}=await relay.init()
    const base={project:local[0].id,platform:'Android',time:Date.now(),revision:1}
    await relay.local([...local,
      {...base,id:crypto.randomUUID(),name:'Check',type:'task',state:'Cần làm'},
      {...base,id:crypto.randomUUID(),name:'1.2.3',detail:'42',type:'build',state:'Thành công'},
      {...base,id:crypto.randomUUID(),name:'Kiểm tra phiên',type:'chat',state:'ready',os:device.os,deviceId:device.id,agent:'Codex',threadId:crypto.randomUUID(),sent:Date.now()}
    ])
  })()`)
  await win.reload()
  await wait(1500)
  const historical = async () => {
    await click('search')
    for (const value of ['Check', '1.2.3']) {
      await run(
        `document.querySelector('#q').value='${value}';document.querySelector('#q').dispatchEvent(new Event('input'));true`,
      )
      assert.ok(
        await run(
          `document.querySelector('#results').innerText.includes('${value}')`,
        ),
      )
      assert.equal(
        await run(
          'document.querySelectorAll("#results [data-act^=edit]").length',
        ),
        0,
      )
    }
    await click('cancel')
  }
  await historical()
  const switchState = (selector) =>
    run(
      `document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-checked')`,
    )
  await settingsPage('mcp')
  assert.equal(await switchState('dialog [data-act=toggle]'), 'false')
  assert.equal(await switchState('dialog [data-act=writes]'), 'true')
  const { clipboard } = require('electron')
  const original = clipboard.writeText
  let copied
  try {
    clipboard.writeText = (text) => {
      copied = text
    }
    await run(
      'document.querySelector("[data-act=prompt]").closest("details").open=true',
    )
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
    await run('document.querySelector(".aiProject").innerText'),
    /Chỉ đọc/,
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
  await win.reload()
  await wait(1500)
  await observe()
  assert.deepEqual(await run('relay.init().then(e=>e.writable)'), config.shared)
  assert.ok(await run('!!document.querySelector(".reportPage")'))
  await historical()
  // Run the real loopback and renderer transitions with an isolated fake identity.
  const updates = require('./updates.cjs')
  updates.check = async () => ({ error: 'rate' })
  await click('settings')
  await click('checkUpdates')
  assert.match(
    await run('document.querySelector("#updateStatus").innerText'),
    /giới hạn/,
  )
  assert.equal(
    await run(
      'document.querySelectorAll("[data-act=\\\"download:latest\\\"]").length',
    ),
    1,
  )
  await click('cancel')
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
  if (process.platform === 'darwin') {
    assert.ok(await run(`!!document.querySelector('[data-act="download:1.2.4"]')`))
    assert.ok(await run(`!document.querySelector('[data-act="install:1.2.4"]')`))
  } else {
  assert.ok(await run(`!!document.querySelector('[data-act="install:1.2.4"]')`))
  await click('install:1.2.4')
  assert.match(
    await run('document.querySelector("#updateDetail").innerText'),
    /Tải thủ công/,
  )
  }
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
  await historical()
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
  await historical()
  assert.match(
    await run('document.querySelector(".account").innerText'),
    /test@example.invalid/,
  )
  await click('settings')
  await click('local')
  await wait(1400)
  await historical()
  assert.equal(await run('window.relay.init().then(env=>env.mode)'), 'local')
  assert.deepEqual(
    await run('relay.init().then(env => env.local)'),
    originalLocal,
  )
  assert.equal(fs.existsSync(config.args[1]), false)
  await settingsPage('mcp')
  await click('toggle')
  assert.ok(fs.existsSync(config.args[1]))
  await require('./tests/commands.cjs')({ config, click, run, screenshot })
  await click('cancel')
  await settingsPage('new:project')
  await submit('Second')
  await observe()
  assert.doesNotMatch(
    await run('document.querySelector("main").innerText'),
    /Check Android/,
  )
  await click('nav:all')
  await observe()
  assert.match(
    await run('document.querySelector("main").innerText'),
    /Check Android/,
  )
  console.log(
    'Dashboard approval, multi-project isolation, login, historical search and settings verified',
  )
  app.exit(0)
}
