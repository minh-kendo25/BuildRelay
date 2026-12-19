import i18n from '../locale.cjs'
const { tr } = i18n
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
        (row.receiverEpoch ? row.receiverEpoch === access.projectSince : row.requestedAt >= access.projectSince) &&
        (row.approvedAt >= access.projectSince || (row.projectRun && !!row.approvedAt && !!row.receiverEpoch && row.receiverEpoch === access.projectSince)))) &&
    (row.approvedAt >= access.since || (row.projectRun && !!row.approvedAt && !!row.receiverEpoch && row.receiverEpoch === access.projectSince))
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
              i.state === 'done' && !i.autoFailed &&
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
  const deferred = new Map()
  // Persist terminal replies only. Never replay a prompt or execute a job from storage.
  const storageKey = (scope) => 'buildrelay.outbox.' + JSON.stringify([scope,db.env.device?.id])
  function remember(task, result) {
    const entry = {id:task.id, revision:task.revision, token:task.token, scope:task.scope, result}
    deferred.set(task.id,entry)
    try {
      globalThis.localStorage?.setItem(storageKey(task.scope) + task.id, JSON.stringify(entry))
    } catch { notify(tr('Không lưu được bản dự phòng. Giữ ứng dụng mở để đồng bộ.')) }
  }
  function forget(entry) {
    deferred.delete(entry.id)
    try { globalThis.localStorage?.removeItem(storageKey(entry.scope) + entry.id) } catch {}
  }
  let loadedScope
  function restore() {
    if (loadedScope === db.scope) return
    loadedScope = db.scope
    try {
      const prefix = storageKey(db.scope)
      for (const key of Object.keys(globalThis.localStorage || {})) {
        if (!key.startsWith(prefix)) continue
        const entry = JSON.parse(globalThis.localStorage.getItem(key))
        if (entry.scope === db.scope && key === prefix + entry.id && !deferred.has(entry.id))
          deferred.set(entry.id,entry)
      }
    } catch { notify(tr('Không đọc được báo cáo chờ đồng bộ.')) }
  }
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
        if (task.syncFailed || !matches(lookup(id), task)) return
        const item = transition(task.claimed, 'progress', {
          ...task.worker,
          revision: task.revision,
          note,
        })
        task.saving = true
        try {
          try {
            task.claimed = await db.save(item)
          } catch (error) {
            // Retry one uncommitted milestone only, never repeat the underlying action.
            if (error.message === '409' || db.quotaPaused || task.syncFailed) throw error
            await new Promise(resolve => setTimeout(resolve, 180))
            const current = lookup(id)
            if (!matches(current,task) || db.waiting || db.quotaPaused ||
                db.status !== 'Đã đồng bộ' || !db.env.autoReports?.[task.key] ||
                !db.env.writable.includes(current.project)) throw error
            task.claimed = await db.save(item)
          }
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
        task.syncFailed = true
        notify(tr('Không lưu được tiến độ. Đã yêu cầu dừng để xác minh phiên.'))
        return api.stopReport(id).catch(() => {})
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
  async function execute(task) {
    const row = lookup(task.id)
    if (!task.result && (db.quotaPaused || db.waiting || db.status !== 'Đã đồng bộ')) {
      deferred.set(task.id,task)
      return
    }
    if (!matches(row,task) || !db.env.autoReports?.[task.key] ||
        !db.env.shared.includes(row.project) || !db.env.writable.includes(row.project)) return
    const chat = row.type === 'chat'
    let result = task.result
    if (!result) {
      // A restart after a claim must not trigger a second execution.
      remember(task,{ok:false,answer:tr('Phiên trước bị gián đoạn. Kiểm tra kết quả trước khi thử lại.')})
      task.started = true
      result = await api.runReport(task.key,row,context(db.rows,row))
        .catch(()=>({ok:false,answer:tr('Máy nhận không thể chạy Codex.')}))
      task.started = false
      await task.updates
      if (task.syncFailed) result = {ok:false,answer:tr('Gián đoạn đồng bộ tiến độ. Kiểm tra kết quả trước khi thử lại.')}
      remember(task,result)
    }
    const latest = lookup(task.id)
    if (!matches(latest,task) || !db.env.autoReports?.[task.key] ||
        !db.env.writable.includes(row.project) || db.quotaPaused) return
    const answer = String(result.answer || tr('Chưa nhận được kết quả')).slice(0,chat ? 1800 : 900)
    const value = chat
      ? {...latest,state:'done',answer,autoFailed:!result.ok,ended:Date.now()}
      : transition(latest,result.ok ? 'finish':'fail',{
          ...task.worker, revision:latest.revision,result:answer,
        })
    await db.save(value)
    forget(task)
    notify(result.ok ? tr('Đã gửi báo cáo Codex') : answer)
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
    restore()
    for (const entry of deferred.values()) {
      if (entry.scope !== db.scope) continue
      const row = lookup(entry.id)
      if (!row) {
        if (!db.waiting && db.status === 'Đã đồng bộ') forget(entry)
        continue
      }
      if (row.revision < entry.revision) continue
      if (row.state !== 'running' || row.autoId !== entry.token || row.deviceId !== db.env.device.id) {
        forget(entry)
        continue
      }
      if (!db.env.autoReports?.[receiverKey(db.scope,row)] || !db.env.writable.includes(row.project) || !db.env.shared.includes(row.project)) continue
      const worker = {os:row.os,agent:'Codex',sessionId:entry.token,deviceId:row.deviceId}
      if (!entry.result && row.revision !== entry.revision) {
        forget(entry)
        continue
      }
      busy = {...entry,key:receiverKey(db.scope,row),revision:row.revision,worker,claimed:row,updates:Promise.resolve()}
      try { await execute(busy) }
      catch { blockedUntil = Date.now()+12000; notify(tr('Đang giữ kết quả để đồng bộ lại.')) }
      finally { busy = null }
      return
    }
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
      Object.assign(task, { worker, claimed, updates: Promise.resolve() })
      if (!matches(lookup(row.id),task)) {
        if (lookup(row.id)?.revision < task.revision) {
          remember(task,{ok:false,answer:tr('Phiên trước kết thúc trước khi xác nhận nhận việc. Chưa chạy Codex.')})
          deferred.set(task.id,task)
          notify(tr('Đang chờ xác nhận nhận việc. Chưa chạy Codex.'))
        }
        return
      }
      await execute(task)
    } catch {
      blockedUntil = Date.now() + 12000
      notify(tr('Chưa đồng bộ được lượt tự nhận. Kiểm tra lại trạng thái.'))
    } finally {
      busy = null
    }
  }
  return { tick, changed }
}
