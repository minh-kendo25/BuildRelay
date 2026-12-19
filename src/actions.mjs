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
const validVersion = (v) => typeof v === 'string' && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v)
export function receivers(devices, project, sender) {
  return devices.flatMap((d) => {
    if (
      d.id === sender ||
      d.deleted ||
      !id.safeParse(d.id).success ||
      !['win32', 'darwin'].includes(d.os) ||
      !Array.isArray(d.reports)
    )
      return []
    return ['Android', 'iOS']
      .filter((p) => d.reports.includes(project + '/' + p))
      .map((platform) => ({
        deviceId: d.id,
        name: d.name,
        os: d.os,
        platform,
        lastSeen: d.time,
        ...(validVersion(d.version) ? {version: d.version} : {}),
        ...(validVersion(d.downloadedVersion) ? {downloadedVersion: d.downloadedVersion} : {}),
        ...(Array.isArray(d.codexProjects) &&
        d.codexProjects.includes(project + '/' + platform)
          ? {
              projectMode: true,
              receiverEpoch: d.receiverEpochs?.[project + '/' + platform],
              ...(platform === 'iOS' && d.os === 'darwin' && d.iphoneDebug === true
                ? { iphoneDebug: true } : {}),
            }
          : {}),
      }))
  })
}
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
  dispatch: {
    description:
      'Delegate a read-only analysis to another computer’s automatic Codex receiver in this project. Use this instead of request_job for reports. No changes, code transfer or shell commands. Use the returned id with reports to wait for the result. Saved means queued only.',
    inputSchema: {
      projectId: id,
      title: text(100),
      details: z.string().trim().max(1200).default(''),
      platform: side.optional(),
      os: z.enum(['win32', 'darwin']).optional(),
      deviceId: id.optional(),
    },
  },
  acknowledge_report: {
    description:
      'Confirm receipt on the sending computer only after reading the final success or failure report. Acknowledgment does not change the outcome. Use its exact jobId and revision.',
    inputSchema: { projectId: id, jobId: id, revision },
  },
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
      'Queue a project handoff for human approval. Use reports to find a projectMode deviceId for Codex to run the prompt automatically after approval. OS win32 or darwin. For a build-only Debug install on a USB iPhone, choose a target with iphoneDebug=true and set operation=iphone-debug (local confirmation on Mac). Specify both reviewer and tester to run three stages.',
    inputSchema: {
      projectId: id,
      platform: side,
      os: z.enum(['win32', 'darwin']),
      agent,
      deviceId: id.optional(),
      title: text(100),
      details: z.string().trim().max(1200).default(''),
      role: z.enum(['work', 'inspect']).default('work'),
      operation: z.literal('iphone-debug').optional(),
      reviewer: agent.optional(),
      tester: agent.optional(),
    },
  },
  claim_job: {
    description:
      'Claim an approved job on this computer. Use a new random sessionId. Wait for saved=true before starting work.',
    inputSchema: worker,
  },
  job_progress: {
    description:
      'Record a verified milestone for your claimed job. Report a short description at meaningful milestones. Use the same session and latest revision, then use the returned revision for the next update. Omit source code, secrets, and paths.',
    inputSchema: { ...worker, note: text(200) },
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
export function prepare(
  rows,
  project,
  action,
  input,
  eventId,
  os,
  deviceId,
  devices = [],
) {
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
  if (action === 'dispatch') {
    if (!deviceId) throw Error('Missing sender')
    const targets = receivers(devices, project, deviceId).filter(
      (d) =>
        (!data.os || d.os === data.os) &&
        (!data.platform || d.platform === data.platform) &&
        (!data.deviceId || d.deviceId === data.deviceId),
    )
    if (targets.length !== 1)
      throw Error(
        targets.length
          ? 'Multiple receivers. Use reports and specify deviceId and platform.'
          : 'No matching automatic Codex receiver in this project. Check reports.',
      )
    const target = targets[0]
    const existing = scoped('job').find(
      (j) =>
        j.relayReport &&
        j.senderId === deviceId &&
        j.deviceId === target.deviceId &&
        j.platform === target.platform &&
        j.name === data.title &&
        j.detail === data.details &&
        ['ready', 'running'].includes(j.state),
    )
    if (existing) return { existing }
    const job = makeJob({
      project,
      platform: target.platform,
      os: target.os,
      agent: 'Codex',
      role: 'inspect',
      name: data.title,
      detail: data.details,
    })
    return {
      item: {
        ...transition(job, 'approve'),
        id: eventId,
        relayReport: true,
        deviceId: target.deviceId,
        senderId: deviceId,
        senderOs: os,
      },
    }
  }
  if (action === 'acknowledge_report') {
    const job = scoped('job').find((j) => j.id === data.jobId)
    if (
      !deviceId ||
      !(job?.relayReport || job?.projectRun) ||
      job.senderId !== deviceId ||
      job.deviceId === deviceId ||
      !['done', 'failed'].includes(job.state) ||
      !job.steps?.[job.index]?.result
    )
      throw Error('Only the sender can acknowledge a completed report')
    if (job.revision !== data.revision) throw Error('409')
    if (job.acknowledgedAt) return { existing: job }
    return { item: { ...job, acknowledgedAt: Date.now() } }
  }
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
  if (['claim_job', 'job_progress', 'finish_job'].includes(action)) {
    const job = scoped('job').find((j) => j.id === data.jobId)
    if (
      job?.relayReport ||
      (job?.projectRun && job.index === 0) ||
      (job?.deviceId && job.deviceId !== deviceId)
    )
      throw Error('Reserved for the destination receiver')
    const op =
      { claim_job: 'claim', job_progress: 'progress' }[action] ||
      (data.status === 'failed' ? 'fail' : 'finish')
    const item = transition(job, op, { ...data, os, deviceId })
    if (
      op === 'progress' &&
      job.steps[job.index].progress?.at(-1)?.note === data.note
    )
      return { existing: job }
    return { item }
  }
  if (action === 'report_feature') {
    const found = scoped('feature').find(
      (f) => f.name.normalize().toLowerCase() === data.title.normalize().toLowerCase() &&
          (!data.featureId || f.id === data.featureId),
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
    const targets =
      data.agent === 'Codex' && deviceId
        ? receivers(devices, project, deviceId).filter(
            (d) =>
              d.projectMode &&
              d.os === data.os &&
              d.platform === data.platform &&
              (!data.deviceId || data.deviceId === d.deviceId),
          )
        : []
    if (targets.length > 1)
      throw Error('Multiple Codex projects. Choose deviceId via reports.')
    if (data.deviceId && !targets.length)
      throw Error('No matching Codex project on this device')
    const target = targets[0]
    if (data.operation && (!target || data.os !== 'darwin' || data.platform !== 'iOS' || data.role !== 'work'))
      throw Error('iPhone Debug requires an enabled Mac iOS project receiver.')
    if (data.operation && !target?.iphoneDebug)
      throw Error('Update BuildRelay on the Mac and wait for iphoneDebug=true in reports.')
    const job = makeJob({
      ...data,
      project,
      name: data.title,
      detail: data.details,
    })
    const existing = scoped('job').find(
      (j) =>
        !j.relayReport &&
        j.operation === data.operation &&
        (j.state === 'running' || !target?.receiverEpoch || j.receiverEpoch === target.receiverEpoch) &&
        j.deviceId === target?.deviceId &&
        (!target || j.senderId === deviceId) &&
        !['done', 'cancelled', 'failed'].includes(j.state) &&
        j.os === job.os &&
        j.platform === job.platform &&
        j.name === job.name &&
        j.detail === job.detail &&
        JSON.stringify(j.steps.map(({ agent, role }) => ({ agent, role }))) ===
          JSON.stringify(job.steps),
    )
    return existing
      ? { existing }
      : {
          item: {
            ...job,
            ...(data.operation ? {operation:data.operation} : {}),
            id: eventId,
            ...(target
              ? {
                  projectRun: true,
                  ...(target.receiverEpoch ? {receiverEpoch:target.receiverEpoch} : {}),
                  requestedAt: Date.now(),
                  deviceId: target.deviceId,
                  senderId: deviceId,
                  senderOs: os,
                }
              : {}),
          },
        }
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
  // Only the latest event for this build can be a retransmission.
  const candidates = action === 'record_build'
    ? scoped('build').filter(r => r.platform === fields.platform &&
        r.name === fields.name && r.detail === fields.detail &&
        (r.branch ?? '') === fields.branch).slice(0, 1)
    : rows
  const existing = candidates.find(
    (row) =>
      !row.deleted &&
      Object.entries(fields).every(([k, v]) => (row[k] ?? '') === v),
  )
  if (existing) return { existing }
  return { item: { id: eventId, ...fields } }
}
