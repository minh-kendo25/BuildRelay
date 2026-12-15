import { z } from 'zod'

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

export const actions = {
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
export function prepare(rows, project, action, input, eventId) {
  const data = validate(action, input)
  if (
    data.projectId !== project ||
    !rows.some(
      (row) => row.type === 'project' && row.id === project && !row.deleted,
    )
  )
    throw Error('Project mismatch')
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
      type: action === 'add_note' ? 'note' : 'task',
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
