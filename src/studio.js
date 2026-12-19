import * as db from './store'
import * as live from './live'
import { workers, defaultSkills, totals } from './studio-model.mjs'
import { roles, phases, systems } from './workflow.mjs'
import { chatPanel } from './chat'
import { scheduler } from './auto.mjs'
const { env } = db
const computer = env.mac ? 'darwin' : 'win32'
const $ = (s) => document.querySelector(s)
const tabs = {
  chat: ['Send', 'Trò chuyện'],
  build: ['Monitor', 'Build & log'],
  skills: ['SlidersHorizontal', 'Năng lực'],
  stats: ['Activity', 'Sử dụng'],
}
export function studioPage({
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
  selected,
  act,
}) {
  let tab = 'chat',
    publicKey,
    seen
  const items = (type) =>
    db.rows.filter((r) => r.project === selected()?.id && r.type === type)
  const button = (action, ico, label, cls = 'outline') =>
    btn('studio:' + action, ico, label, cls)
  const auto = scheduler(db, relay, msg)
  const chat = chatPanel({
    aiSwitch,
    btn,
    button,
    esc,
    icon,
    time,
    modal,
    dialog,
    field,
    draw,
    msg,
    selected,
    act,
    open: () => {
      tab = 'chat'
    },
  })
  function skills() {
    const skills = items('ability')[0]?.skills || defaultSkills
    return `<section class="st-card"><h2>Phân công theo năng lực</h2>
 <p>Chọn “Tự phân công” khi giao việc. Ưu tiên trợ lý phù hợp, ít việc và có kết quả tốt.</p>
 <table><thead><tr><th>Trợ lý</th>${Object.values(roles)
   .map((r) => `<th>${r}</th>`)
   .join('')}</tr></thead>
 <tbody>${workers
   .map(
     (a, i) =>
       `<tr><td>${a}</td>${Object.keys(roles)
         .map(
           (role) =>
             `<td><input type="checkbox" aria-label="${a} · ${roles[role]}" id="skill-${i}-${role}" ${skills[a]?.includes(role) ? 'checked' : ''}></td>`,
         )
         .join('')}</tr>`,
   )
   .join('')}</tbody></table>
 <div class="flex">${btn('nav:hub', 'Radio', 'Điều phối AI', 'outline')}${button('save', 'Check', 'Lưu năng lực', 'primary end')}</div></section>`
  }
  function stats() {
    const n = (x) => x.toLocaleString('vi-VN', { maximumFractionDigits: 6 })
    const data = totals(db.rows, selected().id)
    return `<section class="st-card"><h2>Token và chi phí</h2>
 <p>Chỉ tính các lượt đã báo số liệu cho dự án này.</p>
 <table><thead><tr><th>Trợ lý</th><th>Lượt</th><th>Đầu vào</th><th>Đầu ra</th><th>USD</th><th>Thiếu token / giá</th></tr></thead>
 <tbody>${data.map((r) => `<tr><td>${r.agent}</td><td>${r.turns}</td><td>${r.missing === r.turns ? '—' : n(r.input)}</td><td>${r.missing === r.turns ? '—' : n(r.output)}</td><td>${r.unpriced === r.turns ? '—' : n(r.cost)}</td><td>${r.missing} / ${r.unpriced}</td></tr>`).join('')}</tbody></table>
 <small>“—” nghĩa là chưa có số liệu. Đây là báo cáo từ phiên AI, không phải hóa đơn.</small></section>`
  }
  function builds() {
    return `<section class="st-card"><div class="flex"><h2>Máy này · ${systems[computer]}</h2>${button('allow', 'Plus', 'Cấp quyền một lượt', 'primary end')}</div>
 <p>Chọn thư mục ở Tổng quan. Máy khác cùng tài khoản có thể bắt đầu trong 30 phút.</p>
 <details><summary>Điều kiện và quyền riêng tư</summary><p>APK debug và AAB release dùng Gradle offline, module app. IPA cần Xcode, scheme và ExportOptions.plist trên Mac. Chuẩn bị sẵn công cụ, bộ nhớ đệm và chữ ký. Chỉ chạy mã tin cậy.</p>
 <p>Hai máy cần mở BuildRelay để xem trực tiếp qua WebRTC. Mạng chặn kết nối ngang hàng có thể chỉ hiện log cuối. Không chia sẻ log chứa bí mật. Tối đa 2.000 ký tự cuối được đồng bộ.</p></details></section>
 ${
   items('pipeline')
     .map((r) => {
       const local = live.localRun(r.id),
         stale = r.state === 'armed' && Date.now() > r.expires
       return `<section class="st-card"><div class="flex"><h2>${esc(r.name)} · ${esc(r.deviceName || systems[r.os])}</h2><small>${esc(r.platform)} · ${stale ? 'Hết hạn' : r.state === 'armed' ? 'Sẵn sàng' : esc(phases[r.state])} · ${time(r.time)}</small>
 <div class="end flex">${r.state === 'armed' && !stale ? button('start:' + r.id, 'Send', 'Bắt đầu', 'primary') : ''}${r.state === 'running' && !local ? button('watch:' + r.id, 'Monitor', 'Xem trực tiếp') : ''}${['armed', 'running', 'ready'].includes(r.state) ? button('stop:' + r.id, 'X', 'Hủy', '') : ''}</div></div>
 ${r.state === 'running' || r.log ? `<pre id="log-${esc(r.id)}">${esc(live.logOf(r))}</pre>` : ''}</section>`
     })
     .join('') || '<div class="st-zero">Chưa có lượt chạy</div>'
 }`
  }
  const keyRow = () => db.rows.find((r) => r.type === 'pushkey')
  const devices = () =>
    db.rows
      .filter(
        (r) =>
          r.type === 'pushsub' && r.publicKey === publicKey && r.subscription,
      )
      .map((r) => r.subscription)
  const enabled = () => !!publicKey && publicKey === keyRow()?.publicKey
  const notify = (kind) => relay.sendPush(db.scope, publicKey, devices(), kind)
  function notifications() {
    const action =
      env.mode !== 'cloud'
        ? btn('settings', 'Cloud', 'Đăng nhập Google', 'outline')
        : !selected()
          ? btn('new:project', 'Plus', 'Tạo dự án', 'outline')
          : button(
              'push',
              enabled() ? 'Check' : 'Smartphone',
              enabled() ? 'Đang bật · Tắt' : 'Bật trên máy này',
              enabled() ? 'active' : 'outline',
            )
    modal(
      'Báo tin trên điện thoại',
      `<div class="stack" id="notifications">
    <p>Dùng chung cho mọi dự án trong tài khoản. Giữ BuildRelay mở trên một máy để gửi thông báo.</p>
    ${action}
    ${!enabled() && keyRow()?.publicKey ? '<p>Bật ở đây sẽ thay máy gửi. Hãy tắt và bật lại báo tin trên điện thoại.</p>' : ''}
    ${btn('hub:phone', 'Smartphone', 'Mở trên điện thoại', 'outline')}${enabled() ? button('test', 'Send', 'Gửi thử · ' + devices().length + ' thiết bị') : ''}
    <p>Trên điện thoại, chọn Bật báo tin. Với iPhone, thêm trang vào Màn hình chính trước.</p></div>`,
    )
  }
  const edits = new Map()
  function render(project, restore) {
    $('main').innerHTML = `<div class="st">
 <div class="flex st-tabs">${Object.entries(tabs)
   .map(([k, [ico, label]]) =>
     button('tab:' + k, ico, label, tab === k ? 'active' : ''),
   )
   .join('')}${chat.inboxButton()}</div>
 ${{ chat: chat.render, build: builds, skills, stats }[tab]()}</div>`
    if (tab === 'skills') {
      for (const box of document.querySelectorAll('.st input[type=checkbox]')) {
        const key = project.id + box.id
        if (edits.has(key)) box.checked = edits.get(key)
        box.onchange = () => edits.set(key, box.checked)
      }
    }
    for (const pre of document.querySelectorAll('.st pre'))
      pre.scrollTop = pre.scrollHeight
    if (tab === 'chat') chat.bind(restore)
  }
  async function handle(action) {
    const [, op, id] = action.split(':')
    if (op === 'notifications') return notifications()
    const project = selected()?.id
    if (!project) return
    if (op === 'tab') {
      tab = id
      return draw()
    }
    if (chat.operations.includes(op)) return chat.handle(op, id)
    if (op === 'save') {
      const skills = Object.fromEntries(
        workers.map((a, i) => [
          a,
          Object.keys(roles).filter(
            (role) => $('#skill-' + i + '-' + role).checked,
          ),
        ]),
      )
      await db.save({
        ...items('ability')[0],
        type: 'ability',
        project,
        skills,
      })
      edits.clear()
      return msg('Đã lưu năng lực theo dự án')
    }
    if (op === 'allow') {
      modal(
        'Cấp quyền trên máy này',
        select(
          'Đầu ra',
          'kind',
          env.mac
            ? ['IPA', 'APK', 'AAB', 'Log Android', 'Log iOS']
            : ['APK', 'AAB', 'Log Android', 'Log iOS'],
          env.mac ? 'IPA' : 'APK',
        ) +
          (env.mac
            ? field('Scheme của Xcode · chỉ IPA', 'scheme', '', false, 80)
            : '') +
          '<small>Cho phép chạy một lần. Với log, chọn tệp .log hoặc .txt bên trong thư mục dự án.</small>',
        'Tiếp tục',
        async (v) => {
          const side = ['IPA', 'Log iOS'].includes(v.kind) ? 'iOS' : 'Android'
          if (!env.folders[JSON.stringify([db.scope, project, side])])
            throw Object.assign(Error(), {
              code: 'Hãy chọn thư mục ' + side + ' trong Tổng quan.',
            })
          try {
            const saved = await live.allow(
              project,
              v.kind.startsWith('Log') ? 'LOG' : v.kind,
              v.scheme,
              side,
            )
            if (saved) dialog.close()
          } catch {
            throw Object.assign(Error(), {
              code: 'Kiểm tra thư mục, Gradle wrapper, tệp log hoặc scheme và ExportOptions.plist.',
            })
          }
        },
      )
      return
    }
    if (op === 'push') {
      const prev = keyRow()
      if (enabled()) {
        await db.save({ ...prev, publicKey: '' })
        await relay.pushKey(db.scope, false)
        publicKey = null
      } else {
        publicKey = await relay.pushKey(db.scope, true)
        await db.save({
          ...prev,
          id: prev?.id || 'webpush-' + project,
          project: prev?.project || project,
          type: 'pushkey',
          publicKey,
        })
      }
      if (dialog.open && $('#notifications')) notifications()
      return draw()
    }
    if (op === 'test')
      return msg(
        (await notify('test'))
          ? 'Dịch vụ đã nhận báo tin'
          : 'Chưa gửi được. Kiểm tra thiết bị hoặc thử lại sau.',
      )
    const run = items('pipeline').find((r) => r.id === id)
    if (run) await live.command(run, op)
  }
  function refresh() {
    auto.changed()
    chat.refresh()
    if (env.mode !== 'cloud' || db.waiting) return
    if (publicKey === undefined) {
      publicKey = null
      relay
        .pushKey(db.scope)
        .then((key) => {
          publicKey = key
          if (dialog.open && $('#notifications')) notifications()
        })
        .catch(() => {})
    }
    const events = db.rows.filter((r) =>
      ['job', 'build', 'chat', 'pipeline'].includes(r.type),
    )
    const last = seen
    seen = new Map(events.map((r) => [r.id, r.revision]))
    if (!last || !enabled() || !devices().length) return
    const event = events.find(
      (r) =>
        last.get(r.id) !== r.revision &&
        (r.type === 'build' ||
          r.state === 'pending' ||
          ['done', 'failed'].includes(r.state)),
    )
    if (event) notify(event.type).catch(() => {})
  }
  return {
    target(d) {
      tab = 'chat'
      chat.target(d)
    },
    mail: chat.mail,
    render,
    remember: chat.remember,
    handle,
    refresh,
    tick() {
      chat.receipt()
      auto.tick().catch(() => {})
      return live.tick()
    },
  }
}
