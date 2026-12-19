import { chatInbox, workers } from './studio-model.mjs'
export async function waitChat(
  snapshot,
  pinned,
  { projectId, agent, platform, sessionId, seconds = 0 },
) {
  if (!workers.includes(agent) || !['iOS', 'Android'].includes(platform))
    throw Error('Choose agent and platform')
  const end = Date.now() + seconds * 1000
  for (;;) {
    const { items, id, syncedAt, syncStatus, grant, deviceId } = scoped(snapshot, pinned)
    if (projectId !== id || !grant)
      throw Error('Enable writes on the correct project')
    const messages = chatInbox(
      items,
      id,
      process.platform,
      agent,
      platform,
      sessionId,
      deviceId,
    )
    if (messages.next || Date.now() >= end)
      return { syncedAt, syncStatus, os: process.platform, ...messages }
    await sleep(Math.min(1000, end - Date.now()))
  }
}
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { validate, receivers } from './actions.mjs'
import { inbox } from './workflow.mjs'

export async function waitForJobs(
  snapshot,
  pinned,
  { projectId, agent, platform, seconds = 0 },
) {
  const end = Date.now() + seconds * 1000
  for (;;) {
    const { items, id, syncedAt, syncStatus, deviceId } = scoped(snapshot, pinned)
    if (projectId !== id) throw Error('Project mismatch')
    const jobs = inbox(items, id, process.platform, agent, platform, deviceId).slice(
      0,
      20,
    )
    if (jobs.length || Date.now() >= end)
      return { syncedAt, syncStatus, os: process.platform, jobs }
    await sleep(Math.min(1000, end - Date.now()))
  }
}

export async function readReports(
  snapshot,
  pinned,
  { projectId, jobId, seconds = 0 },
) {
  if (
    !Number.isInteger(seconds) ||
    seconds < 0 ||
    seconds > 45 ||
    (seconds && !jobId)
  )
    throw Error('Wait 0..45 seconds for a specific report')
  const end = Date.now() + seconds * 1000
  for (;;) {
    const { id, items, deviceId, syncedAt, syncStatus, targets } = scoped(snapshot, pinned)
    if (id !== projectId) throw Error('Project mismatch')
    const reports = items
      .filter(
        (r) =>
          r.type === 'job' &&
          (r.relayReport || r.projectRun) &&
          !r.deleted &&
          (r.senderId === deviceId || r.deviceId === deviceId) &&
          (!jobId || r.id === jobId),
      )
      .slice(0, 50)
      .map((r) => ({
        id: r.id,
        revision: r.revision,
        title: r.name,
        platform: r.platform,
        deviceId: r.deviceId,
        sentByMe: r.senderId === deviceId,
        ...(r.operation === 'iphone-debug' ? { operation: r.operation } : {}),
        state: r.state,
        result: r.steps?.[r.index]?.result,
        role: r.steps?.[r.index]?.role,
        previous: r.steps?.slice(0,r.index).map(({role,agent,result})=>({role,agent,result})),
        ...(r.projectRun
          ? { projectRun: true, progress: r.steps?.[r.index]?.progress }
          : {}),
        delivery: r.steps?.[r.index]?.delivery,
        acknowledgedAt: r.acknowledgedAt,
        time: r.time,
      }))
    if (
      !jobId ||
      Date.now() >= end ||
      (reports.length && !['ready', 'running'].includes(reports[0].state))
    )
      return { projectId, syncedAt, syncStatus, targets, reports }
    await sleep(Math.min(750, end - Date.now()))
  }
}

export function scoped(snapshot, pinned, requireRoot = false) {
  if (!snapshot || !fs.existsSync(snapshot))
    throw Error('Open BuildRelay and enable sharing for this project.')
  const {
    items,
    roots = [],
    devices = [],
    deviceId,
    source,
    syncedAt, syncStatus, publishedAt,
    grants = {},
    connections = {},
  } = JSON.parse(fs.readFileSync(snapshot, 'utf8'))
  const projects = items.filter((i) => i.type === 'project')
  const matched = new Set(
    roots
      .filter((r) => {
        const relative = path.relative(r.folder, process.cwd())
        return !relative.startsWith('..') && !path.isAbsolute(relative)
      })
      .map((r) => r.id),
  )
  const project = pinned
    ? projects.find((p) => p.id === pinned)
    : matched.size === 1
      ? projects.find((p) => matched.has(p.id))
      : !requireRoot && projects.length === 1 && !roots.length
        ? projects[0]
        : undefined
  if (!project)
    throw Error(
      'Select the matching project in BuildRelay, enable sharing and use its project ID.',
    )
  const id = project.id
  return {
    source,
    syncedAt, syncStatus, publishedAt,
    id,
    grant: grants[id],
    deviceId,
    connectionKey: connections[id],
    targets: receivers(devices, id, deviceId),
    items: items.filter((i) => i.id === id || i.project === id),
  }
}

export function status(items, id, { projectId, platform, limit = 10, offset = 0 }) {
  if (projectId !== id) throw Error('Project mismatch')
  const rows = items.filter(
    (i) =>
      i.project === id &&
      (!platform || i.platform === platform || i.platform === 'Chung'),
  )
  const recent = (type) => rows.filter((i) => i.type === type).slice(offset, offset + limit)
  return {
    latest: ['Android', 'iOS']
      .map((p) => rows.find((i) => i.platform === p && i.type === 'build'))
      .filter(Boolean),
    tasks: recent('task'),
    sessions: recent('session'),
    notes: recent('note'),
    memory: rows
      .filter((r) => r.type === 'memory')
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
      .slice(offset, offset + limit),
    features: recent('feature'),
    jobs: recent('job'),
    builds: recent('build'),
  }
}

export function enqueue(snapshot, entry) {
  const inbox = path.join(path.dirname(snapshot), 'relay-inbox')
  fs.mkdirSync(inbox, { recursive: true, mode: 0o700 })
  const file = path.join(inbox, entry.eventId)
  fs.writeFileSync(file + '.tmp', JSON.stringify(entry), {
    flag: 'wx',
    mode: 0o600,
  })
  fs.renameSync(file + '.tmp', file + '.json')
  return file
}

function signal(snapshot, scope, client, confirm) {
  if (!scope.connectionKey) throw Error('Open and update BuildRelay first.')
  return enqueue(snapshot, {
    type: 'connection',
    eventId: randomUUID(),
    project: scope.id,
    key: scope.connectionKey,
    peer: client.peer || randomUUID(),
    transport: client.transport,
    agent: client.agent,
    closed: !!client.closed,
    reported: Date.now(),
    confirm,
  })
}

// Optional activity reports must never turn a completed operation into a failure.
export function report(snapshot, scope, client) {
  try {
    return signal(snapshot, scope, client, false)
  } catch {}
}

export async function checkConnection(snapshot, pinned, projectId, client) {
  const scope = scoped(snapshot, pinned)
  if (scope.id !== projectId) throw Error('Project mismatch')
  const result = await reply(
    signal(snapshot, scope, client, true),
    8000,
    'Connection unconfirmed. Open BuildRelay and check project sharing.',
  )
  if (result.connected !== true || result.projectId !== projectId)
    throw Error(result.error || 'Connection rejected')
  return result
}

export async function write(snapshot, pinned, action, input) {
  const args = validate(action, input)
  const { id, grant } = scoped(snapshot, pinned)
  if (args.projectId !== id) throw Error('Project mismatch')
  if (!grant)
    throw Error(
      'Read only. Enable “Ghi và điều phối” in Kết nối AI for this project.',
    )
  const eventId = randomUUID()
  const file = enqueue(snapshot, {
    type: 'command',
    eventId,
    project: id,
    grant,
    action,
    input: args,
    reported: Date.now(),
  })
  const result = await reply(
    file,
    20000,
    'Save unconfirmed. Open BuildRelay and check project_status before retrying.',
  )
  if (!result.saved) throw Error(result.error || 'Write rejected')
  return result
}

async function reply(file, timeout, message) {
  const deadline = Date.now() + timeout
  try {
    while (Date.now() < deadline) {
      await sleep(150)
      if (!fs.existsSync(file + '.reply')) continue
      return JSON.parse(fs.readFileSync(file + '.reply', 'utf8'))
    }
    throw Error(message)
  } finally {
    fs.rmSync(file + '.json', { force: true })
    fs.rmSync(file + '.reply', { force: true })
  }
}
