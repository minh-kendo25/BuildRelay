const { tr } = require('./locale.cjs')
const fs = require('node:fs')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const invalid =
  ('Codex không xác nhận đúng dự án và thư mục. Kiểm tra lại Thiết lập AI.')
function same(path, folder) {
  try {
    return fs.realpathSync(path) === folder
  } catch {
    return false
  }
}

// One private stdio connection per task. No socket, shell or prompt in argv.
async function connect(exe, options, launch = spawn) {
  const child = launch(
    exe,
    [
      'app-server',
      '--listen',
      'stdio://',
      '-c',
      'forced_login_method="chatgpt"',
      '-c',
      'web_search="disabled"',
      '-c',
      'mcp_servers={}',
      '-c',
      'hooks={}',
      '-c',
      'features.apps=false',
      '-c',
      'features.multi_agent=false',
      '-c',
      'features.multi_agent_v2=false',
    ],
    { ...options, stdio: ['pipe', 'pipe', 'ignore'] },
  )
  const pending = new Map()
  let id = 0,
    stopped = false
  const send = (data) => child.stdin.write(JSON.stringify(data) + '\n')
  function close() {
    if (stopped) return
    stopped = true
    for (const fail of pending.values()) fail(null)
    pending.clear()
    child.stdin.end()
    child.stdout.destroy()
    const timer = setTimeout(() => child.kill(), 1500)
    timer.unref()
    child.once('exit', () => clearTimeout(timer))
    api.onClose?.()
  }
  const api = {
    close,
    call(method, params = {}) {
      return new Promise((resolve, reject) => {
        if (stopped) return reject(Error('closed'))
        const key = ++id
        const timer = setTimeout(() => {
          pending.delete(key)
          reject(Error('timeout'))
        }, 30000)
        pending.set(key, (msg) => {
          clearTimeout(timer)
          if (!msg || msg.error) reject(Error(method + ' failed'))
          else resolve(msg.result)
        })
        send({ method, params, id: key })
      })
    },
  }
  child.on('close', close)
  child.on('exit', close)
  child.on('error', close)
  child.stdin.on('error', close)
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (stopped) return
    let msg
    try {
      msg = JSON.parse(line)
    } catch {
      return
    }
    if (msg.method && msg.id != null) {
      send({
        id: msg.id,
        error: { code: -32601, message: 'Interactive tools unavailable' },
      })
    } else if (msg.method) api.event?.(msg.method, msg.params)
    else {
      pending.get(msg.id)?.(msg)
      pending.delete(msg.id)
    }
  })
  try {
    await api.call('initialize', {
      clientInfo: { name: 'buildrelay', title: 'BuildRelay', version: '1.0.0' },
      capabilities: { experimentalApi: true },
    })
    send({ method: 'initialized' })
    return api
  } catch (e) {
    close()
    throw e
  }
}

async function lookup(api, folder) {
  let cursor
  const matches = new Map()
  for (let n = 0; n < 50; n++) {
    const { data, nextCursor } = await api.call('project/list', {
      limit: 100,
      ...(cursor ? { cursor } : {}),
    })
    for (const item of data) {
      if (
        uuid.test(item.id) &&
        item.roots?.some((root) => same(root.path, folder))
      )
        matches.set(item.id, item)
    }
    if (!nextCursor) return matches.size === 1 ? [...matches.values()][0] : null
    cursor = nextCursor
  }
  return null
}
async function resolveProject(exe, folder, options) {
  const api = await connect(exe, options)
  try {
    return await lookup(api, folder)
  } finally {
    api.close()
  }
}

function startParams(projectId, folder, write, config = {}) {
  return {
    projectId,
    cwd: folder,
    runtimeWorkspaceRoots: [folder],
    // The app-server owns the turn. A desktop deep link would race its lock.
    ephemeral: true,
    sandbox: write ? 'workspace-write' : 'read-only',
    approvalPolicy: 'never',
    modelProvider: 'openai',
    config: {
      web_search: 'disabled',
      features: {
        apps: false,
        multi_agent: false,
        multi_agent_v2: false,
        shell_tool: write,
      },
      mcp_servers: Object.fromEntries(
        Object.keys(config.mcp_servers || {}).map((key) => [
          key,
          { enabled: false },
        ]),
      ),
      plugins: Object.fromEntries(
        Object.keys(config.plugins || {}).map((key) => [
          key,
          { enabled: false },
        ]),
      ),
      sandbox_workspace_write: { network_access: false, writable_roots: [] },
    },
    developerInstructions:
      tr('Bạn đang làm một việc đã giao qua BuildRelay. Chỉ làm trong thư mục được chỉ định. Không dùng MCP, công cụ ngoài dự án, mạng, thông tin bí mật, không đẩy mã hoặc phát hành. Không tự cấp thêm quyền. Chỉ báo cáo kết quả đã xác minh.'),
  }
}

function confirmed(start, projectId, folder, write) {
  const s = start?.sandbox
  return (
    uuid.test(start?.thread?.id) &&
    start.thread.ephemeral === true &&
    start.thread.projectId === projectId &&
    same(start.cwd, folder) &&
    same(start.thread.cwd, folder) &&
    start.runtimeWorkspaceRoots?.length === 1 &&
    same(start.runtimeWorkspaceRoots[0], folder) &&
    start.modelProvider === 'openai' &&
    start.approvalPolicy === 'never' &&
    s?.type === (write ? 'workspaceWrite' : 'readOnly') &&
    s.networkAccess === false &&
    (!write ||
      (Array.isArray(s.writableRoots) &&
        s.writableRoots.every((path) => same(path, folder))))
  )
}

async function runTurn(api, threadId, prompt, progress) {
  let turnId, answer, finish
  const failure = {
    ok: false,
    answer:
      tr('Phiên Codex bị gián đoạn hoặc chưa trả kết quả hợp lệ. Kiểm tra kết nối và trạng thái trong BuildRelay.'),
  }
  const completed = new Promise((resolve) => {
    finish = resolve
  })
  api.onClose = () => finish(failure)
  const timer = setTimeout(
    () =>
      finish({
        ...failure,
        answer:
          tr('Codex chưa hoàn tất sau 25 phút. Kiểm tra phiên trước khi giao lại.'),
      }),
    25 * 60 * 1000,
  )
  let editing = false
  const early = []
  function handle(method, p) {
    if (p?.threadId !== threadId) return
    if (!turnId) {
      if (method !== 'turn/completed' && !(method === 'item/completed' &&
          ['agentMessage','fileChange'].includes(p.item?.type))) return
      if (early.length >= 100) early.shift()
      early.push([method, p])
      return
    }
    if ((p.turnId || p.turn?.id) !== turnId) return
    if (method === 'item/completed') {
      if (p.item?.type === 'agentMessage' && p.item.phase !== 'commentary')
        answer = p.item.text
      if (
        p.item?.type === 'fileChange' &&
        p.item.status === 'completed' &&
        !editing
      ) {
        editing = true
        progress(tr('Codex đã áp dụng thay đổi trong dự án'))
      }
    }
    if (method === 'turn/completed') {
      if (p.turn.status !== 'completed') return finish(failure)
      try {
        const result = JSON.parse(answer)
        if (
          typeof result.ok === 'boolean' &&
          typeof result.answer === 'string' &&
          result.answer.trim()
        )
          return finish({ ok: result.ok, answer: result.answer })
      } catch {}
      finish(failure)
    }
  }
  api.event = handle
  try {
    const { turn } = await api.call('turn/start', {
      threadId,
      input: [{ type: 'text', text: prompt }],
      outputSchema: {
        type: 'object',
        properties: { ok: { type: 'boolean' }, answer: { type: 'string' } },
        required: ['ok', 'answer'],
        additionalProperties: false,
      },
    })
    if (!turn?.id) return failure
    turnId = turn.id
    progress(tr('Codex đang chạy nền trong dự án'))
    for (const event of early) handle(...event)
    return await completed
  } finally {
    clearTimeout(timer)
    api.event = api.onClose = undefined
  }
}

async function runProject({
  exe,
  options,
  folder,
  projectId,
  write,
  prompt,
  verify,
  failures,
  progress,
  valid,
  dial = connect,
}) {
  const status = await verify(exe, options)
  if (status !== 'ok')
    return { ok: false, answer: failures[status] || failures.unknown }
  const api = await dial(exe, options)
  try {
    const project = await lookup(api, folder)
    if (!project || project.id !== projectId || !valid())
      return { ok: false, answer: tr(invalid) }
    const { account } = await api.call('account/read', { refreshToken: false })
    if (account?.type !== 'chatgpt')
      return { ok: false, answer: failures.login }
    const { config } = await api.call('config/read', {
      includeLayers: false,
      cwd: folder,
    })
    const start = await api.call(
      'thread/start',
      startParams(projectId, folder, write, config),
    )
    if (start?.thread?.ephemeral !== true)
      return {
        ok: false,
        answer:
          tr('Codex chưa xác nhận phiên tạm. Đã dừng trước khi gửi việc. Hãy cập nhật Codex trên máy nhận.'),
      }
    if (!confirmed(start, projectId, folder, write) || !valid())
      return { ok: false, answer: tr(invalid) }
    return await runTurn(api, start.thread.id, prompt, progress)
  } finally {
    api.close()
  }
}
module.exports = {
  connect,
  lookup,
  resolveProject,
  startParams,
  invalid,
  confirmed,
  runProject,
}
