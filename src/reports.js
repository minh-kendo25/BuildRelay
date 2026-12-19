import { phases, roles, systems } from './workflow.mjs'

function jobProgress(job, { esc, time }) {
  if (job.type !== 'job' || !job.steps?.length) return ''
  const steps = job.steps
  const current = steps[job.index]
  const arrived =
    steps.some((step) => step.delivery || step.started || step.ended) ||
    job.state === 'done'
  const ended = ['done', 'failed', 'cancelled'].includes(job.state)
  const initial = [
    { label: 'Đã giao', reached: true },
    { label: 'Đã duyệt', reached: !!job.approvedAt },
    { label: 'Tới máy nhận', reached: arrived },
  ]
  const marks = [
    ...initial,
    ...steps.map((step, index) => ({
      label: roles[step.role] || step.agent || 'Xử lý',
      reached: job.state === 'done' || index < job.index,
    })),
    {
      label: 'Có kết quả',
      reached: job.state === 'done' || job.state === 'failed',
    },
  ]
  const value = marks.filter((mark) => mark.reached).length
  const activeIndex = ended
    ? -1
    : job.state === 'running' || arrived
      ? initial.length + job.index
      : job.approvedAt
        ? 2
        : 1
  const status = ended
    ? phases[job.state]
    : job.state === 'running'
      ? (current?.agent || 'AI') +
        ' đang ' +
        (roles[current?.role] || 'xử lý').toLocaleLowerCase('vi')
      : arrived
        ? 'Chờ ' + (current?.agent || 'AI') + ' nhận bước ' + (job.index + 1)
        : job.approvedAt
          ? 'Chờ máy nhận'
          : 'Chờ duyệt'
  const updates = steps.flatMap((step) => step.progress || []).slice(-5)
  return `<div class="jobProgress">
    <strong>${esc(status)}</strong>
    <progress max="${marks.length}" value="${value}" aria-label="Tiến trình theo mốc" aria-valuetext="${esc(status)}"></progress>
    <ol class="jobMilestones">${marks
      .map(
        ({ label, reached }, index) =>
          `<li data-reached="${reached}" ${index === activeIndex ? 'aria-current="step"' : ''}>${esc(label)}</li>`,
      )
      .join('')}</ol>
    ${
      updates.length
        ? `<ul class="jobUpdates" aria-label="Mốc AI đã báo">${updates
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
  project,
  highlightedJob,
  projects,
  btn,
  icon,
  esc,
  time,
  open,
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
  const status = (r) => (r.autoFailed ? 'failed' : r.state)
  const metrics = [
    ['ready', 'Chờ nhận', 'Clock3'],
    ['running', 'Đang làm', 'Activity'],
    ['done', 'Đã báo cáo', 'CheckCheck'],
    ['failed', 'Có lỗi', 'TriangleAlert'],
  ]
    .map(
      ([state, label, image]) =>
        `<article data-state="${state}"><div class="flex">${icon(image)}${label}</div><strong>${rows.filter((r) => status(r) === state).length}</strong></article>`,
    )
    .join('')
  const devices = [self, ...db.devices.filter((d) => d.id !== self.id)]
  const machines = devices
    .map((d) => {
      const local = d.id === self.id
      const recent =
        db.status === 'Đã đồng bộ' &&
        d.time <= Date.now() + 5000 &&
        Date.now() - d.time < (env.mode === 'lan' ? 10500 : 60000)
      const sides = []
      for (const id of ids.keys())
        for (const side of ['Android', 'iOS']) {
          if (
            local
              ? env.autoReports?.[JSON.stringify([scope, id, side])]
              : Array.isArray(d.reports) && d.reports.includes(id + '/' + side)
          )
            sides.push(side)
        }
      const receiving = rows.filter(
        (r) => r.deviceId === d.id && r.state === 'running',
      ).length
      const capability = sides.length
        ? 'Codex · ' +
          (project
            ? [...new Set(sides)].join(' / ')
            : sides.length + ' kết nối tự nhận')
        : 'Chưa bật tự nhận'
      return `<article><div class="flex"><b class="machineIcon">${icon('Monitor')}</b><div><h2>${esc(d.name)}</h2><small>${esc(systems[d.os])} · ${local ? 'Máy này' : recent ? 'Vừa phản hồi' : d.time ? 'Lần cuối ' + new Date(d.time).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : 'Chưa xác nhận'}</small></div><i class="end lamp ${local || recent ? 'lit' : ''}"></i></div><div class="machineFoot">${icon('Command')}${esc(capability)}${receiving ? `<b class="end">${receiving} đang làm</b>` : ''}</div></article>`
    })
    .join('')
  const name = (id, os) => devices.find((d) => d.id === id)?.name || systems[os]
  const entry = (r) => {
    const step = r.steps?.[r.index],
      state = status(r)
    const result = r.answer || step?.result
    const sender = name(r.senderId, r.senderOs) || r.senderName
    const dest = name(r.deviceId, r.os) || r.deviceName
    const label =
      state === 'done'
        ? r.acknowledgedAt
          ? 'Đã xác nhận'
          : 'Đã báo cáo'
        : phases[state] || 'Chưa rõ'
    const details = [
      r.detail,
      ...(r.steps || []).filter((s) => s !== step).map((s) => s.result),
    ].filter(Boolean)
    const delivery = step?.delivery
    const receiving = delivery && name(delivery.deviceId, r.os)
    const feedback =
      state === 'ready' && r.type === 'job'
        ? receiving
          ? 'Đã tới ' + receiving + ' · Chờ ' + (step?.agent || 'AI') + ' nhận'
          : 'Chờ máy nhận xác nhận đã tới'
        : ''
    return `<article id="report-${esc(r.id)}" class="reportItem${r.id === highlightedJob ? ' reportFocused' : ''}" data-state="${esc(state)}">
   <div class="reportMeta flex"><b>${esc(ids.get(r.project))}</b><span>${esc(step?.agent || r.agent)} · ${esc(r.platform)}</span><time class="end">${time(r.time)}</time></div>
   <div class="flex"><h2>${esc(r.name)}</h2><span class="reportStatus">${icon(r.acknowledgedAt ? 'CheckCheck' : state === 'failed' ? 'TriangleAlert' : state === 'done' ? 'CircleCheck' : state === 'running' ? 'Activity' : 'Clock3')}${esc(label)}</span></div>
   <small class="reportPath">${sender ? esc(sender) + icon('ArrowRight') : ''}${esc(dest)}</small>
   ${jobProgress(r, { esc, time })}
   ${result || feedback ? `<p>${esc(result || feedback)}</p>` : state === 'ready' && Date.now() - r.time > 60000 ? '<p>Chưa có phản hồi từ máy nhận.</p>' : ''}
   ${details.length ? `<details data-id="${esc(r.id)}" ${open.has(r.id) ? 'open' : ''}><summary>Chi tiết</summary><p>${esc(details.join('\n'))}</p></details>` : ''}
   ${pending(r) && !db.waiting && !db.quotaPaused ? `<div class="reportActions">${btn('approve-job:' + r.id, 'Check', 'Duyệt', 'primary')}</div>` : ''}
   </article>`
  }
  return `<div class="reportPage">
 <div class="reportMetrics">${metrics}</div>
 <div class="reportHeading flex"><h1>Thiết bị</h1><small>${devices.length}</small></div>
 <div class="reportMachines">${machines}</div>
 <div class="reportHeading flex"><h1>Hộp báo cáo</h1><small>${rows.length}</small></div>
 <section aria-live="polite">${rows.length ? rows.map(entry).join('') : `<div class="reportBlank">${icon('Radio')}<h2>Chưa có hoạt động</h2><small>Yêu cầu và báo cáo của AI sẽ tự hiện ở đây.</small></div>`}</section>
 </div>`
}
