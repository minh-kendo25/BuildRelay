import { receivers } from './actions.mjs'
import { phases, systems } from './workflow.mjs'

export function reportPage({ db, project, icon, esc, time, btn }) {
  const { env, scope } = db,
    self = env.device.id
  const targets = receivers(db.devices, project.id, self)
  const enabled = (p) =>
    !!env.autoReports?.[JSON.stringify([scope, project.id, p])]
  const sides = ['Android', 'iOS']
  const list = db.rows.filter(
    (r) =>
      r.project === project.id &&
      r.type === 'job' &&
      (r.relayReport || r.autoId),
  )
  const name = (id, os) =>
    id === self
      ? 'Máy này'
      : db.destination(id)?.name || systems[os] || 'Máy gửi'
  const entry = (r) => {
    const result = r.steps?.[r.index]?.result
    const label = r.acknowledgedAt
      ? 'Đã xác nhận'
      : r.state === 'done'
        ? 'Đã báo cáo'
        : r.state === 'ready'
          ? 'Chờ máy nhận'
          : phases[r.state]
    return `<article class="reportItem">
    <div class="flex reportMeta">${esc(name(r.senderId, r.senderOs))} ${icon('ArrowRight')} ${esc(name(r.deviceId, r.os))} · ${esc(r.platform)}
    <span class="end">${time(r.time)}</span></div>
    <div class="flex"><h2>${esc(r.name)}</h2><b data-state="${esc(r.state)}">${icon(r.acknowledgedAt ? 'CheckCheck' : r.state === 'done' ? 'CircleCheck' : r.state === 'failed' ? 'TriangleAlert' : 'Clock3')}${esc(label)}</b></div>
    ${result ? `<p>${esc(result)}</p>` : r.state === 'ready' && Date.now() - r.time > 60000 ? '<p>Máy nhận chưa phản hồi. Kiểm tra kết nối và quyền tự nhận.</p>' : ''}
    </article>`
  }
  const connected = env.mode === 'cloud' || env.mode === 'lan'
  const setup = !connected
    ? btn('nav:devices', 'Monitor', 'Kết nối máy', 'outline')
    : !env.writable.includes(project.id)
      ? btn('mcp', 'Plug', 'Kết nối AI', 'outline')
      : sides
          .map((p) =>
            btn(
              'receiver:' + p,
              enabled(p) ? 'CircleCheck' : 'Plus',
              p,
              enabled(p) ? 'on' : 'outline',
              (enabled(p) ? 'Tắt' : 'Bật') + ' tự nhận Codex · ' + p,
            ),
          )
          .join('')
  return `<div class="reportPage">
    <section class="reportRoute">
      <div class="reportEndpoint">${icon('Command')}<div><h2>Codex · Máy này</h2>
      <small>${sides.some(enabled) ? 'Tự nhận · ' + sides.filter(enabled).join(' / ') : 'Chưa bật tự nhận'}</small></div></div>
      <div class="reportLink">${icon('ArrowRight')}</div>
      <div class="reportEndpoint">${icon('Monitor')}<div><h2>${targets.length ? esc([...new Set(targets.map((t) => t.name))].join(', ')) : 'Chưa có máy nhận'}</h2>
      <small>${targets.length ? 'Đã bật tự nhận · ' + [...new Set(targets.map((t) => t.platform))].join(' / ') : 'Cùng dự án qua LAN hoặc Google'}</small></div></div>
    </section>
    <div class="flex reportSetup">Tự nhận trên máy này ${setup}</div>
    <div class="flex reportHeading"><h1>Hoạt động</h1><small>${list.length}</small></div>
    <section aria-live="polite">${
      list.length
        ? list.slice(0, 50).map(entry).join('')
        : `<div class="reportBlank">${icon('Radio')}<h2>Chưa có báo cáo</h2>
    <p>Giao việc ngay trong cuộc trò chuyện với AI.</p><small>“Nhờ Codex máy kia báo tiến độ dự án này qua BuildRelay.”</small></div>`
    }</section></div>`
}
