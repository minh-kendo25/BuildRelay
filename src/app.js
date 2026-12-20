import { tour } from './tour.js'
import i18n from '../locale.cjs'
const { tr } = i18n
import { devicePage } from './devices'
import { reportPage } from './reports'
import { closeQuiet, reportState } from './report-state.mjs'
import {
  roles,
  systems,
  transition,
  waitingOnDevice,
  recordDelivery,
} from './workflow.mjs'
import { eligible } from './auto.mjs'
import { backgroundServices } from './studio'
import { clients, connection, promptFor, cliFor } from './prompts'
import * as db from './store'
import {
  createIcons,
  LayoutGrid,
  ListChecks,
  Layers3,
  NotebookPen,
  Plus,
  Check,
  ChevronRight,
  ChevronsUpDown,
  ChevronDown,
  ArrowUpRight,
  Settings2,
  Minus,
  Square,
  X,
  Cloud,
  HardDrive,
  GitBranch,
  FolderOpen,
  Ellipsis,
  Link2,
  Box,
  Search,
  Circle,
  CircleCheck,
  CircleDashed,
  Clock3,
  Copy,
  Plug,
  ArrowRight,
  Trash2,
  Pencil,
  Info,
  Server,
  TriangleAlert,
  CloudCheck,
  Activity,
  Monitor,
  Command,
  SlidersHorizontal,
  Unplug,
  CheckCheck,
  RefreshCw,
  Radio,
  Pin,
  Smartphone,
  Send,
} from 'lucide'
const icons = {
  LayoutGrid,
  ListChecks,
  Layers3,
  NotebookPen,
  Plus,
  Check,
  ChevronRight,
  ChevronsUpDown,
  ChevronDown,
  ArrowUpRight,
  Settings2,
  Minus,
  Square,
  X,
  Cloud,
  HardDrive,
  GitBranch,
  FolderOpen,
  Ellipsis,
  Link2,
  Box,
  Search,
  Circle,
  CircleCheck,
  CircleDashed,
  Clock3,
  Copy,
  Plug,
  ArrowRight,
  Trash2,
  Pencil,
  Info,
  Server,
  TriangleAlert,
  CloudCheck,
  Activity,
  Monitor,
  Command,
  SlidersHorizontal,
  Unplug,
  CheckCheck,
  RefreshCw,
  Radio,
  Pin,
  Smartphone,
  Send,
}
const $ = (s) => document.querySelector(s)
const dialog = $('dialog')
const env = db.env
function useLanguage(value) {
  env.language = i18n.setLanguage(value)
  $('#incoming').setAttribute('aria-label', tr('Việc đến máy này'))
}
useLanguage(env.language)
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  )
const icon = (name) => `<i data-lucide="${name}"></i>`
const btn = (action, ico, text = '', cls = '', title = '') =>
  `<button type="button" data-act="${esc(action)}" class="${cls}" title="${esc(title || text)}">${ico ? icon(ico) : ''}${esc(text)}</button>`
const platforms = ['Android', 'iOS']
let page = 'all',
  project,
  projects = [],
  busy = false,
  timer
const selectionKey = () => 'project/' + db.scope
function choose(id) {
  localStorage.setItem(selectionKey(), id)
}
const time = (t) => {
  const minutes = Math.floor((Date.now() - t) / 60000)
  if (minutes < 1) return tr('Vừa xong')
  if (minutes < 60) return minutes + tr(' phút trước')
  if (minutes < 1440) return Math.floor(minutes / 60) + tr(' giờ trước')
  return new Date(t).toLocaleDateString(i18n.language())
}
function msg(text) {
  clearTimeout(timer)
  $('output').textContent = text
  $('output').className = 'visible'
  timer = setTimeout(() => ($('output').className = ''), 3800)
}
const mark = () => `<b class="projectIcon">${icon('Box')}</b>`
const key = (p) => JSON.stringify([db.scope, project.id, p])
function wave(p) {
  const lines = Array.from({ length: 34 }, (_, n) => {
    const t = n * 2.3
    return `<path d="M0 ${108 - t * 0.5} C85 ${50 + t * 1.45} 126 ${154 - t * 1.9} 196 ${72 - t * 0.52} S280 ${18 + t * 1.45} 368 ${25 + t * 0.72}"/>`
  }).join('')
  return `<svg class="wave" viewBox="0 0 355 145" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".8">${lines}</svg>`
}

function welcome() {
  const loading = db.waiting
  return `<section class="welcome">
 <div class="introart"><img src="../dist/icon.png" width="68" alt="">${wave()}</div>
 <h1>${loading ? tr('Đang tải dự án…') : tr('Chưa có dự án')}</h1>
 <p>${esc(tr(db.syncProblem) || (loading ? tr(db.status) : tr('Mở Cài đặt để kết nối máy hoặc thêm dự án.')))}</p></section>`
}

function projectBadge(p) {
  const initials = p.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
  let seed = 0
  for (const c of p.id) seed = (seed * 31 + c.charCodeAt(0)) >>> 0
  return `<b aria-hidden="true" class="monogram" style="--hue:${[225, 163, 267, 32, 194, 340][seed % 6]}">${esc(initials)}</b>`
}
function navigation(all, now) {
  const focused = page === 'reports' && project
  const busyProjects = new Map()
  for (const row of all)
    if (
      ['job', 'chat'].includes(row.type) &&
      reportState(row, now) === 'running'
    )
      busyProjects.set(row.project, (busyProjects.get(row.project) || 0) + 1)
  const scroll = $('.projects')?.scrollTop || 0
  const previous = $('.projects .current')?.dataset.act
  const menu = projects
    .map((p) => {
      const count = busyProjects.get(p.id)
      return `<button data-act="go:${esc(p.id)}" title="${esc(p.name)}"${focused && project.id === p.id ? ' class="current" aria-current="true"' : ''}>${projectBadge(p)}<span>${esc(p.name)}</span>${count ? `<small class="count" title="${tr("Đang làm")}">${count}</small>` : ''}</button>`
    })
    .join('')
  $('aside').innerHTML =
    `<div class="brand"><img src="../dist/icon.png" alt="">BuildRelay</div>
 <button class="finder" data-act="search">${icon('Search')}${tr("Tìm kiếm")}<kbd class="end">${env.mac ? '⌘' : 'Ctrl'} K</kbd></button>
 <nav class="overviewNav">${btn('nav:all', 'LayoutGrid', tr('Tất cả dự án'), page === 'all' ? 'active' : '')}</nav>
 <div class="caption flex">${tr("Dự án ")}<small>${projects.length}</small></div>
 <nav class="projects" aria-label="${tr("Dự án")}">${menu}</nav>
 <nav class="shared">${btn('monitor', 'Activity', tr('Phiên AI'))}${btn('settings', 'Settings2', tr('Cài đặt'), page === 'devices' ? 'active' : '')}</nav>
 <div class="account"><b>${icon(env.mode === 'local' ? 'Monitor' : 'Cloud')}</b><div><span>${esc(db.account || (env.mode === 'local' ? tr('Cục bộ') : env.mode === 'lan' ? tr('Mạng LAN') : tr('Máy chủ riêng')))}</span><small>BuildRelay v${esc(env.version)}</small></div></div>`
  $('.projects').scrollTop = scroll
  const active = $('.projects .current')
  if (active && previous !== active.dataset.act)
    active.scrollIntoView({ block: 'nearest' })
  $('header').innerHTML =
    `${page === 'devices' ? btn('nav:all', 'LayoutGrid', tr('Giám sát')) + icon('ChevronRight') + tr('Cài đặt kết nối') : focused ? projectBadge(project) + '<h1>' + esc(project.name) + '</h1>' : icon('Radio') + tr('<h1>Giám sát AI</h1>')}
 <div class="end"></div><span class="sync flex">${icon(env.mode === 'local' ? 'HardDrive' : 'Cloud')}${esc(tr(db.status))}</span>
 ${env.mac ? '' : btn('min', 'Minus') + btn('max', 'Square') + btn('close', 'X')}`
}
function draw() {
  const all = db.rows
  projects = all.filter((i) => i.type === 'project')
  const id = localStorage.getItem(selectionKey())
  project = projects.find((i) => i.id === id) || projects[0]
  if (!project && page === 'reports') page = 'all'
  const now = Date.now()
  navigation(all, now)
  drawIncoming(now)
  const main = $('main')
  const open = new Set(
    [...main.querySelectorAll('details[open]')].map((d) => d.dataset.id),
  )
  const deferred = new Map()
  main.innerHTML =
    page === 'devices'
      ? devices.render()
      : !project
        ? welcome()
        : reportPage({
            db,
            now,
            projects,
            project: page === 'reports' ? project : null,
            highlightedJob,
            deferred,
            btn,
            icon,
            esc,
            time,
            open,
          })
  for (const group of main.querySelectorAll('.reportGroup:not([open])')) {
    const render = deferred.get(group.dataset.id)
    if (!render) continue
    group.ontoggle = () => {
      if (!group.open || !group.isConnected) return
      group.ontoggle = null
      group.querySelector('.reportList').innerHTML = render()
      createIcons({ icons, root: group })
    }
  }
  createIcons({ icons })
}

function incomingJobs() {
  return env.mode === 'local'
    ? []
    : db.rows.filter((r) => waitingOnDevice(r, env.device))
}
function drawIncoming(now) {
  const jobs = incomingJobs().filter((r) => reportState(r, now) === 'ready')
  const banner = $('#incoming')
  const job = jobs[0]
  banner.hidden = !job
  if (!job) {
    banner.replaceChildren()
    return
  }
  const projectName = projects.find((p) => p.id === job.project)?.name
  banner.innerHTML = `<span>${icon('Radio')}</span><div><strong>${jobs.length === 1 ? tr('Máy này có việc mới') : jobs.length + tr(' việc chờ nhận trên máy này')}</strong><small>${esc([projectName, job.name].filter(Boolean).join(' · '))}</small></div>${btn('incoming-job:' + job.id, 'ArrowRight', tr('Xem việc'), 'end outline')}`
}
let highlightedJob
let presentationScope
let queuedPresentation
const presentedJobs = new Set()
function revealJob(job) {
  highlightedJob = job.id
  choose(job.project)
  page = 'reports'
  draw()
  const card = document.getElementById('report-' + job.id)
  card?.querySelector('details')?.setAttribute('open', '')
  card?.scrollIntoView({ block: 'start' })
}
function showQueuedJob() {
  if (dialog.open || !queuedPresentation) return
  const { id, scope } = queuedPresentation
  queuedPresentation = undefined
  if (db.scope !== scope) return
  const job = db.rows.find(
    (r) =>
      r.id === id && ['ready', 'running', 'done', 'failed'].includes(r.state),
  )
  if (job) revealJob(job)
}
function presentIncoming() {
  if (db.waiting || db.status !== 'Đã đồng bộ') return
  if (presentationScope !== db.scope) {
    presentationScope = db.scope
    presentedJobs.clear()
  }
  const newJobs = incomingJobs().filter((job) => {
    if (job.steps[job.index].delivery || reportState(job) === 'quiet')
      return false
    const key = JSON.stringify([job.id, job.index, job.approvedAt])
    if (presentedJobs.has(key)) return false
    presentedJobs.add(key)
    return true
  })
  if (!newJobs.length) return
  queuedPresentation = { id: newJobs[0].id, scope: db.scope }
  showQueuedJob()
  relay.incomingAlert().catch(() => {})
}
let checkingDelivery = false
let deliveryScope
let retryDeliveryAt = 0
async function confirmDelivery() {
  if (db.scope !== deliveryScope) {
    deliveryScope = db.scope
    retryDeliveryAt = 0
  }
  if (
    checkingDelivery ||
    db.waiting ||
    db.quotaPaused ||
    db.status !== 'Đã đồng bộ' ||
    Date.now() < retryDeliveryAt
  )
    return
  const job = incomingJobs().find(
    (r) => !r.steps[r.index].delivery && !eligible(db, r),
  )
  if (!job) return
  const item = recordDelivery(job, env.device)
  if (!item) return
  checkingDelivery = true
  const scope = db.scope
  try {
    const saved = await db.save(item)
    // Wait for the workspace feed to catch up before trying another write.
    for (
      let i = 0;
      i < 30 &&
      scope === db.scope &&
      db.rows.some((r) => r.id === job.id && r.revision < saved.revision);
      i++
    )
      await new Promise((resolve) => setTimeout(resolve, 150))
    if (scope === db.scope) {
      msg(tr('BuildRelay đã nhận một việc. Đang chờ AI nhận.'))
    }
  } catch {
    retryDeliveryAt = Date.now() + 10000
  } finally {
    checkingDelivery = false
  }
}

function modal(title, body, submit = '', onSave, extra = '') {
  dialog.innerHTML = `<form><div class="flex"><h2>${esc(title)}</h2>${btn('cancel', 'X', '', 'end', tr('Đóng'))}</div>${body}
  ${submit ? `<div class="flex actions">${extra}${btn('cancel', '', tr('Hủy'), 'end outline')}<button class="primary">${submit}</button></div>` : ''}<div class="error"></div></form>`
  createIcons({ icons })
  if (!dialog.open) dialog.showModal()
  $('form').onsubmit = (e) => {
    e.preventDefault()
    if (onSave) run(() => onSave(Object.fromEntries(new FormData(e.target))))
  }
}
const options = (values, value) =>
  values
    .map((v) => `<option value="${esc(v)}" ${value === v ? 'selected' : ''}>${esc(tr(v))}</option>`)
    .join('')
const select = (label, id, values, value) =>
  `<label>${label}<select name="${id}">${options(values, value)}</select></label>`
const field = (
  label,
  id,
  value = '',
  required = true,
  max = 120,
  type = 'text',
) =>
  `<label>${label}<input type="${type}" name="${id}" maxlength="${max}" value="${esc(value)}" ${required ? 'required' : ''}></label>`
const modes =
  () => `<div class="stack">${env.mode !== 'cloud' ? btn('login', 'Cloud', tr('Đăng nhập bằng Google'), 'primary') : btn('local', 'Unplug', tr('Đăng xuất Google'), 'outline')}
${env.mode === 'lan' ? btn('device:leave', 'Unplug', tr('Rời mạng LAN'), 'outline') : env.mode === 'host' ? btn('local', 'HardDrive', tr('Về dữ liệu cục bộ'), 'outline') : ''}${btn('host', 'Server', tr('Máy chủ riêng'), 'outline')}</div>`
function createProject() {
  modal(
    tr('Tạo dự án'),
    field(tr('Tên dự án'), 'name', '', true, 100),
    tr('Tạo'),
    async ({ name }) => {
      if (!name.trim()) throw Error('missing')
      const id = crypto.randomUUID()
      await db.save({ type: 'project', id, name: name.trim() })
      choose(id)
      page = 'reports'
      dialog.close()
      draw()
    },
  )
}

let client = 'Codex',
  target = 'Chung',
  pinnedProject,
  preview
function aiSwitch(action, label, checked, hint, compact = false) {
  return `<button type="button" class="aiSwitch" role="switch" data-act="${esc(action)}" aria-label="${esc(label)}" aria-checked="${checked}" title="${esc(hint)}">
   ${compact ? '' : `<span>${checked ? tr('Bật') : tr('Tắt')}</span>`}<i class="switchTrack" aria-hidden="true"></i></button>`
}
let peers = []
const signalNames = {
  waiting: tr('Chờ phản hồi'),
  online: tr('Đã kết nối'),
  cli: tr('Đã gọi CLI'),
  stale: tr('Mất tín hiệu'),
  closed: tr('Đã ngắt'),
}
function projectSignals(id) {
  const recent = peers.filter(
    (p) => p.project === id && env.shared.includes(id),
  )
  const active = recent.filter((p) => p.state === 'online')
  const state = active.length ? 'online' : recent[0]?.state || 'waiting'
  const label =
    (state === 'online' ? tr('Máy này · MCP') : signalNames[state]) +
    (active.length > 1 ? ' · ' + active.length : '')
  const groups = new Map()
  for (const row of [
    ...active,
    ...recent.filter((p) => p.state !== 'online'),
  ]) {
    const key = row.agent + ' · ' + row.transport
    const found = groups.get(key)
    if (!found) groups.set(key, { ...row, count: 1 })
    else if (row.state === 'online') found.count++
  }
  const detail = [...groups]
    .map(([name, row]) => {
      const stamp = new Date(row.reported).toLocaleTimeString(i18n.language() === 'en' ? 'en-US' : 'vi-VN', {
        hour12: false,
      })
      const title = name + (row.count > 1 ? ' × ' + row.count : '')
      return `<div class="signalRow" data-state="${row.state}">
      <strong title="${esc(title)}">${esc(title)}</strong>
      <span>${row.state === 'cli' ? tr('Đã phản hồi') : signalNames[row.state]}</span>
      <time title="${tr("Tín hiệu gần nhất")}">${esc(stamp)}</time></div>`
    })
    .join('')
  return {
    state,
    label,
    detail:
      detail ||
      tr('<div class="signalRow" data-state="waiting"><strong>Chờ AI kết nối</strong><small>CLI hoặc MCP</small></div>'),
  }
}
function updatePresence(next) {
  peers = next
  const badge = $('.aiLive')
  if (badge && project) {
    const { state, label } = projectSignals(project.id)
    if (badge.textContent !== label) badge.textContent = label
    badge.dataset.state = state
  }
  const panel = dialog.open && $('.signalsBody')
  if (panel && pinnedProject) {
    const { detail } = projectSignals(pinnedProject.id)
    if (panel.innerHTML !== detail) panel.innerHTML = detail
  }
}
let connecting = false
function preferredSide(p) {
  const linked = platforms.filter(
    (side) => env.folders[JSON.stringify([db.scope, p.id, side])],
  )
  return linked.length === 1 ? linked[0] : env.mac ? 'iOS' : 'Android'
}
function quickButton(p, side) {
  const shared = env.shared.includes(p.id)
  const auto =
    ['lan', 'cloud'].includes(env.mode) && !env.readOnly.includes(p.id)
  const route = JSON.stringify([db.scope, p.id, side])
  const on = !!env.autoReports?.[route]
  const text = connecting
    ? tr('Đang kết nối…')
    : !shared
      ? tr('Bật AI và kết nối Codex')
      : tr('Kết nối Codex')
  return `<div class="quickCodex">${btn('quick:' + side + ':' + p.id, 'Plug', text, 'primary')}<small>${!shared ? (env.readOnly.includes(p.id) ? tr('Bật quyền đọc. ') : tr('Bật quyền ghi và điều phối. ')) : ''}${auto ? (on ? tr('Đã bật tự nhận') : tr('Tự nhận báo cáo chỉ đọc')) + ' · ' + esc(side) : tr('Cấu hình MCP trên máy này')}</small></div>`
}
async function quickConnect(side, id) {
  const p = projects.find((p) => p.id === id)
  if (!p || !platforms.includes(side) || connecting) return
  const scope = db.scope,
    route = JSON.stringify([scope, id, side])
  const valid = () => scope === db.scope && projects.some((p) => p.id === id)
  const auto = ['cloud', 'lan'].includes(env.mode) && !env.readOnly.includes(id)
  connecting = true
  let rollback = false
  dialog.close()
  draw()
  try {
    if (auto && !env.folders[route]) {
      const folder = await relay.folder(route)
      if (!folder || !valid()) return
      env.folders[route] = folder
      env.autoReports = await relay.reportSettings()
      await db.share()
    }
    if (!valid()) return
    if (!env.shared.includes(id)) {
      if (!(await changeAI(id))) return
      rollback = true
    }
    if (!valid()) return
    if (auto && !env.autoReports?.[route]) {
      const result = await relay.toggleReports(route, true, p.name)
      if (result.error) return msg(result.error)
      if (!result.active || !valid()) return msg(tr('Chưa bật tự nhận.'))
      env.autoReports = result.active
    }
    if (env.autoReports?.[route]) rollback = false
    const result = await relay.connectCodex(id, route)
    if (!valid()) return
    if (result.ok) rollback = false
    const active = !!env.autoReports?.[route]
    const note =
      (active ? tr('Tự nhận ') + side + tr(' đã bật. ') : '') +
      (result.error || tr('Đã cấu hình MCP. Nếu chưa kết nối, mở lại Codex.'))
    if (result.ok) return msg(note)
    modal(
      p.name + ' · Codex',
      '<p>' + esc(note) + '</p>' + btn('cancel', '', 'Xong', 'primary'),
    )
  } finally {
    connecting = false
    if (rollback && valid() && env.shared.includes(id)) await changeAI(id)
    env.device = await relay.deviceInfo()
    draw()
    if (auto) db.announce(false, true).catch(() => {})
  }
}
function projectSetup() {
  if (!project) return
  const allowed = env.writable.includes(project.id)
  modal(
    tr('Thiết lập dự án'),
    `<div class="aiProject flex">${projectBadge(project)}<strong>${esc(project.name)}</strong></div>
 <div class="stack">${btn('mcp', 'Plug', tr('Kết nối và quyền AI'), 'outline')}</div>
 ${platforms
   .map((side) => {
     const folder = env.folders[key(side)]
     const on = !!env.autoReports?.[key(side)]
     const inCodex = !!env.autoReports?.[key(side)]?.projectSince
     return `<div class="aiSetting"><div><b>${esc(side)}</b><small>${esc(folder || tr('Chưa liên kết thư mục'))}</small></div>
 ${btn('choose:' + side, 'FolderOpen', '', 'outline', tr('Liên kết thư mục ') + side)}
 ${allowed && ['cloud', 'lan'].includes(env.mode) ? aiSwitch('receiver:' + side, tr('Tự nhận ') + side, on, tr('Tự nhận báo cáo')) : ''}</div>
 ${side === 'iOS' && folder && env.mac ? btn('debug-phone','Smartphone',tr('Build Debug trên iPhone USB'),'outline') : ''}
 ${on && allowed ? `<div class="aiSetting">${icon('Command')}<div><b>${tr("Chạy trong Codex · ")}${side}</b><small>${inCodex ? esc(env.autoReports[key(side)].projectName || 'Codex') + tr(' · Chạy nền · Không lưu chat') : tr('Dùng dự án Codex có sẵn trong thư mục trên')}</small></div>${aiSwitch('project-mode:' + side, tr('Chạy trong Codex ') + side, inCodex, tr('Chạy prompt trong đúng dự án Codex'))}</div>` : ''}`
   })
   .join('')}
 <small>${!allowed ? tr('Cần quyền đọc và ghi để tự nhận.') : !['cloud', 'lan'].includes(env.mode) ? tr('Tự nhận cần LAN hoặc Google.') : platforms.some((side) => env.autoReports?.[key(side)]?.projectSince) ? tr('Chỉ sửa mã sau khi bạn duyệt việc.') : tr('Bật tự nhận trước để kết nối dự án Codex.')}</small>`,
  )
}
function mcp() {
  if (!pinnedProject)
    return modal(
      tr('Kết nối AI'),
      tr('<p>Tạo dự án để lấy prompt riêng cho từng AI.</p>') +
        btn('new:project', 'Plus', tr('Tạo dự án'), 'primary'),
    )
  const { id, name } = pinnedProject
  const enabled = env.shared.includes(id)
  const web = client === 'ChatGPT'
  const writing = !env.readOnly.includes(id)
  const status = !enabled ? tr('Đã tắt') : writing ? tr('Ghi và điều phối') : tr('Chỉ đọc')
  const promptAction =
    web || enabled ? tr('Sao chép prompt') : tr('Bật kết nối và sao chép prompt')
  // Preview exactly the permissions that the combined enable-and-copy action will grant.
  const access =
    !enabled && writing ? { ...env, writable: [...env.writable, id] } : env
  preview = promptFor(access, pinnedProject, client, target, db.rows)
  modal(
    tr('Kết nối AI'),
    `<div class="aiProject flex">${mark()}<strong>${esc(name)}</strong>
    <span class="pill end ${!enabled ? 'muted' : writing ? '' : 'blue'}">${status}</span></div>
    <div class="aiPermissions">
      <div class="aiSetting">${icon('Plug')}<div><b>${tr("Kết nối AI")}</b><small>${tr("MCP và CLI trên máy này")}</small></div>
      ${aiSwitch('toggle', tr('Kết nối AI'), enabled, enabled ? tr('Ngắt kết nối của dự án này') : tr('Cho AI truy cập dự án này'))}</div>
      <div class="aiSetting">${icon('Pencil')}<div><b>${tr("Ghi và điều phối")}</b><small>${!enabled ? tr('Áp dụng khi bật kết nối') : writing ? tr('Cập nhật dữ liệu, giao và nhận việc') : tr('Chỉ đọc và báo trạng thái phiên')}</small></div>
      ${aiSwitch('writes', tr('Ghi và điều phối'), writing, writing ? tr('Chuyển sang chỉ đọc') : tr('Cho phép AI ghi và điều phối'))}</div>
    </div>
    ${enabled && !web ? `<div role="status" aria-label="${tr("Tín hiệu trên máy này")}" class="aiSignals"><small class="aiLive" data-state="${projectSignals(id).state}">${projectSignals(id).label}</small><div class="signalsBody">${projectSignals(id).detail}</div></div>` : ''}
    <div class="flex">${select(tr('Trợ lý'), 'client', clients, client)}${select(tr('Nền tảng'), 'target', ['Chung', ...platforms], target)}</div>
    ${web ? tr('<small>ChatGPT web nhận bản tóm tắt. Các cần gạt chỉ áp dụng cho MCP và CLI.</small>') : ''}
    ${client === 'Codex' ? quickButton(pinnedProject, platforms.includes(target) ? target : preferredSide(pinnedProject)) : ''}
    ${client === 'Codex' ? tr('<details><summary>Prompt thủ công</summary>') : ''}${btn('prompt', 'Copy', promptAction, 'primary')}
    <details><summary>Xem prompt</summary><pre>${esc(preview)}</pre></details>${client === 'Codex' ? '</details>' : ''}
    ${web ? '' : `<details><summary>${tr("Dòng lệnh CLI")}</summary><pre>${esc(cliFor(env, id))}</pre>${btn('cli', 'Copy', tr('Sao chép lệnh'), 'outline')}</details>`}
    ${enabled ? tr('<details><summary>Cách kiểm tra kết nối</summary><p>Mở lại MCP sau khi cập nhật. BuildRelay kiểm tra phản hồi mỗi 15 giây và báo mất tín hiệu sau 45 giây. CLI chỉ ghi nhận lần gọi thành công. Giờ hiển thị theo máy này. Tên do trợ lý cung cấp. Để xem việc đang làm, mở Phiên AI.</p></details>') : ''}
    ${web ? '' : `<details><summary>${tr("Cấu hình MCP thủ công")}</summary><pre>${esc(connection(env, id, client))}</pre>${btn('config', 'Copy', tr('Sao chép cấu hình'), 'outline')}</details>`}
    <details><summary>${tr("Chi phí và quyền truy cập")}</summary><p>${tr("Tự nhận Codex dùng hạn mức ChatGPT. Tắt tự nạp và chi tiêu vượt hạn mức trước khi bật tự nhận. Chế độ này chỉ lập báo cáo, không sửa mã.")}</p><p>${tr("AI dùng MCP hoặc CLI có thể ghi build, công việc, ghi chú, bộ nhớ và kết quả đối chiếu. AI tự giao báo cáo chỉ đọc. Việc sửa mã cần duyệt riêng.")}</p></details>`,
  )
}
async function changeAI(id, writing = false) {
  if (!projects.some((p) => p.id === id)) return false
  const result = writing
    ? await relay.allowWrites(id, env.readOnly.includes(id), db.snapshot())
    : await relay.mcp(id, !env.shared.includes(id), db.snapshot())
  Object.assign(env, result)
  env.autoReports = await relay.reportSettings()
  if (env.mode !== 'local') db.announce(false, true).catch(() => {})
  if (!writing) peers = peers.filter((peer) => peer.project !== id)
  draw()
  return true
}
const services = backgroundServices({
  btn,
  esc,
  modal,
  dialog,
  draw,
  msg,
  selected: () => project,
})
const devices = devicePage({
  quickButton,
  preferredSide,
  selected: () => project,
  btn,
  icon,
  esc,
  time,
  field,
  modal,
  dialog,
  msg,
  draw,
  act,
})
const recentSession = (s) => Date.now() - s.reported < 10 * 60 * 1000
function monitor() {
  const sessions = db.rows.filter((s) => s.type === 'session')
  const active = sessions.filter(
    (s) => recentSession(s) && s.state === 'working',
  )
  const sessionRow = (s) => {
    const match = active.some(
      (other) =>
        other.id !== s.id &&
        other.project === s.project &&
        (other.platform === s.platform ||
          [s.platform, other.platform].includes('Chung')) &&
        (other.name === s.name ||
          s.files?.some((f) => other.files?.includes(f))),
    )
    const status =
      s.state === 'done'
        ? tr('Hoàn tất')
        : !recentSession(s)
          ? tr('Chưa cập nhật')
          : s.state === 'waiting'
            ? tr('Đang chờ')
            : tr('Đang làm')
    const warning = active.includes(s) && match
    return `<button class="session" data-act="go:${esc(s.project)}">
      <b class="dot ${active.includes(s) ? 'task' : 'note'}">${icon(warning ? 'TriangleAlert' : 'Activity')}</b>
      <div><span>${esc(s.agent)} · ${s.os === 'darwin' ? 'Mac' : 'Win'} · ${esc(s.platform)}</span>
      <small>${esc(s.name)}</small><small>${esc(projects.find((p) => p.id === s.project)?.name)} · ${time(s.reported)}</small></div>
      <span class="pill end ${warning ? 's2' : active.includes(s) ? '' : 's1'}">${warning ? tr('Trùng việc') : status}</span></button>`
  }
  modal(
    tr('Tất cả phiên AI · ') + active.length + tr(' đang làm'),
    `<div id="sessions">${sessions.map(sessionRow).join('') || tr('<p>Chưa có phiên nào gửi trạng thái.</p>')}</div>
    <details><summary>${tr("Cách nhận biết phiên")}</summary><p>${tr("AI gửi trạng thái qua MCP. Sau 10 phút không có thay đổi, phiên hiện “Chưa cập nhật”. Trạng thái kết nối nằm ở mục Kết nối AI. Cảnh báo dựa trên tên việc hoặc đường dẫn tương đối do hai phiên báo về.")}</p></details>`,
  )
}

function search() {
  modal(
    tr('Tìm kiếm'),
    tr('<input id="q" placeholder="Dự án, báo cáo, dữ liệu đã lưu…"><div id="results"></div>'),
  )
  const q = $('#q')
  q.focus()
  q.oninput = () => {
    const pattern = q.value.trim().toLowerCase()
    const results = db.rows.filter(
      (i) =>
        [
          'project',
          'job',
          'chat',
          'task',
          'build',
          'note',
          'memory',
          'feature',
        ].includes(i.type) &&
        (i.type === 'project' ||
          (pattern && (page !== 'reports' || i.project === project?.id))) &&
        [
          i.name,
          i.detail,
          i.answer,
          ...(i.steps || []).map((s) => s.result),
        ].some((v) =>
          String(v || '')
            .toLowerCase()
            .includes(pattern),
        ),
    )
    $('#results').innerHTML =
      results
        .slice(0, 80)
        .map((i) =>
          i.type === 'project'
            ? `<button data-act="go:${esc(i.id)}">${projectBadge(i)}${esc(i.name)}</button>`
            : `<details><summary>${esc(projects.find((p) => p.id === i.project)?.name)} · ${esc(i.name)}</summary><p>${esc([i.platform, i.state, i.detail, i.answer, ...(i.steps || []).map((s) => s.result)].filter(Boolean).join(' · '))}</p></details>`,
        )
        .join('') || tr('<p>Không có kết quả</p>')
  }
  q.oninput()
}
async function run(fn) {
  if (busy) return
  busy = true
  try {
    await fn()
  } catch (e) {
    const message = e.message.includes('409')
      ? tr('Dữ liệu đã thay đổi. Mở lại để cập nhật.')
      : e.code || tr('Chưa thực hiện được. Kiểm tra dữ liệu và kết nối.')
    if (dialog.open) $('.error').textContent = message
    else msg(message)
  } finally {
    busy = false
  }
}

let loginAttempt
function beginLogin() {
  const id = crypto.randomUUID()
  loginAttempt = id
  modal(
    tr('Đăng nhập Google'),
    `<p id="loginStep">${tr("Chọn tài khoản trong trình duyệt. Dự án chưa liên kết sẽ tự đồng bộ vào tài khoản này.")}</p>
    ${btn('login', 'RefreshCw', tr('Mở lại trình duyệt'), 'outline')}`,
  )
  db.google(id, () => {
    if (loginAttempt !== id) throw Error('Cancelled')
    $('#loginStep').textContent = tr('Đã nhận phản hồi. Đang xác nhận tài khoản…')
    $('dialog [data-act=login]').disabled = true
  }).catch(async (error) => {
    if (loginAttempt !== id) return
    loginAttempt = null
    await relay.cancelLogin(id)
    if (!dialog.open || !$('#loginStep')) return
    $('#loginStep').textContent =
      error.code === 'auth/network-request-failed'
        ? tr('Mất kết nối với Firebase. Kiểm tra mạng rồi thử lại.')
        : tr('Chưa xác nhận được tài khoản. Vui lòng thử lại.')
    $('dialog [data-act=login]').disabled = false
    if (error.code) $('.error').textContent = error.code
  })
}
let reminder
function issueText(issue) {
  const reason =
    {
      busy: tr('Ứng dụng chưa đóng hẳn.'),
      'setup:2': tr('Bộ cài đã dừng. Kiểm tra tiến trình BuildRelay còn mở.'),
      'setup:10': tr('BuildRelay hoặc CLI vẫn đang chạy. Hãy chờ lệnh hoàn tất.'),
      'setup:11':
        tr('Kết nối AI đang giữ tệp. Hãy mở bộ cài thủ công để ngắt kết nối.'),
      'setup:12': tr('Không kiểm tra được tiến trình. Hãy mở bộ cài thủ công.'),
      unchanged: tr('Bộ cài đã kết thúc nhưng phiên bản chưa đổi.'),
      interrupted: tr('Quá trình cập nhật bị gián đoạn.'),
      portable: tr('Bản chạy trực tiếp cần cài thủ công.'),
      launch: tr('Không khởi động được trình cập nhật.'),
      checksum: tr('Tệp cài không khớp mã SHA-256.'),
    }[issue.reason] || tr('Bộ cài không hoàn tất.')
  return tr('Chưa cài được v') + issue.version + '. ' + reason
}
relay.onUpdateProgress(({ received, total, delta }) => {
  const line = $('#updateDetail') || $('#updateStatus')
  if (!line) return
  const mb = (n) => (n / 1e6).toFixed(1)
  line.textContent =
    received === total
      ? tr('Đang kiểm tra SHA-256…')
      : (delta ? tr('Tải phần thay đổi') : tr('Tải bộ cài')) +
        ' · ' +
        mb(received) +
        ' / ' +
        mb(total) +
        ' MB'
})
function showUpdate() {
  if (!reminder || dialog.open) return
  const release = reminder
  reminder = null
  const windows = !env.mac && release.ready
  const detail = windows
    ? release.staged
      ? tr('Cài ngay để tự mở lại. Nếu chọn cài khi thoát, bạn sẽ thấy kết quả và có thể mở lại sau.')
      : release.issue ||
        tr('Sau khi BuildRelay đóng, cửa sổ cập nhật sẽ hiện tiến trình và tự mở lại ứng dụng khi cài xong.')
    : env.mac && release.url?.endsWith('.dmg')
      ? tr('Mở tệp DMG, kéo BuildRelay vào Applications rồi mở app từ đó.')
      : tr('Mở GitHub để xem các gói cài đặt.')
  modal(
    release.issue ? tr('Cập nhật chưa hoàn tất') : tr('Có bản cập nhật mới'),
    `<div class="flex"><img src="../dist/icon.png" width="46"><div><strong>BuildRelay ${esc(release.version)}</strong><small>${tr("Bản hiện tại · ")}${esc(env.version)}</small></div></div>
  <p id="updateDetail" role="status">${esc(detail)}${windows ? tr(' Hãy lưu công việc trước khi cài.') : ''}</p>
  <div class="flex update-actions">${btn('download:' + release.version, '', windows ? tr('Tải thủ công') : release.ready ? tr('Tải bản mới') : tr('Xem bản mới'), windows ? '' : 'primary')}${btn('later:' + release.version, '', release.staged ? tr('Cài khi thoát') : tr('Để sau'), 'end outline')}${windows ? btn('install:' + release.version, '', tr('Cài và mở lại'), 'primary') : ''}</div>`,
  )
}
async function stageAndReport(version, restart = false) {
  const ok = await relay.stageUpdate(version, restart)
  if (ok && !(restart && !env.mac)) {
    // A failure to sync device status must not cause a second download.
    relay.deviceInfo().then(device => {
      env.device = device
      return db.announce(false, true)
    }).catch(() => {})
  }
  return ok
}
async function checkUpdates(manual = false) {
  const line = manual ? $('#updateStatus') : null
  if (line) line.textContent = tr('Đang kiểm tra…')
  const result = { ...(await relay.checkUpdates()) }
  if (manual && !line?.isConnected) return
  if (result.version) {
    if (env.updateIssue?.version === result.version)
      result.issue = issueText(env.updateIssue)
    if (!manual && env.mac && env.device?.downloadedVersion === result.version) return
    if (env.autoUpdate && result.ready && !result.issue) {
      if (line) line.textContent = tr('Đang tải và kiểm tra SHA-256…')
      if (await stageAndReport(result.version)) {
        const info = env.mac
          ? tr('Đã tải bản mới. Kéo BuildRelay vào Applications.')
          : tr('Đã xác minh v') + result.version + tr(' · Tự cài khi thoát.')
        if (line) line.textContent = info
        msg(info)
        if (env.mac) return
        result.staged = true
      } else
        result.issue =
          tr('Chưa tải hoặc xác minh được bộ cài. Hãy thử lại hoặc tải thủ công.')
    }
    if (
      !manual &&
      Number(localStorage.getItem('later:' + result.version)) > Date.now()
    )
      return
    reminder = result
    if (manual) dialog.close()
    showUpdate()
    return
  }
  if (line) {
    const errors = {
      rate: tr('GitHub đang giới hạn lượt kiểm tra. Vui lòng thử lại sau.'),
      missing: tr('Chưa tìm thấy bản phát hành trên GitHub.'),
      access: tr('GitHub từ chối truy cập. Vui lòng thử lại sau.'),
      release: tr('Thông tin bản phát hành không hợp lệ.'),
      network: tr('Không kết nối được GitHub. Kiểm tra mạng và thử lại.'),
    }
    line.textContent = result.error
      ? errors[result.error] || tr('Chưa kiểm tra được cập nhật.')
      : tr('Bạn đang dùng bản mới nhất.')
    if (result.error)
      line.insertAdjacentHTML(
        'beforeend',
        btn('download:latest', '', tr('Mở GitHub'), 'outline'),
      )
  }
}
dialog.addEventListener('close', () => {
  if (loginAttempt && !dialog.open) {
    relay.cancelLogin(loginAttempt)
    loginAttempt = null
  }
  showUpdate()
  showQueuedJob()
})

async function act(action) {
  const [cmd, id] = action.split(':')
  if (cmd === 'debug-phone' && project && env.mac) {
    const route = key('iOS')
    dialog.close()
    msg(tr('Đang kiểm tra Xcode và iPhone USB…'))
    const result = await relay.debugPhone(route)
    return modal(result.ok ? tr('Đã mở trên iPhone') : tr('Chưa chạy xong'), '<p>' + esc(result.answer) + '</p>')
  }
  if (cmd === 'incoming-job') {
    const job = incomingJobs().find((r) => r.id === id)
    if (job) revealJob(job)
    return
  }
  if (cmd === 'close-quiet') {
    const row = db.rows.find((r) => r.id === id)
    if (!row || reportState(row) !== 'quiet' || db.waiting || db.quotaPaused)
      throw Error('409')
    const scope = db.scope
    return modal(
      tr('Đóng yêu cầu trên các máy?'),
      `<strong>${esc(row.name)}</strong>
       <small>${esc(projects.find((p) => p.id === row.project)?.name)} · ${esc(row.platform)}</small>
       <p>${tr("BuildRelay sẽ lưu vào lịch sử và ngừng nhận kết quả cho yêu cầu này.")}${row.state === 'running' ? tr(' Nếu AI vẫn chạy bên ngoài BuildRelay, thao tác này có thể không dừng được AI.') : ''}</p>`,
      tr('Đóng yêu cầu'),
      async () => {
        if (db.scope !== scope || db.waiting || db.quotaPaused)
          throw Error('409')
        await db.save(
          closeQuiet(
            db.rows.find((r) => r.id === id),
            row.revision,
          ),
        )
        dialog.close()
        msg(tr('Đã đóng yêu cầu và lưu vào lịch sử'))
      },
    )
  }
  if (cmd === 'approve-job') {
    const job = db.rows.find((row) => row.id === id && row.type === 'job')
    if (!job || job.state !== 'pending' || db.waiting || db.quotaPaused)
      throw Error('409')
    const scope = db.scope
    const name = projects.find((p) => p.id === job.project)?.name
    const steps = job.steps.map(
      ({ role, agent }) => tr(roles[role]) + ' · ' + agent,
    )
    return modal(
      tr('Duyệt yêu cầu'),
      `<p><strong>${esc(job.name)}</strong></p>
      <small>${esc([name, job.platform, systems[job.os]].filter(Boolean).join(' · '))}</small>
      ${job.projectRun ? `<p>Codex · ${esc(db.destination(job.deviceId)?.name || systems[job.os])} · ${esc(job.deviceId.slice(0, 5))}<br>${job.steps[0]?.role === 'work' ? tr('Cho phép sửa tệp và chạy kiểm thử trong thư mục đã liên kết.') : tr('Chỉ đọc và báo cáo.')}</p>` : ''}
      ${job.operation === 'iphone-debug' ? tr('<p>Build Debug và cài trên iPhone USB. Cần xác nhận riêng tại Mac.</p>') : ''}
      <p>${esc(job.detail || '')}</p>
      <ul>${steps.map((label) => `<li>${esc(label)}</li>`).join('')}</ul>`,
      tr('Duyệt'),
      async () => {
        const current = db.rows.find((row) => row.id === id)
        if (
          db.scope !== scope ||
          current?.state !== 'pending' ||
          db.waiting ||
          db.quotaPaused
        )
          throw Error('409')
        await db.save(
          transition(current, 'approve', { revision: job.revision }),
        )
        dialog.close()
        msg(tr('Đã duyệt · Chờ AI nhận'))
      },
    )
  }
  if (cmd === 'quick') return quickConnect(id, action.split(':')[2])
  if (cmd === 'device') return devices.handle(action)
  if (
    [
      'studio:notifications',
      'studio:push',
      'studio:test',
      'studio:phone',
      'studio:url',
    ].includes(action)
  )
    return services.handle(action)
  if (['close', 'min', 'max'].includes(cmd)) return relay.window(cmd)
  if (cmd === 'cancel') return dialog.close()
  if (cmd === 'go' || ['nav:all', 'nav:devices'].includes(action)) {
    highlightedJob = undefined
    if (cmd === 'go') choose(id)
    page = cmd === 'go' ? 'reports' : id
    if (page === 'devices') devices.enter()
    dialog.close()
    draw()
    $('main').scrollTop = 0
    return
  }
  if (cmd === 'setup') return projectSetup()
  if (cmd === 'new' && id === 'project') return createProject()
  if (cmd === 'search') search()
  if (cmd === 'project-mode' && project && platforms.includes(id)) {
    const route = key(id)
    const enabled = !!env.autoReports?.[route]?.projectSince
    const switchLabel = dialog.querySelector(
      '[data-act="project-mode:' + id + '"] span',
    )
    const label = switchLabel?.textContent
    if (switchLabel) switchLabel.textContent = tr('Đang kiểm tra…')
    let result
    try {
      result = await relay.toggleProject(route, !enabled)
    } finally {
      if (switchLabel) switchLabel.textContent = label
    }
    if (!project || route !== key(id)) return
    if (result.error) return ($('.error').textContent = result.error)
    if (!result.active) return
    env.autoReports = result.active
    env.device = await relay.deviceInfo()
    draw()
    projectSetup()
    await db.announce(false, true)
    return
  }
  if (cmd === 'receiver' && project && platforms.includes(id)) {
    const p = project,
      route = key(id)
    const enabled = !!env.autoReports?.[route]
    if (!enabled) {
      if (!env.writable.includes(p.id)) return act('mcp')
      if (!env.folders[route]) {
        const folder = await relay.folder(route)
        if (!folder) return
        env.folders[route] = folder
        await db.share()
      }
    }
    const result = await relay.toggleReports(route, !enabled, p.name)
    if (result.error) return msg(result.error)
    if (!result.active) return
    env.autoReports = result.active
    draw()
    projectSetup()
    await db.announce(false, true)
    return
  }
  if (cmd === 'choose' && project && platforms.includes(id)) {
    const k = key(id)
    const chosen = await relay.folder(k)
    if (chosen) {
      env.folders[k] = chosen
      env.autoReports = await relay.reportSettings()
      await db.share()
      if (env.mode !== 'local') await db.announce(false, true)
      draw()
      projectSetup()
    }
    return
  }
  if (cmd === 'guide' || cmd === 'terms') {
    dialog.close()
    await tour(await relay.introState(), cmd === 'terms')
    return act('settings')
  }
  if (cmd === 'settings')
    modal(
      tr('Cài đặt'),
      `<label class="flex">${i18n.language() === 'en' ? 'Language' : 'Ngôn ngữ'}<select class="end" id="language" aria-label="Language / Ngôn ngữ">
        <option value="vi" ${i18n.language() === 'vi' ? 'selected' : ''}>Tiếng Việt</option>
        <option value="en" ${i18n.language() === 'en' ? 'selected' : ''}>English</option>
      </select></label>
      <div class="flex">${btn('guide','Radio',i18n.language() === 'en' ? 'Quick tour' : 'Hướng dẫn','outline')}${btn('terms','Info',i18n.language() === 'en' ? 'Terms of use' : 'Điều khoản','outline')}</div>
      <p>${esc(db.account || (env.mode === 'host' ? env.host : env.mode === 'lan' ? tr('Mạng LAN') : tr('Dữ liệu cục bộ')))} · ${esc(tr(db.status))}</p>
    ${db.syncProblem ? `<p>${esc(tr(db.syncProblem))}</p>` : ''}
    ${env.mode === 'cloud' && db.status !== 'Đã đồng bộ' ? btn('retrySync', 'RefreshCw', tr('Thử đồng bộ lại'), 'outline') : ''}
    <div class="stack">${project ? btn('setup', 'Box', project.name + tr(' · Thiết lập AI'), 'outline') : ''}
    ${btn('nav:devices', 'Monitor', tr('Thiết bị và mạng'), 'outline')}
    ${btn('new:project', 'Plus', tr('Tạo dự án'), 'outline')}</div>
    ${modes()}
    <details><summary>${tr("Chi phí và hạn mức")}</summary><p>${tr("Tự nhận sử dụng hạn mức Codex hiện có. Khi Firestore hết hạn mức, ứng dụng tạm dừng đồng bộ.")}</p></details>
    <details><summary>${tr("Đồng bộ dữ liệu")}</summary><p>${tr("Mỗi dự án trên máy tự đồng bộ vào tài khoản Google đầu tiên. Đổi tài khoản sẽ không chuyển dự án đã liên kết. Đăng xuất để xem bản cục bộ. Mã nguồn và thư mục Android, iOS vẫn ở riêng trên từng máy.")}</p></details>${btn('studio:notifications', 'Smartphone', tr('Báo tin trên điện thoại'), 'outline')}<label class="flex"><input id="autoUpdate" type="checkbox" ${env.autoUpdate ? 'checked' : ''}>${env.mac ? tr('Tự tải và mở bộ cài DMG') : tr('Tự tải và cài khi thoát')} · GitHub</label>${btn('checkUpdates', 'RefreshCw', tr('Kiểm tra cập nhật'), 'outline')}<small id="updateStatus" role="status">BuildRelay v${esc(env.version)} · ${env.updateSuccess ? tr('Đã cập nhật thành công') : env.updateIssue?.reason ? esc(issueText(env.updateIssue)) : 'The Ocean Dev'}</small>`,
    )
  if (cmd === 'retrySync') return location.reload()
  if (cmd === 'login') beginLogin()
  if (cmd === 'checkUpdates') checkUpdates(true)
  if (cmd === 'install') {
    const detail = $('#updateDetail')
    if (!detail) return
    detail.textContent = tr('Đang tải và kiểm tra bộ cài…')
    const buttons = [...dialog.querySelectorAll('button')]
    for (const button of buttons) button.disabled = true
    const block = (e) => e.preventDefault()
    dialog.addEventListener('cancel', block)
    try {
      if (!(await relay.stageUpdate(id, true)))
        detail.textContent =
          tr('Chưa thể cài bản mới. Hãy thử lại hoặc chọn Tải thủ công.')
    } finally {
      for (const button of buttons) button.disabled = false
      dialog.removeEventListener('cancel', block)
    }
    return
  }
  if (cmd === 'later') {
    localStorage.setItem(action, String(Date.now() + 86400000))
    dialog.close()
  }
  if (cmd === 'download') {
    if (env.mac && $('#updateDetail') && id !== 'latest') {
      const buttons = [...dialog.querySelectorAll('button')]
      for (const button of buttons) button.disabled = true
      try {
        if (await stageAndReport(id, true)) {
          dialog.close()
          return
        }
      } finally {
        for (const button of buttons) button.disabled = false
      }
    }
    await relay.openUpdate(id)
    dialog.close()
  }
  if (cmd === 'local') await db.local()
  if (cmd === 'host')
    modal(
      tr('Máy chủ riêng'),
      field('URL HTTPS', 'url', env.host, true, 500, 'url') +
        field('Token', 'token', '', true, 500, 'password'),
      tr('Kết nối'),
      async (data) => {
        await relay.host(data.url.trim(), data.token)
      },
    )
  if (cmd === 'monitor') monitor()
  if (cmd === 'mcp') {
    pinnedProject = project
    mcp()
  }
  if (cmd === 'toggle' || cmd === 'writes') {
    if (!(await changeAI(pinnedProject.id, cmd === 'writes')))
      return dialog.close()
    if (dialog.open) {
      mcp()
      $('dialog [data-act="' + cmd + '"]')?.focus({ preventScroll: true })
    }
    return
  }
  if (cmd === 'cli') {
    await relay.copy(cliFor(env, pinnedProject.id))
    $('.error').textContent = tr('Đã sao chép lệnh CLI')
  }
  if (cmd === 'config' || cmd === 'prompt') {
    if (!projects.some((p) => p.id === pinnedProject.id)) return dialog.close()
    if (
      cmd === 'prompt' &&
      client !== 'ChatGPT' &&
      !env.shared.includes(pinnedProject.id)
    ) {
      if (!(await changeAI(pinnedProject.id))) return dialog.close()
      preview = promptFor(env, pinnedProject, client, target, db.rows)
    }
    await relay.copy(
      cmd === 'prompt' ? preview : connection(env, pinnedProject.id, client),
    )
    mcp()
    $('.error').textContent = tr('Đã sao chép · ') + client
  }
}
document.addEventListener('click', (event) => {
  const action = event.target.closest('[data-act]')?.dataset.act
  if (action) run(() => act(action))
})
document.addEventListener('change', (event) => {
  if (event.target.id === 'language') {
    const field = event.target
    field.disabled = true
    relay.setLanguage(field.value).then(value => {
      useLanguage(value)
      draw()
      if (field.isConnected && dialog.open) return act('settings')
    }).catch(() => {
      field.disabled = false
      field.value = env.language
      msg(tr('Không lưu được tùy chọn'))
    })
    return
  }
  if (event.target.id === 'autoUpdate') {
    const enabled = event.target.checked
    relay
      .autoUpdate(enabled)
      .then(() => {
        env.autoUpdate = enabled
        if (enabled) checkUpdates()
        msg(enabled ? tr('Đã bật cập nhật tự động') : tr('Đã tắt cập nhật tự động'))
      })
      .catch(() => msg(tr('Không lưu được tùy chọn')))
  }
  if (event.target.name === 'client') {
    client = event.target.value
    mcp()
  }
  if (event.target.name === 'target') {
    target = event.target.value
    mcp()
  }
})
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]'))
    search()
})
document.body.classList.toggle('mac', env.mac)
draw()
if (env.updateIssue?.reason) msg(issueText(env.updateIssue))
else if (env.updateSuccess) {
  const marker = env.version + '/' + env.updateSuccess.started
  if (localStorage.getItem('updateConfirmed') !== marker) {
    localStorage.setItem('updateConfirmed', marker)
    msg(tr('Đã cập nhật BuildRelay v') + env.version)
  }
}
setTimeout(() => checkUpdates(), 3500)
setInterval(() => checkUpdates(), 6 * 60 * 60 * 1000)
await db.start(() => {
  draw()
  presentIncoming()
  services.refresh()
  if (dialog.open && $('#sessions')) monitor()
})
env.autoReports = await relay.reportSettings()
draw()
document.addEventListener('routes', () => {
  if (page !== 'devices' && !dialog.open && project) draw()
})
db.watchPresence()
setInterval(services.tick, 1100)
setInterval(confirmDelivery, 1100)
setInterval(() => {
  if (env.mcp)
    db.importInbox(updatePresence, busy).catch(() => msg(tr('Đang chờ đồng bộ AI')))
}, 1100)
setInterval(() => {
  if (!dialog.open) draw()
}, 60000)
