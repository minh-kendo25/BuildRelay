// One job is one revisioned record. A stage and its result advance atomically.
export const agents = [
  'Codex',
  'Claude Code',
  'Antigravity',
  'Claude Desktop',
  'ChatGPT',
]
export const systems = { win32: 'Windows', darwin: 'Mac' }
export const roles = {
  work: 'Thực hiện',
  inspect: 'Phân tích',
  review: 'Review',
  test: 'Kiểm thử',
}
export const phases = {
  pending: 'Chờ duyệt',
  ready: 'Chờ nhận',
  running: 'Đang làm',
  done: 'Hoàn tất',
  failed: 'Cần xử lý',
  cancelled: 'Đã hủy',
}
export const levels = {
  unknown: 'Chưa rõ',
  missing: 'Chưa có',
  partial: 'Còn thiếu',
  complete: 'Đã có',
}
export const memoryKinds = [
  'Quyết định',
  'Quy ước',
  'Lỗi và cách sửa',
  'Bàn giao',
]
export const current = (job) => job.steps[job.index]
export function waitingOnDevice(job, device) {
  return !!(
    device?.id &&
    job.type === 'job' &&
    !job.deleted &&
    job.state === 'ready' &&
    job.approvedAt &&
    job.steps?.[job.index] &&
    job.os === device.os &&
    job.senderId !== device.id &&
    (!job.deviceId || job.deviceId === device.id)
  )
}
export function recordDelivery(job, device, now = Date.now()) {
  if (!waitingOnDevice(job, device) || current(job).delivery) return
  return {
    ...job,
    steps: job.steps.map((step, index) =>
      index === job.index
        ? { ...step, delivery: { deviceId: device.id, time: now } }
        : step,
    ),
  }
}
export const sameScope = (a, b) => a === b || a === 'Chung' || b === 'Chung'
export const active = (job) => !['cancelled', 'done'].includes(job.state)
export function makeJob({
  project,
  platform,
  name,
  detail = '',
  os,
  agent,
  reviewer,
  tester,
  role = 'work',
  featureId,
  audit = false,
}) {
  if (
    !['Android', 'iOS'].includes(platform) ||
    !Object.hasOwn(systems, os) ||
    !name?.trim() ||
    name.length > 100 ||
    detail.length > 1200 ||
    !['work', 'inspect'].includes(role) ||
    !!reviewer !== !!tester
  )
    throw Error('Invalid job')
  const steps = [{ agent, role }]
  if (reviewer)
    steps.push(
      { agent: reviewer, role: 'review' },
      { agent: tester, role: 'test' },
    )
  if (steps.some((s) => !agents.includes(s.agent))) throw Error('Unknown agent')
  return {
    project,
    type: 'job',
    platform,
    name: name.trim(),
    detail: detail.trim(),
    os,
    steps,
    index: 0,
    state: 'pending',
    ...(audit ? { audit: true } : {}),
    ...(featureId ? { featureId } : {}),
  }
}
export function transition(
  job,
  action,
  {
    os,
    agent,
    sessionId,
    revision,
    result,
    usage,
    note,
    deviceId,
    now = Date.now(),
  } = {},
) {
  if (
    job?.type !== 'job' ||
    job.deleted ||
    !current(job) ||
    job.revision !== revision
  )
    throw Error('409')
  const next = { ...job, steps: job.steps.map((step) => ({ ...step })) }
  const step = current(next)
  if (action === 'approve' && job.state === 'pending') {
    next.state = 'ready'
    next.approvedAt = now
  } else if (
    action === 'cancel' &&
    ['pending', 'ready', 'failed', 'running'].includes(job.state)
  ) {
    next.state = 'cancelled'
  } else if (action === 'retry' && ['failed', 'running'].includes(job.state)) {
    next.state = 'pending'
    next.steps[next.index] = { role: step.role, agent: step.agent }
    delete next.acknowledgedAt
    delete next.approvedAt
  } else if (['claim', 'progress', 'finish', 'fail'].includes(action)) {
    if (os !== job.os || agent !== step.agent || !sessionId || !job.approvedAt)
      throw Error('Wrong destination or approval required')
    if (action === 'claim' && job.state === 'ready') {
      Object.assign(step, {
        sessionId,
        started: now,
        ...(deviceId ? { workerDeviceId: deviceId } : {}),
      })
      next.state = 'running'
    } else if (
      action === 'progress' &&
      job.state === 'running' &&
      step.sessionId === sessionId &&
      (!step.workerDeviceId || step.workerDeviceId === deviceId) &&
      note?.trim() &&
      note.length <= 200
    ) {
      step.progress = [
        ...(step.progress || []),
        { note: note.trim(), time: now },
      ].slice(-5)
    } else if (
      ['finish', 'fail'].includes(action) &&
      job.state === 'running' &&
      step.sessionId === sessionId &&
      (!step.workerDeviceId || step.workerDeviceId === deviceId) &&
      result?.trim() &&
      result.length <= 900
    ) {
      Object.assign(step, {
        result: result.trim(),
        ended: now,
        ...(usage ? { usage } : {}),
      })
      if (action === 'fail') next.state = 'failed'
      else if (job.index + 1 === job.steps.length) next.state = 'done'
      else {
        next.index++
        next.state = 'ready'
      }
    } else throw Error('Invalid stage or worker')
  } else throw Error('Invalid transition')
  return next
}
export function inbox(rows, project, os, agent, platform, deviceId) {
  return rows
    .filter(
      (j) =>
        j.type === 'job' &&
        !j.relayReport &&
        !(j.projectRun && j.index === 0) &&
        j.project === project &&
        !j.deleted &&
        j.os === os &&
        (!j.deviceId || j.deviceId === deviceId) &&
        j.state === 'ready' &&
        j.approvedAt &&
        (!platform || j.platform === platform) &&
        current(j).agent === agent,
    )
    .sort((a, b) => a.time - b.time)
}
export function sessionInfo(s, rows, now = Date.now()) {
  const live = (r) =>
    r.type === 'session' && r.state === 'working' && now - r.reported < 600000
  const norm = (f) => f.normalize().replaceAll('\\', '/').trim().split('/').filter(p => p && p !== '.').join('/').toLowerCase()
  const busy = live(s)
  const conflict =
    busy &&
    rows.some(
      (o) =>
        o.id !== s.id &&
        o.project === s.project &&
        live(o) &&
        sameScope(s.platform, o.platform) &&
        (norm(o.name) === norm(s.name) ||
          s.files?.some((f) => o.files?.some((g) => norm(f) === norm(g)))),
    )
  const state =
    s.state === 'done'
      ? 'done'
      : now - s.reported >= 600000
        ? 'stale'
        : conflict
          ? 'conflict'
          : busy
            ? 'running'
            : 'waiting'
  return {
    state,
    busy,
    conflict,
    label: {
      stale: 'Chưa cập nhật',
      conflict: 'Trùng việc',
      waiting: 'Đang chờ',
      ...phases,
    }[state],
  }
}
export function featureUpdate(item, platform, status, evidence) {
  if (
    item.type !== 'feature' ||
    !['Android', 'iOS'].includes(platform) ||
    !Object.hasOwn(levels, status)
  )
    throw Error('Invalid feature')
  return {
    ...item,
    [platform]: { status, evidence: evidence.trim().slice(0, 360) },
  }
}
export function brief(job, rows) {
  const step = current(job)
  const memories = rows
    .filter(
      (r) =>
        r.type === 'memory' &&
        !r.deleted &&
        r.project === job.project &&
        sameScope(r.platform, job.platform),
    )
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.time - a.time)
    .slice(0, 6)
  return JSON.stringify(
    {
      projectId: job.project,
      jobId: job.id,
      revision: job.revision,
      platform: job.platform,
      agent: step.agent,
      stage: roles[step.role],
      title: job.name,
      request: job.detail,
      features: rows
        .filter(
          (f) =>
            f.type === 'feature' &&
            !f.deleted &&
            f.project === job.project &&
            (!job.featureId || f.id === job.featureId),
        )
        .slice(0, 40)
        .map((f) => ({ title: f.name, featureId: f.id, revision: f.revision })),
      previous: job.steps
        .slice(0, job.index)
        .map(({ agent, result }) => ({ agent, result })),
      memory: memories.map(({ name, detail }) => ({
        name,
        detail: detail?.slice(0, 1000),
      })),
    },
    null,
    2,
  )
}
export function analysisFeatures(job, rows, results) {
  if (!job.audit || current(job).role !== 'inspect' || !Array.isArray(results))
    return []
  const features = rows.filter(
    (f) => f.type === 'feature' && f.project === job.project && !f.deleted,
  )
  const used = new Set()
  const suggestions = []
  for (const data of results.slice(0, 10)) {
    const title = typeof data?.title === 'string' ? data.title.trim() : ''
    const key = title.normalize().toLowerCase()
    if (
      !title ||
      title.length > 100 ||
      used.has(key) ||
      typeof data.evidence !== 'string' ||
      !data.evidence.trim() ||
      !Object.hasOwn(levels, data.status)
    )
      continue
    const row = features.find((f) => f.name.normalize().toLowerCase() === key)
    if (job.featureId && row?.id !== job.featureId) continue
    used.add(key)
    suggestions.push(
      featureUpdate(
        row || {
          project: job.project,
          type: 'feature',
          name: title,
          platform: 'Chung',
        },
        job.platform,
        data.status,
        data.evidence,
      ),
    )
  }
  return suggestions
}
