import { recordDelivery, transition } from './workflow.mjs'
export function receiverKey(scope, row) {
  return JSON.stringify([scope, row.project, row.platform])
}
export function eligible(db, row) {
  const { env, scope, rows } = db,
    device = env.device
  const access = env.autoReports?.[receiverKey(scope, row)]
  if (
    !access ||
    row.deleted ||
    row.state !== 'ready' ||
    row.deviceId !== device.id ||
    row.os !== device.os ||
    !env.shared.includes(row.project) ||
    !env.writable.includes(row.project)
  )
    return false
  if (row.type === 'chat')
    return !!(
      row.agent === 'Codex' &&
      row.threadId &&
      row.receivedAt &&
      row.senderId &&
      row.senderId !== device.id &&
      (row.sent >= access.since || row.id === access.include) &&
      !rows.some(
        (c) =>
          c.type === 'channel' &&
          c.project === row.project &&
          c.threadId === row.threadId &&
          !c.deleted,
      )
    )
  const step = row.steps?.[row.index]
  return (
    row.type === 'job' &&
    step?.agent === 'Codex' &&
    (['inspect', 'review'].includes(step.role) ||
      (step.role === 'work' &&
        row.projectRun === true &&
        !row.relayReport &&
        !!row.senderId &&
        row.senderId !== device.id &&
        !!access.projectSince &&
        row.requestedAt >= access.projectSince &&
        row.approvedAt >= access.projectSince)) &&
    row.approvedAt >= access.since
  )
}
function context(rows, r) {
  return JSON.stringify(
    rows
      .filter(
        (i) =>
          i.project === r.project &&
          !i.deleted &&
          ((['build', 'task', 'feature'].includes(i.type) &&
            (i.platform === r.platform || i.platform === 'Chung')) ||
            (r.type === 'chat' &&
              i.type === 'chat' &&
              i.state === 'done' &&
              i.threadId === r.threadId &&
              i.deviceId === r.deviceId &&
              i.agent === r.agent &&
              i.senderId === r.senderId &&
              i.platform === r.platform)),
      )
      .slice(0, 14)
      .map((i) => ({
        type: i.type,
        name: i.name?.slice(0, 260),
        time: i.time,
        state: i.state,
        detail: i.detail?.slice(0, 270),
        branch: i.branch,
        answer: i.answer?.slice(0, 300),
        evidence: i[r.platform]?.evidence?.slice(0, 180),
      })),
  )
}
export function scheduler(db, api, notify) {
  let busy,
    blockedUntil = 0
  const lookup = (id) => db.rows.find((r) => r.id === id)
  const matches = (r, task) =>
    r?.state === 'running' &&
    r.autoId === task.token &&
    r.revision === task.revision &&
    db.scope === task.scope
  api.onCodexProgress?.(({ id, token, note }) => {
    const task = busy
    if (!task?.started || task.id !== id || task.token !== token || !note)
      return
    task.updates = task.updates
      .then(async () => {
        if (!matches(lookup(id), task)) return
        const item = transition(task.claimed, 'progress', {
          ...task.worker,
          revision: task.revision,
          note,
        })
        task.saving = true
        try {
          task.claimed = await db.save(item)
          task.revision = task.claimed.revision
          for (
            let n = 0;
            n < 100 &&
            db.scope === task.scope &&
            lookup(id)?.revision < task.revision;
            n++
          )
            await new Promise((resolve) => setTimeout(resolve, 100))
        } finally {
          task.saving = false
        }
      })
      .catch(() => {
        api.stopReport(id).catch(() => {})
      })
  })
  function changed() {
    if (!busy?.started) return
    const r = lookup(busy.id)
    if (
      !r ||
      (r.revision >= busy.revision &&
        !matches(r, busy) &&
        !(
          busy.saving &&
          r.state === 'running' &&
          r.autoId === busy.token &&
          r.revision === busy.revision + 1
        )) ||
      db.scope !== busy.scope ||
      !db.env.autoReports?.[busy.key]
    )
      api.stopReport(busy.id).catch(() => {})
  }
  async function tick() {
    changed()
    if (
      busy ||
      db.waiting ||
      db.quotaPaused ||
      db.status !== 'Đã đồng bộ' ||
      Date.now() < blockedUntil ||
      !Object.keys(db.env.autoReports || {}).length
    )
      return
    // Preserve queue order for equal timestamps without sorting or allocating a list.
    let row
    for (const candidate of db.rows) {
      if (candidate.state !== 'ready' || (row && row.time <= candidate.time))
        continue
      if (eligible(db, candidate)) row = candidate
    }
    if (!row) return
    const token = crypto.randomUUID(),
      scope = db.scope,
      key = receiverKey(scope, row)
    const worker = {
      os: row.os,
      agent: 'Codex',
      sessionId: token,
      deviceId: db.env.device.id,
      revision: row.revision,
    }
    const chat = row.type === 'chat'
    const task = (busy = { id: row.id, key, token, scope })
    try {
      const input = context(db.rows, row)
      const claimed = await db.save({
        ...(chat
          ? {
              ...row,
              state: 'running',
              sessionId: token,
              claimedAt: Date.now(),
            }
          : transition(
              recordDelivery(row, db.env.device) || row,
              'claim',
              worker,
            )),
        autoId: token,
      })
      // A competing MCP client or the other desktop can win the revision race.
      // Do not launch until the committed claim is visible in this workspace.
      task.revision = claimed.revision
      for (
        let i = 0;
        i < 100 &&
        db.scope === scope &&
        lookup(row.id)?.revision < task.revision;
        i++
      )
        await new Promise((resolve) => setTimeout(resolve, 100))
      if (!matches(lookup(row.id), task)) return
      Object.assign(task, { worker, claimed, updates: Promise.resolve() })
      task.started = true
      const result = await api
        .runReport(key, claimed, input)
        .catch(() => ({ ok: false, answer: 'Máy nhận không thể chạy Codex.' }))
      task.started = false
      await task.updates
      if (!matches(lookup(row.id), task)) return
      const value = chat
        ? {
            ...claimed,
            state: 'done',
            answer: result.answer,
            autoFailed: !result.ok,
            ended: Date.now(),
          }
        : transition(task.claimed, result.ok ? 'finish' : 'fail', {
            ...worker,
            revision: task.revision,
            result: result.answer,
          })
      await db.save(value)
      notify(result.ok ? 'Đã gửi báo cáo Codex' : result.answer)
    } catch {
      blockedUntil = Date.now() + 12000
      notify('Chưa đồng bộ được lượt tự nhận. Kiểm tra lại trạng thái.')
    } finally {
      busy = null
    }
  }
  return { tick, changed }
}
