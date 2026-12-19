import i18n from '../locale.cjs'
const { tr } = i18n
import * as db from './store'
const { env } = db
export function chatInbox(msg) {
  const me = env.device
  const readKey = (r) => `read/${db.scope}/${r.id}`
  const incoming = (r) =>
    r.os === me.os && db.addressed(r) && r.senderId !== me.id
  function mail() {
    return db.rows.filter(
      (r) =>
        r.type === 'chat' &&
        ((incoming(r) && ['ready', 'running'].includes(r.state)) ||
          (r.senderId === me.id &&
            r.state === 'done' &&
            !localStorage.getItem(readKey(r)))),
    )
  }
  // Only the addressed desktop acknowledges delivery. Never poll the network for receipts.
  let saving = false,
    retryAt = 0,
    known
  async function receipt() {
    if (
      saving ||
      db.waiting ||
      db.quotaPaused ||
      Date.now() < retryAt ||
      env.mode === 'local' ||
      db.status !== 'Đã đồng bộ'
    )
      return
    const row = db.rows.find(
      (r) =>
        r.type === 'chat' &&
        r.deviceId === me.id &&
        incoming(r) &&
        r.state === 'ready' &&
        !r.receivedAt,
    )
    if (!row) return
    saving = true
    try {
      await db.save({ ...row, receivedAt: Date.now(), receiverName: me.name })
      retryAt = Date.now() + 800
    } catch {
      retryAt = Date.now() + 30000
      msg(tr('Chưa xác nhận được tin đến. Kiểm tra đồng bộ.'))
    } finally {
      saving = false
    }
  }
  function refresh() {
    receipt()
    if (db.waiting) return
    const letters = mail()
    const next = letters.find((r) => !known?.has(r.id))
    if (next)
      msg(
        (next.answer ? tr('Có trả lời từ ') : tr('Có tin đến cho ')) +
          next.agent +
          ' · ' +
          (db.rows.find((p) => p.id === next.project)?.name || '') +
          tr(' · Giám sát AI'),
      )
    known = new Set(letters.map((r) => r.id))
  }
  return { mail, refresh, receipt }
}
