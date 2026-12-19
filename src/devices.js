import i18n from '../locale.cjs'
const { tr } = i18n
import { deviceOnline } from './device-state.mjs'
import * as db from './store'
const { env } = db
const osLabel = { win32: 'Windows', darwin: 'macOS' }
export function devicePage({
  quickButton,
  preferredSide,
  selected,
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
}) {
  const button = (op, i, label, cls = 'outline') =>
    btn('device:' + op, i, label, cls)
  const active = () => !!document.querySelector('.devices')
  const redraw = () => {
    if (active() && !dialog.open) draw()
  }
  let picked, side
  document.addEventListener('change', (e) => {
    if (!active()) return
    if (e.target.id === 'quickProject') {
      picked = e.target.value
      side = null
      draw()
    }
    if (e.target.id === 'quickSide') {
      side = e.target.value
      draw()
    }
  })
  let filter = 'all',
    reported = 0
  document.addEventListener('devices', redraw)
  setInterval(async () => {
    if (!active() || dialog.open) return
    env.device = await relay.deviceInfo()
    redraw()
  }, 12000)
  function render() {
    const lan = env.mode === 'lan',
      cloud = env.mode === 'cloud'
    const current = env.device
    const projects = db.rows.filter((r) => r.type === 'project')
    const p = projects.find((r) => r.id === picked) || selected()
    const platform = p && (side || preferredSide(p))
    const pick = p
      ? `<div class="flex quickPick"><select id="quickProject" aria-label="${tr("Dự án")}">${projects.map((r) => `<option value="${esc(r.id)}" ${p.id === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select><select id="quickSide" aria-label="${tr("Nền tảng")}">${['Android', 'iOS'].map((s) => `<option ${platform === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>`
      : ''
    const remote = db.devices
      .filter((d) => d.id !== current.id)
      .sort((a, b) => b.time - a.time)
    const list = [{ ...current, time: Date.now() }, ...remote]
    const online = (d) => deviceOnline(db, d)
    const count = list.filter(online).length
    const mode = (key, ico, name, detail, on) =>
      `<button data-act="device:${key}" class="network ${on ? 'chosen' : ''}"><b>${icon(ico)}</b><div>${name}<small>${detail}</small></div>${icon(on ? 'CircleCheck' : 'ChevronRight')}</button>`
    const cards = list
      .filter((d) => filter === 'all' || (filter === 'online') === online(d))
      .map((d) => {
        const self = d.id === current.id,
          up = online(d)
        const label = self
          ? tr('Máy này')
          : up
            ? tr('Đang kết nối')
            : lan || d.offline
              ? tr('Mất kết nối')
              : tr('Chưa xác nhận')
        const info = self ? (up ? tr('Đang mở') : tr(db.status)) : time(d.time)
        return `<section class="deviceBox">
 <div class="flex"><span class="machine">${icon('Monitor')}</span><div class="machineName"><h2>${esc(d.name)}</h2><small>${esc(osLabel[d.os])} · v${esc(d.version)} · ${esc(d.id.slice(0, 5))}</small></div>
 <span class="end badge ${up ? 'up' : ''}">● ${label}</span></div>
 <div class="deviceMeta flex"><span>${icon('Clock3')} ${esc(info)}</span><span>${icon('Plug')} ${up && d.agents?.length ? 'MCP · ' + esc(d.agents.join(', ')) : up ? tr('MCP chưa hoạt động') : 'MCP · —'}</span></div>
 ${p && up ? `<p class="reportState">${d.codexProjects?.includes(p.id + '/' + platform) ? tr('● Chạy trong Codex') : d.reports?.includes(p.id + '/' + platform) ? tr('● Đã bật tự nhận') : tr('Tự nhận chưa bật')} · ${esc(platform)}</p>` : ''}
 ${self && p ? quickButton(p, platform) : ''}
 ${self ? button('name', 'Pencil', tr('Đổi tên'), '') : ''}</section>`
      })
      .join('')
    return `<div class="devices"><div class="flex title"><h1>${tr("Thiết bị")}</h1><span class="total">${count} / ${list.length}${tr(" đang mở")}</span>${button('check', 'RefreshCw', tr('Kiểm tra'), 'end outline')}</div>
 <div class="networkRow">${mode('lan', 'Radio', tr('Chung mạng LAN'), lan ? (env.lanHost ? tr('Máy giữ phòng') : tr('Đã vào phòng')) : tr('Trực tiếp · Không qua Firebase'), lan)}${mode('cloud', 'Cloud', tr('Khác mạng'), cloud ? 'Firebase · ' + esc(db.account) : tr('Đồng bộ qua Google'), cloud)}</div>
 <div class="flex deviceActions">${lan ? (env.lanHost ? button('copy', 'Copy', tr('Sao chép mã mời'), 'primary') + button('address', 'Settings2', tr('Đổi địa chỉ LAN')) + (env.lanAddress ? '<small>' + esc(env.lanAddress) + '</small>' : '') : '') + button('leave', 'Unplug', env.lanHost ? tr('Đóng phòng') : tr('Rời phòng')) : cloud ? `<small>${esc(tr(db.status))}${tr(" · Kiểm tra theo yêu cầu")}</small>` : `<small>${tr("Chọn cách kết nối để thấy các máy khác.")}</small>`}
 ${lan && db.status !== 'Đã đồng bộ' ? tr('<small>Chưa liên lạc được với phòng</small>') : ''}</div>
 <div class="flex deviceFilters">${[
   ['all', tr('Tất cả')],
   ['online', tr('Đang mở')],
   ['old', tr('Chưa phản hồi')],
 ]
   .map(([k, t]) => button('filter:' + k, '', t, filter === k ? 'active' : ''))
   .join('')}</div>
 ${pick}<div class="deviceGrid">${cards || tr('<p>Không có máy phù hợp.</p>')}</div>
 <details><summary>${tr("Cách kiểm tra kết nối")}</summary><p>${tr("LAN cập nhật mỗi 3 giây. Firebase tự báo khi mở và thoát. Khi có nhiều máy online, mỗi máy báo lại sau 10 phút. Nếu mất mạng đột ngột, chấm xanh có thể còn hiện khoảng 12 phút. MCP cho biết phiên AI đang kết nối. Tự nhận dùng Codex CLI độc lập khi BuildRelay đang mở. Mỗi máy tự cấp quyền cho từng dự án và nền tảng.")}</p></details></div>`
  }
  async function handle(action) {
    const [, op, id] = action.split(':')
    if (op === 'filter') {
      filter = id
      return draw()
    }
    if (op === 'name')
      return modal(
        tr('Tên thiết bị'),
        field(tr('Tên hiển thị'), 'name', env.device.name, true, 48),
        tr('Lưu'),
        async (v) => {
          env.device = await relay.deviceName(v.name)
          dialog.close()
          draw()
          await db.announce(false, true)
        },
      )
    if (op === 'check') {
      env.device = await relay.deviceInfo()
      const result = await db.announce(true)
      draw()
      return msg(
        result === 'cooldown'
          ? tr('Mỗi lần kiểm tra cách nhau 30 giây.')
          : env.mode === 'cloud'
            ? tr('Đã hỏi các máy. Chờ vài giây để nhận phản hồi.')
            : tr(db.status),
      )
    }
    if (op === 'cloud') {
      if (env.mode === 'cloud') return handle('device:check')
      return modal(
        tr('Khác mạng · Firebase'),
        tr('<p>Dùng cùng tài khoản Google trên các máy. Dữ liệu phòng LAN được giữ riêng. Dự án cục bộ chưa liên kết sẽ đồng bộ vào tài khoản đầu tiên.</p>'),
        tr('Đăng nhập Google'),
        async () => {
          dialog.close()
          await act('login')
        },
      )
    }
    if (op === 'copy') {
      const ip = await relay.copyRoom()
      return msg(tr('Đã chép mã mời của phòng tại ') + ip)
    }
    if (op === 'leave')
      return modal(
        tr('Rời mạng LAN?'),
        env.lanHost
          ? tr('<p>Các máy khác sẽ ngắt kết nối. Dự án vẫn lưu trên máy này. Lần tạo phòng sau sẽ dùng mã mới.</p>')
          : tr('<p>Bạn cần mã mời để vào lại phòng.</p>'),
        tr('Tiếp tục'),
        () => db.local(),
      )
    if (op === 'lan') {
      if (env.mode === 'lan')
        return handle(env.lanHost ? 'device:copy' : 'device:check')
      return modal(
        tr('Chung mạng LAN'),
        `<p>${tr("Một máy giữ phòng, các máy còn lại dùng mã mời. Phòng có dữ liệu riêng, người có mã được đọc và sửa tất cả dự án trong phòng.")}</p><div class="stack">${button('create', 'Radio', tr('Tạo phòng trên máy này'), 'primary')}${button('join', 'Link2', tr('Nhập mã mời'))}</div>`,
      )
    }
    if (['create', 'join', 'address'].includes(op)) {
      const host = op !== 'join'
      if (host && !env.addresses.length) return msg(tr('Chưa có IPv4 mạng nội bộ.'))
      return modal(
        op === 'address'
          ? tr('Đổi địa chỉ LAN')
          : host
            ? tr('Tạo phòng LAN')
            : tr('Vào phòng LAN'),
        (host
          ? `<label>${tr("Địa chỉ Wi-Fi / Ethernet")}<select name="value">${(env.interfaces?.length ? env.interfaces : env.addresses.map((ip) => ({ ip, name: '' }))).map(({ name, ip }) => `<option value="${esc(ip)}">${esc(name ? name + ' · ' + ip : ip)}</option>`).join('')}</select></label><p>${tr("Giữ máy này mở. Nếu đã từng tạo phòng, các dự án trong phòng trước sẽ được mở lại. Chỉ chia sẻ mã với máy tin cậy.")}</p>`
          : field(
              tr('Mã mời từ máy giữ phòng'),
              'value',
              '',
              true,
              5000,
              'password',
            )) + '<p id="lanProgress" role="status" hidden></p>',
        op === 'address' ? tr('Lưu địa chỉ') : host ? tr('Tạo phòng') : tr('Kết nối'),
        async (v) => {
          const progress = dialog.querySelector('#lanProgress')
          const submit = dialog.querySelector(
            'button[type=submit], .actions button:not([type])',
          )
          dialog.querySelector('.error').textContent = ''
          progress.hidden = false
          progress.textContent = host
            ? tr('Đang mở phòng…')
            : tr('Đang kết nối với máy giữ phòng…')
          submit.disabled = true
          try {
            const result = await relay.lanSetup(op, v.value)
            if (result?.error) throw Error(result.error)
            if (result?.ip) {
              env.lanAddress = result.ip
              dialog.close()
              draw()
              msg(tr('Đã đổi địa chỉ. Hãy gửi mã mời mới.'))
              return
            }
            progress.textContent = tr('Đã kết nối. Đang mở phòng…')
          } catch (error) {
            progress.hidden = true
            submit.disabled = false
            throw Object.assign(Error(), {
              code: error.message?.startsWith('Error invoking')
                ? tr('Chưa mở được phòng. Hãy kiểm tra địa chỉ Wi-Fi hoặc Ethernet đã chọn.')
                : error.message,
            })
          }
        },
      )
    }
  }
  function enter() {
    picked = side = null
    filter = 'all'
    relay.deviceInfo().then((info) => {
      env.device = info
      redraw()
    })
    if (env.mode === 'cloud' && Date.now() - reported > 60000) {
      reported = Date.now()
      db.announce(true).catch(() => msg(tr('Chưa kiểm tra được các máy.')))
    }
  }
  return { render, handle, enter }
}
