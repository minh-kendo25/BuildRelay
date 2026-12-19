import { current, agents, active, sessionInfo } from './workflow.mjs'
export const workers = ['Codex', 'Claude Code', 'Antigravity']
export const defaultSkills = {
  Codex: ['work', 'inspect', 'test'],
  'Claude Code': ['review', 'inspect', 'work'],
  Antigravity: ['test', 'work', 'review'],
}
export function assign(
  rows,
  project,
  platform,
  os,
  roles,
  skills = defaultSkills,
) {
  const same = rows.filter((r) => r.project === project && !r.deleted)
  const busy = new Map(workers.map((agent) => [agent, 0]))
  const score = new Map(workers.map((agent) => [agent, 0]))
  for (const row of same) {
    if (row.os !== os) continue
    if (row.type === 'chat' && row.state === 'running' && busy.has(row.agent))
      busy.set(row.agent, busy.get(row.agent) + 1)
    if (
      row.type === 'session' &&
      sessionInfo(row, []).busy &&
      busy.has(row.agent)
    )
      busy.set(row.agent, busy.get(row.agent) + 1)
    if (row.type !== 'job') continue
    if (active(row) && busy.has(current(row).agent))
      busy.set(current(row).agent, busy.get(current(row).agent) + 1)
    if (row.platform !== platform) continue
    for (const s of row.steps) {
      if (!score.has(s.agent) || !s.ended || s.manual) continue
      const points = row.state === 'failed' && current(row) === s ? -2 : 1
      score.set(s.agent, score.get(s.agent) + points)
    }
  }
  return roles.map((role) => {
    const candidates = workers.filter((a) => skills[a]?.includes(role))
    if (!candidates.length)
      throw Object.assign(Error('No candidate'), {
        code: 'Chưa chọn trợ lý cho một trong các bước. Mở mục Năng lực.',
      })
    const rank = (a) =>
      Math.max(-3, Math.min(3, score.get(a))) -
      busy.get(a) * 5 -
      skills[a].indexOf(role)
    const best = candidates.sort((a, b) => rank(b) - rank(a))[0]
    busy.set(best, busy.get(best) + 1)
    return best
  })
}
export function queueChat(project, agent, os, platform, text) {
  const name = text.trim()
  if (
    !name ||
    name.length > 1800 ||
    !workers.includes(agent) ||
    !['win32', 'darwin'].includes(os) ||
    !['Android', 'iOS'].includes(platform)
  )
    throw Error('Invalid chat')
  return {
    type: 'chat',
    project,
    agent,
    os,
    platform,
    name,
    state: 'ready',
    sent: Date.now(),
  }
}
export function chatInbox(items, id, os, agent, platform, sessionId, deviceId) {
  const rows = items.filter(
    (c) =>
      c.type === 'chat' &&
      !c.deleted &&
      c.project === id &&
      c.os === os &&
      (!c.deviceId || c.deviceId === deviceId) &&
      (c.threadId || '') === (sessionId || '') &&
      c.agent === agent &&
      c.platform === platform,
  )
  const next = rows
    .filter(
      (c) =>
        c.state === 'ready' &&
        (!c.threadId || !c.senderId || c.senderId === deviceId || c.receivedAt),
    )
    .sort((a, b) => a.sent - b.sent)[0]
  return {
    next: next
      ? { messageId: next.id, revision: next.revision, text: next.name }
      : null,
    history: next
      ? rows
          .filter(
            (c) =>
              c.state === 'done' && !c.autoFailed &&
              c.sent < next.sent &&
              c.deviceId === next.deviceId &&
              c.senderId === next.senderId,
          )
          .sort((a, b) => b.sent - a.sent)
          .slice(0, 4)
          .reverse()
          .map((c) => ({ question: c.name, reply: c.answer }))
      : [],
    cancelled: rows
      .filter((c) => c.state === 'cancelled')
      .slice(0, 10)
      .map((c) => c.id),
  }
}
export function chatAction(row, os, action, data) {
  if (
    !row ||
    row.deleted ||
    row.type !== 'chat' ||
    row.project !== data.projectId ||
    row.agent !== data.agent ||
    row.platform !== data.platform ||
    row.os !== os ||
    (row.threadId && row.threadId !== data.sessionId) ||
    data.revision !== row.revision
  )
    throw Error('Wrong message, device or revision')
  if (action === 'claim_chat' && row.state === 'ready')
    return {
      ...row,
      state: 'running',
      sessionId: data.sessionId,
      claimedAt: Date.now(),
    }
  if (
    action === 'reply_chat' &&
    row.state === 'running' &&
    row.sessionId === data.sessionId
  )
    return {
      ...row,
      state: 'done',
      answer: data.answer,
      ...(data.usage ? { usage: data.usage } : {}),
      ended: Date.now(),
    }
  throw Error('Cancelled or wrong session')
}
export function totals(rows, project) {
  const map = new Map(
    agents.map((agent) => [
      agent,
      {
        agent,
        turns: 0,
        missing: 0,
        unpriced: 0,
        input: 0,
        output: 0,
        cost: 0,
      },
    ]),
  )
  function add(agent, usage) {
    const row = map.get(agent)
    if (!row) return
    row.turns++
    if (
      Number.isSafeInteger(usage?.input) &&
      Number.isSafeInteger(usage?.output) &&
      usage.input >= 0 &&
      usage.output >= 0
    ) {
      row.input += usage.input
      row.output += usage.output
    } else row.missing++
    if (Number.isFinite(usage?.usd) && usage.usd >= 0) row.cost += usage.usd
    else row.unpriced++
  }
  for (const item of rows) {
    if (item.project !== project || item.deleted) continue
    if (item.type === 'chat' && item.state === 'done' && !item.manual)
      add(item.agent, item.usage)
    if (item.type === 'job')
      for (const s of item.steps)
        if (s.ended && !s.manual) add(s.agent, s.usage)
  }
  return [...map.values()].filter((r) => workers.includes(r.agent) || r.turns)
}
export const formats = { APK: 'Android', AAB: 'Android', IPA: 'iOS' }
export function runnable(ticket, row, now = Date.now()) {
  return (
    !!ticket &&
    !!row &&
    row.type === 'pipeline' &&
    !row.deleted &&
    row.state === 'ready' &&
    row.project === ticket.project &&
    row.platform === ticket.platform &&
    row.kind === ticket.kind &&
    row.os === ticket.os &&
    (row.kind === 'LOG' || formats[row.kind] === ticket.platform) &&
    row.id === ticket.id &&
    ticket.expires > now
  )
}
