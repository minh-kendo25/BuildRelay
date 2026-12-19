import { devicePage } from './devices'
import { reportPage } from './reports'
import { studioPage } from './studio'
import { control } from './control'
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
const nav = {
  reports: ['Radio', 'Hộp báo cáo'],
  hub: ['Radio', 'Điều phối AI'],
  studio: ['Command', 'Trạm AI'],
  devices: ['Monitor', 'Thiết bị'],
  home: ['LayoutGrid', 'Tổng quan'],
  task: ['ListChecks', 'Công việc'],
  build: ['Layers3', 'Bản build'],
  note: ['NotebookPen', 'Ghi chú'],
}
const names = {
  task: 'công việc',
  note: 'ghi chú',
  build: 'bản build',
  project: 'dự án',
}
const platforms = ['Android', 'iOS']
const states = ['Cần làm', 'Đang làm', 'Hoàn tất']
const builds = ['Thành công', 'Đang build', 'Thất bại']
let page = 'reports',
  filter = 'Tất cả',
  project,
  list = [],
  projects = [],
  busy = false,
  timer
const selectionKey = () => 'project/' + db.scope
function choose(id) {
  localStorage.setItem(selectionKey(), id)
}
const time = (t) => {
  const minutes = Math.floor((Date.now() - t) / 60000)
  if (minutes < 1) return 'Vừa xong'
  if (minutes < 60) return minutes + ' phút trước'
  if (minutes < 1440) return Math.floor(minutes / 60) + ' giờ trước'
  return new Date(t).toLocaleDateString('vi')
}
function msg(text) {
  clearTimeout(timer)
  $('output').textContent = text
  $('output').className = 'visible'
  timer = setTimeout(() => ($('output').className = ''), 3800)
}
const mark = () => `<b class="projectIcon">${icon('Box')}</b>`
const key = (p) => JSON.stringify([db.scope, project.id, p])
const tag = (p) =>
  `<span class="tag ${p === 'Android' ? 'green' : p === 'iOS' ? 'blue' : 'purple'}">${esc(p)}</span>`
function logo(p) {
  const shape =
    p === 'Android'
      ? '<path d="M3 16a9 9 0 0 1 18 0z"/><path stroke="currentColor" stroke-width="1.3" stroke-linecap="round" d="m5 4 3 5m11-5-3 5"/><circle cx="8" cy="12" r="1" fill="#11342c"/><circle cx="16" cy="12" r="1" fill="#11342c"/>'
      : '<path d="M17.2 12.6c0-2 1.7-3.1 1.8-3.2-1-1.5-2.5-1.8-3.1-1.8-1.4-.2-2.7.8-3.5.8s-1.9-.8-3.1-.8c-1.6 0-3.1.9-4 2.3-1.7 2.9-.5 7.3 1.2 9.6.8 1.1 1.6 2.4 2.9 2.3 1.1 0 1.6-.7 3.1-.7s1.9.7 3.2.7c1.3-.1 2.2-1.3 2.9-2.4.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.7-1-2.7-4.1M15.9 5.9c.7-.9 1.2-2.1 1.1-3.3-1.1 0-2.4.7-3.2 1.6-.7.8-1.3 2.1-1.1 3.2 1.2.1 2.4-.6 3.2-1.5"/>'
  return `<svg viewBox="0 0 24 24" fill="currentColor">${shape}</svg>`
}
function wave(p) {
  const lines = Array.from({ length: 34 }, (_, n) => {
    const t = n * 2.3
    return `<path d="M0 ${108 - t * 0.5} C85 ${50 + t * 1.45} 126 ${154 - t * 1.9} 196 ${72 - t * 0.52} S280 ${18 + t * 1.45} 368 ${25 + t * 0.72}"/>`
  }).join('')
  return `<svg class="wave" viewBox="0 0 355 145" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".8">${lines}</svg>`
}
function card(p) {
  const build = list.find((i) => i.platform === p && i.type === 'build')
  const folder = env.folders[key(p)]
  const branch = build?.branch
  return `<article class="card ${p === 'Android' ? 'android' : 'ios'}">${wave(p)}
  <div class="flex"><div class="os">${logo(p)}</div><h2>${p}</h2>
  ${build ? `<span class="pill s${builds.indexOf(build.state)}">● &nbsp;${esc(build.state)}</span>` : ''}
  ${btn('platform:' + p, 'Ellipsis', '', 'end', 'Tùy chọn ' + p)}</div>
  <button class="version ${build ? '' : 'firstBuild'}" data-act="${build ? 'edit:' + build.id : 'build:' + p}">${build ? 'v' + esc(build.name) + ' <small>#' + esc(build.detail) + '</small>' : 'Chưa có bản build'}</button>
  <div class="meta flex">${icon('GitBranch')}<code>${esc(branch || 'Chưa có nhánh')}</code>${build ? ' · ' + time(build.time) : ''}</div>
  <footer>${btn('folder:' + p, 'FolderOpen', folder ? 'Mở thư mục' : 'Chọn thư mục', '', folder || 'Chọn thư mục trên máy')}
  ${btn('build:' + p, 'Plus', 'Ghi build', 'end')}</footer></article>`
}
function row(i) {
  const task = i.type === 'task',
    build = i.type === 'build'
  const index = states.indexOf(i.state)
  const typeIcon = task
    ? ['Circle', 'CircleDashed', 'CircleCheck'][index]
    : nav[i.type]?.[0]
  return `<div class="row ${task ? 'task state' + index : ''}">
    ${btn((task ? 'cycle:' : 'edit:') + i.id, typeIcon, '', 'indicator', i.state || 'Xem')}
    <button class="item" data-act="edit:${esc(i.id)}"><span>${esc(build ? 'v' + i.name + ' #' + i.detail : i.name)}</span>
    ${!task ? `<small>${esc(build ? i.state + ' · ' + (i.branch || '') : i.detail)} · ${time(i.time)}</small>` : ''}</button>
    ${tag(i.platform)}${btn('edit:' + i.id, 'ChevronRight', '', '', 'Chi tiết')}</div>`
}
function tasks() {
  const all = list.filter((i) => i.type === 'task')
  const rows = all.filter((i) => filter === 'Tất cả' || filter === i.platform)
  return `<section class="tasks"><div class="boxhead flex"><h2>Công việc</h2><small>${all.filter((i) => i.state === states[2]).length}/${all.length}</small>
  <select id="filter" class="end">${options(['Tất cả', ...platforms, 'Chung'], filter)}</select>${btn('new:task', 'Plus', page === 'task' ? 'Thêm công việc' : '', page === 'task' ? 'primary' : 'square', 'Thêm công việc')}</div>
  ${rows.map(row).join('') || empty('task')}</section>`
}
function activity() {
  return `<section><div class="boxhead flex"><h2>Gần đây</h2>${btn('new:note', 'NotebookPen', 'Ghi chú', 'end')}${btn('activity', 'ArrowUpRight', '', '', 'Xem hoạt động')}</div>
  <div class="timeline">${
    list
      .slice(0, 4)
      .map(
        (i) =>
          `<button data-act="edit:${esc(i.id)}"><b class="dot ${esc(i.type)}">${icon(nav[i.type]?.[0])}</b><div><span>${esc(i.type === 'build' ? i.platform + ' v' + i.name + ' · ' + i.state : i.name)}</span><small>${time(i.time)}</small></div></button>`,
      )
      .join('') || '<p>Chưa có hoạt động</p>'
  }</div></section>`
}
const empty = (t) => btn('new:' + t, 'Plus', 'Thêm ' + names[t], 'empty')

function welcome() {
  if (db.waiting)
    return `<section class="welcome">
  <img src="../dist/icon.png" width="58" alt="">
  <h1>${db.syncProblem ? 'Chưa tải được dự án' : 'Đang tải dự án…'}</h1>
  <p>${esc(db.syncProblem || db.status)}</p>
  <div class="stack">${btn('retrySync', 'RefreshCw', 'Thử lại', 'outline')}${btn('settings', 'Settings2', 'Cài đặt tài khoản')}</div></section>`
  const local = env.mode === 'local'
  return `<section class="welcome">
  <div class="introart"><img src="../dist/icon.png" width="68" alt="">${wave()}</div>
  <h1>${local ? 'Chào bạn đến với BuildRelay' : 'Tạo dự án đầu tiên'}</h1>
  <p>${local ? 'Kết nối hai máy để AI giao việc và trả báo cáo.' : 'Mỗi dự án có một hộp báo cáo chung cho các máy.'}</p>
  <div class="stack">${local ? btn('login', 'Cloud', 'Đăng nhập bằng Google', 'primary') : ''}
   ${btn('new:project', 'Plus', local ? 'Tạo dự án trên máy' : 'Tạo dự án', local ? 'outline' : 'primary')}
   ${local ? btn('host', 'Server', 'Kết nối máy chủ riêng') : btn('settings', 'Settings2', 'Cài đặt tài khoản')}
  </div>
 </section>`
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
function navigation(all) {
  const scoped = page !== 'devices' && project
  const unread = new Map(),
    jobs = new Map(),
    letters = new Map()
  const count = (map, id) => map.set(id, (map.get(id) || 0) + 1)
  for (const r of all)
    if (r.type === 'job' && r.state === 'pending') count(jobs, r.project)
    else if (
      r.type === 'job' &&
      r.relayReport &&
      r.senderId === env.device.id &&
      r.state === 'done' &&
      !r.acknowledgedAt
    )
      count(unread, r.project)
  for (const r of studio.mail()) count(letters, r.project)
  const counter = (n, label) =>
    n
      ? `<small class="count" title="${esc(label)}">${n > 99 ? '99+' : n}</small>`
      : ''
  const sidebar = $('aside')
  const scroll = $('.projects')?.scrollTop || 0
  const previous = $('.projects .current')?.dataset.act
  const menu = projects
    .map((p) => {
      const active = scoped && p.id === project.id
      const waiting = jobs.get(p.id) || 0,
        mail = letters.get(p.id) || 0,
        reports = unread.get(p.id) || 0
      return `<button data-act="go:${esc(p.id)}" title="${esc(p.name)}"${active ? ' class="current" aria-current="true"' : ''}>${projectBadge(p)}<span>${esc(p.name)}</span>${counter(reports + waiting + mail, reports + ' báo cáo · ' + waiting + ' việc chờ duyệt · ' + mail + ' tin nhắn')}</button>`
    })
    .join('')
  sidebar.innerHTML = `<div class="brand"><img src="../dist/icon.png" alt="">BuildRelay</div>
  <button class="finder" data-act="search">${icon('Search')}Tìm kiếm<kbd class="end">${env.mac ? '⌘' : 'Ctrl'} K</kbd></button>
  <div class="caption flex">Dự án <small>${projects.length}</small>${btn('new:project', 'Plus', '', 'end', 'Tạo dự án')}</div>
  <nav class="projects" aria-label="Dự án">${menu || (db.waiting ? '' : '<small class="emptyProject">Chưa có dự án</small>')}</nav>
  <nav class="shared" aria-label="Dùng chung">
  <div class="caption">Dùng chung</div>
  ${btn('nav:devices', 'Monitor', 'Thiết bị', page === 'devices' ? 'active' : '')}
  ${btn('monitor', 'Activity', 'Tất cả phiên AI')}
  ${btn('settings', 'Settings2', 'Cài đặt')}</nav>
  <button class="account" data-act="settings"><b>${icon(env.mode === 'local' ? 'Monitor' : 'Cloud')}</b><div><span>${esc(db.account || (env.mode === 'local' ? 'Cục bộ' : env.mode === 'lan' ? 'Mạng LAN' : 'Máy chủ riêng'))}</span><small>${env.mode === 'local' ? 'Đăng nhập Google' : 'Quản lý kết nối'}</small></div>${icon('ChevronsUpDown')}</button>`
  $('.projects').scrollTop = scroll
  const active = $('.projects .current')
  if (active && previous !== active.dataset.act)
    active.scrollIntoView({ block: 'nearest' })
  $('header').innerHTML =
    `${scoped ? `${projectBadge(project)}<h1 title="${esc(project.name)}">${esc(project.name)}</h1>${btn('edit:' + project.id, 'Pencil', '', '', 'Sửa dự án')}` : page === 'devices' ? icon('LayoutGrid') + 'Dùng chung' + icon('ChevronRight') + 'Thiết bị' : btn('nav:home', 'LayoutGrid', 'Dự án')}
  <div class="end"></div>${scoped ? aiNav(project) : ''}
  ${btn('settings', env.mode === 'local' ? 'HardDrive' : 'Cloud', db.status, 'sync')}
  ${env.mac ? '' : btn('min', 'Minus') + btn('max', 'Square') + btn('close', 'X')}`
  const tabs = $('#projectTabs')
  tabs.innerHTML = scoped
    ? page === 'reports'
      ? `<button data-act="nav:reports" aria-current="page">${icon('Radio')}Hộp báo cáo${counter(unread.get(project.id), 'Chờ xác nhận')}</button>${btn('nav:home', 'LayoutGrid', 'Công cụ dự án', 'end')}`
      : ['reports', 'home', 'task', 'build', 'note', 'hub', 'studio']
          .map((k) => {
            const [ico, label] = nav[k]
            const badge =
              k === 'hub'
                ? counter(jobs.get(project.id), 'Việc chờ duyệt')
                : k === 'studio'
                  ? counter(letters.get(project.id), 'Hộp thư')
                  : ''
            return `<button data-act="nav:${k}"${page === k ? ' aria-current="page"' : ''}>${icon(ico)}${label}${badge}</button>`
          })
          .join('')
    : ''
}
function draw() {
  const restore = studio.remember()
  const all = db.rows
  projects = all.filter((i) => i.type === 'project')
  const id = localStorage.getItem(selectionKey()) || localStorage.selected
  project = projects.find((i) => i.id === id) || projects[0]
  if (
    project &&
    !db.waiting &&
    project.id !== localStorage.getItem(selectionKey())
  )
    choose(project.id)
  list = all.filter(
    (i) =>
      i.project === project?.id && ['task', 'note', 'build'].includes(i.type),
  )
  navigation(all)
  const main = $('main')
  if (page === 'devices') main.innerHTML = devices.render()
  else if (!project) main.innerHTML = welcome()
  else if (page === 'reports')
    main.innerHTML = reportPage({ db, project, icon, esc, time, btn })
  else if (page === 'hub') main.innerHTML = hub.render(project)
  else if (page === 'studio') studio.render(project, restore)
  else if (page === 'home')
    main.innerHTML = `<div class="cards">${platforms.map(card).join('')}</div><div class="lower">${tasks()}${activity()}</div>`
  else if (page === 'task') main.innerHTML = tasks()
  else
    main.innerHTML = `<div class="title flex"><h1>${nav[page][1]}</h1>${btn('new:' + page, 'Plus', 'Thêm ' + names[page], 'primary end')}</div>
    <section>${
      list
        .filter((i) => i.type === page)
        .map(row)
        .join('') || empty(page)
    }</section>`
  createIcons({ icons })
}

function modal(title, body, submit = '', onSave, extra = '') {
  dialog.innerHTML = `<form><div class="flex"><h2>${esc(title)}</h2>${btn('cancel', 'X', '', 'end', 'Đóng')}</div>${body}
  ${submit ? `<div class="flex actions">${extra}${btn('cancel', '', 'Hủy', 'end outline')}<button class="primary">${submit}</button></div>` : ''}<div class="error"></div></form>`
  createIcons({ icons })
  if (!dialog.open) dialog.showModal()
  $('form').onsubmit = (e) => {
    e.preventDefault()
    if (onSave) run(() => onSave(Object.fromEntries(new FormData(e.target))))
  }
}
const options = (values, value) =>
  values
    .map((v) => `<option ${value === v ? 'selected' : ''}>${esc(v)}</option>`)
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
  () => `<div class="stack">${env.mode !== 'cloud' ? btn('login', 'Cloud', 'Đăng nhập bằng Google', 'primary') : btn('local', 'Unplug', 'Đăng xuất Google', 'outline')}
${env.mode === 'lan' ? btn('device:leave', 'Unplug', 'Rời mạng LAN', 'outline') : env.mode === 'host' ? btn('local', 'HardDrive', 'Về dữ liệu cục bộ', 'outline') : ''}${btn('host', 'Server', 'Máy chủ riêng', 'outline')}</div>`
function editor(type, item = {}, platform) {
  const isBuild = type === 'build'
  const existing = item.id
  const controls =
    type === 'project'
      ? ''
      : select(
          'Nền tảng',
          'platform',
          isBuild ? platforms : ['Chung', ...platforms],
          item.platform || platform,
        ) +
        (type === 'note'
          ? ''
          : select(
              'Trạng thái',
              'state',
              isBuild ? builds : states,
              item.state,
            ))
  const body =
    field(
      isBuild ? 'Phiên bản (VD 1.0.0)' : 'Tên ' + names[type],
      'name',
      item.name,
      true,
      isBuild ? 30 : 100,
    ) +
    `<div class="flex">${controls}</div>` +
    (isBuild
      ? field('Build số', 'detail', item.detail, true, 24) +
        field('Nhánh Git', 'branch', item.branch, false)
      : '') +
    (type !== 'project'
      ? `<label>${isBuild ? 'Ghi chú / lỗi' : 'Chi tiết'}<textarea maxlength="3000" name="${isBuild ? 'log' : 'detail'}">${esc(isBuild ? item.log : item.detail)}</textarea></label>`
      : '')
  const parent = project?.id
  modal(
    (existing ? 'Sửa ' : 'Thêm ') +
      names[type] +
      (type === 'project' ? '' : ' · ' + project.name),
    body,
    'Lưu',
    async (data) => {
      data.name = data.name.trim()
      if (isBuild) data.name = data.name.replace(/^v(?=\d)/, '')
      if (!data.name) throw Error('missing')
      const id = item.id || crypto.randomUUID()
      if (type === 'project') {
        choose(id)
        page = 'reports'
        filter = 'Tất cả'
      }
      await db.save({
        type,
        ...item,
        id,
        ...data,
        ...(type === 'project' ? {} : { project: parent }),
      })
      dialog.close()
      draw()
      msg('Đã lưu')
    },
    existing ? btn('delete:' + item.id, 'Trash2', '', 'danger', 'Xóa') : '',
  )
  $('input[name=name]').focus()
}

let client = 'Codex',
  target = 'Chung',
  pinnedProject,
  preview
function aiSwitch(action, label, checked, hint, compact = false) {
  return `<button type="button" class="aiSwitch" role="switch" data-act="${esc(action)}" aria-label="${esc(label)}" aria-checked="${checked}" title="${esc(hint)}">
   ${compact ? '' : `<span>${checked ? 'Bật' : 'Tắt'}</span>`}<i class="switchTrack" aria-hidden="true"></i></button>`
}
let peers = []
const signalNames = {
  waiting: 'Chờ phản hồi',
  online: 'Đã kết nối',
  cli: 'Đã gọi CLI',
  stale: 'Mất tín hiệu',
  closed: 'Đã ngắt',
}
function projectSignals(id) {
  const recent = peers.filter(
    (p) => p.project === id && env.shared.includes(id),
  )
  const active = recent.filter((p) => p.state === 'online')
  const state = active.length ? 'online' : recent[0]?.state || 'waiting'
  const label =
    (state === 'online' ? 'Máy này · MCP' : signalNames[state]) +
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
      const stamp = new Date(row.reported).toLocaleTimeString('vi-VN', {
        hour12: false,
      })
      const title = name + (row.count > 1 ? ' × ' + row.count : '')
      return `<div class="signalRow" data-state="${row.state}">
      <strong title="${esc(title)}">${esc(title)}</strong>
      <span>${row.state === 'cli' ? 'Đã phản hồi' : signalNames[row.state]}</span>
      <time title="Tín hiệu gần nhất">${esc(stamp)}</time></div>`
    })
    .join('')
  return {
    state,
    label,
    detail:
      detail ||
      '<div class="signalRow" data-state="waiting"><strong>Chờ AI kết nối</strong><small>CLI hoặc MCP</small></div>',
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
  const panel = dialog.open && $('.aiSignals')
  if (panel && pinnedProject) {
    const { detail } = projectSignals(pinnedProject.id)
    if (panel.innerHTML !== detail) panel.innerHTML = detail
  }
}
function aiNav(p) {
  if (!p) return btn('mcp', 'Plug', 'Kết nối AI')
  const enabled = env.shared.includes(p.id)
  const write = env.writable.includes(p.id)
  const status = write ? 'AI · Đọc và ghi' : 'AI · Chỉ đọc'
  const signal = projectSignals(p.id)
  const hint =
    (enabled
      ? 'Tắt kết nối'
      : env.readOnly.includes(p.id)
        ? 'Bật chế độ chỉ đọc'
        : 'Bật kết nối, ghi và điều phối') +
    ' · ' +
    p.name
  return `<div class="aiNav ${enabled ? 'isOn' : ''}">
    <button type="button" class="aiSettings" data-act="mcp" title="${esc('Cấu hình AI · ' + p.name)}">
      ${icon('Plug')}<span>${enabled ? status : 'Kết nối AI'}${enabled ? `<small role="status" class="aiLive" data-state="${signal.state}">${signal.label}</small>` : ''}</span>
    </button>
    ${aiSwitch('quickAI:' + p.id, 'Kết nối AI · ' + p.name, enabled, hint, true)}
  </div>`
}
function mcp() {
  if (!pinnedProject)
    return modal(
      'Kết nối AI',
      '<p>Tạo dự án để lấy prompt riêng cho từng AI.</p>' +
        btn('new:project', 'Plus', 'Tạo dự án', 'primary'),
    )
  const { id, name } = pinnedProject
  const enabled = env.shared.includes(id)
  const web = client === 'ChatGPT'
  const writing = !env.readOnly.includes(id)
  const status = !enabled ? 'Đã tắt' : writing ? 'Ghi và điều phối' : 'Chỉ đọc'
  const promptAction =
    web || enabled ? 'Sao chép prompt' : 'Bật kết nối và sao chép prompt'
  // Preview exactly the permissions that the combined enable-and-copy action will grant.
  const access =
    !enabled && writing ? { ...env, writable: [...env.writable, id] } : env
  preview = promptFor(access, pinnedProject, client, target, db.rows)
  modal(
    'Kết nối AI',
    `<div class="aiProject flex">${mark()}<strong>${esc(name)}</strong>
    <span class="pill end ${!enabled ? 'muted' : writing ? '' : 'blue'}">${status}</span></div>
    <div class="aiPermissions">
      <div class="aiSetting">${icon('Plug')}<div><b>Kết nối AI</b><small>MCP và CLI trên máy này</small></div>
      ${aiSwitch('toggle', 'Kết nối AI', enabled, enabled ? 'Ngắt kết nối của dự án này' : 'Cho AI truy cập dự án này')}</div>
      <div class="aiSetting">${icon('Pencil')}<div><b>Ghi và điều phối</b><small>${!enabled ? 'Áp dụng khi bật kết nối' : writing ? 'Cập nhật dữ liệu, giao và nhận việc' : 'Chỉ đọc và báo trạng thái phiên'}</small></div>
      ${aiSwitch('writes', 'Ghi và điều phối', writing, writing ? 'Chuyển sang chỉ đọc' : 'Cho phép AI ghi và điều phối')}</div>
    </div>
    ${enabled && !web ? `<div role="status" aria-label="Tín hiệu trên máy này" class="aiSignals">${projectSignals(id).detail}</div>` : ''}
    <div class="flex">${select('Trợ lý', 'client', clients, client)}${select('Nền tảng', 'target', ['Chung', ...platforms], target)}</div>
    ${web ? '<small>ChatGPT web nhận bản tóm tắt. Các cần gạt chỉ áp dụng cho MCP và CLI.</small>' : ''}
    ${btn('prompt', 'Copy', promptAction, 'primary')}
    <details><summary>Xem prompt</summary><pre>${esc(preview)}</pre></details>
    ${web ? '' : `<details><summary>Dòng lệnh CLI</summary><pre>${esc(cliFor(env, id))}</pre>${btn('cli', 'Copy', 'Sao chép lệnh', 'outline')}</details>`}
    ${enabled ? '<details><summary>Cách kiểm tra kết nối</summary><p>Mở lại MCP sau khi cập nhật. BuildRelay kiểm tra phản hồi mỗi 15 giây và báo mất tín hiệu sau 45 giây. CLI chỉ ghi nhận lần gọi thành công. Giờ hiển thị theo máy này. Tên do trợ lý cung cấp. Để xem việc đang làm, mở Phiên AI.</p></details>' : ''}
    ${web ? '' : `<details><summary>Cấu hình MCP thủ công</summary><pre>${esc(connection(env, id, client))}</pre>${btn('config', 'Copy', 'Sao chép cấu hình', 'outline')}</details>`}
    <details><summary>Chi phí và quyền truy cập</summary><p>Tự nhận Codex dùng hạn mức ChatGPT. Tắt tự nạp và chi tiêu vượt hạn mức trước khi bật tự nhận. Chế độ này chỉ lập báo cáo, không sửa mã.</p><p>AI dùng MCP hoặc CLI có thể ghi build, công việc, ghi chú, bộ nhớ và kết quả đối chiếu. AI tự giao báo cáo chỉ đọc. Việc sửa mã cần duyệt riêng.</p></details>`,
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
const studio = studioPage({
  aiSwitch,
  btn,
  icon,
  esc,
  time,
  modal,
  dialog,
  field,
  select,
  draw,
  msg,
  selected: () => project,
  act,
})
const devices = devicePage({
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
  studio,
  selected: () => project,
})
const hub = control({
  btn,
  icon,
  esc,
  tag,
  time,
  modal,
  dialog,
  field,
  select,
  draw,
  msg,
  selected: () => project,
  choose,
  connect: () => {
    pinnedProject = project
    mcp()
  },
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
        ? 'Hoàn tất'
        : !recentSession(s)
          ? 'Chưa cập nhật'
          : s.state === 'waiting'
            ? 'Đang chờ'
            : 'Đang làm'
    const warning = active.includes(s) && match
    return `<button class="session" data-act="go:${esc(s.project)}">
      <b class="dot ${active.includes(s) ? 'task' : 'note'}">${icon(warning ? 'TriangleAlert' : 'Activity')}</b>
      <div><span>${esc(s.agent)} · ${s.os === 'darwin' ? 'Mac' : 'Win'} · ${esc(s.platform)}</span>
      <small>${esc(s.name)}</small><small>${esc(projects.find((p) => p.id === s.project)?.name)} · ${time(s.reported)}</small></div>
      <span class="pill end ${warning ? 's2' : active.includes(s) ? '' : 's1'}">${warning ? 'Trùng việc' : status}</span></button>`
  }
  modal(
    'Tất cả phiên AI · ' + active.length + ' đang làm',
    `<div id="sessions">${sessions.map(sessionRow).join('') || '<p>Chưa có phiên nào gửi trạng thái.</p>'}</div>
    <details><summary>Cách nhận biết phiên</summary><p>AI gửi trạng thái qua MCP. Sau 10 phút không có thay đổi, phiên hiện “Chưa cập nhật”. Trạng thái kết nối nằm ở mục Kết nối AI. Cảnh báo dựa trên tên việc hoặc đường dẫn tương đối do hai phiên báo về.</p></details>`,
  )
}

function search() {
  const within = page !== 'devices' && project
  modal(
    'Tìm kiếm',
    `<input id="q" placeholder="Tên dự án${within ? ', công việc, bản build, ghi chú' : ''}…"><div id="results"></div>`,
  )
  const q = $('#q')
  q.focus()
  q.oninput = () => {
    const group = (label, items) => {
      const results = items
        .filter((i) =>
          (i.name + ' ' + (i.detail || ''))
            .toLowerCase()
            .includes(q.value.trim().toLowerCase()),
        )
        .map(
          (i) =>
            `<button data-act="${i.type === 'project' ? 'go' : 'edit'}:${esc(i.id)}">${i.type === 'project' ? projectBadge(i) : icon(nav[i.type][0])}<span>${esc(i.name)}</span>${i.platform ? tag(i.platform) : ''}</button>`,
        )
        .join('')
      return results
        ? `<small class="resultGroup">${esc(label)}</small>${results}`
        : ''
    }
    $('#results').innerHTML =
      group('Dự án', projects) + (within ? group(project.name, list) : '') ||
      '<p>Không có kết quả</p>'
    createIcons({ icons })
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
      ? 'Dữ liệu đã thay đổi. Mở lại để cập nhật.'
      : e.code || 'Chưa thực hiện được. Kiểm tra dữ liệu và kết nối.'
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
    'Đăng nhập Google',
    `<p id="loginStep">Chọn tài khoản trong trình duyệt. Dự án chưa liên kết sẽ tự đồng bộ vào tài khoản này.</p>
    ${btn('login', 'RefreshCw', 'Mở lại trình duyệt', 'outline')}`,
  )
  db.google(id, () => {
    if (loginAttempt !== id) throw Error('Cancelled')
    $('#loginStep').textContent = 'Đã nhận phản hồi. Đang xác nhận tài khoản…'
    $('dialog [data-act=login]').disabled = true
  }).catch(async (error) => {
    if (loginAttempt !== id) return
    loginAttempt = null
    await relay.cancelLogin(id)
    if (!dialog.open || !$('#loginStep')) return
    $('#loginStep').textContent =
      error.code === 'auth/network-request-failed'
        ? 'Mất kết nối với Firebase. Kiểm tra mạng rồi thử lại.'
        : 'Chưa xác nhận được tài khoản. Vui lòng thử lại.'
    $('dialog [data-act=login]').disabled = false
    if (error.code) $('.error').textContent = error.code
  })
}
let reminder
function issueText(issue) {
  const reason =
    {
      busy: 'Ứng dụng chưa đóng hẳn.',
      'setup:2': 'Bộ cài đã dừng. Kiểm tra tiến trình BuildRelay còn mở.',
      unchanged: 'Bộ cài đã kết thúc nhưng phiên bản chưa đổi.',
      interrupted: 'Quá trình cập nhật bị gián đoạn.',
      portable: 'Bản chạy trực tiếp cần cài thủ công.',
      launch: 'Không khởi động được trình cập nhật.',
      checksum: 'Tệp cài không khớp mã SHA-256.',
    }[issue.reason] || 'Bộ cài không hoàn tất.'
  return 'Chưa cài được v' + issue.version + '. ' + reason
}
function showUpdate() {
  if (!reminder || dialog.open) return
  const release = reminder
  reminder = null
  const windows = !env.mac && release.ready
  const detail = windows
    ? release.staged
      ? 'Đã kiểm tra SHA-256. Bạn có thể cài ngay hoặc cài khi thoát.'
      : release.issue || 'BuildRelay sẽ tải và kiểm tra bộ cài trước khi đóng.'
    : env.mac && release.url?.endsWith('.dmg')
      ? 'Mở tệp DMG, kéo BuildRelay vào Applications rồi mở app từ đó.'
      : 'Mở GitHub để xem các gói cài đặt.'
  modal(
    release.issue ? 'Cập nhật chưa hoàn tất' : 'Có bản cập nhật mới',
    `<div class="flex"><img src="../dist/icon.png" width="46"><div><strong>BuildRelay ${esc(release.version)}</strong><small>Bản hiện tại · ${esc(env.version)}</small></div></div>
  <p id="updateDetail" role="status">${esc(detail)}${windows ? ' Hãy lưu công việc trước khi cài.' : ''}</p>
  <div class="flex update-actions">${btn('download:' + release.version, '', windows ? 'Tải thủ công' : release.ready ? 'Tải bản mới' : 'Xem bản mới', windows ? '' : 'primary')}${btn('later:' + release.version, '', release.staged ? 'Cài khi thoát' : 'Để sau', 'end outline')}${windows ? btn('install:' + release.version, '', 'Cài và mở lại', 'primary') : ''}</div>`,
  )
}
async function checkUpdates(manual = false) {
  const line = manual ? $('#updateStatus') : null
  if (line) line.textContent = 'Đang kiểm tra…'
  const result = { ...(await relay.checkUpdates()) }
  if (manual && !line?.isConnected) return
  if (result.version) {
    if (env.updateIssue?.version === result.version)
      result.issue = issueText(env.updateIssue)
    if (env.autoUpdate && result.ready && !result.issue) {
      if (line) line.textContent = 'Đang tải và kiểm tra SHA-256…'
      if (await relay.stageUpdate(result.version)) {
        const info = env.mac
          ? 'Đã tải bản mới. Kéo BuildRelay vào Applications.'
          : 'Đã xác minh v' + result.version + ' · Tự cài khi thoát.'
        if (line) line.textContent = info
        msg(info)
        if (env.mac) return
        result.staged = true
      } else
        result.issue =
          'Chưa tải hoặc xác minh được bộ cài. Hãy thử lại hoặc tải thủ công.'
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
    line.textContent =
      result.error === 'access'
        ? 'Repo riêng cần GitHub CLI đã đăng nhập và quyền đọc BuildRelay.'
        : result.error
          ? 'Chưa kiểm tra được. Vui lòng thử lại.'
          : 'Bạn đang dùng bản mới nhất.'
  }
}
dialog.addEventListener('close', () => {
  if (loginAttempt && !dialog.open) {
    relay.cancelLogin(loginAttempt)
    loginAttempt = null
  }
  showUpdate()
})

async function act(action) {
  const [cmd, id] = action.split(':')
  if (cmd === 'device') return devices.handle(action)
  if (cmd === 'studio') return studio.handle(action)
  if (cmd === 'hub') return hub.handle(action)
  const item = [...projects, ...list].find((i) => i.id === id)
  if (['close', 'min', 'max'].includes(cmd)) return relay.window(cmd)
  if (cmd === 'cancel') return dialog.close()
  if (cmd === 'go' || cmd === 'nav') {
    if (cmd === 'go') choose(id)
    page = cmd === 'go' ? 'reports' : id
    if (page === 'devices') devices.enter()
    filter = 'Tất cả'
    dialog.close()
    draw()
    $('main').scrollTop = 0
  }
  if (cmd === 'search') search()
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
    await db.announce(false, true)
    return
  }
  if (cmd === 'new' && !project) return editor('project')
  if (cmd === 'new') editor(id)
  if (cmd === 'edit' && item) {
    editor(item.type, item)
  }
  if (cmd === 'delete' && item) {
    const original = item
    modal(
      'Xóa ' + names[item.type] + '?',
      `<p>${esc(item.name)}</p>`,
      'Xóa',
      async () => {
        await db.save({ ...original, deleted: true })
        dialog.close()
      },
    )
  }
  if (cmd === 'cycle' && item) {
    await db.save({
      ...item,
      state: states[(states.indexOf(item.state) + 1) % 3],
    })
  }
  if (cmd === 'activity')
    modal('Hoạt động', list.map(row).join('') || '<p>Chưa có hoạt động</p>')
  if (['platform', 'folder', 'choose', 'build'].includes(cmd)) {
    const k = key(id),
      folder = env.folders[k]
    if (cmd === 'build')
      return editor('build', { branch: await relay.branch(k) }, id)
    if (cmd === 'platform') {
      const branch = await relay.branch(k)
      return modal(
        id,
        `<p>${esc(folder || 'Chưa chọn thư mục')}<br>${esc(branch)}</p>${btn('choose:' + id, 'FolderOpen', 'Chọn thư mục', 'outline')}${btn('build:' + id, 'Plus', 'Ghi build', 'primary')}`,
      )
    }
    if (cmd === 'folder' && folder) {
      if (await relay.openFolder(k)) msg('Không mở được thư mục')
    } else {
      const chosen = await relay.folder(k)
      if (chosen) {
        env.folders[k] = chosen
        env.autoReports = await relay.reportSettings()
        if (env.mode !== 'local') db.announce(false, true).catch(() => {})
        await db.share()
        dialog.close()
        draw()
      }
    }
  }
  if (cmd === 'settings')
    modal(
      'Cài đặt',
      `<p>${esc(db.account || (env.mode === 'host' ? env.host : env.mode === 'lan' ? 'Mạng LAN' : 'Dữ liệu cục bộ'))} · ${esc(db.status)}</p>
    ${db.syncProblem ? `<p>${esc(db.syncProblem)}</p>` : ''}
    ${env.mode === 'cloud' && db.status !== 'Đã đồng bộ' ? btn('retrySync', 'RefreshCw', 'Thử đồng bộ lại', 'outline') : ''}
    ${modes()}
    <details><summary>Chi phí và hạn mức</summary><p>BuildRelay dùng miễn phí. Khi Firestore báo hết hạn mức, ứng dụng tạm dừng đồng bộ. Dữ liệu cục bộ vẫn dùng được. Ứng dụng không tự thuê máy, mua thêm dung lượng hoặc gọi mô hình AI.</p><p>Trợ lý bên ngoài và máy chủ riêng có chính sách giá riêng. Bạn có thể nhập kết quả trực tiếp khi không muốn dùng AI.</p></details>
    <details><summary>Đồng bộ dữ liệu</summary><p>Mỗi dự án trên máy tự đồng bộ vào tài khoản Google đầu tiên. Đổi tài khoản sẽ không chuyển dự án đã liên kết. Đăng xuất để xem bản cục bộ. Mã nguồn và thư mục Android, iOS vẫn ở riêng trên từng máy.</p></details>${btn('studio:notifications', 'Smartphone', 'Báo tin trên điện thoại', 'outline')}<label class="flex"><input id="autoUpdate" type="checkbox" ${env.autoUpdate ? 'checked' : ''}>${env.mac ? 'Tự tải và mở bộ cài DMG' : 'Tự tải và cài khi thoát'} · GitHub</label>${btn('checkUpdates', 'RefreshCw', 'Kiểm tra cập nhật', 'outline')}<small id="updateStatus" role="status">BuildRelay ${esc(env.version)} · The Ocean Dev</small>`,
    )
  if (cmd === 'retrySync') return location.reload()
  if (cmd === 'login') beginLogin()
  if (cmd === 'checkUpdates') checkUpdates(true)
  if (cmd === 'install') {
    const detail = $('#updateDetail')
    if (!detail) return
    detail.textContent = 'Đang tải và kiểm tra bộ cài…'
    const buttons = [...dialog.querySelectorAll('button')]
    for (const button of buttons) button.disabled = true
    const block = (e) => e.preventDefault()
    dialog.addEventListener('cancel', block)
    try {
      if (!(await relay.stageUpdate(id, true)))
        detail.textContent =
          'Chưa thể cài bản mới. Hãy thử lại hoặc chọn Tải thủ công.'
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
    await relay.openUpdate(id)
    dialog.close()
  }
  if (cmd === 'local') await db.local()
  if (cmd === 'host')
    modal(
      'Máy chủ riêng',
      field('URL HTTPS', 'url', env.host, true, 500, 'url') +
        field('Token', 'token', '', true, 500, 'password'),
      'Kết nối',
      async (data) => {
        await relay.host(data.url.trim(), data.token)
      },
    )
  if (cmd === 'monitor') monitor()
  if (cmd === 'mcp') {
    pinnedProject = project
    mcp()
  }
  if (cmd === 'quickAI') {
    if (id !== project?.id || !(await changeAI(id))) return
    $('header [role=switch]')?.focus({ preventScroll: true })
    return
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
    $('.error').textContent = 'Đã sao chép lệnh CLI'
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
    $('.error').textContent = 'Đã sao chép · ' + client
  }
}
document.addEventListener('click', (event) => {
  const action = event.target.closest('[data-act]')?.dataset.act
  if (action) run(() => act(action))
})
document.addEventListener('change', (event) => {
  if (event.target.id === 'deviceProject') {
    choose(event.target.value)
    draw()
  }
  if (event.target.id === 'autoUpdate') {
    const enabled = event.target.checked
    relay
      .autoUpdate(enabled)
      .then(() => {
        env.autoUpdate = enabled
        if (enabled) checkUpdates()
        msg(enabled ? 'Đã bật cập nhật tự động' : 'Đã tắt cập nhật tự động')
      })
      .catch(() => msg('Không lưu được tùy chọn'))
  }
  if (event.target.name === 'client') {
    client = event.target.value
    mcp()
  }
  if (event.target.name === 'target') {
    target = event.target.value
    mcp()
  }
  if (event.target.id === 'filter') {
    filter = event.target.value
    draw()
  }
})
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !dialog.open)
    search()
})
document.body.classList.toggle('mac', env.mac)
draw()
if (env.updateIssue?.reason) msg(issueText(env.updateIssue))
setTimeout(() => checkUpdates(), 3500)
setInterval(() => checkUpdates(), 6 * 60 * 60 * 1000)
await db.start(() => {
  draw()
  hub.refresh()
  studio.refresh()
  if (dialog.open && $('#sessions')) monitor()
})
env.autoReports = await relay.reportSettings()
draw()
document.addEventListener('routes', () => {
  if (page === 'reports' && !dialog.open && project) draw()
})
setInterval(studio.tick, 1100)
setInterval(() => {
  if (env.mcp)
    db.importInbox(updatePresence, busy).catch(() => msg('Đang chờ đồng bộ AI'))
}, 1100)
setInterval(() => {
  if (!dialog.open) draw()
}, 60000)
