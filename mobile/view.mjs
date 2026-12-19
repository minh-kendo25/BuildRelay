import i18n from '../locale.cjs'
const { tr } = i18n
import { phases, roles, systems, sessionInfo } from '../src/workflow.mjs'
const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export function visible(rows) {
  const ids = new Set(
    rows.filter((r) => r.type === 'project' && !r.deleted).map((r) => r.id),
  )
  return rows
    .filter(
      (r) =>
        !r.deleted &&
        (r.type === 'project' ? ids.has(r.id) : ids.has(r.project)),
    )
    .sort((a, b) => b.time - a.time)
}
export function card(row, rows) {
  const { type } = row
  const state = type === 'chat' && row.autoFailed ? 'failed' : row.state
  const title = rows.find(
    (p) => p.type === 'project' && p.id === row.project,
  )?.name
  const label =
    type === 'job'
      ? tr(phases[state])
      : type === 'session'
        ? sessionInfo(row, rows).label
        : tr(phases[state]) || (state === 'armed' ? tr('Đã cấp quyền') : state)
  const pending = type === 'job' && state === 'pending'
  const when = new Date(row.time).toLocaleString(i18n.language() === 'en' ? 'en-US' : 'vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: 'numeric',
    month: 'numeric',
  })
  let description = '',
    buttons = ''
  if (type === 'pipeline') {
    description = '<small>' + esc(row.log?.slice(-600)) + '</small>'
    if (state === 'armed' && Date.now() < row.expires)
      buttons = tr('<button data-op="startRun" class="primary">Bắt đầu</button>')
    if (['armed', 'ready', 'running'].includes(state))
      buttons += tr('<button data-op="stopRun">Hủy</button>')
  } else if (type === 'chat')
    description =
      '<p>' +
      esc(row.agent) +
      ' · ' +
      esc(row.answer || tr('Chờ phản hồi')) +
      '</p>'
  else if (type === 'job') {
    description = `<p>${esc(row.detail)}</p>${row.steps.map((s, i) => `<small>${i === row.index ? '→ ' : ''}${esc(tr(roles[s.role]))} · ${esc(s.agent)}</small>${s.result ? `<p>${esc(s.result)}</p>` : ''}`).join('')}`
    if (pending)
      buttons = `<p>${tr("Duyệt cho phép AI nhận ")}${row.steps.length === 1 ? tr('việc này') : tr('cả 3 bước')}${tr(" trên ")}${esc(systems[row.os])}.</p><div class="line"><button data-op="cancel">${tr("Từ chối")}</button><button class="primary" data-op="approve">${tr("Duyệt")}</button></div>`
    if (state === 'ready') buttons = tr('<button data-op="cancel">Thu hồi</button>')
  } else if (type === 'build')
    description = `<small>Build #${esc(row.detail)} · ${esc(row.branch)}</small>`
  else description = `<small>${esc(row.agent)}</small>`
  return `<article data-id="${esc(row.id)}" data-rev="${esc(row.revision)}"><div class="line"><small>${esc(title)} · ${esc(row.platform)} ${esc(systems[row.os])}</small><strong class="${pending || state === 'failed' || state === 'Thất bại' ? 'warn' : ''}">${esc(label)}</strong></div><h2>${type === 'build' ? 'v' : ''}${esc(row.name)}</h2>${description}<p><small>${esc(when)}</small></p>${buttons}</article>`
}
