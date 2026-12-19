import i18n from '../locale.cjs'
const { tr } = i18n
import { deviceOnline } from './device-state.mjs'
import { phases, roles, systems } from './workflow.mjs'
import { reportState } from './report-state.mjs'

function jobProgress(job, { esc, time, icon, quiet }) {
  if (job.type !== 'job' || !job.steps?.length) return ''
  const steps = job.steps
  const current = steps[job.index]
  const arrived =
    steps.some((s) => s.delivery || s.started || s.ended) ||
    job.state === 'done'
  const ended = ['done', 'failed', 'cancelled'].includes(job.state)
  const marks = [
    { label: tr('Đã giao'), reached: true },
    { label: tr('Đã duyệt'), reached: !!job.approvedAt },
    { label: tr('Tới máy nhận'), reached: arrived },
    ...steps.map((step, index) => ({
      label: tr(roles[step.role]) || step.agent || tr('Xử lý'),
      reached: job.state === 'done' || index < job.index,
    })),
    { label: tr('Kết quả'), reached: job.state === 'done' },
  ]
  const value = marks.filter((mark) => mark.reached).length
  const activeIndex = ended || quiet ? -1 : marks.findIndex((m) => !m.reached)
  const agent = current?.agent || 'AI'
  const role = tr(roles[current?.role]) || tr('Xử lý')
  const status = ended
    ? job.state === 'failed'
      ? tr('Gặp lỗi ở bước ') + role
      : tr(phases[job.state])
    : quiet
      ? tr('Mốc cuối · ') +
        (job.state === 'running' ? role : arrived ? tr('Tới máy nhận') : tr('Đã duyệt'))
      : job.state === 'running'
        ? agent + (i18n.language() === 'en' ? ' · ' + role : ' đang ' + role.toLocaleLowerCase('vi'))
        : arrived
          ? tr('Đợi ') + agent + tr(' nhận bước ') + (job.index + 1)
          : job.approvedAt
            ? tr('Đợi máy nhận xác nhận')
            : tr('Đợi bạn duyệt')
  const updates = steps
    .flatMap((step) => step.progress || [])
    .slice(-5)
    .reverse()
  return `<div class="jobProgress">
    <div class="jobSummary"><strong>${esc(status)}</strong><small>${value}/${marks.length}${tr(" mốc")}</small></div>
    <progress max="${marks.length}" value="${value}" aria-label="${tr("Tiến trình theo mốc")}" aria-valuetext="${esc(status)}"></progress>
    <ol class="jobMilestones ${steps.length > 1 ? 'multi' : ''}">${marks
      .map(
        ({ label, reached }, index) =>
          `<li data-reached="${reached}" ${index === activeIndex ? 'aria-current="step"' : ''}><b aria-hidden="true">${reached ? icon('Check') : index + 1}</b><span>${esc(label)}</span></li>`,
      )
      .join('')}</ol>
    ${
      updates.length
        ? `<ul class="jobUpdates" aria-label="${tr("Mốc AI đã báo")}">${updates
            .map(
              (update) =>
                `<li><time>${esc(time(update.time))}</time><span>${esc(update.note)}</span></li>`,
            )
            .join('')}</ul>`
        : ''
    }
  </div>`
}

export function reportPage({
  db,
  now = Date.now(),
  project,
  highlightedJob,
  projects,
  btn,
  icon,
  esc,
  time,
  open,
  deferred = new Map(),
}) {
  const { env, scope } = db
  const self = env.device
  const ids = new Map(
    (project ? [project] : projects).map((p) => [p.id, p.name]),
  )
  const pending = (r) => r.type === 'job' && r.state === 'pending'
  const rows = db.rows
    .filter(
      (r) =>
        ids.has(r.project) && ['job', 'chat'].includes(r.type) && !r.deleted,
    )
    .sort(
      (a, b) =>
        Number(b.id === highlightedJob) - Number(a.id === highlightedJob) ||
        Number(pending(b)) - Number(pending(a)),
    )
  const groups = { quiet: [], history: [] }
  const counts = new Map(),
    runningByDevice = new Map()
  const recentRows = []
  const status = (r) => reportState(r, now)
  for (const row of rows) {
    const state = status(row)
    if (state === 'quiet' || state === 'history') {
      groups[state].push(row)
      continue
    }
    recentRows.push(row)
    counts.set(state, (counts.get(state) || 0) + 1)
    if (state === 'running') {
      const id = row.steps?.[row.index]?.workerDeviceId || row.deviceId
      runningByDevice.set(id, (runningByDevice.get(id) || 0) + 1)
    }
  }
  const metrics = [
    ['ready', tr('Chờ nhận'), 'Clock3'],
    ['running', tr('Đang làm'), 'Activity'],
    ['done', tr('Đã báo cáo'), 'CheckCheck'],
    ['failed', tr('Có lỗi'), 'TriangleAlert'],
  ]
    .map(
      ([state, label, image]) =>
        `<article data-state="${state}"><div class="flex">${icon(image)}${label}</div><strong>${counts.get(state) || 0}</strong></article>`,
    )
    .join('')
  const devices = [self, ...db.devices.filter((d) => d.id !== self.id)]
  const machines = devices
    .map((d) => {
      const local = d.id === self.id
      const recent = deviceOnline(db,d,now)
      const version = d.version ? ' v' + esc(String(d.version).slice(0,20)) : ''
      const download = d.downloadedVersion && recent
        ? tr(' · Đã tải v') + esc(String(d.downloadedVersion).slice(0,20)) : ''
      const sides = [],
        linked = []
      for (const id of ids.keys())
        for (const side of ['Android', 'iOS']) {
          if (
            local
              ? env.autoReports?.[JSON.stringify([scope, id, side])]
              : Array.isArray(d.reports) && d.reports.includes(id + '/' + side)
          ) {
            sides.push(side)
            if (
              local
                ? env.autoReports?.[JSON.stringify([scope, id, side])]
                    ?.projectSince
                : d.codexProjects?.includes(id + '/' + side)
            )
              linked.push(side)
          }
        }
      const receiving = runningByDevice.get(d.id) || 0
      const capability = sides.length
        ? (!project && linked.length
            ? tr('Dự án Codex × ') + linked.length + ' · '
            : 'Codex · ') +
          (project
            ? [...new Set(sides)]
                .map((s) => (linked.includes(s) ? s + tr(' (chạy nền)') : s))
                .join(' / ')
            : sides.length + tr(' kết nối tự nhận'))
        : tr('Chưa bật tự nhận')
      return `<article><div class="flex"><b class="machineIcon">${icon('Monitor')}</b><div><h2>${esc(d.name)}</h2><small>${esc(systems[d.os])}${version}${download} · ${local ? (recent ? tr('Máy này') : tr('Máy này · Mất kết nối')) : recent ? tr('Đang kết nối') : d.offline ? tr('Đã ngắt kết nối') : d.time ? tr('Lần cuối ') + new Date(d.time).toLocaleString(i18n.language() === 'en' ? 'en-US' : 'vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : tr('Chưa xác nhận')}</small></div><i class="end lamp ${recent ? 'lit' : ''}"></i></div><div class="machineFoot">${icon('Command')}${esc(capability)}${receiving ? `<b class="end">${receiving}${tr(" đang làm")}</b>` : ''}</div></article>`
    })
    .join('')
  const name = (id, os) => devices.find((d) => d.id === id)?.name || systems[os]
  const entry = (r) => {
    const step = r.steps?.[r.index]
    const quiet = status(r) === 'quiet'
    const state = quiet ? 'quiet' : r.autoFailed ? 'failed' : r.state
    const result = r.answer || step?.result
    const sender = name(r.senderId, r.senderOs) || r.senderName
    const dest =
      name(
        step?.workerDeviceId || step?.delivery?.deviceId || r.deviceId,
        r.os,
      ) || r.deviceName
    const label = quiet
      ? r.state === 'running'
        ? tr('Mất tín hiệu tiến độ')
        : tr('Chưa nhận việc')
      : state === 'done'
        ? r.acknowledgedAt
          ? tr('Đã xác nhận')
          : tr('Đã báo cáo')
        : state === 'failed' && r.acknowledgedAt ? tr('Có lỗi · Đã đọc')
        : state === 'ready' && step?.delivery
          ? tr('Đã tới máy')
          : tr(phases[state]) || tr('Chưa rõ')
    const details = [
      r.detail,
      ...(r.steps || []).filter((s) => s !== step).map((s) => s.result),
    ].filter(Boolean)
    const progress = jobProgress(r, { esc, time, icon, quiet })
    const compact = ['done', 'cancelled', 'failed'].includes(state) || quiet
    const canAct = !db.waiting && !db.quotaPaused
    const badge = {
      failed: 'TriangleAlert',
      done: 'CircleCheck',
      running: 'Activity',
      cancelled: 'X',
    }
    return `<article id="report-${esc(r.id)}" class="reportItem${r.id === highlightedJob && !quiet && status(r) !== 'history' ? ' reportFocused' : ''}" data-state="${esc(state)}">
      <div class="reportMeta flex"><b>${esc(ids.get(r.project))}</b><span>${esc(step?.agent || r.agent)} · ${esc(r.platform)}</span><time class="end">${quiet ? tr('Cập nhật cuối · ') : ''}${time(r.time)}</time></div>
      <div class="reportTitle flex"><h2>${esc(r.name)}</h2><span class="reportStatus">${icon(r.acknowledgedAt && state === 'done' ? 'CheckCheck' : badge[state] || 'Clock3')}${esc(label)}</span></div>
      <small class="reportPath">${sender ? esc(sender) + icon('ArrowRight') : ''}${esc(dest)}</small>
      ${compact ? '' : progress}
      ${result ? `<p>${esc(result)}</p>` : ''}
      ${details.length || (compact && progress) ? `<details data-id="${esc(r.id)}" ${open.has(r.id) ? 'open' : ''}><summary>${tr("Chi tiết")}</summary>${compact ? progress : ''}${details.length ? `<p>${esc(details.join('\n'))}</p>` : ''}</details>` : ''}
      ${canAct && pending(r) ? `<div class="reportActions">${btn('approve-job:' + r.id, 'Check', tr('Duyệt'), 'primary')}</div>` : ''}
      ${canAct && quiet ? `<div class="reportActions">${btn('close-quiet:' + r.id, 'X', tr('Đóng yêu cầu'), 'outline')}</div>` : ''}
    </article>`
  }
  const group = (key, title, hint) => {
    const list = groups[key]
    if (!list.length) return ''
    const id = key + '/' + scope + '/' + (project?.id || 'all')
    const content = () => list.map(entry).join('')
    if (!open.has(id)) deferred.set(id, content)
    return `<details class="reportGroup" data-id="${esc(id)}" ${open.has(id) ? 'open' : ''}>
      <summary>${icon('ChevronRight')}${title}<small>${list.length}</small></summary>
      ${hint ? `<small class="groupHint">${hint}</small>` : ''}
      <div class="reportList">${open.has(id) ? content() : ''}</div>
    </details>`
  }
  return `<div class="reportPage">
    <div class="reportMetrics">${metrics}</div>
    <div class="reportHeading flex"><h1>${tr("Thiết bị")}</h1><small>${devices.length}</small></div>
    <div class="reportMachines">${machines}</div>
    <div class="reportHeading flex"><h1>${tr("Hộp báo cáo")}</h1><small>${recentRows.length}</small></div>
    ${group('quiet', tr('Lâu chưa cập nhật'), tr('Đã 30 phút chưa có cập nhật. Việc vẫn có thể tiếp tục và sẽ tự hiện lại khi có phản hồi.'))}
    <div class="reportList" aria-live="polite">${recentRows.length ? recentRows.map(entry).join('') : `<div class="reportBlank">${icon('Radio')}<h2>${rows.length ? tr('Không có hoạt động mới') : tr('Chưa có hoạt động')}</h2><small>${tr("Yêu cầu và báo cáo của AI sẽ tự hiện ở đây.")}</small></div>`}</div>
    ${group('history', tr('Lịch sử'), '')}
  </div>`
}
