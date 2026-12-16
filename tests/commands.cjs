const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { Client } = require('@modelcontextprotocol/sdk/client/index.js')
const {
  StdioClientTransport,
} = require('@modelcontextprotocol/sdk/client/stdio.js')
const cli = require('../dist/cli.cjs')

module.exports = async function exercise({ config, click, run }) {
  const projectId = config.shared[0]
  const client = new Client({ name: 'Test', version: '1.0.0' })
  await client.connect(
    new StdioClientTransport({
      command: config.mcpCommand || config.command,
      args: [...config.args, projectId],
      env: config.mcpCommand
        ? process.env
        : { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    }),
  )
  const call = (name, input) =>
    client.callTool({ name, arguments: { projectId, ...input } })
  const value = async (name, input) => {
    const r = await call(name, input)
    assert.ok(!r.isError, r.content[0].text)
    return JSON.parse(r.content[0].text)
  }
  const command = (cmd, ...opts) =>
    cli.run(config.args[1], [cmd, '--project', projectId, ...opts])
  const build = {
    platform: 'iOS',
    version: 'v2.0',
    buildNumber: '19',
    status: 'success',
    branch: 'release',
  }
  try {
    const tools = (await client.listTools()).tools.map((t) => t.name)
    for (const tool of [
      'record_build',
      'create_task',
      'add_note',
      'update_task',
      'project_status',
      'session_update',
      'list_projects',
    ])
      assert.ok(tools.includes(tool))
    assert.equal((await command('projects')).writable, true)
    assert.equal((await value('project_status', {})).writable, true)
    const request = await value('request_job', {
      platform: 'Android',
      os: process.platform,
      agent: 'Codex',
      title: 'Check Android',
    })
    assert.equal(
      (await command('inbox', '--agent', 'Codex', '--platform', 'Android')).jobs
        .length,
      0,
    )
    assert.equal(
      (await value('wait_for_jobs', { agent: 'Codex', platform: 'Android' }))
        .jobs.length,
      0,
    )
    await click('cancel')
    await click('nav:hub')
    await click('hub:open:' + request.id)
    await click('hub:approve:' + request.id)
    const jobs = (
      await command('inbox', '--agent', 'Codex', '--platform', 'Android')
    ).jobs
    assert.equal(jobs.length, 1)
    const worker = {
      agent: 'Codex',
      sessionId: randomUUID(),
      jobId: request.id,
      revision: jobs[0].revision,
    }
    const claimed = await value('claim_job', worker)
    assert.ok(
      (await call('claim_job', { ...worker, sessionId: randomUUID() })).isError,
    )
    const finished = await command(
      'finish',
      '--agent',
      'Codex',
      '--session',
      worker.sessionId,
      '--id',
      request.id,
      '--revision',
      String(claimed.revision),
      '--status',
      'done',
      '--result',
      'OK',
    )
    assert.equal(finished.revision, 4)
    await command(
      'memory',
      '--platform',
      'iOS',
      '--title',
      'Test memory',
      '--details',
      'iOS note',
    )
    const feature = await value('report_feature', {
      title: 'Sync',
      platform: 'Android',
      status: 'complete',
      evidence: 'verified',
    })
    await command(
      'feature',
      '--platform',
      'iOS',
      '--title',
      'Sync',
      '--id',
      feature.id,
      '--revision',
      '1',
      '--status',
      'partial',
      '--evidence',
      'in progress',
    )
    const report = (await command('status', '--platform', 'Android')).result
    assert.ok(!report.memory.some((m) => m.platform === 'iOS'))
    assert.equal(
      report.features.find((f) => f.id === feature.id).iOS.status,
      'partial',
    )
    assert.equal(report.jobs.find((j) => j.id === request.id).state, 'done')
    await click('mcp')
    assert.match(
      await run('document.querySelector("pre").textContent'),
      /record_build/,
    )
    assert.ok(
      (await call('record_build', { ...build, projectId: randomUUID() }))
        .isError,
    )
    await assert.rejects(
      command(
        'build',
        '--platform',
        'Chung',
        '--version',
        '2',
        '--number',
        '1',
        '--status',
        'success',
      ),
    )
    const [saved, note, task] = await Promise.all([
      value('record_build', build),
      command(
        'note',
        '--platform',
        'Chung',
        '--title',
        'Handoff',
        '--details',
        'Đã kiểm tra',
      ),
      value('create_task', { platform: 'Android', title: 'QA' }),
    ])
    assert.ok(saved.saved && note.saved && task.saved)
    const again = await command(
      'build',
      '--platform',
      'iOS',
      '--version',
      '2.0',
      '--number',
      '19',
      '--status',
      'success',
      '--branch',
      'release',
    )
    assert.equal(again.id, saved.id)
    assert.equal(again.unchanged, true)
    const competing = await Promise.all(
      ['doing', 'done'].map((status) =>
        call('update_task', { taskId: task.id, status, revision: 1 }),
      ),
    )
    assert.equal(competing.filter((r) => r.isError).length, 1)
    const status = (await value('project_status', {})).result
    assert.equal(status.tasks.find((row) => row.id === task.id).revision, 2)
    assert.equal(
      status.latest.find((row) => row.platform === 'iOS').detail,
      '19',
    )
    assert.equal(
      status.latest.find((row) => row.platform === 'Android').detail,
      '42',
    )
    assert.equal(
      status.notes.find((row) => row.id === note.id).detail,
      'Đã kiểm tra',
    )
    assert.equal(
      (await command('status', '--platform', 'iOS')).result.builds.length,
      1,
    )
    await click('writes')
    assert.equal((await command('projects')).writable, false)
    assert.ok((await call('record_build', build)).isError)
    assert.ok(
      (
        await call('request_job', {
          platform: 'iOS',
          os: 'darwin',
          agent: 'Codex',
          title: 'Blocked',
        })
      ).isError,
    )
    await assert.rejects(
      command('task', '--platform', 'iOS', '--title', 'Denied'),
      /Read only/,
    )
    assert.ok(
      (await call('add_note', { platform: 'Chung', title: 'Denied' })).isError,
    )
    console.log(
      'MCP and CLI writes, isolation, duplicate, permissions and revision conflict OK',
    )
  } finally {
    await client.close()
  }
}
