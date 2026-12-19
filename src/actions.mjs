import { chatAction, workers } from './studio-model.mjs'
import { z } from 'zod'
import {
  agents,
  levels,
  memoryKinds,
  makeJob,
  transition,
  featureUpdate,
} from './workflow.mjs'

const id = z.string().uuid()
const text = (limit) => z.string().trim().min(1).max(limit)
const platform = z.enum(['Android', 'iOS', 'Chung'])
const details = z.string().trim().max(3000).default('')
const progress = z.enum(['todo', 'doing', 'done'])
const builds = {
  success: 'Thành công',
  building: 'Đang build',
  failed: 'Thất bại',
}
const states = { todo: 'Cần làm', doing: 'Đang làm', done: 'Hoàn tất' }
const entry = { projectId: id, platform, title: text(100), details }
const side = z.enum(['Android', 'iOS'])
const agent = z.enum(agents)
const revision = z.number().int().positive()
const worker = { projectId: id, jobId: id, revision, agent, sessionId: id }

const usage = z
  .object({
    input: z.number().int().min(0).max(1e10),
    output: z.number().int().min(0).max(1e10),
    usd: z.number().min(0).max(1e6).optional(),
  })
  .strict()
  .optional()
const chat = {
  projectId: id,
  messageId: id,
  revision,
  agent: z.enum(workers),
  sessionId: id,
  platform: side,
}
export const actions = {
  connect_chat: {
    description:
      'Confirm the device and session from a BuildRelay pairing prompt once. This does not claim a message.',
    inputSchema: {
      projectId: id,
      deviceId: id,
      sessionId: id,
      agent: z.enum(workers),
      platform: side,
      label: text(48),
    },
  },
  claim_chat: {
    description:
      'Reserve a waiting message on this machine. Use the pairing sessionId, or generate a UUID for legacy messages only. Wait for saved=true.',
    inputSchema: chat,
  },
  reply_chat: {
    description:
      'Reply to a claimed message using the saved revision and same session. Report usage only if measured for this turn. No secrets.',
    inputSchema: { ...chat, answer: text(2600), usage },
  },
  request_job: {
    description:
      'Queue a project handoff for user approval. OS win32 or darwin. Specify both reviewer and tester to run three stages.',
    inputSchema: {
      projectId: id,
      platform: side,
      os: z.enum(['win32', 'darwin']),
      agent,
      title: text(100),
      details: z.string().trim().max(1200).default(''),
      role: z.enum(['work', 'inspect']).default('work'),
      reviewer: agent.optional(),
      tester: agent.optional(),
    },
  },
  claim_job: {
    description:
      'Claim an approved job on this computer. Use a new random sessionId. Wait for saved=true before starting work.',
    inputSchema: worker,
  },
  finish_job: {
    description:
      'Report a short verified result for your claimed stage using its latest revision and the same sessionId. Omit code, secrets and paths. Use failed for unverified or blocked work.',
    inputSchema: {
      ...worker,
      status: z.enum(['done', 'failed']),
      result: text(900),
      usage,
    },
  },
  add_memory: {
    description:
      'Save a decision, convention, fix or handoff. Only summarize verified facts. Never include credentials or source code.',
    inputSchema: { ...entry, kind: z.enum(memoryKinds).default('Bàn giao') },
  },
  report_feature: {
    description:
      'Report evidence for one platform in the feature matrix. For an existing feature pass its exact title, featureId and current revision. Never infer absence from missing data.',
    inputSchema: {
      projectId: id,
      platform: side,
      title: text(100),
      status: z.enum(Object.keys(levels)),
      evidence: text(360),
      featureId: id.optional(),
      revision: revision.optional(),
    },
  },
  record_build: {
    description:
      'Record one verified Android or iOS build. Use actual version and build number. Only report success if verified. Never include secrets in logs.',
    inputSchema: {
      projectId: id,
      platform: z.enum(['Android', 'iOS']),
      version: text(30).refine((v) => v.toLowerCase() !== 'v'),
      buildNumber: text(24),
      status: z.enum(['success', 'building', 'failed']),
      branch: z.string().trim().max(120).default(''),
      log: details,
    },
  },
  create_task: {
    description:
      'Create a task in the selected BuildRelay project. Status is todo, doing or done.',
    inputSchema: { ...entry, status: progress.default('todo') },
  },
  update_task: {
    description:
      'Set task status. Use taskId and the current revision from project_status. Re-read on conflict.',
    inputSchema: {
      projectId: id,
      taskId: id,
      revision: z.number().int().positive(),
      status: progress,
    },
  },
  add_note: {
    description:
      'Add a handoff note in the selected project. Keep credentials and source code out of the note.',
    inputSchema: entry,
  },
}

export function validate(action, input) {
  if (!Object.hasOwn(actions, action)) throw Error('Unknown action')
  const parsed = z.object(actions[action].inputSchema).strict().safeParse(input)
  if (!parsed.success)
    throw Error(
      'Invalid fields: ' +
        parsed.error.issues.map((i) => i.path.join('.') || i.code).join(', '),
    )
  return parsed.data
}

// Validate again in the desktop app. Never allow callers to supply an item,
// choose the owner, delete data or change the type/platform of an existing row.
export function prepare(rows, project, action, input, eventId, os, deviceId) {
  const data = validate(action, input)
  if (
    data.projectId !== project ||
    !rows.some(
      (row) => row.type === 'project' && row.id === project && !row.deleted,
    )
  )
    throw Error('Project mismatch')
  const scoped = (type) =>
    rows.filter((r) => r.project === project && r.type === type && !r.deleted)
  if (action === 'connect_chat') {
    if (deviceId !== data.deviceId) throw Error('Wrong destination device')
    const matches = rows.filter(
      (r) => !r.deleted && r.threadId === data.sessionId,
    )
    if (
      matches.some(
        (r) =>
          r.project !== project ||
          r.deviceId !== deviceId ||
          r.os !== os ||
          r.agent !== data.agent ||
          r.platform !== data.platform,
      )
    )
      throw Error('Conversation mismatch')
    const existing = matches.find((r) => r.type === 'channel')
    if (existing) return { existing }
    return {
      item: {
        type: 'channel',
        id: eventId,
        project,
        deviceId,
        os,
        agent: data.agent,
        platform: data.platform,
        threadId: data.sessionId,
        name: data.label,
      },
    }
  }
  if (action === 'claim_chat' || action === 'reply_chat')
    return {
      item: chatAction(
        scoped('chat').find((r) => r.id === data.messageId),
        os,
        action,
        data,
      ),
    }
  if (action === 'claim_job' || action === 'finish_job') {
    const job = scoped('job').find((j) => j.id === data.jobId)
    const op =
      action === 'claim_job'
        ? 'claim'
        : data.status === 'failed'
          ? 'fail'
          : 'finish'
    return { item: transition(job, op, { ...data, os }) }
  }
  if (action === 'report_feature') {
    const found = scoped('feature').find(
      (f) => f.name.toLowerCase() === data.title.toLowerCase(),
    )
    if (
      data.featureId
        ? !found ||
          found.id !== data.featureId ||
          found.revision !== data.revision
        : found || data.revision
    )
      throw Error(
        'Conflict. Read project_status and supply featureId and revision.',
      )
    const base = found || {
      project,
      type: 'feature',
      name: data.title,
      id: eventId,
      platform: 'Chung',
    }
    return {
      item: featureUpdate(base, data.platform, data.status, data.evidence),
    }
  }
  if (action === 'request_job') {
    const job = makeJob({
      ...data,
      project,
      name: data.title,
      detail: data.details,
    })
    const existing = scoped('job').find(
      (j) =>
        !['done', 'cancelled'].includes(j.state) &&
        j.os === job.os &&
        j.platform === job.platform &&
        j.name === job.name &&
        j.detail === job.detail &&
        JSON.stringify(j.steps.map(({ agent, role }) => ({ agent, role }))) ===
          JSON.stringify(job.steps),
    )
    return existing ? { existing } : { item: { ...job, id: eventId } }
  }
  if (action === 'update_task') {
    const item = rows.find(
      (row) =>
        row.id === data.taskId &&
        row.type === 'task' &&
        row.project === project &&
        !row.deleted,
    )
    if (!item) throw Error('Task not found in this project')
    const state = states[data.status]
    if (item.state === state) return { existing: item }
    if (item.revision !== data.revision)
      throw Error('Conflict. Read project_status again.')
    return { item: { ...item, state } }
  }
  const base = { project, platform: data.platform }
  let fields
  if (action === 'record_build') {
    fields = {
      ...base,
      type: 'build',
      name: data.version.replace(/^v/i, ''),
      detail: data.buildNumber,
      state: builds[data.status],
      branch: data.branch,
      log: data.log,
    }
  } else {
    fields = {
      ...base,
      type:
        action === 'add_memory'
          ? 'memory'
          : action === 'add_note'
            ? 'note'
            : 'task',
      ...(action === 'add_memory' ? { kind: data.kind } : {}),
      name: data.title,
      detail: data.details,
    }
    if (action === 'create_task') fields.state = states[data.status]
  }
  const existing = rows.find(
    (row) =>
      !row.deleted &&
      Object.entries(fields).every(([k, v]) => (row[k] ?? '') === v),
  )
  if (existing) return { existing }
  return { item: { id: eventId, ...fields } }
}
