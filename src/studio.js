import i18n from '../locale.cjs'
const { tr } = i18n
import * as db from './store'
import * as live from './live'
import { chatInbox } from './chat'
import { scheduler } from './auto.mjs'
const { env } = db
const $ = (s) => document.querySelector(s)
export function backgroundServices({
  btn,
  esc,
  modal,
  dialog,
  draw,
  msg,
  selected,
}) {
  let publicKey, seen
  const button = (action, ico, label, cls = 'outline') =>
    btn('studio:' + action, ico, label, cls)
  const auto = scheduler(db, relay, msg)
  const chat = chatInbox(msg)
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
        ? btn('settings', 'Cloud', tr('Đăng nhập Google'), 'outline')
        : !selected()
          ? btn('new:project', 'Plus', tr('Tạo dự án'), 'outline')
          : button(
              'push',
              enabled() ? 'Check' : 'Smartphone',
              enabled() ? tr('Đang bật · Tắt') : tr('Bật trên máy này'),
              enabled() ? 'active' : 'outline',
            )
    modal(
      tr('Báo tin trên điện thoại'),
      `<div class="stack" id="notifications">
    <p>${tr("Dùng chung cho mọi dự án trong tài khoản. Giữ BuildRelay mở trên một máy để gửi thông báo.")}</p>
    ${action}
    ${!enabled() && keyRow()?.publicKey ? tr('<p>Bật ở đây sẽ thay máy gửi. Hãy tắt và bật lại báo tin trên điện thoại.</p>') : ''}
    ${btn('studio:phone', 'Smartphone', tr('Mở trên điện thoại'), 'outline')}${enabled() ? button('test', 'Send', tr('Gửi thử · ') + devices().length + tr(' thiết bị')) : ''}
    <p>${tr("Trên điện thoại, chọn Bật báo tin. Với iPhone, thêm trang vào Màn hình chính trước.")}</p></div>`,
    )
  }
  async function handle(action) {
    const op = action.split(':')[1]
    if (op === 'notifications') return notifications()
    if (op === 'phone' || op === 'url') {
      const link = 'https://' + env.config.authDomain + '/mobile/'
      if (op === 'url') {
        await relay.copy(link)
        dialog.close()
        return msg(tr('Đã sao chép liên kết'))
      }
      const { default: QRCode } = await import('qrcode')
      const qr = await QRCode.toDataURL(link, { width: 208, margin: 3 })
      if (!dialog.open || !$('#notifications')) return
      return modal(
        tr('BuildRelay trên điện thoại'),
        `<img class="phoneQr" src="${qr}" alt="${tr("Mã QR mở trang điện thoại")}"><p>${tr("Quét mã và đăng nhập cùng tài khoản Google.")}</p><small>${esc(link)}</small>${button('url', 'Copy', tr('Sao chép liên kết'))}`,
      )
    }
    const project = selected()?.id
    if (!project) return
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
          ? tr('Dịch vụ đã nhận báo tin')
          : tr('Chưa gửi được. Kiểm tra thiết bị hoặc thử lại sau.'),
      )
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
    handle,
    refresh,
    tick() {
      chat.receipt()
      auto.tick().catch(() => {})
      return live.tick()
    },
  }
}
