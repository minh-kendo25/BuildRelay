import * as db from './store'
const { env } = db
const osLabel = { win32: 'Windows', darwin: 'macOS' }
export function devicePage({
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
  selected,
}) {
  const button = (op, i, label, cls = 'outline') =>
    btn('device:' + op, i, label, cls)
  const active = () => !!document.querySelector('.devices')
  const redraw = () => {
    if (active() && !dialog.open) draw()
  }
  let filter = 'all',
    reported = 0
  document.addEventListener('devices', redraw)
  setInterval(redraw, 12000)
  function render() {
    const lan = env.mode === 'lan',
      cloud = env.mode === 'cloud'
    const current = env.device
    const remote = db.devices
      .filter((d) => d.id !== current.id)
      .sort((a, b) => b.time - a.time)
    const list = [{ ...current, time: Date.now() }, ...remote]
    const online = (d) =>
      d.id === current.id ||
      ((lan || cloud) &&
        db.status === 'Đã đồng bộ' &&
        Date.now() - d.time >= -5000 &&
        Date.now() - d.time < (lan ? 10500 : 60000))
    const count = list.filter(online).length
    const mode = (key, ico, name, detail, on) =>
      `<button data-act="device:${key}" class="network ${on ? 'chosen' : ''}"><b>${icon(ico)}</b><div>${name}<small>${detail}</small></div>${icon(on ? 'CircleCheck' : 'ChevronRight')}</button>`
    const cards = list
      .filter((d) => filter === 'all' || (filter === 'online') === online(d))
      .map((d) => {
        const self = d.id === current.id,
          up = online(d)
        const label = self
          ? 'Máy này'
          : up
            ? 'Đã phản hồi'
            : lan
              ? 'Mất kết nối'
              : 'Chưa xác nhận'
        const info = self ? 'Đang mở' : time(d.time)
        return `<section class="deviceBox">
 <div class="flex"><span class="machine">${icon('Monitor')}</span><div class="machineName"><h2>${esc(d.name)}</h2><small>${esc(osLabel[d.os])} · v${esc(d.version)} · ${esc(d.id.slice(0, 5))}</small></div>
 <span class="end badge ${up ? 'up' : ''}">● ${label}</span></div>
 <div class="deviceMeta flex"><span>${icon('Clock3')} ${esc(info)}</span><span>${icon('Plug')} ${up && d.agents?.length ? esc(d.agents.join(', ')) : 'Chưa thấy MCP'}</span></div>
 <div class="flex">${self ? button('name', 'Pencil', 'Đổi tên', '') : button('chat:' + d.id, 'Send', 'Nhắn AI', '')}${!self ? button('job:' + d.id, 'Plus', 'Giao việc', 'end outline') : selected() ? btn('mcp', 'Plug', 'Kết nối AI', 'end outline') : btn('new:project', 'Plus', 'Tạo dự án', 'end outline')}</div></section>`
      })
      .join('')
    return `<div class="devices"><div class="flex title"><h1>Thiết bị</h1><span class="total">${count} / ${list.length} đang mở</span>${button('check', 'RefreshCw', 'Kiểm tra', 'end outline')}</div>
 <div class="networkRow">${mode('lan', 'Radio', 'Chung mạng LAN', lan ? (env.lanHost ? 'Máy giữ phòng' : 'Đã vào phòng') : 'Trực tiếp · Không qua Firebase', lan)}${mode('cloud', 'Cloud', 'Khác mạng', cloud ? 'Firebase · ' + esc(db.account) : 'Đồng bộ qua Google', cloud)}</div>
 <div class="flex deviceActions">${lan ? (env.lanHost ? button('copy', 'Copy', 'Sao chép mã mời', 'primary') : '') + button('leave', 'Unplug', env.lanHost ? 'Đóng phòng' : 'Rời phòng') : cloud ? `<small>${esc(db.status)} · Kiểm tra theo yêu cầu</small>` : `<small>Chọn cách kết nối để thấy các máy khác.</small>`}
 ${lan && db.status !== 'Đã đồng bộ' ? '<small>Chưa liên lạc được với phòng</small>' : ''}</div>
 <div class="flex deviceFilters">${[
   ['all', 'Tất cả'],
   ['online', 'Đang mở'],
   ['old', 'Chưa phản hồi'],
 ]
   .map(([k, t]) => button('filter:' + k, '', t, filter === k ? 'active' : ''))
   .join('')}</div>
 <div class="deviceGrid">${cards || '<p>Không có máy phù hợp.</p>'}</div>
 <details><summary>Cách kiểm tra kết nối</summary><p>LAN cập nhật mỗi 3 giây. Trên Firebase, bấm Kiểm tra để các máy đang mở phản hồi. Sau một phút, trạng thái cần được xác nhận lại. MCP báo kết nối của máy. Trợ lý cần lắng nghe đúng dự án để nhận việc.</p></details></div>`
  }
  async function handle(action) {
    const [, op, id] = action.split(':')
    if (op === 'filter') {
      filter = id
      return draw()
    }
    if (op === 'name')
      return modal(
        'Tên thiết bị',
        field('Tên hiển thị', 'name', env.device.name, true, 48),
        'Lưu',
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
          ? 'Mỗi lần kiểm tra cách nhau 30 giây.'
          : env.mode === 'cloud'
            ? 'Đã hỏi các máy. Chờ vài giây để nhận phản hồi.'
            : db.status,
      )
    }
    if (op === 'cloud') {
      if (env.mode === 'cloud') return handle('device:check')
      return modal(
        'Khác mạng · Firebase',
        '<p>Dùng cùng tài khoản Google trên các máy. Dữ liệu phòng LAN được giữ riêng. Dự án cục bộ chưa liên kết sẽ đồng bộ vào tài khoản đầu tiên.</p>',
        'Đăng nhập Google',
        async () => {
          dialog.close()
          await act('login')
        },
      )
    }
    if (op === 'copy') {
      await relay.copyRoom()
      return msg('Đã chép mã mời. Chỉ gửi cho máy tin cậy.')
    }
    if (op === 'leave')
      return modal(
        'Rời mạng LAN?',
        env.lanHost
          ? '<p>Các máy khác sẽ ngắt kết nối. Dự án vẫn lưu trên máy này. Lần tạo phòng sau sẽ dùng mã mới.</p>'
          : '<p>Bạn cần mã mời để vào lại phòng.</p>',
        'Tiếp tục',
        () => db.local(),
      )
    if (op === 'lan') {
      if (env.mode === 'lan')
        return handle(env.lanHost ? 'device:copy' : 'device:check')
      return modal(
        'Chung mạng LAN',
        `<p>Một máy giữ phòng, các máy còn lại dùng mã mời. Phòng có dữ liệu riêng, người có mã được đọc và sửa tất cả dự án trong phòng.</p><div class="stack">${button('create', 'Radio', 'Tạo phòng trên máy này', 'primary')}${button('join', 'Link2', 'Nhập mã mời')}</div>`,
      )
    }
    if (['create', 'join'].includes(op)) {
      const host = op === 'create'
      if (host && !env.addresses.length) return msg('Chưa có IPv4 mạng nội bộ.')
      return modal(
        host ? 'Tạo phòng LAN' : 'Vào phòng LAN',
        host
          ? `<label>Địa chỉ Wi-Fi / Ethernet<select name="value">${env.addresses.map((ip) => `<option>${esc(ip)}</option>`).join('')}</select></label><p>Giữ máy này mở. Nếu đã từng tạo phòng, các dự án trong phòng trước sẽ được mở lại. Chỉ chia sẻ mã với máy tin cậy.</p>`
          : field(
              'Mã mời từ máy giữ phòng',
              'value',
              '',
              true,
              5000,
              'password',
            ),
        host ? 'Tạo phòng' : 'Kết nối',
        async (v) => {
          try {
            await relay.lanSetup(op, v.value)
          } catch {
            throw Object.assign(Error(), {
              code: 'Kiểm tra mã mời, địa chỉ IPv4 và cổng LAN 45861.',
            })
          }
        },
      )
    }
    const device = db.destination(id)
    if (!device) return
    if (!selected()) return msg('Hãy tạo dự án trong không gian này trước.')
    if (op === 'chat') {
      studio.target(device)
      return act('nav:studio')
    }
    if (op === 'job') {
      await act('nav:hub')
      await act('hub:create')
      if (device.os === 'darwin')
        dialog.querySelector('[name=platform]').value = 'iOS'
      const menu = dialog.querySelector('[name=os]')
      if (menu) menu.value = device.id
    }
  }
  function enter() {
    filter = 'all'
    relay.deviceInfo().then((info) => {
      env.device = info
      redraw()
    })
    if (env.mode === 'cloud' && Date.now() - reported > 60000) {
      reported = Date.now()
      db.announce(true).catch(() => msg('Chưa kiểm tra được các máy.'))
    }
  }
  return { render, handle, enter }
}
